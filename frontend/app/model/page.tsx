"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Brain, GitBranch, LineChart, Route as RouteIcon } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }))
    throw new Error(err.detail || `Failed: ${res.status}`)
  }
  return res.json()
}

const MODELS = [
  {
    name: "StatsForecast Ensemble",
    icon: LineChart,
    stack: "AutoETS + AutoARIMA + SeasonalNaive (freq=D)",
    role: "District-level daily demand projection with q10/q50/q90 intervals and stockout risk.",
    output: "forecast_date, demand_q50, stockout_risk, projected_stockout_date",
    provenance: "Derived from ledger history at run time",
  },
  {
    name: "OR-Tools Redistributor",
    icon: RouteIcon,
    stack: "Google OR-Tools MIP (SCIP/CBC)",
    role: "Optimal inter-facility transfer proposals by deficit, distance, and fairness within a district.",
    output: "proposals[{from, to, medicine, qty, priority, reason}]",
    provenance: "Solver-derived; proposals require human approval",
  },
  {
    name: "Gemini Extraction (Voice)",
    icon: Brain,
    stack: "google-genai, JSON-mode",
    role: "Parses spoken/typed stock reports into structured receipt/dispense intents.",
    output: "items[{medicine, qty, action}], urgency, _meta.confidence",
    provenance: "Extractor tagged GEMINI vs RULE on every call",
  },
  {
    name: "Federated Aggregation",
    icon: GitBranch,
    stack: "Flower-compatible manual FedAvg loop",
    role: "Privacy-preserving model rounds across simulated district clients.",
    output: "FederatedRound{global_metric, metric_history_json}",
    provenance: "Local metrics recorded per round; weights saved to disk",
  },
]

const statusVariant = (s: string) => ({
  COMPLETED: "success",
  RUNNING: "info",
  PARTIAL: "warning",
  FAILED: "destructive",
  PENDING: "secondary",
}[s || ""] || "secondary")

export default function ModelPage() {
  const { data: runs, isLoading } = useQuery({
    queryKey: ["forecast-runs"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/forecasts/runs")
      .then(r => r ?? { data: [], total: 0 }),
  })

  const lastCompleted = runs?.data.find(r => r.status === "COMPLETED")

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Model Hub</h1>
          <p className="text-sm text-muted-foreground">Production models, run history, and quality signals</p>
        </div>

        {/* Registry */}
        <div className="grid gap-4 md:grid-cols-2">
          {MODELS.map((m, i) => (
            <Card key={m.name}>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <m.icon className="h-4 w-4 text-primary" />
                  </div>
                  <CardTitle className="text-sm">{m.name}</CardTitle>
                  <Badge variant="outline" className="ml-auto">{m.stack}</Badge>
                </div>
                <CardDescription>{m.role}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="text-muted-foreground">{m.output}</p>
                <p className="text-xs text-muted-foreground border-t border-border pt-2">Provenance: {m.provenance}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Run history */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Forecast Run History</CardTitle>
            {lastCompleted && (
              <Badge variant="success">
                Latest MSE: {lastCompleted.summary_json?.mse !== undefined ? lastCompleted.summary_json.mse.toFixed(4) : "—"}
              </Badge>
            )}
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-40 flex items-center justify-center text-muted-foreground">Loading...</div>
            ) : runs && runs.data.length > 0 ? (
              <div className="overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Run</TableHead>
                      <TableHead>Trigger</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Horizon</TableHead>
                      <TableHead className="text-right">Series Completed</TableHead>
                      <TableHead className="text-right">MSE</TableHead>
                      <TableHead>Started</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {runs.data.map((r: any, i: number) => (
                      <TableRow key={r.id} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                        <TableCell className="font-mono text-xs">#{r.id}</TableCell>
                        <TableCell><Badge variant="secondary">{r.trigger}</Badge></TableCell>
                        <TableCell><Badge variant={statusVariant(r.status) as any}>{r.status}</Badge></TableCell>
                        <TableCell className="text-right font-mono">{r.horizon_days} days</TableCell>
                        <TableCell className="text-right font-mono">{r.series_completed}/{r.series_considered}</TableCell>
                        <TableCell className="text-right font-mono">
                          {r.summary_json?.mse !== undefined ? r.summary_json.mse.toFixed(4) : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(r.started_at || r.created_at).toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">No forecast runs recorded yet</div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}