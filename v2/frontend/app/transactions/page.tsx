"use client"

import { useEffect, useState, useCallback } from "react"
import { motion } from "framer-motion"
import {
  Search,
  Filter,
  SortAsc,
  SortDesc,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, Thead, Tbody, Tr, Th, Td } from "@/components/ui/table"
import { api } from "@/lib/api"

interface Transaction {
  id: number
  step: number
  type: string
  amount: number
  name_orig: string
  name_dest: string
  old_balance_org: number
  new_balance_orig: number
  old_balance_dest: number
  new_balance_dest: number
  is_fraud: boolean
  risk_score: number
  risk_category: string
  is_flagged_fraud: boolean
  status: string
  created_at: string | null
}

export default function TransactionIntelligence() {
  const [data, setData] = useState<Transaction[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [search, setSearch] = useState("")
  const [txType, setTxType] = useState("")
  const [riskCat, setRiskCat] = useState("")
  const [minAmount, setMinAmount] = useState("")
  const [sort, setSort] = useState<{ field: string; dir: "asc" | "desc" } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [types, setTypes] = useState<string[]>([])

  const fetchData = useCallback(() => {
    setLoading(true)
    setError(null)
    const params: Record<string, string | number | boolean> = {
      page,
      page_size: pageSize,
    }
    if (search) params.search = search
    if (txType) params.tx_type = txType
    if (riskCat) params.risk_category = riskCat
    if (minAmount) params.min_amount = minAmount

    api
      .get<{ items: Transaction[]; total: number; page: number; page_size: number }>(
        "/api/transactions",
        params
      )
      .then((d) => {
        setData(d.items || [])
        setTotal(d.total || 0)
        setLoading(false)
      })
      .catch((err: any) => {
        setError(err.message || "Failed to load transactions")
        setLoading(false)
      })
  }, [page, pageSize, search, txType, riskCat, minAmount])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const totalPages = Math.ceil(total / pageSize)

  const riskBadge = (cat: string) => {
    const map: Record<string, "default" | "critical" | "high" | "medium" | "low" | "secondary"> = {
      critical: "critical",
      high: "high",
      medium: "medium",
      low: "low",
    }
    return <Badge variant={map[cat] || "secondary"}>{cat}</Badge>
  }

  const statusBadge = (status: string) => {
    const map: Record<string, "critical" | "high" | "medium" | "low" | "secondary"> = {
      Fraud: "critical",
      Suspicious: "high",
      Clean: "low",
    }
    return <Badge variant={map[status] || "secondary"}>{status}</Badge>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-950 tracking-tight">Transaction Intelligence</h1>
          <p className="text-slate-600 mt-1">
            Explore, search, and filter every analyzed transaction.
          </p>
          {error && <p className="text-xs text-red-700 mt-1">{error}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchData}>
            <RefreshCw size={16} className="mr-2" /> Refresh
          </Button>
          <a href="/network" className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-transparent px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors">
            Open Network Graph <ChevronRight size={16} />
          </a>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <Input
                placeholder="Search account or transaction ID…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="relative w-full">
              <Filter size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value)}
                className="w-full h-10 pl-10 pr-4 rounded-md border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              >
                <option value="">All types</option>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <select
              value={riskCat}
              onChange={(e) => setRiskCat(e.target.value)}
              className="h-10 rounded-md border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            >
              <option value="">All risk levels</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <Input
              placeholder="Min amount"
              type="number"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
            />
            <Button onClick={fetchData} className="w-full">
              Apply
            </Button>
            <Button variant="outline" onClick={() => { setSearch(""); setTxType(""); setRiskCat(""); setMinAmount(""); fetchData() }}>
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      <Card>
        <CardHeader className="flex justify-between items-center">
          <CardTitle>{total} transactions found</CardTitle>
          <div className="flex gap-2 text-xs text-slate-600">
            <span>Page {page} of {totalPages || 1}</span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <Thead>
                <Tr>
                  <Th onClick={() => setSort(sort?.field === "id" ? { field: "id", dir: "desc" } : { field: "id", dir: "asc" })}>
                    ID {sort?.field === "id" ? (sort.dir === "asc" ? <SortAsc size={14} className="ml-1" /> : <SortDesc size={14} className="ml-1" />) : null}
                  </Th>
                  <Th>Origin</Th>
                  <Th>Destination</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Type</Th>
                  <Th>Step</Th>
                  <Th className="w-24">Risk Score</Th>
                  <Th className="w-20">Category</Th>
                  <Th className="w-20">Status</Th>
                </Tr>
              </Thead>
              <Tbody>
                {data.map((t) => (
                  <Tr key={t.id} className="group cursor-pointer hover:bg-slate-100/30">
                    <Td className="font-mono text-xs text-slate-600">#{t.id}</Td>
                    <Td className="font-mono text-xs">{t.name_orig}</Td>
                    <Td className="font-mono text-xs">{t.name_dest}</Td>
                    <Td className="text-right font-mono text-xs">${t.amount.toLocaleString()}</Td>
                    <Td className="text-xs capitalize">{t.type}</Td>
                    <Td className="text-xs">{t.step}</Td>
                    <Td className="font-mono text-xs font-bold text-red-700">
                      {t.risk_score.toFixed(1)}
                    </Td>
                    <Td>{riskBadge(t.risk_category)}</Td>
                    <Td>{statusBadge(t.status)}</Td>
                  </Tr>
                ))}
                {data.length === 0 && (
                  <Tr>
                    <Td colSpan={9} className="text-center text-slate-500 py-8">
                      No transactions match your filters
                    </Td>
                  </Tr>
                )}
              </Tbody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="mt-4 flex items-center justify-between">
            <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft size={16} /> Prev
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              Next <ChevronRight size={16} />
            </Button>
            <span className="text-xs text-slate-500">
              Showing {((page - 1) * pageSize + 1)} to {Math.min(page * pageSize, total)} of {total}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
