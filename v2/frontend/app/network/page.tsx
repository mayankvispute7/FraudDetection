"use client"

import Link from "next/link"
import { useState } from "react"
import { motion } from "framer-motion"
import {
  Search,
  User,
  Filter,
  ZoomIn,
  ZoomOut,
  Layout,
  ChevronRight,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { CytoscapeGraph } from "@/components/graph/cytoscape-graph"
import { cn } from "@/lib/utils"

export default function NetworkIntelligence() {
  const [account, setAccount] = useState("")
  const [hops, setHops] = useState(2)

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-950 tracking-tight">Network Intelligence</h1>
          <p className="text-slate-600 mt-1">
            Interactive money-flow graph. Accounts are nodes; transactions are directed edges.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">
            <Layout size={16} className="mr-2" /> Export graph
          </Button>
        </div>
      </div>

      {/* Controls */}
      <Card>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <Input
                placeholder="Enter account ID (e.g. C000001)…"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-600">Hops:</span>
              <Button variant="outline" size="sm" onClick={() => setHops(1)}>
                1-hop
              </Button>
              <Button
                variant={hops === 2 ? "default" : "outline"}
                size="sm"
                onClick={() => setHops(2)}
              >
                2-hop
              </Button>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => {}}
                disabled={!account}
                className="w-full"
              >
                Investigate account
              </Button>
              <Button variant="outline" size="sm" onClick={() => setAccount("")}>
                Clear
              </Button>
            </div>
          </div>
          {account && (
            <div className="mt-4 flex items-center gap-3 text-xs text-slate-600">
              <span className="flex items-center gap-1">
                <User size={14} /> Focus: <span className="text-slate-950 font-mono">{account}</span>
              </span>
              <span>·</span>
              <span>{hops}-hop subgraph</span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <ZoomIn size={14} /> Zoom &amp; pan enabled
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Graph */}
      <div className="relative">
        <Card className="h-[700px] overflow-hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Layout className="w-5 h-5" />
              Money-Flow Network
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <CytoscapeGraph account={account} hops={hops} />
          </CardContent>
        </Card>
        {account && (
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 shadow-xl">
            <div className="w-3 h-3 rounded-full bg-cyan-500" />
            <span className="text-xs text-slate-700">Node colors: cyan = low, orange = medium/high, red = critical</span>
          </div>
        )}
      </div>
    </div>
  )
}
