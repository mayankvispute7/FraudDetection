"use client"

import Link from "next/link"
import { FormEvent, useEffect, useState } from "react"
import { Download, Upload } from "lucide-react"
import { api } from "@/lib/api"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table"

const csvHeader = "step,type,amount,nameOrig,nameDest,oldbalanceOrg,newbalanceOrig,oldbalanceDest,newbalanceDest,isFraud"
const template = `${csvHeader}\n1,TRANSFER,250,ACC-001,ACC-002,1000,750,500,750,0\n`
const fileLimit = 4 * 1024 * 1024

interface Dataset {
  dataset_id: string
  filename: string
  row_count: number
  is_active: boolean
}

interface DatasetList {
  datasets: Dataset[]
  active_dataset_id: string | null
}

interface UploadResult {
  dataset_id: string
  filename: string
  rows: number
}

function errorMessage(error: unknown) {
  if (typeof error === "object" && error !== null) {
    if ("status" in error && error.status === 401) return "Enter the operator token from Render and try again."
    if ("details" in error && typeof error.details === "string") return error.details
  }
  return "The request failed. Try again after the backend wakes up."
}

const linkStyle = "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium"
const linkPrimary = `${linkStyle} border-teal-700 bg-teal-700 text-white hover:bg-teal-800`
const linkOutline = `${linkStyle} border-slate-300 bg-white text-slate-800 hover:bg-slate-50`

export default function DataExplorer() {
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [token, setToken] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [actionError, setActionError] = useState("")
  const [result, setResult] = useState<UploadResult | null>(null)
  const active = datasets.find(dataset => dataset.dataset_id === activeId)
  const headers = token.trim() ? { "X-Operator-Token": token.trim() } : undefined

  async function refresh() {
    setLoading(true)
    setLoadError("")
    try {
      const data = await api.get<DatasetList>("/api/datasets")
      setDatasets(data.datasets)
      setActiveId(data.active_dataset_id)
    } catch (error) {
      setLoadError(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void refresh() }, [])

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    setResult(null)
    setActionError("")
    if (file.size > fileLimit) {
      setActionError("Choose a CSV of 4 MiB or less.")
      return
    }
    setBusy(true)
    try {
      const uploaded = await api.uploadFile<UploadResult>("/api/ingest", file, headers)
      setResult(uploaded)
      await refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function manage(dataset: Dataset, action: "activate" | "delete") {
    if (action === "delete" && !window.confirm(`Delete ${dataset.filename} from the workspace?`)) return
    setBusy(true)
    setActionError("")
    setResult(null)
    const url = `/api/datasets/${encodeURIComponent(dataset.dataset_id)}`
    try {
      if (action === "activate") await api.post(`${url}/activate`, undefined, headers)
      else await api.delete(url, headers)
      await refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">Data Explorer</h1>
        <p className="mt-1 text-slate-600">Upload the CSV you want to use in Transactions, Network, and Investigations.</p>
      </header>

      <Card id="upload" className="scroll-mt-5">
        <CardHeader>
          <CardTitle>Upload transaction CSV</CardTitle>
          <p className="text-sm text-slate-600">Use the PaySim column names in the template. The app activates the dataset after validation.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-56 flex-1 gap-1.5 text-sm font-medium">
              CSV file
              <Input type="file" accept=".csv,text/csv" required disabled={busy} className="pt-1.5" onChange={event => {
                setFile(event.target.files?.[0] ?? null)
                setResult(null)
                setActionError("")
              }} />
            </label>
            <label className="grid w-full gap-1.5 text-sm font-medium sm:max-w-64">
              Operator token
              <Input type="password" autoComplete="off" placeholder="From Render Environment" value={token}
                onChange={event => setToken(event.target.value)} disabled={busy} />
            </label>
            <Button type="submit" disabled={!file || busy}><Upload size={16} className="mr-2" aria-hidden="true" />{busy ? "Processing…" : "Upload and activate"}</Button>
          </form>
          <p className="text-xs text-slate-600">Up to 4 MiB and 5,000 rows. Uploads on the hosted preview require the Render operator token. Use synthetic or anonymized data in this shared workspace.</p>
          <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(template)}`} download="sentinelx-csv-template.csv" className={linkOutline}>
            <Download size={15} aria-hidden="true" /> Download CSV template
          </a>
          {actionError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{actionError}</p>}
          {result && (
            <div className="space-y-3 rounded-lg bg-teal-50 p-4 text-sm text-teal-950">
              <p role="status"><strong>{result.filename}</strong> is active. Loaded {result.rows.toLocaleString()} transactions.</p>
              <Link href="/transactions" className={linkPrimary}>View transactions</Link>
            </div>
          )}
        </CardContent>
      </Card>

      <Card aria-busy={loading}>
        <CardHeader>
          <CardTitle>Dataset history</CardTitle>
          <p className="text-sm text-slate-600">{active ? `Active dataset: ${active.filename}` : "No uploaded dataset is active."}</p>
        </CardHeader>
        <CardContent>
          {loadError && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
              {loadError} <Button type="button" size="sm" variant="outline" onClick={refresh}>Retry</Button>
            </div>
          )}
          {loading && <p role="status" className="text-sm text-slate-600">Loading datasets…</p>}
          {!loading && !loadError && datasets.length === 0 && <p className="text-sm text-slate-600">No CSV files uploaded yet.</p>}
          {!!datasets.length && (
            <Table className="whitespace-nowrap">
              <Thead><Tr>{["File", "Rows", "Status", "Actions"].map(label => <Th key={label} scope="col">{label}</Th>)}</Tr></Thead>
              <Tbody>
                {datasets.map(dataset => (
                  <Tr key={dataset.dataset_id}>
                    <Td>{dataset.filename}</Td><Td className="tabular-nums">{dataset.row_count.toLocaleString()}</Td>
                    <Td><Badge variant={dataset.is_active ? "low" : "secondary"}>{dataset.is_active ? "Active" : "Ready"}</Badge></Td>
                    <Td>
                      <div className="flex flex-wrap gap-2">
                        {!dataset.is_active && <Button variant="outline" size="sm" disabled={busy} onClick={() => manage(dataset, "activate")}>Activate</Button>}
                        <Button variant="danger" size="sm" disabled={busy} onClick={() => manage(dataset, "delete")}>Delete</Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
