"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { FormEvent, Suspense, useState } from "react"
import { ArrowLeft, Network, Search } from "lucide-react"
import { DemoSteps } from "@/components/demo/demo-steps"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { CytoscapeGraph } from "@/components/graph/cytoscape-graph"
import { DEMO_ACCOUNT, DEMO_TRANSACTIONS_PATH, demoAccounts, networkPath } from "@/lib/demo"

export default function NetworkPage() {
  return (
    <Suspense fallback={<p role="status">Loading Network Intelligence…</p>}>
      <NetworkRoute />
    </Suspense>
  )
}

function NetworkRoute() {
  const params = useSearchParams()
  const demo = params.get("demo") === "1"
  const account = params.get("account")?.trim() || (demo ? DEMO_ACCOUNT : "")
  return <NetworkIntelligence key={`${demo}:${account}`} initialAccount={account} demo={demo} />
}

function NetworkIntelligence({ initialAccount, demo }: { initialAccount: string; demo: boolean }) {
  const [account, setAccount] = useState(initialAccount)
  const [input, setInput] = useState(initialAccount)
  const [hops, setHops] = useState(demo ? 1 : 2)

  function investigate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAccount(input.trim())
  }

  return (
    <div className="space-y-6">
      {demo && <DemoSteps current="Network Intelligence" />}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950">{demo ? "Demo Network Intelligence" : "Network Intelligence"}</h1>
          <p className="mt-1 text-slate-600">
            Each node is an account. Arrows show the direction of transfers.
          </p>
        </div>
        <Link href={demo ? DEMO_TRANSACTIONS_PATH : networkPath(DEMO_ACCOUNT, true)}
          className="inline-flex items-center gap-2 rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-100">
          {demo && <ArrowLeft size={15} aria-hidden="true" />}
          {demo ? "Back to demo transactions" : "Try the demo network"}
        </Link>
      </header>

      {demo && (
        <p className="rounded-xl border border-teal-100 bg-teal-50 p-4 text-sm leading-relaxed text-teal-950">
          Start at <strong>{DEMO_ACCOUNT}</strong>. One hop shows the two incoming payers and the outgoing transfer to
          <strong> WALLET-02</strong>. Switch to two hops to see where that wallet cashes out.
        </p>
      )}

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-end gap-4">
            <form onSubmit={investigate} className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-48 gap-1.5 text-sm font-medium">
                {demo ? "Demo account" : "Account ID"}
                {demo ? (
                  <select value={input} onChange={event => setInput(event.target.value)}
                    className="h-10 rounded-md border border-slate-300 bg-white px-3 font-mono text-sm focus-visible:outline-teal-700">
                    {demoAccounts.map(id => <option key={id}>{id}</option>)}
                  </select>
                ) : (
                  <Input placeholder="Enter an account ID" value={input} onChange={event => setInput(event.target.value)} />
                )}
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
          {account && <p className="text-sm text-slate-600">Focused account <strong className="font-mono text-slate-900">{account}</strong></p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Network size={20} aria-hidden="true" /> Money-flow network</CardTitle>
        </CardHeader>
        <CardContent>
          {account
            ? <CytoscapeGraph key={`${account}:${hops}`} account={account} hops={hops} demo={demo} />
            : <p className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-600">Enter an account ID or try the demo network.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
