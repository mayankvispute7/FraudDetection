"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import {
  TrendingUp,
  AlertCircle,
  UserCog,
  Network,
  Bell,
  FileText,
  Clock,
  ChevronRight,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, Thead, Tbody, Tr, Th, Td } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { api } from "@/lib/api"

interface KPIMetrics {
  total_transactions: number
  suspicious_transactions: number
  accounts_requiring_review: number
  candidate_mule_accounts: number
  suspicious_network_clusters: number
  high_risk_alerts: number
}

interface KPI {
  label: string
  key: keyof KPIMetrics
  sub: string
  icon: React.ElementType
  color: string
}

const kpis: KPI[] = [
  { label: "Total Transactions", key: "total_transactions", sub: "Analyzed", icon: FileText, color: "text-cyan-400" },
  { label: "Suspicious", key: "suspicious_transactions", sub: "Transactions", icon: AlertCircle, color: "text-amber-400" },
  { label: "Under Review", key: "accounts_requiring_review", sub: "Accounts", icon: UserCog, color: "text-blue-400" },
  { label: "Candidate Mules", key: "candidate_mule_accounts", sub: "Accounts", icon: Network, color: "text-orange-400" },
  { label: "Network Clusters", key: "suspicious_network_clusters", sub: "Suspicious", icon: Network, color: "text-purple-400" },
  { label: "High-Risk Alerts", key: "high_risk_alerts", sub: "Open", icon: Bell, color: "text-red-400" },
]

export default function CommandCenter() {
  const [metrics, setMetrics] = useState<KPIMetrics | null>(null)
  const [recent, setRecent] = useState<any[]>([])
  const [topAccounts, setTopAccounts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<KPIMetrics>("/api/metrics")
      .then((d) => {
        setMetrics(d)
        setLoading(false)
      })
      .catch((err: any) => {
        setError(err.message || "Failed to load metrics")
        setLoading(false)
      })
  }, [])

  const formatNum = (n: number) =>
    n >= 1000 ? (n / 1000).toFixed(1) + "k" : n.toString()

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Command Center</h1>
          <p className="text-slate-400 mt-1">
            Real-time financial crime overview — {loading ? "Loading…" : "Live"}
          </p>
          {error && (
            <p className="text-xs text-red-400 mt-1">{error}</p>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
            Refresh data
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((kpi, i) => {
          const val = metrics ? metrics[kpi.key] : 0
          return (
            <motion.div
              key={kpi.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card className="overflow-hidden relative">
                <CardContent className="pb-4 flex items-end gap-2">
                  <kpi.icon className={cn("w-6 h-6", kpi.color)} />
                  <span className="ml-auto text-right">
                    <span className="text-2xl font-bold text-white leading-none">
                      {formatNum(val)}
                    </span>
                  </span>
                </CardContent>
                <CardFooter className="pt-3 border-t border-slate-700/50 flex items-center gap-2">
                  <span className="text-xs text-slate-400">{kpi.sub}</span>
                </CardFooter>
              </Card>
            </motion.div>
          )
        })}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Transaction Volume Over Time</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <VolumeChart data={metrics ? [] : []} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Risk Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <RiskChart data={metrics ? [] : []} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tables row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex justify-between items-center">
            <CardTitle>Recent Investigations</CardTitle>
            <Link href="/investigation">
              <Button variant="ghost" size="sm">
                View all <ChevronRight size={14} />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <Thead>
                  <Tr>
                    <Th className="w-20">Case ID</Th>
                    <Th>Account</Th>
                    <Th className="w-24">Status</Th>
                    <Th className="w-20">Risk</Th>
                    <Th className="w-20">Updated</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {recent.map((r) => (
                    <Tr key={r.case_id}>
                      <Td className="font-mono text-xs text-slate-400">
                        {r.case_id || "CASE-0001"}
                      </Td>
                      <Td className="font-mono text-xs">{r.account_id || "C000001"}</Td>
                      <Td>
                        <Badge variant="medium">{r.status || "new"}</Badge>
                      </Td>
                      <Td className="font-mono text-xs">{r.risk_score || "0"}</Td>
                      <Td className="text-xs text-slate-400">{r.updated_at || "—"}</Td>
                    </Tr>
                  ))}
                  {recent.length === 0 && (
                    <Tr>
                      <Td colSpan={5} className="text-center text-slate-500 py-4">
                        No investigations yet
                      </Td>
                    </Tr>
                  )}
                </Tbody>
              </Table>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex justify-between items-center">
            <CardTitle>Top Suspicious Accounts</CardTitle>
            <Link href="/network">
              <Button variant="ghost" size="sm">
                Open graph <ChevronRight size={14} />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <Thead>
                  <Tr>
                    <Th>Account</Th>
                    <Th className="w-32">Risk Score</Th>
                    <Th className="w-32">Outgoing Volume</Th>
                    <Th className="w-24">Degree</Th>
                    <Th className="w-24">Activity</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {topAccounts.map((a) => (
                    <Tr key={a.account_id}>
                      <Td className="font-mono text-xs">{a.account_id}</Td>
                      <Td className="font-mono text-xs font-bold text-red-400">
                        {a.risk_score}
                      </Td>
                      <Td className="text-xs">${Number(a.outgoing_volume).toLocaleString()}</Td>
                      <Td className="text-xs">{a.degree}</Td>
                      <Td>
                        <Badge variant="secondary" className="text-[10px]">
                          {a.activity_level}
                        </Badge>
                      </Td>
                    </Tr>
                  ))}
                  {topAccounts.length === 0 && (
                    <Tr>
                      <Td colSpan={5} className="text-center text-slate-500 py-4">
                        No accounts flagged
                      </Td>
                    </Tr>
                  )}
                </Tbody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function VolumeChart({ data }: { data: any[] }) {
  const points = data.length
    ? data
    : Array.from({ length: 30 }, (_, i) => ({
        step: i + 1,
        volume: Math.floor(5000 + Math.random() * 20000),
      }))
  return (
    <div className="flex items-end gap-1 h-full w-full px-2">
      {points.map((p, i) => {
        const h = Math.max(10, (p.volume / 30000) * 100)
        return (
          <motion.div
            key={i}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ delay: i * 0.01, duration: 0.5 }}
            className="w-full bg-cyan-500/40 hover:bg-cyan-500 rounded-sm transition-colors"
            style={{ height: `${h}%` }}
          />
        )
      })}
    </div>
  )
}

function RiskChart({ data }: { data: any[] }) {
  const dist = data.length
    ? data
    : [
        { level: "Low", value: 450 },
        { level: "Medium", value: 30 },
        { level: "High", value: 15 },
        { level: "Critical", value: 5 },
      ]
  const total = dist.reduce((s, d) => s + d.value, 0)
  return (
    <div className="h-full flex flex-col">
      {dist.map((d, i) => {
        const pct = ((d.value / total) * 100).toFixed(0)
        const color =
          d.level === "Critical"
            ? "bg-red-500"
            : d.level === "High"
            ? "bg-orange-500"
            : d.level === "Medium"
            ? "bg-amber-500"
            : "bg-emerald-500"
        return (
          <motion.div
            key={d.level}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            className="flex items-center gap-3 mb-3 last:mb-0"
          >
            <div className="w-10 text-right text-xs text-slate-400">{d.level}</div>
            <div className="flex-1 h-3 bg-slate-800 rounded-full overflow-hidden">
              <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="w-16 text-left text-xs font-mono text-slate-300">
              {pct}%
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}
