"use client"

import { FormEvent, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"

interface ReviewCase {
  decision: "dismissed" | "escalated" | null
  notes: string | null
  reviewed_at: string | null
}

interface Payment {
  event_id: string
  occurred_at: string
  sender: string
  recipient: string
  channel: string
  amount_minor: number
  risk_score: number
  rules_version: string
  rule_hits: string[]
  review_case: ReviewCase | null
}

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "details" in error && typeof error.details === "string") {
    return error.details
  }
  return "The request failed. Check the connection and try again."
}

export default function PaymentReplayPage() {
  const [payments, setPayments] = useState<Payment[] | null>(null)
  const [seed, setSeed] = useState("42")
  const [token, setToken] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const selected = payments?.find(payment => payment.event_id === selectedId)

  async function refreshPayments() {
    setPayments(await api.get<Payment[]>("/api/replay/payments"))
  }

  useEffect(() => {
    void refreshPayments().catch(error => setError(errorMessage(error)))
  }, [])

  async function runReplay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const result = await api.post<{ created: number; duplicates: number }>(
        "/api/replay/runs", { seed: Number(seed) }, { "X-Operator-Token": token },
      )
      setMessage(`${result.created} saved, ${result.duplicates} already recorded.`)
      await refreshPayments()
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function recordReview(decision: "dismissed" | "escalated") {
    if (!selected) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const review = await api.put<ReviewCase>(
        `/api/replay/cases/${encodeURIComponent(selected.event_id)}/review`,
        { decision, notes },
        { "X-Operator-Token": token },
      )
      setPayments(current => current?.map(payment =>
        payment.event_id === selected.event_id ? { ...payment, review_case: review } : payment
      ) ?? null)
      setMessage("Review recorded.")
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-white">Payment Replay</h1>
        <p className="mt-1 text-slate-400">Replay eight synthetic payments and review the cases raised by risk rules.</p>
      </header>

      <form onSubmit={runReplay} className="flex flex-wrap items-end gap-4 rounded-lg border border-slate-700 p-4">
        <label className="grid gap-1 text-sm">
          Replay seed
          <Input type="number" min={0} max={999999} step={1} required value={seed} onChange={event => setSeed(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Operator token
          <Input type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} />
        </label>
        <Button type="submit" variant="secondary" disabled={busy || !token}>Replay payments</Button>
      </form>
      {message && <p role="status" className="text-cyan-300">{message}</p>}
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      {payments === null && !error && <p className="text-slate-400">Loading replay payments…</p>}
      {payments?.length === 0 && <p className="text-slate-400">No replay payments yet.</p>}

      {selected && (
        <section className="space-y-3 rounded-lg border border-slate-700 p-4">
          <h2 className="text-lg font-semibold">Case for {selected.event_id}</h2>
          <p className="text-sm text-slate-300">{selected.sender} → {selected.recipient}</p>
          <p className="text-sm text-slate-400">Risk {selected.risk_score}/100 · {selected.rules_version}</p>
          <ul className="list-disc pl-5 text-sm">{selected.rule_hits.map(hit => <li key={hit}>{hit}</li>)}</ul>
          {selected.review_case?.decision ? (
            <div className="space-y-1 text-sm">
              <p className="capitalize">{selected.review_case.decision}</p>
              <p className="whitespace-pre-wrap break-words text-slate-400">{selected.review_case.notes}</p>
              {selected.review_case.reviewed_at && <time className="text-slate-400">{new Date(selected.review_case.reviewed_at).toLocaleString()}</time>}
            </div>
          ) : (
            <>
              <label className="grid gap-1 text-sm">
                Review notes
                <textarea rows={3} maxLength={500} value={notes} onChange={event => setNotes(event.target.value)}
                  className="rounded-md border border-slate-700 bg-slate-950 p-2" />
              </label>
              <div className="flex gap-2">
                <Button variant="outline" disabled={busy || !token || !notes.trim()} onClick={() => recordReview("dismissed")}>Dismiss</Button>
                <Button variant="secondary" disabled={busy || !token || !notes.trim()} onClick={() => recordReview("escalated")}>Escalate</Button>
              </div>
            </>
          )}
        </section>
      )}

      {!!payments?.length && (
        <div className="overflow-x-auto rounded-lg border border-slate-700">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900 text-slate-400">
              <tr>{["Event", "Channel", "Amount", "Risk score", "Case"].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr>
            </thead>
            <tbody>
              {payments.map(payment => (
                <tr key={payment.event_id} className="border-t border-slate-800">
                  <td className="p-3 font-mono">{payment.event_id}</td>
                  <td className="p-3 capitalize">{payment.channel.replace("_", " ")}</td>
                  <td className="p-3">{currency.format(payment.amount_minor / 100)}</td>
                  <td className="p-3">{payment.risk_score}/100</td>
                  <td className="p-3">
                    {payment.review_case ? (
                      <Button size="sm" variant="outline" className="capitalize" disabled={busy} onClick={() => {
                        setSelectedId(payment.event_id)
                        setNotes("")
                      }}>
                        {payment.review_case.decision ?? "Review"}
                      </Button>
                    ) : <span className="text-slate-400">None</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
