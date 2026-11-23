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
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Search, Bell, CheckCircle, XCircle } from "lucide-react"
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

export default function AlertsPage() {
  const queryClient = useQueryClient()
  const [currentRole, setCurrentRole] = React.useState("")
  const [search, setSearch] = React.useState("")
  const [severityFilter, setSeverityFilter] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("OPEN")
  const [typeFilter, setTypeFilter] = React.useState("")
  const [page, setPage] = React.useState(1)

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) setCurrentRole(JSON.parse(raw)?.role_slug || "")
    } catch {}
  }, [])

  const canMutateAlerts = currentRole !== "national_policymaker"

  const { data: alerts, isLoading, isError } = useQuery({
    queryKey: ["alerts", search, severityFilter, statusFilter, typeFilter, page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(
      `/alerts?search=${search}&severity=${severityFilter}&status=${statusFilter}&type=${typeFilter}&page=${page}&limit=20`
    ).then(r => r ?? { data: [], total: 0 }),
  })

  const ackMutation = useMutation({
    mutationFn: (alertId: number) => fetchJson(`/alerts/${alertId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "ACK" }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["alerts"] }),
  })

  const closeMutation = useMutation({
    mutationFn: (alertId: number) => fetchJson(`/alerts/${alertId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "CLOSED" }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["alerts"] }),
  })

  const severityOptions = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]
  const statusOptions = ["OPEN", "ACK", "CLOSED"]
  const typeOptions = ["STOCK_LOW", "STOCK_OUT", "STOCK_OUT_PROJECTED", "ANOMALY_DEMAND", "ANOMALY_STOCK", "TRANSFER_PROPOSED", "BED_PRESSURE", "MODEL_QUALITY"]

  const severityColor = (s: string) => ({
    CRITICAL: "destructive",
    HIGH: "warning",
    MEDIUM: "info",
    LOW: "success",
    INFO: "secondary",
  }[s] || "secondary")

  const statusColor = (s: string) => ({
    OPEN: "destructive",
    ACK: "warning",
    CLOSED: "success",
  }[s] || "secondary")

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Alerts</h1>
            <p className="text-sm text-ink-muted">Monitor and manage supply chain alerts</p>
          </div>
          <div className="flex items-center gap-2 text-sm text-ink-muted">
            <Bell className="h-4 w-4" />
            <span>{alerts?.data.filter(a => a.status === "OPEN").length || 0} open alerts</span>
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                <Input
                  placeholder="Search alert message, facility, medicine..."
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(1); }}
                  className="pl-10"
                />
              </div>
              <div className="space-y-2 w-full sm:w-40">
                <Label htmlFor="status_filter">Status</Label>
                <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All statuses" /></SelectTrigger>
                  <SelectContent>
                    {statusOptions.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:w-40">
                <Label htmlFor="severity_filter">Severity</Label>
                <Select value={severityFilter} onValueChange={v => { setSeverityFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All severities" /></SelectTrigger>
                  <SelectContent>
                    {severityOptions.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="type_filter">Type</Label>
                <Select value={typeFilter} onValueChange={v => { setTypeFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All types</SelectItem>
                    {typeOptions.map(t => <SelectItem key={t} value={t}>{t.replace("_", " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Summary */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {severityOptions.map(sev => (
            <Card key={sev} className={cn(sev === "CRITICAL" && "border-destructive/30")}>
              <CardContent className="p-4 text-center">
                <p className="text-2xl font-semibold data-num text-foreground">
                  {alerts?.data.filter(a => a.severity === sev).length || 0}
                </p>
                <p className="text-xs text-ink-muted capitalize">{sev.toLowerCase()}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Alerts Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Alert List</CardTitle>
            <div className="flex items-center gap-2">
              <SourceBadge source="DERIVED" />
              <Badge variant="secondary">{alerts?.total || 0} total</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3" aria-label="Loading alerts">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : isError ? (
              <EmptyState title="Could not load alerts" description="The alert service returned an error." />
            ) : alerts && alerts.data.length > 0 ? (
              <>
                {ackMutation.isError || closeMutation.isError ? (
                  <div role="alert" className="mb-4 border-l-2 border-error bg-surface-1 p-3 text-[14px] text-ink">
                    Alert status update failed.
                  </div>
                ) : null}
                <div className="hidden overflow-auto md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-28">Severity</TableHead>
                        <TableHead className="w-28">Status</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Message</TableHead>
                        <TableHead>Facility / District</TableHead>
                        <TableHead>Source</TableHead>
                        <TableHead className="w-40">Created</TableHead>
                        <TableHead className="w-40">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {alerts.data.map((alert: any, i: number) => (
                        <TableRow key={alert.id} className={cn(i % 2 === 0 && "bg-surface-1", alert.status === "OPEN" && "font-semibold")}>
                          <TableCell>
                            <Badge variant={severityColor(alert.severity) as any} className="capitalize">
                              {alert.severity}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusColor(alert.status) as any} className="capitalize">
                              {alert.status.replace("_", " ")}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="text-[11px]">
                              {alert.alert_type.replace("_", " ")}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-xs truncate">{alert.message}</TableCell>
                          <TableCell className="text-sm text-ink-muted">
                            {alert.facility_code || alert.district_name || "—"}
                          </TableCell>
                          <TableCell>
                            <SourceBadge source={alert.created_by_source || "DERIVED"} />
                          </TableCell>
                          <TableCell className="text-xs text-ink-muted">
                            {new Date(alert.created_at).toLocaleString()}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              {!canMutateAlerts && <span className="text-[12px] text-ink-muted">View only</span>}
                              {canMutateAlerts && (
                                <>
                              {alert.status === "OPEN" && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => ackMutation.mutate(alert.id)}
                                    disabled={ackMutation.isPending}
                                    title="Acknowledge"
                                    aria-label="Acknowledge alert"
                                  >
                                    <CheckCircle className="h-4 w-4 text-primary" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => closeMutation.mutate(alert.id)}
                                    disabled={closeMutation.isPending}
                                    title="Close"
                                    aria-label="Close alert"
                                  >
                                    <XCircle className="h-4 w-4 text-ink-muted" />
                                  </Button>
                                </>
                              )}
                              {alert.status === "ACK" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => closeMutation.mutate(alert.id)}
                                  disabled={closeMutation.isPending}
                                  title="Close"
                                  aria-label="Close alert"
                                >
                                  <CheckCircle className="h-4 w-4 text-primary" />
                                </Button>
                              )}
                              {alert.status === "CLOSED" && (
                                <span className="text-xs text-ink-muted">Closed</span>
                              )}
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="space-y-3 md:hidden">
                  {alerts.data.map((alert: any) => (
                    <Card key={alert.id} className="bg-canvas">
                      <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={severityColor(alert.severity) as any}>{alert.severity}</Badge>
                          <Badge variant={statusColor(alert.status) as any}>{alert.status.replace("_", " ")}</Badge>
                          <SourceBadge source={alert.created_by_source || "DERIVED"} />
                        </div>
                        <p className="text-[14px] font-semibold text-ink">{alert.alert_type.replace("_", " ")}</p>
                        <p className="text-[14px] text-ink-muted">{alert.message}</p>
                        <p className="text-[12px] text-ink-muted">
                          {alert.facility_code || alert.district_name || "System"} · {new Date(alert.created_at).toLocaleString()}
                        </p>
                        {canMutateAlerts && alert.status === "OPEN" && (
                          <div className="flex gap-2">
                            <Button variant="outline" size="sm" className="flex-1" onClick={() => ackMutation.mutate(alert.id)} disabled={ackMutation.isPending}>
                              Acknowledge
                            </Button>
                            <Button variant="destructive" size="sm" className="flex-1" onClick={() => closeMutation.mutate(alert.id)} disabled={closeMutation.isPending}>
                              Close
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
                {/* Pagination */}
                <div className="flex items-center justify-between mt-4">
                  <p className="text-sm text-ink-muted">
                    Showing {((page - 1) * 20) + 1} to {Math.min(page * 20, alerts.total)} of {alerts.total}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
                    <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 20 >= alerts.total}>Next</Button>
                  </div>
                </div>
              </>
            ) : (
              <EmptyState
                title="No alerts found"
                description="There are no alerts matching the current filters."
                action={<Button variant="outline" onClick={() => { setSearch(""); setSeverityFilter(""); setStatusFilter("OPEN"); setTypeFilter(""); setPage(1); }}>Clear filters</Button>}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}