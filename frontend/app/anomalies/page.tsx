"use client"

import * as React from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { AlertTriangle, Filter, Search, Zap, TrendingUp, Download, RotateCcw } from "lucide-react"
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

export default function AnomaliesPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = React.useState("")
  const [kindFilter, setKindFilter] = React.useState("")
  const [facilityFilter, setFacilityFilter] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [selectedAnomaly, setSelectedAnomaly] = React.useState<any>(null)

  const { data: anomalies, isLoading } = useQuery({
    queryKey: ["anomalies", search, kindFilter, facilityFilter, page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(
      `/anomalies?search=${search}&kind=${kindFilter}&facility=${facilityFilter}&page=${page}&limit=20`
    ).then(r => r ?? { data: [], total: 0 }),
  })

  const { data: facilities = [] } = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then(r => r.data ?? []),
  })

  const kindOptions = ["DEMAND_SPIKE", "STOCK_DROP", "FOOTFALL_SPIKE"]

  const kindColor = (k: string) => ({
    DEMAND_SPIKE: "destructive",
    STOCK_DROP: "warning",
    FOOTFALL_SPIKE: "info",
  }[k] || "secondary")

  const confidenceColor = (c: number) => c >= 0.8 ? "destructive" : c >= 0.6 ? "warning" : c >= 0.4 ? "info" : "secondary"

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" />
              Anomalies
            </h1>
            <p className="text-sm text-muted-foreground">AI-detected anomalies in demand & stock patterns</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="info">IsolationForest</Badge>
            <Badge variant="secondary">DERIVED (AI)</Badge>
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search facility, medicine, notes..."
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(1); }}
                  className="pl-10"
                />
              </div>
              <div className="space-y-2 w-full sm:w-40">
                <Label htmlFor="kind_filter">Anomaly Kind</Label>
                <Select value={kindFilter} onValueChange={v => { setKindFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All kinds" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All kinds</SelectItem>
                    {kindOptions.map(k => <SelectItem key={k} value={k}>{k.replace("_", " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="facility_filter">Facility</Label>
                <Select value={facilityFilter} onValueChange={v => { setFacilityFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All facilities" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All facilities</SelectItem>
                    {facilities?.map(f => <SelectItem key={f.facility_code} value={f.facility_code}>{f.facility_code} - {f.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Summary */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {kindOptions.map(kind => (
            <Card key={kind} className={cn(kind === "DEMAND_SPIKE" && "border-destructive/30")}>
              <CardContent className="p-4 text-center">
                <p className="text-2xl font-bold data-num text-foreground">
                  {anomalies?.data.filter(a => a.kind === kind).length || 0}
                </p>
                <p className="text-xs text-muted-foreground capitalize">{kind.toLowerCase().replace("_", " ")}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Anomalies Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Detected Anomalies</CardTitle>
            <Badge variant="secondary">{anomalies?.total || 0} total</Badge>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>
            ) : anomalies && anomalies.data.length > 0 ? (
              <>
                <div className="overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Kind</TableHead>
                        <TableHead>Facility</TableHead>
                        <TableHead>Medicine</TableHead>
                        <TableHead className="text-right">Z-Score</TableHead>
                        <TableHead>Confidence</TableHead>
                        <TableHead>Backend</TableHead>
                        <TableHead className="w-40">Detected</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {anomalies.data.map((a: any, i: number) => (
                        <TableRow key={a.id} className={cn(i % 2 === 0 && "bg-muted/30", a.kind === "DEMAND_SPIKE" && "font-medium")}>
                          <TableCell>
                            <Badge variant={kindColor(a.kind) as any} className="capitalize">
                              {a.kind.replace("_", " ")}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-medium">{a.facility_code}</TableCell>
                          <TableCell>{a.medicine_code || "—"}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">
                            {a.z_score !== null && a.z_score !== undefined ? a.z_score.toFixed(2) : "—"}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${(a.confidence || 0) * 100}%`,
                                    backgroundColor: `hsl(${cn(confidenceColor(a.confidence || 0) === "destructive" ? 0 : confidenceColor(a.confidence || 0) === "warning" ? 45 : confidenceColor(a.confidence || 0) === "info" ? 200 : 140)} 70% 50%)`
                                  }}
                                />
                              </div>
                              <span className="text-xs font-mono tabular-nums">
                                {Math.round((a.confidence || 0) * 100)}%
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="text-[11px] capitalize">
                              {a.ai_backend?.toLowerCase() || "isolationforest"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {new Date(a.log_date).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => { setSelectedAnomaly(a); setDialogOpen(true); }}
                              title="View Details"
                            >
                              <TrendingUp className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {/* Pagination */}
                <div className="flex items-center justify-between mt-4">
                  <p className="text-sm text-muted-foreground">
                    Showing {((page - 1) * 20) + 1} to {Math.min(page * 20, anomalies.total)} of {anomalies.total}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
                    <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 20 >= anomalies.total}>Next</Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-muted-foreground">No anomalies detected</div>
            )}
          </CardContent>
        </Card>

        {/* Anomaly Detail Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Badge variant={selectedAnomaly ? kindColor(selectedAnomaly.kind) as any : "secondary"} className="capitalize">
                  {selectedAnomaly?.kind?.replace("_", " ")}
                </Badge>
                Anomaly Details
              </DialogTitle>
              <DialogDescription>Facility: {selectedAnomaly?.facility_code} | Medicine: {selectedAnomaly?.medicine_code || "N/A"}</DialogDescription>
            </DialogHeader>
            <CardContent className="space-y-4">
              {selectedAnomaly && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">Z-Score</p>
                      <p className="font-mono text-lg">{selectedAnomaly.z_score?.toFixed(2) || "N/A"}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">Confidence</p>
                      <p className="font-mono text-lg">{Math.round((selectedAnomaly.confidence || 0) * 100)}%</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">AI Backend</p>
                      <p className="font-mono text-sm capitalize">{selectedAnomaly.ai_backend || "isolationforest"}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">Provenance</p>
                      <Badge variant="info">DERIVED (AI)</Badge>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <p className="text-xs text-muted-foreground">Detected At</p>
                      <p className="font-mono text-sm">{new Date(selectedAnomaly.log_date).toLocaleDateString()}</p>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <p className="text-xs text-muted-foreground">Details</p>
                      <pre className="text-xs bg-muted p-3 rounded overflow-auto max-h-40">{JSON.stringify({
                        kind: selectedAnomaly.kind,
                        observed_value: selectedAnomaly.observed_value,
                        expected_value: selectedAnomaly.expected_value,
                        z_score: selectedAnomaly.z_score,
                        explanation: selectedAnomaly.explanation,
                        provenance: selectedAnomaly.provenance,
                      }, null, 2)}</pre>
                    </div>
                  </div>
                </>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Close</Button>
              </DialogFooter>
            </CardContent>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  )
}