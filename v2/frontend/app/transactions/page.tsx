"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { FormEvent, Suspense, useEffect, useState } from "react"
import { ArrowDown, ArrowRight, ArrowUp, RefreshCw } from "lucide-react"
import { DemoSteps } from "@/components/demo/demo-steps"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, Thead, Tbody, Tr, Th, Td } from "@/components/ui/table"
import { api } from "@/lib/api"
import { DEMO_ACCOUNT, DEMO_TRANSACTIONS_PATH, demoTransactions, demoTypes, networkPath } from "@/lib/demo"

interface Transaction {
  id: number
  step: number
  type: string
  amount: number
  name_orig: string
  name_dest: string
  risk_score: number
  risk_category: string
  is_flagged_fraud: boolean
  status?: string
}

const initialFilters = { search: "", type: "", risk: "", minAmount: "" }
const transactionTypes = ["CASH_IN", "CASH_OUT", "DEBIT", "PAYMENT", "TRANSFER"]
const riskLevels = ["low", "medium", "high", "critical"] as const
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const selectClass = "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-normal focus-visible:outline-teal-700"

export default function TransactionsPage() {
  return (
    <Suspense fallback={<p role="status">Loading transactions…</p>}>
      <TransactionRoute />
    </Suspense>
  )
}

function TransactionRoute() {
  const demo = useSearchParams().get("demo") === "1"
  return <TransactionIntelligence key={String(demo)} demo={demo} />
}

function TransactionIntelligence({ demo }: { demo: boolean }) {
  const [draft, setDraft] = useState(initialFilters)
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const [live, setLive] = useState<{ items: Transaction[]; total: number }>({ items: [], total: 0 })
  const [descending, setDescending] = useState(false)
  const [loading, setLoading] = useState(!demo)
  const [error, setError] = useState("")
  const [refresh, setRefresh] = useState(0)
  const pageSize = demo ? 10 : 50

  useEffect(() => {
    if (demo) return
    let ignore = false
    setLoading(true)
    setError("")
    api.get<{ items: Transaction[]; total: number }>("/api/transactions", {
      page,
      page_size: pageSize,
      ...(filters.search && { search: filters.search }),
      ...(filters.type && { tx_type: filters.type }),
      ...(filters.risk && { risk_category: filters.risk }),
      ...(filters.minAmount && { min_amount: filters.minAmount }),
    }).then(result => {
      if (!ignore) setLive(result)
    }).catch(() => {
      if (!ignore) {
        setLive({ items: [], total: 0 })
        setError("Could not load transactions. Refresh the list to try again.")
      }
    }).finally(() => {
      if (!ignore) setLoading(false)
    })
    return () => { ignore = true }
  }, [demo, filters, page, pageSize, refresh])

  const q = filters.search.toLowerCase().replace(/^#/, "")
  const minimum = Number(filters.minAmount)
  const matches = demo ? demoTransactions.filter(tx =>
    (!q || tx.name_orig.toLowerCase().includes(q) || tx.name_dest.toLowerCase().includes(q) || String(tx.id) === q) &&
    (!filters.type || tx.type === filters.type) &&
    (!filters.risk || tx.risk_category === filters.risk) &&
    tx.amount >= minimum
  ) : live.items
  const sorted = [...matches].sort((a, b) => descending ? b.id - a.id : a.id - b.id)
  const data = demo ? sorted.slice((page - 1) * pageSize, page * pageSize) : sorted
  const total = demo ? matches.length : live.total
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setFilters({ ...draft, search: draft.search.trim() })
  }

  function clearFilters() {
    setDraft(initialFilters)
    setFilters(initialFilters)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      {demo && <DemoSteps current="Transactions" />}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950">{demo ? "Demo transactions" : "Transaction Intelligence"}</h1>
          <p className="mt-1 text-slate-600">{demo
            ? "Search for RELAY-01 to see its incoming and outgoing transfers, then open an account in the network."
            : "Explore transactions by account, type, amount, or risk level."}</p>
        </div>
        {demo ? (
          <Link href={networkPath(DEMO_ACCOUNT, true)} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
            Open relay network <ArrowRight size={16} aria-hidden="true" />
          </Link>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Link href={DEMO_TRANSACTIONS_PATH} className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-100">Try demo transactions</Link>
            <Button variant="outline" size="sm" disabled={loading} onClick={() => setRefresh(n => n + 1)}>
              <RefreshCw size={15} className="mr-2" aria-hidden="true" /> Refresh
            </Button>
          </div>
        )}
      </header>

      <Card>
        <CardContent className="p-5">
          <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-48 flex-1 gap-1 text-sm font-medium">
              {demo ? "Account or transaction ID" : "Account"}
              <Input placeholder={demo ? "e.g. RELAY-01" : "Enter an account or ID"} value={draft.search}
                onChange={event => setDraft({ ...draft, search: event.target.value })} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Type
              <select className={selectClass} value={draft.type} onChange={event => setDraft({ ...draft, type: event.target.value })}>
                <option value="">All types</option>
                {(demo ? demoTypes : transactionTypes).map(type => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Risk
              <select className={selectClass} value={draft.risk} onChange={event => setDraft({ ...draft, risk: event.target.value })}>
                <option value="">All levels</option>
                {riskLevels.map(level => <option key={level} value={level}>{level}</option>)}
              </select>
            </label>
            <label className="grid w-28 gap-1 text-sm font-medium">
              Min amount
              <Input type="number" min="0" step="any" value={draft.minAmount} onChange={event => setDraft({ ...draft, minAmount: event.target.value })} />
            </label>
            <Button type="submit">Apply filters</Button>
            <Button type="button" variant="outline" onClick={clearFilters}>Clear</Button>
          </form>
        </CardContent>
      </Card>

      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      <Card aria-busy={loading}>
        <CardHeader>
          <CardTitle>{loading ? "Loading transactions…" : `${total} transactions found`}</CardTitle>
          {demo && <p className="text-sm text-slate-600">Scores use illustrative amount and payment-type rules. Select an origin or destination to trace its connections.</p>}
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table className="whitespace-nowrap">
              <Thead>
                <Tr>
                  <Th scope="col" aria-sort={demo ? descending ? "descending" : "ascending" : undefined}>
                    {demo ? <button type="button" className="inline-flex items-center gap-1.5" onClick={() => { setDescending(v => !v); setPage(1) }}>
                      ID {descending ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowUp size={14} aria-hidden="true" />}
                    </button> : "ID"}
                  </Th>
                  {["Origin", "Destination", "Amount", "Type", "Step", "Risk score", "Risk level", "Status"].map(label =>
                    <Th key={label} scope="col">{label}</Th>)}
                </Tr>
              </Thead>
              <Tbody>
                {data.map(tx => (
                  <Tr key={tx.id}>
                    <Td className="font-mono text-xs">#{tx.id}</Td>
                    {[tx.name_orig, tx.name_dest].map((account, index) => (
                      <Td key={index} className="font-mono text-xs">
                        <Link href={networkPath(account, demo)} className="rounded text-teal-800 underline decoration-teal-200 underline-offset-4 hover:decoration-teal-700">
                          {account}
                        </Link>
                      </Td>
                    ))}
                    <Td className="tabular-nums">{money.format(tx.amount)}</Td>
                    <Td className="text-xs">{tx.type.replaceAll("_", " ")}</Td>
                    <Td>{tx.step}</Td>
                    <Td className="tabular-nums">{tx.risk_score.toFixed(1)}</Td>
                    <Td><Badge variant={riskLevels.find(level => level === tx.risk_category) ?? "secondary"}>{tx.risk_category}</Badge></Td>
                    <Td><Badge variant={tx.is_flagged_fraud ? "high" : "low"}>{tx.status ?? (tx.is_flagged_fraud ? "Suspicious" : "Clean")}</Badge></Td>
                  </Tr>
                ))}
                {!loading && !error && data.length === 0 && (
                  <Tr><Td colSpan={9} className="py-8 text-center text-slate-600">No transactions match your filters.</Td></Tr>
                )}
              </Tbody>
            </Table>
          </div>
          {total > pageSize && (
            <div className="mt-4 flex items-center justify-between gap-2">
              <Button variant="outline" size="sm" disabled={page === 1 || loading} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <span className="text-xs text-slate-600">Page {page} of {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
