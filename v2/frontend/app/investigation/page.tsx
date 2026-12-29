"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { FormEvent, Suspense, useEffect, useState } from "react"
import { motion } from "framer-motion"
import {
  User,
  AlertCircle,
  Clock,
  Share2,
  FileText,
  ChevronRight,
  Edit2,
  Save,
  X,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { api } from "@/lib/api"

const STATUSES = ["new", "under_review", "escalated", "closed"]

export default function InvestigationPage() {
  return <Suspense fallback={<p role="status">Loading investigations…</p>}><InvestigationRoute /></Suspense>
}

function InvestigationRoute() {
  const initialAccount = useSearchParams().get("account")?.trim() ?? ""
  return <InvestigationWorkspace key={initialAccount} initialAccount={initialAccount} />
}

function InvestigationWorkspace({ initialAccount }: { initialAccount: string }) {
  const [input, setInput] = useState(initialAccount)
  const [accountId, setAccountId] = useState(initialAccount)
  const [status, setStatus] = useState("new")
  const [notes, setNotes] = useState("")
  const [token, setToken] = useState("")
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(Boolean(initialAccount))
  const [error, setError] = useState<string | null>(null)

  const [account, setAccount] = useState<any>(null)
  const [transactions, setTransactions] = useState<any[]>([])
  const [connectedAccounts, setConnectedAccounts] = useState<any[]>([])

  function openInvestigation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAccountId(input.trim())
  }

  useEffect(() => {
    if (!accountId) return
    let ignore = false
    const path = `/api/accounts/${encodeURIComponent(accountId)}`
    setLoading(true)
    setError(null)
    setAccount(null)
    setSaved(false)
    setNotes("")
    Promise.all([api.get<any>(path), api.get<any>(`${path}/transactions`)]).then(([acctData, txData]) => {
      if (!ignore) {
        setAccount(acctData)
        setTransactions(txData.transactions || [])
        setConnectedAccounts(acctData.connected_accounts || [])
        setStatus(acctData.risk_score >= 75 ? "escalated" : acctData.risk_score >= 50 ? "under_review" : "new")
      }
    }).catch(error => {
      if (!ignore) setError(typeof error.details === "string" ? error.details : "Could not load this account.")
    }).finally(() => {
      if (!ignore) setLoading(false)
    })
    return () => { ignore = true }
  }, [accountId])

  const saveStatus = async () => {
    if (!accountId || !account) return
    setSaving(true)
    setSaved(false)
    setError(null)
    try {
      await api.post("/api/investigations", {
        account_id: accountId, status, notes, risk_score: account.risk_score,
      }, token.trim() ? { "X-Operator-Token": token.trim() } : undefined)
      setSaved(true)
    } catch (error: any) {
      setError(typeof error.details === "string" ? error.details : "Failed to save investigation.")
    } finally {
      setSaving(false)
    }
  }

  const riskBadge = (score: number) => {
    if (score >= 75) return <Badge variant="critical">Critical</Badge>
    if (score >= 50) return <Badge variant="high">High</Badge>
    if (score >= 25) return <Badge variant="medium">Medium</Badge>
    return <Badge variant="low">Low</Badge>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-950 tracking-tight">Investigation Workspace</h1>
          <p className="text-slate-600 mt-1">
            Investigate an account: review history, connections, and evidence.
          </p>
          {error && <p className="text-xs text-red-700 mt-1">{error}</p>}
        </div>
      </div>

      {/* Search bar */}
      <Card>
        <CardContent className="p-5">
          <form className="flex gap-3 md:flex-row flex-col" onSubmit={openInvestigation}>
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <Input
                aria-label="Account ID"
                placeholder="Origin or Destination ID"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button
              type="submit"
              disabled={!input.trim() || loading || saving}
              className="w-auto"
            >
              {loading ? <Search size={16} className="animate-spin mr-2" /> : <User size={16} className="mr-2" />}
              {loading ? "Loading…" : "Open investigation"}
            </Button>
          </form>
          <p className="mt-3 text-sm text-slate-600">Use a <code>nameOrig</code> or <code>nameDest</code> value from your CSV, or select <strong>Investigate origin</strong> in <Link href="/transactions" className="font-medium text-teal-800 underline">Transactions</Link>.</p>
        </CardContent>
      </Card>

      {!account || loading ? null : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          {/* Left: account profile */}
          <div className="lg:col-span-4 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Account Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded bg-gradient-to-br from-teal-700 to-teal-800 flex items-center justify-center text-white font-bold">
                    {account?.account_id?.charAt(1) || "C"}
                  </div>
                  <div>
                    <div className="font-mono font-bold text-slate-950 text-sm">
                      {account?.account_id || accountId}
                    </div>
                    <div className="text-xs text-slate-600">Account under investigation</div>
                  </div>
                </div>
                {account ? (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded bg-slate-100/50 border border-slate-200">
                      <div className="text-slate-500 text-[10px] uppercase tracking-wider mb-1">Risk Score</div>
                      <div className="font-bold text-red-500">{account.risk_score} / 100</div>
                    </div>
                    <div className="p-3 rounded bg-slate-100/50 border border-slate-200">
                      <div className="text-slate-500 text-[10px] uppercase tracking-wider mb-1">Risk Level</div>
                      {riskBadge(account.risk_score)}
                    </div>
                    <div className="p-3 rounded bg-slate-100/50 border border-slate-200">
                      <div className="text-slate-500 text-[10px] uppercase tracking-wider mb-1">Outgoing Volume</div>
                      <div className="font-bold text-slate-950">${account.outgoing_volume.toLocaleString()}</div>
                    </div>
                    <div className="p-3 rounded bg-slate-100/50 border border-slate-200">
                      <div className="text-slate-500 text-[10px] uppercase tracking-wider mb-1">Incoming Volume</div>
                      <div className="font-bold text-slate-950">${account.incoming_volume.toLocaleString()}</div>
                    </div>
                    <div className="p-3 rounded bg-slate-100/50 border border-slate-200">
                      <div className="text-slate-500 text-[10px] uppercase tracking-wider mb-1">Transaction Count</div>
                      <div className="font-bold text-slate-950">{account.transaction_count}</div>
                    </div>
                    <div className="p-3 rounded bg-slate-100/50 border border-slate-200">
                      <div className="text-slate-500 text-[10px] uppercase tracking-wider mb-1">Activity Level</div>
                      <div className="font-bold text-teal-700">{account.activity_level || "medium"}</div>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {account && (
              <Card>
                <CardHeader>
                  <CardTitle>Behavioral Indicators</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Pass-through ratio</span>
                    <span className="font-mono">{account.passthrough_ratio?.toFixed(2)}×</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Cash-out rate</span>
                    <span className="font-mono">
                      {(account.cashout_rate || 0) * 100}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Unique counterparties</span>
                    <span className="font-mono text-slate-950">{account.unique_dest || 0}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Burst score</span>
                    <span className="font-mono text-amber-800">{account.burst_score?.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Connected suspicious accounts</span>
                    <span className="font-mono text-red-700">{connectedAccounts.filter((a: any) => a.risk_score >= 50).length}</span>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right: case management */}
          <div className="lg:col-span-8 space-y-6">
            <Card>
              <CardHeader className="flex items-center justify-between">
                <div>
                  <CardTitle>Case Management</CardTitle>
                  <p className="text-xs text-slate-600">Update investigation status and add notes.</p>
                </div>
                <Badge variant={status === "escalated" ? "critical" : status === "under_review" ? "high" : "secondary"}>
                  {status.replace("_", " ").toUpperCase()}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-600 mb-2">Case Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full h-10 rounded-md border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replace("_", " ").toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="grid gap-1.5 text-xs text-slate-600">
                    Operator token for saving
                    <Input type="password" autoComplete="off" placeholder="From Render Environment" value={token}
                      onChange={(event) => setToken(event.target.value)} />
                  </label>
                  <div className="flex items-end">
                    <Button
                      disabled={saving || !accountId}
                      onClick={saveStatus}
                    >
                      {saving ? <Save size={16} /> : <Edit2 size={16} />}
                      {saving ? " Saving…" : " Save status"}
                    </Button>
                  </div>
                  {saved && <p role="status" className="text-sm font-medium text-teal-800">Investigation saved.</p>}
                </div>

                <div>
                  <label className="block text-xs text-slate-600 mb-2">Investigation Notes</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={4}
                    className="w-full h-32 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:outline-none focus:ring-1 focus:ring-cyan-500 placeholder:text-slate-500"
                    placeholder="Record evidence, findings, and next steps…"
                  />
                </div>

                <div className="flex gap-2">
                  <Button
                    disabled={saving || !accountId}
                    onClick={saveStatus}
                  >
                    {saving ? <Save size={16} /> : <Save size={16} />}
                    {saving ? " Saving…" : " Save notes"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => {}}>
                    Export case report
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Transaction history */}
            <Card>
              <CardHeader>
                <CardTitle>Transaction History</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-slate-700">
                    <thead className="bg-slate-50/50">
                      <tr>
                        <th className="text-left pb-2 text-slate-600 font-medium">#</th>
                        <th className="text-left pb-2 text-slate-600 font-medium">Type</th>
                        <th className="text-right pb-2 text-slate-600 font-medium">Amount</th>
                        <th className="text-left pb-2 text-slate-600 font-medium">Counterparty</th>
                        <th className="text-left pb-2 text-slate-600 font-medium">Direction</th>
                        <th className="text-left pb-2 text-slate-600 font-medium">Risk</th>
                        <th className="text-left pb-2 text-slate-600 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700">
                      {transactions.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-100 transition-colors">
                          <td className="p-3 font-mono text-xs text-slate-500">#{t.id}</td>
                          <td className="p-3 text-xs capitalize">{t.type}</td>
                          <td className="p-3 text-right font-mono text-xs">${t.amount.toLocaleString()}</td>
                          <td className="p-3 font-mono text-xs text-slate-600">{t.counterparty}</td>
                          <td className="p-3 text-xs capitalize">{t.direction}</td>
                          <td className="p-3 text-xs">
                            <Badge variant={t.risk_score >= 50 ? "high" : t.risk_score >= 25 ? "medium" : "low"}>
                              {t.risk_score.toFixed(1)}
                            </Badge>
                          </td>
                          <td className="p-3 text-xs">
                            <Badge variant={t.status === "Fraud" ? "critical" : t.status === "Suspicious" ? "high" : "low"}>
                              {t.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                      {transactions.length === 0 && (
                        <tr>
                          <td colSpan={7} className="text-center text-slate-500 py-8">
                            No transactions found for this account
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Connected accounts */}
            {connectedAccounts.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Connected Accounts</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-slate-700">
                      <thead className="bg-slate-50/50">
                        <tr>
                          <th className="text-left pb-2 text-slate-600 font-medium">Account</th>
                          <th className="text-left pb-2 text-slate-600 font-medium">Risk Score</th>
                          <th className="text-left pb-2 text-slate-600 font-medium">Risk Level</th>
                          <th className="text-right pb-2 text-slate-600 font-medium">Outgoing Volume</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700">
                        {connectedAccounts.map((a) => (
                          <tr key={a.account_id} className="hover:bg-slate-100 transition-colors">
                            <td className="p-3 font-mono text-xs">{a.account_id}</td>
                            <td className="p-3 font-mono text-xs">{a.risk_score.toFixed(1)}</td>
                            <td className="p-3 text-xs">{riskBadge(a.risk_score)}</td>
                            <td className="p-3 text-right font-mono text-xs">${a.outgoing_volume.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </motion.div>
      )}

      <div className="text-xs text-slate-500 mt-4">
        ⚠️ This is a simulated investigation workspace. No accounts are frozen and no legal conclusions are made automatically.
      </div>
    </div>
  )
}
