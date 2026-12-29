"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import {
  Bell,
  Lock,
  RotateCw,
  Database,
  AlertCircle,
  CheckCircle2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { api } from "@/lib/api"
import { API_BASE_URL } from "@/lib/config"

export default function Settings() {
  const [backendStatus, setBackendStatus] = useState<"checking" | "online" | "offline">("checking")
  const [demoStatus, setDemoStatus] = useState<"demo" | "live">("demo")

  useEffect(() => {
    checkBackend()
  }, [])

  const checkBackend = async () => {
    setBackendStatus("checking")
    try {
      const d = await api.get<{ status: string; demo_mode: boolean }>("/api/health")
      setBackendStatus("online")
      setDemoStatus(d.demo_mode ? "demo" : "live")
    } catch {
      setBackendStatus("offline")
      setDemoStatus("demo")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Settings</h1>
          <p className="text-slate-400 mt-1">
            Platform configuration and security controls.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* General */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>General</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <label className="text-sm text-slate-300 font-medium">Backend API URL</label>
              <Input
                value={API_BASE_URL}
                readOnly
              />
              <p className="text-xs text-slate-500">Configured for this deployment.</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-slate-300 font-medium">Data Mode</div>
                  <p className="text-xs text-slate-500">
                    {demoStatus === "demo"
                      ? "Embedded synthetic data. Upload a dataset to switch to live data."
                      : "Live dataset active. Displaying real uploaded data."}
                  </p>
                </div>
                <Badge variant={demoStatus === "demo" ? "medium" : "low"}>
                  {demoStatus === "demo" ? "DEMO / SIMULATED" : "LIVE DATA"}
                </Badge>
              </div>
            </div>

          </CardContent>
        </Card>

        {/* Security */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Security</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Lock size={16} className="text-slate-400" />
                <div>
                  <div className="text-sm text-slate-300 font-medium">API Key Protection</div>
                  <p className="text-xs text-slate-500">Backend API routes are protected.</p>
                </div>
              </div>
              <Badge variant="low" className="text-[10px]">Enabled</Badge>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Database size={16} className="text-slate-400" />
                <div>
                  <div className="text-sm text-slate-300 font-medium">Database</div>
                  <p className="text-xs text-slate-500">PostgreSQL on port 5432 (demo mode if unavailable).</p>
                </div>
              </div>
              <Badge variant="secondary" className="text-[10px]">Configured</Badge>
            </div>

            <div className="pt-2 border-t border-slate-700">
              <p className="text-xs text-slate-500 leading-relaxed">
                No secrets are hardcoded. Configuration lives in `.env` (gitignored). Real `.env`
                files are never committed.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Status */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>System Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-400">Backend API</span>
              <Badge variant={backendStatus === "online" ? "low" : "critical"}>
                {backendStatus === "checking" ? "Checking…" : backendStatus === "online" ? "Online" : "Offline"}
              </Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-400">Demo Data</span>
              <Badge variant={demoStatus === "demo" ? "medium" : "low"}>
                {demoStatus === "demo" ? "Active" : "Inactive"}
              </Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-400">Graph Engine</span>
              <Badge variant="low">NetworkX</Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-400">ML Models</span>
              <Badge variant="secondary">Baseline</Badge>
            </div>
            <div className="pt-3 border-t border-slate-700">
              <Button variant="outline" size="sm" className="w-full" onClick={checkBackend}>
                <RotateCw size={14} className="mr-2" /> Refresh status
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="text-xs text-slate-500 mt-4">
        Changes here affect the frontend only. Backend settings are managed in `backend/.env`.
      </div>
    </div>
  )
}
