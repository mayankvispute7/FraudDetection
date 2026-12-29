"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import cytoscape, { type Core, type EdgeSingular, type ElementDefinition } from "cytoscape"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"
import { accountPath } from "@/lib/accounts"

interface GraphNode {
  id: string
  label: string
  risk_score?: number
  incoming_volume: number
  outgoing_volume: number
  tx_count: number
}

interface GraphEdge {
  source: string
  target: string
  amount: number
  count: number
}

interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

export function CytoscapeGraph({ account, hops }: { account: string; hops: number }) {
  const container = useRef<HTMLDivElement>(null)
  const graph = useRef<Core | null>(null)
  const [data, setData] = useState<GraphData | null>(null)
  const [error, setError] = useState(false)
  const [selected, setSelected] = useState(account)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let ignore = false
    setData(null)
    setError(false)
    api.get<GraphData>("/api/graph/subgraph", { account, hops }).then(result => {
      if (!ignore) setData(result)
    }).catch(() => {
      if (!ignore) setError(true)
    })
    return () => { ignore = true }
  }, [account, hops, attempt])

  useEffect(() => {
    if (!data?.nodes.length || !container.current) return
    const elements: ElementDefinition[] = [
      ...data.nodes.map(node => ({ data: { ...node, focus: node.id === account ? 1 : 0 } })),
      ...data.edges.map((edge, index) => ({ data: { ...edge, id: `edge-${index}` } })),
    ]
    const instance = cytoscape({
      container: container.current,
      elements,
      layout: { name: "cose", animate: false, padding: 44, nodeRepulsion: 9_000 },
      minZoom: 0.25,
      maxZoom: 3,
      selectionType: "single",
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "background-color": node => {
              const score = node.data("risk_score")
              if (typeof score !== "number") return "#64748b"
              if (score >= 75) return "#be123c"
              if (score >= 50) return "#c2410c"
              if (score >= 25) return "#b45309"
              return "#0f766e"
            },
            width: 25, height: 25, color: "#0f172a",
            "font-size": 11, "font-weight": 600,
            "text-valign": "bottom", "text-margin-y": 5,
            "text-outline-color": "#f8fafc", "text-outline-width": 2,
          },
        },
        { selector: "node[focus = 1]", style: { width: 35, height: 35, "border-width": 3, "border-color": "#0f172a" } },
        { selector: "node:selected", style: { "border-width": 3, "border-color": "#2563eb" } },
        {
          selector: "edge",
          style: {
            width: (edge: EdgeSingular) => 1.4 + Math.min(4, edge.data("amount") / 9_000),
            "line-color": "#94a3b8", "target-arrow-color": "#64748b", "target-arrow-shape": "triangle",
            "curve-style": "bezier", "arrow-scale": 1.1,
          },
        },
      ],
    })
    instance.on("select", "node", event => setSelected(event.target.id()))
    instance.getElementById(account).select()
    graph.current = instance
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(container.current)
    return () => {
      observer.disconnect()
      instance.destroy()
      graph.current = null
    }
  }, [account, data])

  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-rose-50 p-4 text-sm text-rose-800">
        Could not load the network.
        <Button variant="outline" size="sm" onClick={() => { setError(false); setAttempt(n => n + 1) }}>Retry</Button>
      </div>
    )
  }
  if (!data) return <p role="status" className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-600">Building network…</p>
  if (!data.nodes.length) return <p className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-600">No connections found for this account.</p>

  const inspected = data.nodes.find(node => node.id === selected)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
        <span>{data.nodes.length} accounts · {data.edges.length} connections</span>
        <Button variant="outline" size="sm" onClick={() => graph.current?.fit(undefined, 42)}>Fit to view</Button>
      </div>
      <div ref={container} aria-label="Directed payment network" role="img"
        className="h-[340px] w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 sm:h-[440px]" />
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3 rounded-lg border border-slate-200 p-4 text-sm">
        <label className="grid gap-1 font-medium">
          Inspect an account
          <select value={selected} onChange={event => {
            const id = event.target.value
            setSelected(id)
            graph.current?.nodes().unselect()
            graph.current?.getElementById(id).select()
          }} className="rounded-md border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm">
            {data.nodes.map(node => <option key={node.id} value={node.id}>{node.label}</option>)}
          </select>
        </label>
        <Link href={accountPath("/investigation", selected)} className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 font-medium text-teal-900 hover:bg-teal-100">
          Investigate selected account
        </Link>
        {inspected && (
          <dl className="flex flex-wrap gap-x-6 gap-y-3 pb-1">
            <div><dt className="text-slate-600">Incoming</dt><dd className="font-semibold tabular-nums">{money.format(inspected.incoming_volume)}</dd></div>
            <div><dt className="text-slate-600">Outgoing</dt><dd className="font-semibold tabular-nums">{money.format(inspected.outgoing_volume)}</dd></div>
            <div><dt className="text-slate-600">Transactions</dt><dd className="font-semibold tabular-nums">{inspected.tx_count}</dd></div>
          </dl>
        )}
      </div>
    </div>
  )
}
