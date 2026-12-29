"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import cytoscape from "cytoscape"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"

interface CyNode {
  id: string
  label: string
  risk_score: number
  incoming_volume: number
  outgoing_volume: number
  tx_count: number
  degree: number
  activity_level: string
  is_fraud_involved?: boolean
}

interface CyEdge {
  source: string
  target: string
  amount: number
  count: number
  type: string
  first_step: number
  last_step: number
}

interface Props {
  account: string
  hops?: number
}

export function CytoscapeGraph({ account, hops = 2 }: Props) {
  const cyRef = useRef<HTMLDivElement>(null)
  const cyInstance = useRef<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const loadGraph = useCallback(async () => {
    if (!cyRef.current || !account) return
    setLoading(true)
    setError(null)
    try {
      const data = await api.get<any>(
        `/api/graph/subgraph?account=${encodeURIComponent(account)}&hops=${hops}`
      )

      if (cyInstance.current) {
        cyInstance.current.destroy()
      }

      const cy = cytoscape({
        container: cyRef.current,
        elements: {
          nodes: (data.nodes || []).map((n: any) => ({
            data: {
              id: n.id,
              label: n.label,
              risk_score: n.risk_score,
              incoming_volume: n.incoming_volume,
              outgoing_volume: n.outgoing_volume,
              tx_count: n.tx_count,
              degree: n.degree,
              activity_level: n.activity_level,
            },
          })),
          edges: (data.edges || []).map((e: any) => ({
            data: {
              id: `e${e.source}-${e.target}`,
              source: e.source,
              target: e.target,
              amount: e.amount,
              count: e.count,
              type: e.type,
            },
          })),
        },
        style: [
          {
            selector: "node",
            style: {
              "label": "data(label)",
              "text-valign": "center",
              "text-halign": "center",
              "color": "#fff",
              "font-size": 10,
              "font-weight": 600,
              "width": (ele: any) => 20 + Math.min(40, ele.data("risk_score") / 2),
              "height": (ele: any) => 20 + Math.min(40, ele.data("risk_score") / 2),
              "background-color": (ele: any) => {
                const s = ele.data("risk_score")
                if (s >= 75) return "#ef4444"
                if (s >= 50) return "#f59e0b"
                if (s >= 25) return "#f59e0b"
                return "#22d3ee"
              },
              "border-width": 2,
              "border-color": "#fff",
            },
          },
          {
            selector: "edge",
            style: {
              "width": (ele: any) => 1 + Math.min(5, ele.data("amount") / 20000),
              "line-color": "#475569",
              "target-arrow-color": "#475569",
              "target-arrow-shape": "triangle",
              "curve-style": "bezier",
              "opacity": 0.6,
            },
          },
          {
            selector: "node:selected",
            style: {
              "border-width": 3,
              "border-color": "#fbbf24",
              "background-color": "#fbbf24",
              "color": "#020617",
            },
          },
          {
            selector: "edge:selected",
            style: {
              "width": 3,
              "line-color": "#fbbf24",
              "target-arrow-color": "#fbbf24",
              "opacity": 1,
            },
          },
        ],
        layout: {
          name: "cose",
          animate: true,
          animationDuration: 500,
        },
        zoomingEnabled: true,
        userZoomingEnabled: true,
        panningEnabled: true,
        userPanningEnabled: true,
        boxSelectionEnabled: true,
        selectionType: "single",
      })

      cyInstance.current = cy

      cy.on("select", "node", (evt: any) => {
        setSelected(evt.target.data("id"))
      })
      cy.on("unselect", "node", () => {
        setSelected(null)
      })

      setLoading(false)
    } catch (err: any) {
      setError(err.message || "Failed to load graph")
      setLoading(false)
    }
  }, [account, hops])

  useEffect(() => {
    loadGraph()
  }, [loadGraph])

  const highlightNode = useCallback((id: string) => {
    if (!cyInstance.current) return
    cyInstance.current.elements().unselect()
    const node = cyInstance.current.getElementById(id)
    if (node.length) {
      node.select()
      cyInstance.current.force()
    }
  }, [])

  const resetGraph = useCallback(() => {
    if (!cyInstance.current) return
    cyInstance.current.elements().unselect()
    setSelected(null)
    cyInstance.current.layout({ name: "cose", animate: true }).run()
  }, [])

  return (
    <div className="relative w-full h-[700px] rounded-xl border border-slate-700 bg-navy-950 overflow-hidden flex flex-col">
      {loading ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-navy-950/90 z-10">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-500 mb-3" />
          <p className="text-slate-400 text-sm">Building network graph…</p>
        </div>
      ) : null}
      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-900/20 z-10 p-6 text-center text-red-400">
          <p className="font-medium">{error}</p>
          <Button variant="outline" size="sm" onClick={loadGraph} className="mt-3">
            Retry
          </Button>
        </div>
      ) : null}
      <div ref={cyRef} className="flex-1" />
      {!loading && !error && account ? (
        <div className="absolute bottom-4 right-4 z-20 flex gap-2">
          <Button variant="outline" size="sm" onClick={resetGraph}>
            Reset layout
          </Button>
          <Button size="sm" onClick={() => {}}>
            Fit to view
          </Button>
        </div>
      ) : null}
    </div>
  )
}
