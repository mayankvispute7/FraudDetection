"use client"

import Link from "next/link"
import { useState, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  LayoutDashboard,
  CreditCard,
  Share2,
  Users,
  ClipboardList,
  AlertTriangle,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  Search,
} from "lucide-react"

const navigation = [
  { name: "Command Center", href: "/", icon: LayoutDashboard },
  { name: "Transaction Intelligence", href: "/transactions", icon: CreditCard },
  { name: "Payment Replay", href: "/replay", icon: ClipboardList },
  { name: "Network Intelligence", href: "/network", icon: Share2 },
  { name: "Investigation Workspace", href: "/investigation", icon: Users },
  { name: "Alert Center", href: "/alerts", icon: AlertTriangle },
  { name: "Model Performance", href: "/model-performance", icon: BarChart3 },
  { name: "Data Explorer", href: "/data-explorer", icon: BarChart3 },
  { name: "Settings", href: "/settings", icon: Settings },
]

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 768) setMobileOpen(false)
    }
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  const isMobile = typeof window !== "undefined" && window.innerWidth <= 768

  return (
    <>
      <nav
        className={cn(
          "fixed inset-0 z-50 flex flex-col",
          collapsed ? "w-16" : "w-64"
        )}
        style={{ transition: "width 0.3s ease" }}
      >
        {/* Header */}
        <div className="flex items-center gap-3 h-16 border-b border-slate-700 bg-navy-950 px-4">
          {!collapsed && (
            <>
              <div className="h-8 w-8 rounded bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold text-xs">
                SX
              </div>
              <h1 className="font-bold text-navy-900 tracking-tighter text-white">
                SENTINEL<span className="text-cyan-400">X</span>
              </h1>
            </>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="ml-auto p-2 rounded hover:bg-white/5 text-slate-400"
            aria-label="Toggle navigation"
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {navigation.map((item) => {
            const Icon = item.icon
            return (
              <motion.div
                key={item.name}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2 }}
                className={cn(
                  collapsed && !item.href.startsWith("/") ? "hidden" : ""
                )}
              >
                <Link
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    "bg-white/5 border-r-2 border-transparent"
                  )}
                >
                  <Icon size={18} className="text-slate-400" />
                  {!collapsed && <span>{item.name}</span>}
                </Link>
              </motion.div>
            )
          })}
        </div>

        {/* Bottom demo indicator */}
        <div className="p-3 border-t border-slate-700 bg-slate-900/50">
          <div className="flex items-center gap-2 px-2 py-1.5 rounded bg-red-900/10 border border-red-900/20">
            <div className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            <span className={cn("text-xs", collapsed ? "hidden" : "block")}>
              DEMO / SIMULATED
            </span>
          </div>
        </div>
      </nav>

      {isMobile && mobileOpen && (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
        </AnimatePresence>
      )}
    </>
  )
}

function cn(...classes: (string | boolean | undefined | null)[]) {
  return classes.filter(Boolean).join(" ")
}
