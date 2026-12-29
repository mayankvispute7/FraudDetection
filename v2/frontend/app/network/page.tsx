"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { FormEvent, Suspense, useState } from "react"
import { Network, Search, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { CytoscapeGraph } from "@/components/graph/cytoscape-graph"

export default function NetworkPage() {
  return (
    <Suspense fallback={<p role="status">Loading Network Intelligence…</p>}>
      <NetworkRoute />
    </Suspense>
  )
}

function NetworkRoute() {
  const account = useSearchParams().get("account")?.trim() ?? ""
  return <NetworkIntelligence key={account} initialAccount={account} />
}

function NetworkIntelligence({ initialAccount }: { initialAccount: string }) {
  const [account, setAccount] = useState(initialAccount)
  const [input, setInput] = useState(initialAccount)
  const [hops, setHops] = useState(1)

  function investigate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAccount(input.trim())
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950">Network Intelligence</h1>
          <p className="mt-1 text-slate-600">
            Each node is an account. Arrows show the direction of transfers.
          </p>
        </div>
        <Link href="/data-explorer#upload" className="inline-flex items-center gap-2 rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-100">
          <Upload size={15} aria-hidden="true" /> Upload CSV
        </Link>
      </header>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-end gap-4">
            <form onSubmit={investigate} className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-48 gap-1.5 text-sm font-medium">
                Account ID
                <Input placeholder="Origin or Destination ID" value={input} onChange={event => setInput(event.target.value)} />
              </label>
              <Button type="submit" disabled={!input.trim()}>
                <Search size={15} className="mr-2" aria-hidden="true" /> Show network
              </Button>
            </form>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Network depth</span>
              <div role="group" aria-label="Network depth" className="flex gap-1">
                {[1, 2].map(depth => (
                  <Button key={depth} type="button" variant={hops === depth ? "secondary" : "outline"}
                    aria-pressed={hops === depth} onClick={() => setHops(depth)}>
                    {depth} {depth === 1 ? "hop" : "hops"}
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <p className="text-sm text-slate-600">Use a <code>nameOrig</code> or <code>nameDest</code> value from your CSV, or select one in <Link href="/transactions" className="font-medium text-teal-800 underline">Transactions</Link>.</p>
          {account && <p className="text-sm text-slate-600">Focused account <strong className="font-mono text-slate-900">{account}</strong></p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Network size={20} aria-hidden="true" /> Money-flow network</CardTitle>
        </CardHeader>
        <CardContent>
          {account
            ? <CytoscapeGraph key={`${account}:${hops}`} account={account} hops={hops} />
            : <p className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-600">Choose an account from Transactions to see its connections.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
