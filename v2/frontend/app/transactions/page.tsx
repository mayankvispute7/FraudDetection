"use client"

import Link from "next/link"
import { FormEvent, useEffect, useState } from "react"
import { RefreshCw, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, Thead, Tbody, Tr, Th, Td } from "@/components/ui/table"
import { api } from "@/lib/api"
import { accountPath } from "@/lib/accounts"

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
  const [draft, setDraft] = useState(initialFilters)
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const [live, setLive] = useState<{ items: Transaction[]; total: number }>({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [refresh, setRefresh] = useState(0)
  const pageSize = 50

  useEffect(() => {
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
  }, [filters, page, pageSize, refresh])

  const { items: data, total } = live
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
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950">Transaction Intelligence</h1>
          <p className="mt-1 text-slate-600">Use an Origin or Destination ID from this table to open an account’s network or investigation.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/data-explorer#upload" className="inline-flex items-center gap-2 rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-100">
            <Upload size={15} aria-hidden="true" /> Upload CSV
          </Link>
          <Button variant="outline" size="sm" disabled={loading} onClick={() => setRefresh(n => n + 1)}>
            <RefreshCw size={15} className="mr-2" aria-hidden="true" /> Refresh
          </Button>
        </div>
      </header>

      <Card>
        <CardContent className="p-5">
          <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-48 flex-1 gap-1 text-sm font-medium">
              Account ID
              <Input placeholder="Origin or Destination ID" value={draft.search}
                onChange={event => setDraft({ ...draft, search: event.target.value })} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Type
              <select className={selectClass} value={draft.type} onChange={event => setDraft({ ...draft, type: event.target.value })}>
                <option value="">All types</option>
                {transactionTypes.map(type => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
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
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table className="whitespace-nowrap">
              <Thead>
                <Tr>
                  <Th scope="col">ID</Th>
                  {["Origin", "Destination", "Amount", "Type", "Step", "Risk score", "Risk level", "Status", "Actions"].map(label =>
                    <Th key={label} scope="col">{label}</Th>)}
                </Tr>
              </Thead>
              <Tbody>
                {data.map(tx => (
                  <Tr key={tx.id}>
                    <Td className="font-mono text-xs">#{tx.id}</Td>
                    {[tx.name_orig, tx.name_dest].map((account, index) => (
                      <Td key={index} className="font-mono text-xs">
                        <Link href={accountPath("/network", account)} className="rounded text-teal-800 underline decoration-teal-200 underline-offset-4 hover:decoration-teal-700">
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
                    <Td>
                      <Link href={accountPath("/investigation", tx.name_orig)} className="font-medium text-teal-800 underline underline-offset-4"
                        aria-label={`Investigate origin account ${tx.name_orig} for transaction ${tx.id}`}>
                        Investigate origin
                      </Link>
                    </Td>
                  </Tr>
                ))}
                {!loading && !error && data.length === 0 && (
                  <Tr><Td colSpan={10} className="py-8 text-center text-slate-600">No transactions match your filters.</Td></Tr>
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
