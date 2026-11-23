"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Brain, GitBranch, LineChart, Route } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) throw new Error(`Request failed: ${response.status}`)
  return response.json()
}

const MODELS = [
  { name: "StatsForecast Ensemble", icon: LineChart, stack: "AutoETS + AutoARIMA + SeasonalNaive", role: "District-level daily demand and stock-out projection.", output: "q10 / q50 / q90, stock-out risk", provenance: "Derived" },
  { name: "OR-Tools Redistributor", icon: Route, stack: "Google OR-Tools MIP", role: "Inter-facility transfer proposals by deficit and distance.", output: "Source, destination, quantity, reason", provenance: "Derived" },
  { name: "Gemini Voice Extraction", icon: Brain, stack: "Gemini JSON mode", role: "Structured stock-report extraction.", output: "Medicine, quantity, receipt or dispense action", provenance: "Derived" },
  { name: "Federated Aggregation", icon: GitBranch, stack: "Manual FedAvg simulation", role: "Privacy-preserving model rounds.", output: "Global metric and run history", provenance: "Simulated" },
]

export default function ModelPage() {
  const runsQuery = useQuery({
    queryKey: ["forecast-runs"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/forecasts/runs").then((result) => result ?? { data: [], total: 0 }),
  })
  const runs = runsQuery.data?.data ?? []
  const latest = runs.find((run: any) => run.status === "COMPLETED") || runs[0]

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><h1 className="carbon-display-md text-[32px]">Model Hub</h1><p className="text-[14px] text-ink-muted">Model registry and run quality</p></div>
          <SourceBadge source="DERIVED" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {MODELS.map((model) => {
            const Icon = model.icon
            return (
              <Card key={model.name}>
                <CardHeader className="flex flex-row items-start justify-between">
                  <div className="flex min-w-0 gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-primary/10"><Icon className="h-5 w-5 text-primary" /></div><div><CardTitle className="text-[16px]">{model.name}</CardTitle><p className="mt-1 text-[12px] text-ink-muted">{model.stack}</p></div></div>
                  <SourceBadge source={model.provenance.toUpperCase()} />
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-[14px]">{model.role}</p>
                  <p className="border-t border-hairline pt-3 text-[12px] text-ink-muted">Output: {model.output}</p>
                </CardContent>
              </Card>
            )
          })}
        </div>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Latest forecast quality</CardTitle><SourceBadge source="DERIVED" /></CardHeader>
          <CardContent>
            {runsQuery.isLoading ? <Skeleton className="h-24 w-full" /> : runsQuery.isError ? <EmptyState title="Could not load model quality" description="Forecast run history returned an error." /> : latest ? (
              <div className="grid gap-4 sm:grid-cols-4">
                <div><p className="text-[12px] text-ink-muted">Run</p><p className="text-[24px] font-normal">#{latest.id}</p></div>
                <div><p className="text-[12px] text-ink-muted">Status</p><Badge variant={latest.status === "COMPLETED" ? "success" : latest.status === "FAILED" ? "destructive" : "warning"}>{latest.status}</Badge></div>
                <div><p className="text-[12px] text-ink-muted">Series</p><p className="text-[24px] font-normal tabular-nums">{latest.series_completed}/{latest.series_considered}</p></div>
                <div><p className="text-[12px] text-ink-muted">MSE</p><p className="text-[24px] font-normal tabular-nums">{latest.summary_json?.mse !== undefined ? latest.summary_json.mse.toFixed(4) : "—"}</p></div>
              </div>
            ) : <EmptyState title="No forecast runs" description="Run a forecast to create a quality signal." />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Forecast run history</CardTitle><Badge variant="secondary">{runs.length} runs</Badge></CardHeader>
          <CardContent>
            {runsQuery.isLoading ? <Skeleton className="h-40 w-full" /> : runsQuery.isError ? <EmptyState title="Could not load run history" description="Run history is unavailable." /> : runs.length ? (
              <div className="divide-y divide-hairline border-y border-hairline">
                {runs.map((run: any) => (
                  <div key={run.id} className="grid gap-2 py-3 sm:grid-cols-[80px_1fr_100px_120px] sm:items-center">
                    <p className="text-[14px] font-semibold">#{run.id}</p>
                    <p className="text-[14px]">{run.trigger} · {run.horizon_days} days</p>
                    <Badge variant={run.status === "COMPLETED" ? "success" : run.status === "FAILED" ? "destructive" : "warning"}>{run.status}</Badge>
                    <div className="text-right"><p className="text-[14px] tabular-nums">{run.series_completed}/{run.series_considered}</p><p className="text-[12px] text-ink-muted">series</p></div>
                  </div>
                ))}
              </div>
            ) : <EmptyState title="No run history" description="Forecast runs will appear here." />}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
