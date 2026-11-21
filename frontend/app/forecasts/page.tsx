"use client"

import * as React from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Brain, Plus, Search, Filter, TrendingUp, Download, Calendar, BarChart2 } from "lucide-react"
import { cn } from "@/lib/utils"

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

export default function ForecastsPage() {
  const queryClient = useQueryClient()
  const [runFilter, setRunFilter] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [horizonDays, setHorizonDays] = React.useState("14")

  const { data: runs, isLoading: runsLoading } = useQuery({
    queryKey: ["forecast-runs"],
    queryFn: () => fetchJson<any[]>("/forecasts/runs"),
  })

  const { data: predictions, isLoading } = useQuery({
    queryKey: ["forecast-predictions", runFilter, page],
    queryFn: () => runFilter
      ? fetchJson<{ data: any[]; total: number }>(
          `/forecasts/runs/${runFilter}/predictions?page=${page}&limit=50`
        ).then(r => r ?? { data: [], total: 0 })
      : { data: [], total: 0 },
    enabled: !!runFilter,
  })

  const runMutation = useMutation({
    mutationFn: (body: any) => fetchJson("/forecasts/runs", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["forecast-runs"] })
      setDialogOpen(false)
    },
  })

  const handleRun = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    runMutation.mutate({
      horizon_days: parseInt(horizonDays || "14", 10),
    })
  }

  const riskColor = (r: string) => ({
    CRITICAL: "status-danger",
    HIGH: "status-warning",
    MEDIUM: "status-info",
    LOW: "status-success",
  }[r] || "status-neutral")

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Forecasts</h1>
            <p className="text-sm text-muted-foreground">Demand forecasting with confidence intervals</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-2" /> Run Forecast</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Run New Forecast</DialogTitle>
                <DialogDescription>Generate demand forecasts using StatsForecast ensemble (AutoETS, AutoARIMA, SeasonalNaive).</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleRun} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="horizon_days">Horizon (days)</Label>
                  <Input
                    name="horizon_days"
                    type="number"
                    value={horizonDays}
                    onChange={(e) => setHorizonDays(e.target.value)}
                    min="1"
                    max="90"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Runs the StatsForecast ensemble across every facility and medicine in your scoped network.
                </p>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={runMutation.isPending}>{runMutation.isPending ? "Running..." : "Run Forecast"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Forecast Runs */}
        <Card>
          <CardHeader>
            <CardTitle>Forecast Runs</CardTitle>
          </CardHeader>
          <CardContent>
            {runsLoading ? (
              <div className="h-40 flex items-center justify-center text-muted-foreground">Loading...</div>
            ) : runs && runs.length > 0 ? (
              <div className="overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Run ID</TableHead>
                      <TableHead>Trigger</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Horizon</TableHead>
                      <TableHead>Series</TableHead>
                      <TableHead>Completed</TableHead>
                      <TableHead className="w-40">Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {runs.map((run: any, i: number) => (
                      <TableRow key={run.id} className={cn(i % 2 === 0 && "bg-muted/30", run.id === parseInt(runFilter) && "bg-primary/5")}>
                        <TableCell className="font-mono text-xs">#{run.id}</TableCell>
                        <TableCell><Badge variant="secondary">{run.trigger}</Badge></TableCell>
                        <TableCell>
                          <Badge variant={
                            run.status === "COMPLETED" ? "success" :
                            run.status === "RUNNING" ? "info" : "warning"
                          }>{run.status}</Badge>
                        </TableCell>
                        <TableCell>{run.horizon_days} days</TableCell>
                        <TableCell>{run.series_completed}/{run.series_considered}</TableCell>
                        <TableCell className="font-mono">{run.summary_json?.mse ? run.summary_json.mse.toFixed(4) : "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{new Date(run.created_at).toLocaleString()}</TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setRunFilter(run.id.toString())}
                            className={run.id === parseInt(runFilter) ? "text-primary" : ""}
                            title="View predictions"
                          >
                            <BarChart2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">No forecast runs yet. Click "Run Forecast" to start.</div>
            )}
          </CardContent>
        </Card>

        {/* Predictions for selected run */}
        {runFilter && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Predictions for Run #{runFilter}</CardTitle>
              <Badge variant="info">DERIVED (AI)</Badge>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>
              ) : predictions && predictions.data.length > 0 ? (
                <>
                  <div className="overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Facility</TableHead>
                          <TableHead>Medicine</TableHead>
                          <TableHead>Forecast Date</TableHead>
                          <TableHead className="text-right">q10</TableHead>
                          <TableHead className="text-right">q50 (median)</TableHead>
                          <TableHead className="text-right">q90</TableHead>
                          <TableHead>Stockout Risk</TableHead>
                          <TableHead>Risk Level</TableHead>
                          <TableHead>Projected Stockout</TableHead>
                          <TableHead>Model</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {predictions.data.map((p: any, i: number) => (
                          <TableRow key={`${p.facility_id}-${p.medicine_id}-${p.forecast_date}`} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                            <TableCell className="font-medium">{p.facility_code}</TableCell>
                            <TableCell>{p.medicine_code}</TableCell>
                            <TableCell>{new Date(p.forecast_date).toLocaleDateString()}</TableCell>
                            <TableCell className="text-right font-mono tabular-nums">{p.demand_q10}</TableCell>
                            <TableCell className="text-right font-mono tabular-nums font-semibold">{p.demand_q50}</TableCell>
                            <TableCell className="text-right font-mono tabular-nums">{p.demand_q90}</TableCell>
                            <TableCell className="font-mono tabular-nums">{(p.stockout_risk * 100).toFixed(1)}%</TableCell>
                            <TableCell>
                              <Badge variant={riskColor(p.risk_level) as any} className="capitalize">{p.risk_level.toLowerCase()}</Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">{p.projected_stockout_date || "—"}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{p.source_model}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  {/* Pagination */}
                  <div className="flex items-center justify-between mt-4">
                    <p className="text-sm text-muted-foreground">
                      Showing {((page - 1) * 50) + 1} to {Math.min(page * 50, predictions.total)} of {predictions.total}
                    </p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
                      <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 50 >= predictions.total}>Next</Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-12 text-muted-foreground">No predictions for this run</div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Risk Summary */}
        {runFilter && predictions && (
          <Card className="border-primary/30">
            <CardHeader>
              <CardTitle>Risk Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <ForecastRiskChart data={predictions.data} />
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  )
}

function ForecastRiskChart({ data }: { data: any[] }) {
  type FacCounts = { critical: number; high: number; medium: number; low: number }
  // Aggregate risk by facility
  const facilityRisk: Record<string, FacCounts> = {}
  for (const p of data || []) {
    const row = facilityRisk[p.facility_code] || (facilityRisk[p.facility_code] = { critical: 0, high: 0, medium: 0, low: 0 })
    const level = String(p.risk_level || "").toLowerCase()
    if (level === "critical" || level === "high" || level === "medium" || level === "low") {
      row[level]++
    }
  }

  return (
    <div className="space-y-4">
      <h4 className="text-sm font-medium">Stockout Risk by Facility</h4>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(facilityRisk).map(([facility, counts]) => (
          <Card key={facility}>
            <CardContent className="p-4">
              <p className="font-medium text-sm">{facility}</p>
              <div className="flex gap-2 mt-2">
                <div className="flex-1">
                  <div className="h-2 bg-destructive/20 rounded overflow-hidden">
                    <div className="h-full bg-destructive" style={{ width: `${counts.critical / (counts.critical + counts.high + counts.medium + counts.low) * 100}%` }} />
                  </div>
                  <p className="text-xs text-destructive mt-1">Critical: {counts.critical}</p>
                </div>
                <div className="flex-1">
                  <div className="h-2 bg-amber-500/20 rounded overflow-hidden">
                    <div className="h-full bg-amber-500" style={{ width: `${counts.high / (counts.critical + counts.high + counts.medium + counts.low) * 100}%` }} />
                  </div>
                  <p className="text-xs text-amber-600 mt-1">High: {counts.high}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}