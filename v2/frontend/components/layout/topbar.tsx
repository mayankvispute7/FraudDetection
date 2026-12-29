"use client"

import { useState } from "react"
import {
  Bell,
  User,
  Menu,
  Search,
  ChevronDown,
  Layout,
} from "lucide-react"
import Link from "next/link"

export function Topbar() {
  const [userMenu, setUserMenu] = useState(false)

  return (
    <div className="sticky top-0 z-40 flex h-16 items-center gap-4 border-b border-slate-700 bg-navy-950/80 backdrop-blur px-6">
      <button className="-ml-2 flex items-center text-slate-400 hover:text-white" aria-label="Open main menu">
        <Menu size={20} />
      </button>

      <div className="flex-1 max-w-xl">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            placeholder="Search transactions, accounts, alerts…"
            className="w-full h-10 pl-10 pr-4 rounded-md border border-slate-600 bg-navy-900 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button className="relative p-2 rounded hover:bg-white/5 text-slate-400 group">
          <Bell size={18} className="text-slate-400" />
          <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-500" />
        </button>
        <div className="flex items-center gap-2 rounded-md border border-slate-700 bg-navy-900 px-3 py-1.5 text-sm text-slate-300 group relative">
          <User size={16} className="text-slate-500" />
          <span className="hidden sm:block">Investigator</span>
          <ChevronDown size={14} className="text-slate-500" />
        </div>
      </div>
    </div>
  )
}
