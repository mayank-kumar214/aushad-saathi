"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getRoleCapabilities } from "@/lib/rbac"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options?.headers },
    ...options,
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Request failed" }))
    throw new Error(error.detail || `Request failed: ${response.status}`)
  }
  return response.json()
}

export default function ForecastsPage() {
  const queryClient = useQueryClient()
  const [currentRole, setCurrentRole] = React.useState("")
  const [selectedRun, setSelectedRun] = React.useState("")
  const [horizon, setHorizon] = React.useState("14")
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [runError, setRunError] = React.useState("")

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) setCurrentRole(JSON.parse(raw)?.role_slug || "")
    } catch {}
  }, [])

  const canRunForecast = getRoleCapabilities(currentRole).canRunForecast

  const runsQuery = useQuery({
    queryKey: ["forecast-runs"],
    queryFn: () => fetchJson<{ data: any[] }>("/forecasts/runs").then((result) => result.data ?? []),
  })
  const predictionsQuery = useQuery({
    queryKey: ["forecast-predictions", selectedRun],
    enabled: Boolean(selectedRun),
    queryFn: () => fetchJson<{ data: any[]; total: number }>(`/forecasts/runs/${selectedRun}/predictions?limit=500`)
      .then((result) => result ?? { data: [], total: 0 }),
  })
  const balancesQuery = useQuery({
    queryKey: ["forecast-balance-context"],
    queryFn: () => fetchJson<{ data: any[] }>("/inventory/balances?limit=500").then((result) => result.data ?? []),
  })

  React.useEffect(() => {
    if (!selectedRun && runsQuery.data?.length) setSelectedRun(String(runsQuery.data[0].id))
  }, [runsQuery.data, selectedRun])

  const runMutation = useMutation({
    mutationFn: (body: any) => fetchJson("/forecasts/runs", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result: any) => {
      setRunError("")
      setDialogOpen(false)
      queryClient.invalidateQueries({ queryKey: ["forecast-runs"] })
      const run = result.data ?? result
      if (run?.id) setSelectedRun(String(run.id))
    },
    onError: (error: Error) => setRunError(error.message),
  })

  const runs = runsQuery.data ?? []
  const predictions = predictionsQuery.data?.data ?? []
  const riskRows = [...predictions].sort((a, b) => (b.stockout_risk || 0) - (a.stockout_risk || 0))
  const chartRows = [...predictions]
    .sort((a, b) => String(a.forecast_date).localeCompare(String(b.forecast_date)))
    .slice(-30)
    .map((row) => ({
      date: new Date(row.forecast_date).toLocaleDateString(),
      q10: row.demand_q10,
      q50: row.demand_q50,
      q90: row.demand_q90,
      range: [row.demand_q10, row.demand_q90],
    }))

  const submitRun = (event: React.FormEvent) => {
    event.preventDefault()
    const days = Number(horizon)
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      setRunError("Horizon must be a whole number from 1 to 90.")
      return
    }
    runMutation.mutate({ horizon_days: days })
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="carbon-display-md text-[32px]">Forecasts</h1>
            <p className="text-[14px] text-ink-muted">Demand projections and stock-out risk</p>
          </div>
          {canRunForecast && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild><Button>Run forecast</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Run forecast</DialogTitle><DialogDescription>StatsForecast ensemble for the current scoped network.</DialogDescription></DialogHeader>
                <form onSubmit={submitRun} className="space-y-4">
                  {runError && <div role="alert" className="rounded-xl border border-error/25 bg-error/8 px-3.5 py-2.5 text-[13px] text-error">{runError}</div>}
                  <div className="space-y-2"><Label htmlFor="horizon">Horizon (days)</Label><Input id="horizon" type="number" min="1" max="90" value={horizon} onChange={(event) => setHorizon(event.target.value)} /></div>
                  <DialogFooter><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" disabled={runMutation.isPending}>{runMutation.isPending ? "Running..." : "Run forecast"}</Button></DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Stock-out risk</CardTitle>
            <SourceBadge source="DERIVED" />
          </CardHeader>
          <CardContent>
            {predictionsQuery.isLoading ? (
              <div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
            ) : predictionsQuery.isError ? (
              <EmptyState title="Could not load predictions" description="The forecast service returned an error." />
            ) : riskRows.length ? (
              <div className="divide-y divide-hairline border-y border-hairline">
                {riskRows.slice(0, 8).map((row) => (
                  <div key={`${row.facility_code}-${row.medicine_code}-${row.forecast_date}`} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <p className="text-[14px] font-semibold">{row.facility_code} · {row.medicine_code}</p>
                      <p className="text-[12px] text-ink-muted">Projected stock-out: {row.projected_stockout_date || "Not projected"}</p>
                      <p className="text-[12px] text-ink-muted">Forecast date: {new Date(row.forecast_date).toLocaleDateString()}</p>
                      <p className="text-[12px] text-ink-muted">
                        Days of cover: {balancesQuery.data?.find((balance: any) =>
                          balance.facility_code === row.facility_code && balance.medicine_code === row.medicine_code
                        )?.days_of_cover ?? "No data"}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge variant={row.risk_level === "CRITICAL" ? "destructive" : row.risk_level === "HIGH" ? "warning" : "secondary"}>{row.risk_level}</Badge>
                      <p className="mt-1 text-[14px] font-semibold tabular-nums">{Math.round((row.stockout_risk || 0) * 100)}% risk</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No stock-out risk predictions" description="Run a forecast or select a completed run." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Forecast runs</CardTitle>
            <SourceBadge source="DERIVED" />
          </CardHeader>
          <CardContent>
            {runsQuery.isLoading ? <Skeleton className="h-32 w-full" /> : runsQuery.isError ? <EmptyState title="Could not load forecast runs" description="The forecast run service returned an error." /> : runs.length ? (
              <div className="divide-y divide-hairline border-y border-hairline">
                {runs.map((run: any) => (
                  <button key={run.id} type="button" onClick={() => setSelectedRun(String(run.id))} className={`flex min-h-12 w-full items-center justify-between gap-3 px-3 py-3 text-left ${selectedRun === String(run.id) ? "bg-primary/10" : "hover:bg-surface-1"}`}>
                    <span><span className="block text-[14px] font-semibold">Run #{run.id}</span><span className="block text-[12px] text-ink-muted">{run.horizon_days} days · {run.series_completed}/{run.series_considered} series</span></span>
                    <Badge variant={run.status === "COMPLETED" ? "success" : run.status === "FAILED" ? "destructive" : "warning"}>{run.status}</Badge>
                  </button>
                ))}
              </div>
            ) : <EmptyState title="No forecast runs" description="Run a forecast to create the first result." />}
          </CardContent>
        </Card>

        {selectedRun && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Prediction range · Run #{selectedRun}</CardTitle>
              <SourceBadge source="DERIVED" />
            </CardHeader>
            <CardContent>
              {predictionsQuery.isLoading ? <Skeleton className="h-72 w-full" /> : predictions.length ? (
                <>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={chartRows} margin={{ top: 8, right: 8, bottom: 8, left: -16 }}>
                        <CartesianGrid stroke="var(--hairline)" strokeDasharray="3 3" />
                        <XAxis dataKey="date" tick={{ fill: "var(--ink-muted)", fontSize: 11 }} />
                        <YAxis tick={{ fill: "var(--ink-muted)", fontSize: 11 }} />
                        <Tooltip />
                        <Area type="monotone" dataKey="range" stroke="none" fill="var(--primary)" fillOpacity={0.12} name="q10–q90 range" />
                        <Line type="monotone" dataKey="q50" stroke="var(--primary)" strokeWidth={2} dot={false} name="q50 median" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[760px] text-[12px]">
                      <thead><tr className="border-b border-hairline text-left text-ink-muted"><th className="p-3">Facility</th><th className="p-3">Medicine</th><th className="p-3">Date</th><th className="p-3">q10</th><th className="p-3">q50</th><th className="p-3">q90</th><th className="p-3">Risk</th><th className="p-3">Projected stock-out</th><th className="p-3">Source</th></tr></thead>
                      <tbody>{predictions.map((row: any) => (
                        <tr key={`${row.facility_id}-${row.medicine_id}-${row.forecast_date}`} className="border-b border-hairline">
                          <td className="p-3 font-semibold">{row.facility_code}</td><td className="p-3">{row.medicine_code}</td><td className="p-3">{new Date(row.forecast_date).toLocaleDateString()}</td><td className="p-3 tabular-nums">{row.demand_q10}</td><td className="p-3 tabular-nums">{row.demand_q50}</td><td className="p-3 tabular-nums">{row.demand_q90}</td><td className="p-3">{Math.round(row.stockout_risk * 100)}% · {row.risk_level}</td><td className="p-3">{row.projected_stockout_date || "—"}</td><td className="p-3"><SourceBadge source="DERIVED" /></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                </>
              ) : <EmptyState title="No predictions" description="This run produced no prediction rows." />}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  )
}
