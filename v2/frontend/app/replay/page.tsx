"use client"

import { FormEvent, useEffect, useRef, useState } from "react"
import { CircleAlert, ClipboardCheck, CreditCard, Play, RefreshCw, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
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
  return "Could not reach the replay API. Render may be waking up. Try refreshing the results in a moment."
}

export default function PaymentReplayPage() {
  const [payments, setPayments] = useState<Payment[] | null>(null)
  const [seed, setSeed] = useState("42")
  const [token, setToken] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [error, setError] = useState("")
  const [reviewError, setReviewError] = useState("")
  const [message, setMessage] = useState("")
  const caseHeading = useRef<HTMLHeadingElement>(null)
  const selected = payments?.find(payment => payment.event_id === selectedId)

  async function refreshPayments(signal?: AbortSignal) {
    setLoadError("")
    setLoading(true)
    try {
      const result = await api.get<Payment[]>("/api/replay/payments")
      if (!signal?.aborted) setPayments(result)
    } catch (error) {
      if (!signal?.aborted) setLoadError(errorMessage(error))
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void refreshPayments(controller.signal)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (selectedId) caseHeading.current?.focus()
  }, [selectedId])

  async function runReplay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const result = await api.post<{ created: number; duplicates: number }>(
        "/api/replay/runs", { seed: Number(seed) }, { "X-Operator-Token": token.trim() },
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
    setReviewError("")
    try {
      const review = await api.put<ReviewCase>(
        `/api/replay/cases/${encodeURIComponent(selected.event_id)}/review`,
        { decision, notes },
        { "X-Operator-Token": token.trim() },
      )
      setPayments(current => current?.map(payment =>
        payment.event_id === selected.event_id ? { ...payment, review_case: review } : payment
      ) ?? null)
    } catch (error) {
      setReviewError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const caseCount = payments?.filter(payment => payment.review_case).length
  const reviewedCount = payments?.filter(payment => payment.review_case?.decision).length
  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-2xl border border-teal-100 bg-gradient-to-br from-white via-white to-teal-50 px-6 py-8 sm:px-9">
        <div className="relative max-w-2xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-teal-100 bg-white px-3 py-1 text-xs font-medium text-teal-800">
            <ShieldCheck size={14} aria-hidden="true" /> Replay simulator
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Payment Replay</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
            Simulate eight payments, see which risk rules fire, and record an analyst decision.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: "Recent payments", value: payments?.length, icon: CreditCard },
          { label: "Cases raised", value: caseCount, icon: CircleAlert },
          { label: "Cases reviewed", value: reviewedCount, icon: ClipboardCheck },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700">
              <Icon size={19} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-slate-600">{label}</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums text-slate-950">{value ?? "—"}</p>
            </div>
          </div>
        ))}
      </div>

      <section aria-labelledby="run-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 id="run-heading" className="text-lg font-semibold text-slate-950">Run a simulation</h2>
        <p className="mt-1 text-sm text-slate-600">Start with seed 42. Using the same seed again checks for duplicate payments.</p>
        <form onSubmit={runReplay} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="grid w-full gap-1.5 text-sm font-medium sm:w-28">
            Replay seed
            <Input type="number" min={0} max={999999} step={1} required value={seed} onChange={event => setSeed(event.target.value)} />
          </label>
          <label className="grid w-full gap-1.5 text-sm font-medium sm:max-w-64">
            Operator token
            <Input type="password" placeholder="Enter your operator token" autoComplete="off" required
              value={token} onChange={event => setToken(event.target.value)} />
          </label>
          <Button type="submit" disabled={busy}>
            <Play size={15} className="mr-2" aria-hidden="true" />
            {busy ? "Working…" : "Replay payments"}
          </Button>
        </form>
        <details className="mt-4 text-sm text-slate-600">
          <summary className="w-fit cursor-pointer font-medium text-teal-800">Where do I get the token?</summary>
          <p className="mt-2 max-w-2xl leading-relaxed">
            Use the value of <code>OPERATOR_TOKEN</code> from the Render service’s Environment settings.
            You can view existing results without it. Reloading this page clears the token field.
          </p>
        </details>
        {message && <p role="status" className="mt-4 rounded-lg bg-teal-50 px-3 py-2 text-sm font-medium text-teal-900">{message}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
      </section>

      {selected && (
        <section aria-labelledby="case-heading" className="space-y-3 rounded-xl border border-teal-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 ref={caseHeading} tabIndex={-1} id="case-heading" className="text-lg font-semibold text-slate-950">Review case</h2>
              <p className="mt-1 break-all font-mono text-xs text-slate-600">{selected.event_id}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setSelectedId(null)}>Close</Button>
          </div>
          <p className="text-sm text-slate-700">{selected.sender} → {selected.recipient}</p>
          <p className="text-sm text-slate-600">Risk {selected.risk_score}/100 · {selected.rules_version}</p>
          <ul className="list-disc pl-5 text-sm">{selected.rule_hits.map(hit => <li key={hit}>{hit}</li>)}</ul>
          {reviewError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{reviewError}</p>}
          {selected.review_case?.decision ? (
            <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
              <p className="font-medium capitalize">{selected.review_case.decision}</p>
              <p className="whitespace-pre-wrap break-words text-slate-700">{selected.review_case.notes}</p>
              {selected.review_case.reviewed_at && <time className="text-slate-600">{new Date(selected.review_case.reviewed_at).toLocaleString()}</time>}
            </div>
          ) : (
            <>
              <label className="grid gap-1.5 text-sm font-medium">
                Review notes
                <textarea rows={3} maxLength={500} value={notes} onChange={event => setNotes(event.target.value)}
                  placeholder="Record the reason for your decision"
                  className="rounded-lg border border-slate-300 bg-white p-2.5 focus-visible:outline-teal-700" />
              </label>
              {!token.trim() && <p className="text-sm text-slate-600">Enter the operator token above to save a decision.</p>}
              <div className="flex gap-2">
                <Button variant="outline" disabled={busy || !token.trim() || !notes.trim()} onClick={() => recordReview("dismissed")}>Dismiss case</Button>
                <Button disabled={busy || !token.trim() || !notes.trim()} onClick={() => recordReview("escalated")}>Escalate case</Button>
              </div>
            </>
          )}
        </section>
      )}

      <section aria-labelledby="results-heading" aria-busy={loading} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h2 id="results-heading" className="text-lg font-semibold text-slate-950">Replay results</h2>
            <p className="text-sm text-slate-600">Latest 50 payments. Select a case to view its evidence.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => refreshPayments()} disabled={loading || busy}>
            <RefreshCw size={14} className="mr-2" aria-hidden="true" /> Refresh results
          </Button>
        </div>
        {loadError && <p role="alert" className="mx-5 mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{loadError}</p>}
        {loading && payments === null && <p role="status" className="px-5 pb-5 text-sm text-slate-600">Loading replay payments…</p>}
        {!loading && payments?.length === 0 && <p className="border-t border-slate-100 px-5 py-8 text-center text-sm text-slate-600">No payments yet. Run a simulation above to get started.</p>}
        {!!payments?.length && (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="border-y border-slate-100 bg-slate-50 text-slate-600">
                <tr>{["Event", "Channel", "Amount", "Risk score", "Case"].map(label => <th key={label} scope="col" className="px-5 py-3 font-medium">{label}</th>)}</tr>
              </thead>
              <tbody>
                {payments.map(payment => (
                  <tr key={payment.event_id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono text-xs">{payment.event_id}</td>
                    <td className="px-5 py-3 capitalize">{payment.channel.replace("_", " ")}</td>
                    <td className="px-5 py-3 tabular-nums">{currency.format(payment.amount_minor / 100)}</td>
                    <td className="px-5 py-3"><Badge variant={payment.review_case ? "high" : "secondary"}>{payment.risk_score}/100</Badge></td>
                    <td className="px-5 py-3">
                      {payment.review_case ? (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => {
                          setSelectedId(payment.event_id)
                          setNotes("")
                          setReviewError("")
                        }}>
                          {payment.review_case.decision ? "View decision" : "Review case"}
                        </Button>
                      ) : <span className="text-slate-600">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
