"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Activity, BarChart3, ClipboardList, CreditCard, Database, FlaskConical, LayoutDashboard, Settings, Share2, TriangleAlert, Users } from "lucide-react"
import { cn } from "@/lib/utils"

const navigation = [
  { label: "Command Center", href: "/", icon: LayoutDashboard },
  { label: "Guided Demo", href: "/demo", icon: FlaskConical },
  { label: "Transactions", href: "/transactions", icon: CreditCard },
  { label: "Payment Replay", href: "/replay", icon: ClipboardList },
  { label: "Network", href: "/network", icon: Share2 },
  { label: "Investigations", href: "/investigation", icon: Users },
  { label: "Alerts", href: "/alerts", icon: TriangleAlert },
  { label: "Model Performance", href: "/model-performance", icon: BarChart3 },
  { label: "Data Explorer", href: "/data-explorer", icon: Database },
  { label: "Settings", href: "/settings", icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between gap-4 px-4 py-4 lg:px-5 lg:py-6">
        <Link href="/" className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-slate-950">
          <span className="grid size-9 place-items-center rounded-lg bg-teal-700 text-white">
            <Activity size={18} aria-hidden="true" />
          </span>
          SentinelX
        </Link>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 lg:hidden">Synthetic data</span>
      </div>
      <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-y-auto">
        {navigation.map(({ label, href, icon: Icon }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700",
                active ? "bg-teal-50 text-teal-900" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              <Icon className={active ? "text-teal-700" : "text-slate-500"} size={17} aria-hidden="true" />
              {label}
            </Link>
          )
        })}
      </nav>
      <div className="mx-5 mb-5 hidden items-center gap-2 border-t border-slate-200 pt-4 text-xs text-slate-600 lg:flex">
        <span className="size-2 rounded-full bg-teal-600" /> Synthetic data workspace
      </div>
    </aside>
  )
}
