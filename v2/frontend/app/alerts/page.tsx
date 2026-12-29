"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import {
  Bell,
  Clock,
  ChevronRight,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, Thead, Tbody, Tr, Th, Td } from "@/components/ui/table"
import { api } from "@/lib/api"

const CHIPS: [string, string][] = [
  ["all", "All"],
  ["critical", "Critical"],
  ["high", "High"],
  ["medium", "Medium"],
  ["low", "Low"],
]

interface Alert {
  alert_id: string
  account_id: string | null
  transaction_id: number | null
  risk_score: number
  category: string
  evidence: string
  timestamp: string
  investigation_status: string
}

export default function AlertCenter() {
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState("all")

  useEffect(() => {
    api
      .get<{ items: Alert[]; total: number }>("/api/alerts")
      .then((d) => {
        setAlerts(d.items || [])
        setLoading(false)
      })
      .catch((err: any) => {
        setError(err.message || "Failed to load alerts")
        setLoading(false)
      })
  }, [])

  const filtered = alerts.filter(
    (a) => filter === "all" || a.category === filter
  )

  const catVariant = (c: string): "default" | "critical" | "high" | "medium" | "low" | "secondary" => {
    const m: Record<string, "default" | "critical" | "high" | "medium" | "low" | "secondary"> = {
      critical: "critical",
      high: "high",
      medium: "medium",
      low: "low",
    }
    return m[c] || "secondary"
  }

  const openInvestigation = (accountId: string | null) => {
    if (!accountId) return
    // Navigate to investigation page with account pre-filled
    window.location.href = `/investigation?account=${encodeURIComponent(accountId)}`
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-950 tracking-tight">Alert Center</h1>
          <p className="text-slate-600 mt-1">
            Prioritized alert feed. Click an alert to open its investigation.
          </p>
          {error && <p className="text-xs text-red-700 mt-1">{error}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
            <Bell size={16} className="mr-2" /> Refresh
          </Button>
        </div>
      </div>

      {/* Category filter chips */}
      <div className="flex flex-wrap gap-2">
        {CHIPS.map(([val, label]) => (
          <Button
            key={val}
            variant={filter === val ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(val)}
          >
            {label}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <Thead>
                <Tr>
                  <Th className="w-20">Alert ID</Th>
                  <Th className="w-24">Account</Th>
                  <Th className="w-16">Score</Th>
                  <Th className="w-20">Category</Th>
                  <Th>Evidence</Th>
                  <Th className="w-24">Time</Th>
                  <Th className="w-24">Status</Th>
                  <Th className="w-20">Action</Th>
                </Tr>
              </Thead>
              <Tbody>
                {filtered.map((a) => (
                  <Tr
                    key={a.alert_id}
                    className="group cursor-pointer hover:bg-slate-100/30"
                    onClick={() => openInvestigation(a.account_id)}
                  >
                    <Td className="font-mono text-xs text-slate-600">{a.alert_id}</Td>
                    <Td className="font-mono text-xs">{a.account_id || "—"}</Td>
                    <Td className="font-mono text-xs font-bold text-red-700">
                      {a.risk_score.toFixed(1)}
                    </Td>
                    <Td>{<Badge variant={catVariant(a.category)}>{a.category}</Badge>}</Td>
                    <Td className="text-sm line-clamp-1">{a.evidence}</Td>
                    <Td className="font-mono text-xs text-slate-600">{a.timestamp?.slice(0, 16) || "—"}</Td>
                    <Td>
                      <Badge variant="secondary">{a.investigation_status}</Badge>
                    </Td>
                    <Td>
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); openInvestigation(a.account_id) }}>
                        Open <ChevronRight size={14} />
                      </Button>
                    </Td>
                  </Tr>
                ))}
                {filtered.length === 0 && (
                  <Tr>
                    <Td colSpan={8} className="text-center text-slate-500 py-8">
                      No alerts match this filter
                    </Td>
                  </Tr>
                )}
              </Tbody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="text-xs text-slate-500 mt-4">
        Alerts are generated from model risk scores and behavioral indicators. They are leads for investigation, not accusations.
      </div>
    </div>
  )
}
