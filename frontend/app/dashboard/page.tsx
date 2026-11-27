"use client"

import * as React from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  Mic,
  Package,
  Plus,
  Truck,
  Users,
  X,
} from "lucide-react"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { StockHeatChart, StockHeatTable } from "@/components/charts/stock-heat"
import { Button } from "@/components/ui/button"
import { getRoleCapabilities, getRoleMeta } from "@/lib/rbac"

const MapView = dynamic(() => import("@/components/map-view"), {
  ssr: false,
  loading: () => <Skeleton className="h-[280px] w-full rounded-xl" />,
})

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options?.headers,
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }))
    throw new Error(err.detail || `Failed: ${res.status}`)
  }
  return res.json()
}

export default function DashboardPage() {
  const queryClient = useQueryClient()
  const [user, setUser] = React.useState<any>(null)
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) setUser(JSON.parse(raw))
    } catch {
      /* ignore */
    } finally {
      setReady(true)
    }
  }, [])

  const roleSlug = user?.role_slug as string | undefined
  // PHC accounts share a role slug, but each account has a different data scope.
  const accountScope = user?.id ?? user?.username ?? roleSlug
  const roleMeta = getRoleMeta(roleSlug)
  const caps = getRoleCapabilities(roleSlug)

  const overviewQuery = useQuery({
    queryKey: ["overview", roleSlug, accountScope],
    enabled: ready && caps.canViewDashboard,
    queryFn: () => fetchJson<{ data: any }>("/dashboards/overview").then((r) => r.data),
  })

  const alertsQuery = useQuery({
    queryKey: ["alerts", "open", roleSlug, accountScope],
    enabled: ready && caps.canViewDashboard,
    queryFn: () => fetchJson<{ data: any[] }>("/alerts?status=OPEN&limit=8").then((r) => r.data),
  })

  const transfersQuery = useQuery({
    queryKey: ["transfers", "proposed", roleSlug, accountScope],
    enabled: ready && caps.canViewTransfers,
    queryFn: () =>
      fetchJson<{ data: any[] }>("/transfers?status=PROPOSED&limit=6").then((r) => r.data),
  })

  const facilitiesQuery = useQuery({
    queryKey: ["facilities", roleSlug, accountScope],
    enabled: ready && caps.canViewDashboard,
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then((r) => r.data),
  })

  const balancesQuery = useQuery({
    queryKey: ["dashboard-balances", roleSlug, accountScope],
    enabled: ready && caps.canViewDashboard,
    queryFn: () => fetchJson<{ data: any[] }>("/inventory/balances?limit=25").then((r) => r.data),
  })

  const stockHeatQuery = useQuery({
    queryKey: ["dashboard-stock-heat", roleSlug, accountScope],
    enabled: ready && caps.canViewMap,
    queryFn: () => fetchJson<{ data: any[] }>("/dashboards/stock-heat").then((r) => r.data ?? []),
  })

  const transferAction = useMutation({
    mutationFn: ({ id, action, note }: { id: number; action: string; note?: string }) =>
      fetchJson(`/transfers/${id}/${action}`, {
        method: "POST",
        ...(note ? { body: JSON.stringify({ action: action.toUpperCase(), note }) } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transfers"] })
      queryClient.invalidateQueries({ queryKey: ["overview"] })
    },
  })

  const overview = overviewQuery.data
  const alerts = alertsQuery.data ?? []
  const transfers = transfersQuery.data ?? []
  const facilities = facilitiesQuery.data ?? []
  const balances = balancesQuery.data ?? []

  const stockHeatData = React.useMemo(() => {
    const grouped = new Map<string, { total: number; healthy: number }>()
    for (const row of balances) {
      const code = row.facility_code || "PHC"
      const current = grouped.get(code) ?? { total: 0, healthy: 0 }
      current.total += 1
      if (row.status === "HEALTHY") current.healthy += 1
      grouped.set(code, current)
    }
    const entries = Array.from(grouped.entries()).slice(0, 6)
    if (entries.length > 0) {
      return entries.map(([facility, stat]) => {
        const pct = Math.round((stat.healthy / Math.max(stat.total, 1)) * 100)
        return {
          facility,
          stockLevel: pct,
          color: pct >= 70 ? "#0a6c64" : pct >= 40 ? "#b45309" : "#dc2626",
        }
      })
    }
    return facilities.slice(0, 6).map((f: any) => ({
      facility: f.facility_code || f.name,
      stockLevel: 76,
      color: "#0a6c64",
    }))
  }, [balances, facilities])

  const tableFacilities = React.useMemo(() => {
    const byFacility = new Map<string, { units: number; out: number; low: number }>()
    for (const row of balances) {
      const code = row.facility_code
      const curr = byFacility.get(code) ?? { units: 0, out: 0, low: 0 }
      curr.units += Number(row.stock_on_hand || 0)
      if (row.status === "OUT") curr.out += 1
      else if (row.status === "LOW") curr.low += 1
      byFacility.set(code, curr)
    }
    return facilities.slice(0, 8).map((f: any) => {
      const stats = byFacility.get(f.facility_code)
      const status =
        stats && stats.out > 0 ? "OUT" : stats && stats.low > 0 ? "LOW" : "HEALTHY"
      return {
        facility: f.name || f.facility_code,
        facility_type: f.facility_type || "PHC",
        district: f.district_name || user?.district_name || "Nagpur",
        balance: stats?.units ?? 0,
        status,
      }
    })
  }, [balances, facilities, user?.district_name])

  const lowStockBalances = React.useMemo(
    () => balances.filter((b: any) => b.status === "OUT" || b.status === "LOW").slice(0, 5),
    [balances]
  )

  const mapPoints = React.useMemo(() => {
    const heatByCode = new Map((stockHeatQuery.data ?? []).map((row: any) => [row.facility_code, row]))
    return facilities
      .filter((f: any) => Number.isFinite(Number(f.latitude)) && Number.isFinite(Number(f.longitude)))
      .map((f: any) => {
        const h = heatByCode.get(f.facility_code)
        return {
          facility_code: f.facility_code,
          name: f.name,
          facility_type: f.facility_type,
          district: f.district_name || null,
          state_code: f.state_code || null,
          latitude: Number(f.latitude),
          longitude: Number(f.longitude),
          beds_total: f.beds_total,
          status: h?.status || "HEALTHY",
          days_of_cover: h?.days_of_cover ?? null,
          medicines_tracked: h?.medicines_tracked ?? 0,
        }
      })
  }, [facilities, stockHeatQuery.data])

  const stockOutCount = overview?.stock_out_series ?? lowStockBalances.filter((b: any) => b.status === "OUT").length
  const lowStockCount = overview?.stock_low_series ?? lowStockBalances.filter((b: any) => b.status === "LOW").length
  const openAlertsCount = overview?.open_stock_alerts ?? alerts.length

  const kpis = [
    {
      label: "Active Facilities",
      value: overview?.total_facilities ?? facilities.length,
      detail: roleMeta?.scopeLabel || "Current scope",
      tone: "default" as const,
    },
    {
      label: "Stock-out Items",
      value: stockOutCount,
      detail: `${lowStockCount} approaching reorder threshold`,
      tone: stockOutCount > 0 ? ("error" as const) : ("default" as const),
    },
    {
      label: "Open Alerts",
      value: openAlertsCount,
      detail: "Ranked by clinical severity",
      tone: openAlertsCount > 0 ? ("warning" as const) : ("default" as const),
    },
    caps.canViewTransfers
      ? {
          label: "Pending Transfers",
          value: transfers.length,
          detail: caps.canApproveTransfer
            ? "Ready for officer decision"
            : "Active redistribution queue",
          tone: "default" as const,
        }
      : {
          label: "Low Stock Watch",
          value: lowStockCount,
          detail: "Essential medicines below safety buffer",
          tone: lowStockCount > 0 ? ("warning" as const) : ("default" as const),
        },
  ]

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Executive Role-Tailored Header */}
        <section className="flex flex-col justify-between gap-5 border-b border-hairline pb-7 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary">
              {roleMeta?.label || "Command Overview"}
              {user?.facility_name
                ? ` · ${user.facility_name}`
                : user?.district_name
                  ? ` · ${user.district_name}`
                  : ""}
            </p>
            <h1 className="mt-2 font-display text-[clamp(1.75rem,2.8vw,2.35rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-ink">
              {roleMeta?.workspaceHeadline || "Supply Overview"}
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
              {roleMeta?.workspaceSubheadline ||
                "Monitor live stock balances, clinical alerts, and facility readiness."}
            </p>
          </div>

          {/* Role-Specific Primary Actions (Max 2, strictly permitted) */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {caps.canLogMovement && !caps.canApproveTransfer && (
              <>
                <Button asChild variant="outline" className="rounded-xl">
                  <Link href="/voice">
                    <Mic className="h-4 w-4" />
                    Voice report
                  </Link>
                </Button>
                <Button asChild className="rounded-xl">
                  <Link href="/inventory">
                    <Plus className="h-4 w-4" />
                    Log movement
                  </Link>
                </Button>
              </>
            )}
            {caps.canApproveTransfer && (
              <>
                <Button asChild variant="outline" className="rounded-xl">
                  <Link href="/forecasts">View forecasts</Link>
                </Button>
                <Button asChild className="rounded-xl">
                  <Link href="/transfers">
                    <Truck className="h-4 w-4" />
                    Review transfers
                  </Link>
                </Button>
              </>
            )}
            {!caps.canLogMovement && !caps.canApproveTransfer && caps.canViewMap && (
              <>
                <Button asChild variant="outline" className="rounded-xl">
                  <Link href="/forecasts">Demand forecasts</Link>
                </Button>
                <Button asChild className="rounded-xl">
                  <Link href="/map">Open facility map</Link>
                </Button>
              </>
            )}
          </div>
        </section>

        {/* Single-Elevation 4-Column KPI Strip */}
        <section aria-label="Key supply metrics">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-hairline bg-canvas px-6 py-5 transition-colors hover:border-hairline-strong"
              >
                <p className="text-[12px] font-medium text-ink-muted">{kpi.label}</p>
                {overviewQuery.isLoading ? (
                  <Skeleton className="mt-3 h-9 w-20" />
                ) : (
                  <p
                    className={`mt-2.5 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums ${
                      kpi.tone === "error"
                        ? "text-error"
                        : kpi.tone === "warning"
                          ? "text-warning"
                          : "text-ink"
                    }`}
                  >
                    {Number(kpi.value ?? 0).toLocaleString()}
                  </p>
                )}
                <p className="mt-2.5 text-[12px] text-ink-subtle">{kpi.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Primary Operational Grid */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Priority Alert Queue */}
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-hairline pb-4">
              <div>
                <CardTitle>Priority Alert Queue</CardTitle>
                <CardDescription className="mt-0.5">
                  Active shortages and supply warnings sorted by severity
                </CardDescription>
              </div>
              <Link
                href="/alerts"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline whitespace-nowrap"
              >
                All alerts
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="pt-2">
              {alertsQuery.isLoading ? (
                <div className="space-y-3 py-4">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : alerts.length > 0 ? (
                <div className="divide-y divide-hairline">
                  {alerts.slice(0, 6).map((alert: any) => (
                    <div
                      key={alert.id}
                      className="flex items-start justify-between gap-4 py-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              alert.severity === "CRITICAL"
                                ? "destructive"
                                : alert.severity === "HIGH"
                                  ? "warning"
                                  : "secondary"
                            }
                          >
                            {alert.severity}
                          </Badge>
                          <span className="truncate text-[12px] text-ink-subtle">
                            {alert.facility_code || alert.facility_name}
                            {alert.medicine_code ? ` · ${alert.medicine_code}` : ""}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[14px] font-medium text-ink leading-snug">
                          {alert.message}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-ink-subtle tabular-nums">
                        {alert.created_at
                          ? new Date(alert.created_at).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                            })
                          : ""}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6">
                  <EmptyState
                    title="No open alerts"
                    description="All essential medicines in your scope are currently above critical thresholds."
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right Column: Role-Tailored Action Panel */}
          <Card className="lg:col-span-5">
            {caps.canViewTransfers ? (
              <>
                <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-hairline pb-4">
                  <div>
                    <CardTitle>
                      {caps.canApproveTransfer ? "Pending Approvals" : "Active Redistribution Queue"}
                    </CardTitle>
                    <CardDescription className="mt-0.5">
                      {caps.canApproveTransfer
                        ? "Proposed transfers awaiting officer sign-off"
                        : "Inter-facility transfers across the network"}
                    </CardDescription>
                  </div>
                  <Link
                    href="/transfers"
                    className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline whitespace-nowrap"
                  >
                    Manage
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </CardHeader>
                <CardContent className="pt-2">
                  {transfersQuery.isLoading ? (
                    <div className="space-y-3 py-4">
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ) : transfers.length > 0 ? (
                    <div className="divide-y divide-hairline">
                      {transfers.slice(0, 5).map((transfer: any) => (
                        <div key={transfer.id} className="space-y-2.5 py-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[14px] font-medium text-ink">
                                {transfer.from_facility_code}{" "}
                                <span className="text-ink-subtle">→</span>{" "}
                                {transfer.to_facility_code}
                              </p>
                              <p className="mt-0.5 text-[12px] text-ink-muted">
                                {transfer.medicine_name || transfer.medicine_code} ·{" "}
                                <span className="font-mono font-medium text-ink tabular-nums">
                                  {Number(transfer.quantity || 0).toLocaleString()} units
                                </span>
                              </p>
                            </div>
                            <Badge
                              variant={
                                transfer.priority === "CRITICAL"
                                  ? "destructive"
                                  : transfer.priority === "HIGH"
                                    ? "warning"
                                    : "info"
                              }
                            >
                              {transfer.priority}
                            </Badge>
                          </div>

                          {caps.canApproveTransfer && (
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                className="h-8 rounded-lg px-3 text-[12px]"
                                disabled={transferAction.isPending}
                                onClick={() =>
                                  transferAction.mutate({ id: transfer.id, action: "approved" })
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 rounded-lg px-3 text-[12px]"
                                disabled={transferAction.isPending}
                                onClick={() =>
                                  transferAction.mutate({
                                    id: transfer.id,
                                    action: "rejected",
                                    note: "Deferred from dashboard review",
                                  })
                                }
                              >
                                <X className="h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-6">
                      <EmptyState
                        title="No pending transfers"
                        description="No redistribution proposals are waiting in this scope."
                      />
                    </div>
                  )}
                </CardContent>
              </>
            ) : (
              /* Pharmacist Facility Action & Watchlist Panel (zero permission-error placeholders!) */
              <>
                <CardHeader className="border-b border-hairline pb-4">
                  <CardTitle>Facility Dispensary Actions</CardTitle>
                  <CardDescription className="mt-0.5">
                    Daily workflows available for {user?.facility_name || "your clinic"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
                  <div className="space-y-2">
                    <Link
                      href="/inventory"
                      className="flex items-center justify-between rounded-xl border border-hairline px-4 py-3.5 transition-colors hover:bg-surface-1/70"
                    >
                      <div className="flex items-center gap-3">
                        <Package className="h-4 w-4 text-primary" />
                        <div>
                          <p className="text-[14px] font-medium text-ink">Record stock movement</p>
                          <p className="text-[12px] text-ink-muted">Log dispensed packs or new receipts</p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-ink-subtle" />
                    </Link>

                    <Link
                      href="/operational"
                      className="flex items-center justify-between rounded-xl border border-hairline px-4 py-3.5 transition-colors hover:bg-surface-1/70"
                    >
                      <div className="flex items-center gap-3">
                        <Users className="h-4 w-4 text-primary" />
                        <div>
                          <p className="text-[14px] font-medium text-ink">Daily operational log</p>
                          <p className="text-[12px] text-ink-muted">OPD footfall, staff shifts, bed count</p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-ink-subtle" />
                    </Link>

                    <Link
                      href="/voice"
                      className="flex items-center justify-between rounded-xl border border-hairline px-4 py-3.5 transition-colors hover:bg-surface-1/70"
                    >
                      <div className="flex items-center gap-3">
                        <Mic className="h-4 w-4 text-primary" />
                        <div>
                          <p className="text-[14px] font-medium text-ink">Hindi / English voice report</p>
                          <p className="text-[12px] text-ink-muted">Speak updates to extract stock items</p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-ink-subtle" />
                    </Link>
                  </div>

                  {lowStockBalances.length > 0 && (
                    <div className="border-t border-hairline pt-4">
                      <p className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                        Needs Replenishment
                      </p>
                      <div className="divide-y divide-hairline">
                        {lowStockBalances.map((row: any) => (
                          <div
                            key={`${row.facility_code}-${row.medicine_code}`}
                            className="flex items-center justify-between py-2.5 text-[13px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <AlertTriangle
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  row.status === "OUT" ? "text-error" : "text-warning"
                                }`}
                              />
                              <span className="truncate font-medium text-ink">
                                {row.medicine_name || row.medicine_code}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink-muted">
                              {row.stock_on_hand} {row.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </>
            )}
          </Card>
        </section>

        {/* Secondary Analytics & Spatial Readiness */}
        <section className={caps.canViewMap ? "grid gap-6 lg:grid-cols-12" : "space-y-6"}>
          <Card className={caps.canViewMap ? "lg:col-span-6" : ""}>
            <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-hairline pb-4">
              <div>
                <CardTitle>Facility Stock Readiness</CardTitle>
                <CardDescription className="mt-0.5">
                  Percentage of essential medicines above reorder threshold
                </CardDescription>
              </div>
              <SourceBadge source="OPERATIONAL" />
            </CardHeader>
            <CardContent className="pt-5">
              {balancesQuery.isLoading ? (
                <Skeleton className="h-[280px] w-full" />
              ) : stockHeatData.length > 0 ? (
                <StockHeatChart data={stockHeatData} />
              ) : (
                <EmptyState
                  title="No readiness metrics yet"
                  description="Stock balances will populate once facilities report inventory."
                />
              )}
            </CardContent>
          </Card>

          {caps.canViewMap && (
            <Card className="lg:col-span-6">
              <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-hairline pb-4">
                <div>
                  <CardTitle>Geospatial Readiness Map</CardTitle>
                  <CardDescription className="mt-0.5">
                    Live regional status across reporting health centres
                  </CardDescription>
                </div>
                <Link
                  href="/map"
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline whitespace-nowrap"
                >
                  Full map
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="pt-5">
                {stockHeatQuery.isLoading || facilitiesQuery.isLoading ? (
                  <Skeleton className="h-[280px] w-full rounded-xl" />
                ) : (
                  <MapView points={mapPoints} height="280px" />
                )}
              </CardContent>
            </Card>
          )}
        </section>

        {/* Facility Stock Ledger Summary */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-hairline pb-4">
            <div>
              <CardTitle>Facility Inventory Summary</CardTitle>
              <CardDescription className="mt-0.5">
                Current on-hand units and stock health across facilities in scope
              </CardDescription>
            </div>
            <SourceBadge source="OPERATIONAL" />
          </CardHeader>
          <CardContent className="p-0">
            {facilitiesQuery.isLoading ? (
              <div className="space-y-3 p-6">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : tableFacilities.length > 0 ? (
              <StockHeatTable data={tableFacilities} />
            ) : (
              <div className="p-6">
                <EmptyState
                  title="No facilities found"
                  description="No health centres are assigned to the active scope."
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
