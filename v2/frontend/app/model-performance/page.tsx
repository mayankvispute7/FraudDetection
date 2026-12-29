"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { BarChart3, Play, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, Thead, Tbody, Tr, Th, Td } from "@/components/ui/table"
import { api } from "@/lib/api"

interface ModelMetric {
  model: string
  precision: number
  recall: number
  f1: number
  pr_auc: number
  roc_auc: number
  confusion_matrix?: number[][]
}

export default function ModelPerformance() {
  const [models, setModels] = useState<ModelMetric[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const train = async () => {
    setLoading(true)
    setError(null)
    try {
      await api.post("/api/model/train")
      const d = await api.get<{ results: Record<string, any> }>("/api/model/evaluation")
      if (d.results) {
        setModels(
          Object.entries(d.results).map(([name, m]: any) => ({
            model: name,
            ...m,
          }))
        )
      }
    } catch (err: any) {
      setError(err.message || "Failed to train model")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    api
      .get<{ results: Record<string, any> }>("/api/model/evaluation")
      .then((d) => {
        if (d.results) {
          setModels(
            Object.entries(d.results).map(([name, m]: any) => ({
              model: name,
              ...m,
            }))
          )
        }
      })
      .catch(() => {
        // Evaluation may not exist yet - that's OK
      })
  }, [])

  const best = models.reduce(
    (b, m) => (m.f1 > b.f1 ? m : b),
    models[0] || { model: "—", f1: 0, pr_auc: 0, roc_auc: 0 }
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-950 tracking-tight">Model Performance</h1>
          <p className="text-slate-600 mt-1">
            Baseline fraud models compared on held-out temporal test data.
          </p>
          {error && <p className="text-xs text-red-700 mt-1">{error}</p>}
        </div>
        <div className="flex gap-2">
          <Button
            disabled={loading}
            onClick={train}
            className="flex items-center gap-2"
          >
            {loading ? <RefreshCw size={16} className="animate-spin" /> : <Play size={16} />}
            {loading ? " Training…" : " Train / Retrain"}
          </Button>
        </div>
      </div>

      {/* Best model callout */}
      <Card>
        <CardContent className="p-5">
          <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
            <div className="flex-1">
              <div className="text-xs text-slate-600 uppercase tracking-wider mb-1">Recommended model</div>
              <div className="text-2xl font-bold text-slate-950">
                {best.model.replace(/_/g, " ").toUpperCase()} <span className="text-sm text-slate-600 font-normal">(best F1)</span>
              </div>
            </div>
            <div className="flex gap-3">
              <Badge variant={best.pr_auc > 0.8 ? "low" : "medium"} className="text-xs">
                PR-AUC {best.pr_auc.toFixed(3)}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                ROC-AUC {best.roc_auc.toFixed(3)}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Metrics table */}
      <Card>
        <CardHeader>
          <CardTitle>Model Comparison</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <Thead>
                <Tr>
                  <Th>Model</Th>
                  <Th className="text-right">Precision</Th>
                  <Th className="text-right">Recall</Th>
                  <Th className="text-right">F1</Th>
                  <Th className="text-right">PR-AUC</Th>
                  <Th className="text-right">ROC-AUC</Th>
                  <Th className="text-right">Confusion Matrix</Th>
                </Tr>
              </Thead>
              <Tbody>
                {models.map((m) => (
                  <Tr key={m.model}>
                    <Td className="font-mono text-xs text-slate-700">{m.model}</Td>
                    <Td className="text-right font-mono text-xs">{m.precision.toFixed(3)}</Td>
                    <Td className="text-right font-mono text-xs">{m.recall.toFixed(3)}</Td>
                    <Td className="text-right font-mono text-xs font-bold">{m.f1.toFixed(3)}</Td>
                    <Td className="text-right font-mono text-xs">{m.pr_auc.toFixed(3)}</Td>
                    <Td className="text-right font-mono text-xs">{m.roc_auc.toFixed(3)}</Td>
                    <Td className="text-right text-xs text-slate-600">
                      {JSON.stringify(m.confusion_matrix || [[0, 0], [0, 0]])}
                    </Td>
                  </Tr>
                ))}
                {models.length === 0 && (
                  <Tr>
                    <Td colSpan={7} className="text-center text-slate-500 py-8">
                      Train a model to see evaluation results
                    </Td>
                  </Tr>
                )}
              </Tbody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Leakage / method note */}
      <Card>
        <CardHeader>
          <CardTitle>Methodology & Leakage Checks</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-slate-700">
            Models compared: <strong>Logistic Regression</strong>,{" "}
            <strong>Random Forest</strong>, <strong>XGBoost</strong>. Class imbalance handled via
            <code className="text-slate-800">class_weight="balanced"</code> /{" "}
            <code className="text-slate-800">scale_pos_weight</code>.
          </p>
          <p className="text-sm text-slate-700">
            Time-aware split used when <code>step</code> is available (80/20 temporal). Post-transaction
            balance fields are <strong>excluded</strong> from features to prevent leakage.
          </p>
          <p className="text-sm text-slate-700">
            Metrics computed on held-out data only. No future information used to predict past
            transactions.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
