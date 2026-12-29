"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ArrowRight, Bell, ClipboardList, CreditCard, Network, RefreshCw, TriangleAlert, Upload, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"

interface KPIMetrics {
  total_transactions: number
  suspicious_transactions: number
  accounts_requiring_review: number
  high_risk_alerts: number
}

const metrics = [
  { key: "total_transactions", label: "Transactions analyzed", icon: CreditCard },
  { key: "suspicious_transactions", label: "Flagged transactions", icon: TriangleAlert },
  { key: "accounts_requiring_review", label: "Accounts to review", icon: Users },
  { key: "high_risk_alerts", label: "High-risk alerts", icon: Bell },
] as const

const workflows = [
  { href: "/transactions", title: "Browse transactions", description: "Filter the current dataset by amount, account or risk category.", icon: CreditCard },
  { href: "/alerts", title: "Review alerts", description: "See flagged accounts and inspect the evidence behind their scores.", icon: Bell },
  { href: "/network", title: "Explore connections", description: "Follow transaction relationships between accounts.", icon: Network },
]

export default function CommandCenter() {
  const [snapshot, setSnapshot] = useState<KPIMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  async function refresh() {
    setLoading(true)
    setFailed(false)
    try {
      setSnapshot(await api.get<KPIMetrics>("/api/metrics"))
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void refresh() }, [])

  return (
    <div className="space-y-7">
      <header className="rounded-2xl border border-teal-100 bg-gradient-to-br from-white via-white to-teal-50 p-6 sm:p-9">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Command Center</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
          Upload a transaction CSV, then follow accounts through the transaction table and network.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/data-explorer#upload" className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
            <Upload size={17} aria-hidden="true" /> Upload CSV <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link href="/replay" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
            <ClipboardList size={17} aria-hidden="true" /> Open Payment Replay
          </Link>
        </div>
      </header>
      <section aria-labelledby="activity-heading" aria-busy={loading}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="activity-heading" className="text-lg font-semibold">Dataset activity</h2>
          <Button variant="outline" size="sm" disabled={loading} onClick={refresh}>
            <RefreshCw size={14} className="mr-2" aria-hidden="true" /> {loading ? "Loading…" : "Refresh"}
          </Button>
        </div>
        {failed && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">Could not load dataset metrics. Try refreshing in a moment.</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(({ key, label, icon: Icon }) => (
            <div key={key} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <Icon size={20} className="mb-3 text-teal-700" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-600">{label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{snapshot?.[key].toLocaleString() ?? "—"}</p>
            </div>
          ))}
        </div>
      </section>
      <section aria-labelledby="workflows-heading">
        <h2 id="workflows-heading" className="mb-3 text-lg font-semibold">Investigate activity</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {workflows.map(({ href, title, description, icon: Icon }) => (
            <Link key={href} href={href} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-teal-300">
              <div className="flex items-center justify-between text-teal-700">
                <Icon size={20} aria-hidden="true" /><ArrowRight size={16} aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
