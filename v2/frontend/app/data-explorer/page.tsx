"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import {
  FileText,
  Database,
  Layout,
  AlertTriangle,
  Upload,
  RefreshCw,
  FlaskConical,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Table, Thead, Tbody, Tr, Th, Td } from "@/components/ui/table"
import { api } from "@/lib/api"

const PAYSIM_COLUMNS = [
  "step",
  "type",
  "amount",
  "nameOrig",
  "nameDest",
  "oldbalanceOrg",
  "newbalanceOrig",
  "oldbalanceDest",
  "newbalanceDest",
  "isFraud",
]

export default function DataExplorer() {
  const [stats, setStats] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [datasets, setDatasets] = useState<any[]>([])
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadResult, setUploadResult] = useState<any>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)

  useEffect(() => {
    loadStats()
    loadDatasets()
  }, [])

  const loadStats = async () => {
    try {
      const d = await api.get<any>("/api/graph/stats")
      setStats(d)
    } catch (err: any) {
      setError(err.message || "Failed to load stats")
    } finally {
      setLoading(false)
    }
  }

  const loadDatasets = async () => {
    try {
      const d = await api.get<{ datasets: any[]; active_dataset_id: string | null }>("/api/datasets")
      setDatasets(d.datasets || [])
      setActiveDatasetId(d.active_dataset_id || null)
    } catch (err: any) {
      // Datasets endpoint may not exist yet on older backend
      setDatasets([])
      setActiveDatasetId(null)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null
    setFile(f)
    setUploadError(null)
    setUploadResult(null)
  }

  const handleUpload = async () => {
    if (!file) return
    setUploading(true)
    setUploadProgress(0)
    setUploadError(null)
    setUploadResult(null)

    try {
      // Simulate progress updates since backend doesn't report progress yet
      const progressInterval = setInterval(() => {
        setUploadProgress((p) => (p >= 90 ? p : p + 10))
      }, 200)

      const result = await api.uploadFile("/api/ingest", file)
      clearInterval(progressInterval)
      setUploadProgress(100)
      setUploadResult(result)
      setDatasets([])
      setActiveDatasetId(null)
      await loadDatasets()
      await loadStats()
    } catch (err: any) {
      setUploadError(err.message || "Upload failed")
    } finally {
      setUploading(false)
    }
  }

  const handleActivate = async (datasetId: string) => {
    try {
      await api.post(`/api/datasets/${datasetId}/activate`)
      await loadDatasets()
      await loadStats()
    } catch (err: any) {
      setError(err.message || "Failed to activate dataset")
    }
  }

  const handleDelete = async (datasetId: string) => {
    if (!window.confirm("Are you sure you want to delete this dataset?")) return
    try {
      await api.delete(`/api/datasets/${datasetId}`)
      await loadDatasets()
      await loadStats()
    } catch (err: any) {
      setError(err.message || "Failed to delete dataset")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-950 tracking-tight">Data Explorer</h1>
          <p className="text-slate-600 mt-1">
            Dataset profiling, schema validation, and ingestion management.
          </p>
          {error && <p className="text-xs text-red-700 mt-1">{error}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { loadStats(); loadDatasets() }}>
            <RefreshCw size={16} className="mr-2" /> Refresh
          </Button>
        </div>
      </div>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-100 bg-teal-50 p-5">
        <div>
          <h2 className="font-semibold text-teal-950">Need a sample dataset?</h2>
          <p className="mt-1 text-sm text-teal-900">Preview or download the sample CSV, then follow its payments through the demo network.</p>
        </div>
        <Link href="/demo" className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
          <FlaskConical size={16} aria-hidden="true" /> Explore demo dataset
        </Link>
      </section>

      {/* Dataset info */}
      <Card>
        <CardHeader>
          <CardTitle>Active Dataset</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {activeDatasetId ? (
            <div>
              <div className="flex items-start gap-3">
                <Database className="mt-0.5 text-teal-700" />
                <div>
                  <div className="font-bold text-slate-950 text-sm">Dataset Active</div>
                  <p className="text-sm text-slate-600 mt-1">
                    Currently analyzing: <span className="font-mono text-teal-800">{activeDatasetId}</span>
                  </p>
                </div>
              </div>
              <Badge variant="low" className="text-[10px]">Active</Badge>
            </div>
          ) : (
            <div>
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 text-amber-500" />
                <div>
                  <div className="font-bold text-slate-950 text-sm">No dataset active</div>
                  <p className="text-sm text-slate-600 mt-1">
                    Upload a PaySim CSV to begin analysis.
                  </p>
                </div>
              </div>
              <Badge variant="secondary" className="text-[10px]">Inactive</Badge>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4">
            <div className="p-4 rounded-lg border border-slate-200 bg-white">
              <div className="text-xs text-slate-600 uppercase tracking-wider mb-1">Graph accounts</div>
              <div className="text-xl font-mono font-bold text-slate-950">
                {loading ? "—" : stats?.node_count ?? "—"}
              </div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 bg-white">
              <div className="text-xs text-slate-600 uppercase tracking-wider mb-1">Graph Edges</div>
              <div className="text-xl font-mono font-bold text-slate-950">
                {loading ? "—" : stats?.edge_count ?? "—"}
              </div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 bg-white">
              <div className="text-xs text-slate-600 uppercase tracking-wider mb-1">Weak Components</div>
              <div className="text-xl font-mono font-bold text-slate-950">
                {loading ? "—" : stats?.weak_components ?? "—"}
              </div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 bg-white">
              <div className="text-xs text-slate-600 uppercase tracking-wider mb-1">Graph Density</div>
              <div className="text-xl font-mono font-bold text-teal-700">
                {loading ? "—" : (stats?.density ?? 0).toFixed(4)}
              </div>
            </div>
          </div>
          <div className="mt-4 p-4 rounded-lg border border-slate-200 bg-slate-50/30 text-sm text-slate-700">
            <div className="flex items-start gap-2 mb-2">
              <Database size={14} className="mt-0.5" />
              <div className="font-bold text-slate-950">Expected schema (PaySim)</div>
            </div>
            <div className="font-mono text-xs text-slate-600 space-y-1">
              {PAYSIM_COLUMNS.map((c) => (
                <div key={c}>{c}</div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Upload section */}
      <Card>
        <CardHeader>
          <CardTitle>Ingest Dataset</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600">
            Upload a PaySim CSV file to load transaction data into SentinelX. The file will be
            validated against the expected schema before processing.
          </p>

          <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/30 hover:border-cyan-500/50 transition-colors">
            <Upload size={32} className="mx-auto mb-3 text-slate-600" />
            <p className="text-sm text-slate-700 mb-2">Drag and drop a CSV file here</p>
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              onClick={() => (document.getElementById("csv-upload") as HTMLInputElement).click()}
              disabled={uploading}
            >
              {uploading ? <Upload size={16} className="animate-spin mr-2" /> : <Upload size={16} className="mr-2" />}
              Choose CSV file
            </Button>
            <p className="text-xs text-slate-500 mt-2">
              Max file size: 100MB · Format: CSV
            </p>
          </div>

          {file && (
            <div className="p-3 rounded bg-slate-100/50 border border-slate-200">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm text-slate-700 truncate" title={file.name}>
                  {file.name}
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                </span>
              </div>
              <Button
                onClick={handleUpload}
                disabled={uploading || !file}
                className="w-full"
              >
                {uploading ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                    <span>Uploading… {uploadProgress}%</span>
                  </div>
                ) : (
                  <>
                    <Upload size={16} className="mr-2" /> Upload & Validate
                  </>
                )}
              </Button>
            </div>
          )}

          {uploadProgress > 0 && !uploading && (
            <div className="mt-2">
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Validation progress</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-1.5 bg-slate-200 rounded overflow-hidden">
                <div
                  className="h-full bg-cyan-500"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {uploadError && (
            <div className="p-3 rounded bg-red-50 border border-red-900/30 text-red-700 text-sm">
              {uploadError}
            </div>
          )}

          {uploadResult && (
            <div className="p-3 rounded bg-emerald-50 border border-emerald-900/30 text-emerald-800 text-sm">
              <div className="font-bold mb-1">Dataset loaded successfully</div>
              <div className="text-xs text-slate-700 space-y-1">
                <div>Dataset ID: {uploadResult.dataset_id}</div>
                <div>Rows: {uploadResult.rows}</div>
                <div>Fraud cases: {uploadResult.fraud_cases}</div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dataset list */}
      {datasets.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Dataset History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <Thead>
                  <Tr>
                    <Th className="w-24">Dataset ID</Th>
                    <Th>Filename</Th>
                    <Th className="w-20">Rows</Th>
                    <Th className="w-20">Status</Th>
                    <Th className="w-20">Active</Th>
                    <Th className="w-24">Actions</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {datasets.map((d) => (
                    <Tr key={d.dataset_id} className="hover:bg-slate-100 transition-colors">
                      <Td className="font-mono text-xs text-slate-600">{d.dataset_id}</Td>
                      <Td className="text-sm text-slate-700 truncate" title={d.filename} style={{ maxWidth: "200px" }}>
                        {d.filename}
                      </Td>
                      <Td className="font-mono text-xs">{d.row_count}</Td>
                      <Td>
                        <Badge variant={d.processing_status === "active" ? "low" : "secondary"} className="text-[10px]">
                          {d.processing_status}
                        </Badge>
                      </Td>
                      <Td>
                        {d.is_active ? (
                          <Badge variant="low" className="text-[10px]">Yes</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">No</Badge>
                        )}
                      </Td>
                      <Td className="flex gap-1">
                        {!d.is_active && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleActivate(d.dataset_id)}
                          >
                            Activate
                          </Button>
                        )}
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDelete(d.dataset_id)}
                        >
                          Delete
                        </Button>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
