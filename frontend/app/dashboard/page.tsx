"use client"

import * as React from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { StockHeatChart, StockHeatTable } from "@/components/charts/stock-heat"
import { AlertTriangle, Brain, Truck, Users, Mic, MapPin } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string): Promise<T> {
  const token = localStorage.getItem("access_token")
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`Failed to fetch ${url}`)
  const data = await res.json()
  return data.data ?? data
}

export default function DashboardPage() {
  const [currentRole, setCurrentRole] = React.useState("")

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) setCurrentRole(JSON.parse(raw)?.role_slug || "")
    } catch {}
  }, [])

  const canApprove = ["district_officer", "state_officer", "national_policymaker"].includes(currentRole)
  const canManage = ["district_officer", "state_officer", "national_policymaker"].includes(currentRole)
  const canViewMap = ["state_officer", "national_policymaker"].includes(currentRole)

  const overviewQuery = useQuery({
    queryKey: ["overview"],
    queryFn: () => fetchJson<any>("/dashboards/overview"),
  })
  const heatQuery = useQuery({
    queryKey: ["stock-heat"],
    queryFn: () => fetchJson<any[]>("/dashboards/stock-heat"),
  })
  const alertsQuery = useQuery({
    queryKey: ["alerts"],
    queryFn: () => fetchJson<any[]>("/alerts").then((result) => result ?? []),
  })
  const transfersQuery = useQuery({
    queryKey: ["pending-transfers"],
    queryFn: () => fetchJson<any[]>("/transfers?status=PROPOSED&limit=20"),
  })

  const alerts = Array.isArray(alertsQuery.data) ? alertsQuery.data : []
  const stockHeat = Array.isArray(heatQuery.data) ? heatQuery.data : []
  const transfers = Array.isArray(transfersQuery.data) ? transfersQuery.data : []
  const overview = overviewQuery.data

  const statCards = [
    { label: "Facilities monitored", value: overview?.total_facilities || 0 },
    { label: "Critical alerts", value: alerts.filter((alert: any) => alert.severity === "CRITICAL").length },
    { label: "High alerts", value: alerts.filter((alert: any) => alert.severity === "HIGH").length },
    { label: "Total medicines", value: overview?.total_medicines || 0 },
  ]

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="carbon-display-md text-[32px]">Dashboard</h1>
            <p className="text-[14px] text-ink-muted">Real-time supply chain overview</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <Button asChild variant="outline" size="sm">
                <Link href="/transfers"><Truck className="mr-2 h-4 w-4" />View transfers</Link>
              </Button>
            )}
            {canManage && (
              <Button asChild variant="outline" size="sm">
                <Link href="/forecasts"><Brain className="mr-2 h-4 w-4" />Run forecast</Link>
              </Button>
            )}
          </div>
        </div>

        {/* 1. Alert queue */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Alert queue</CardTitle>
            <SourceBadge source="DERIVED" />
          </CardHeader>
          <CardContent>
            {alertsQuery.isLoading ? (
              <div className="space-y-3"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
            ) : alertsQuery.isError ? (
              <EmptyState title="Could not load alerts" description="The alert service returned an error." />
            ) : alerts.length > 0 ? (
              <div className="divide-y divide-hairline border-y border-hairline">
                {alerts.slice(0, 8).map((alert: any) => (
                  <div key={alert.id} className="flex items-start gap-3 py-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-error" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={alert.severity === "CRITICAL" ? "destructive" : alert.severity === "HIGH" ? "warning" : "secondary"}>
                          {alert.severity}
                        </Badge>
                        <p className="text-[14px] font-semibold text-ink">{alert.alert_type?.replace("_", " ")}</p>
                      </div>
                      <p className="mt-1 truncate text-[14px] text-ink-muted">{alert.message}</p>
                      <p className="mt-1 text-[12px] text-ink-muted">
                        {alert.facility_code || alert.district_name || "System"} · {new Date(alert.created_at).toLocaleString()}
                      </p>
                    </div>
                    <Button asChild variant="ghost" size="sm"><Link href="/alerts">View</Link></Button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No open alerts" description="No active supply alerts are in the current scope." action={<Button asChild variant="outline"><Link href="/alerts">View alerts</Link></Button>} />
            )}
          </CardContent>
        </Card>

        {/* 2. Pending approvals */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Pending approvals</CardTitle>
            <SourceBadge source="OPERATIONAL" />
          </CardHeader>
          <CardContent>
            {canApprove ? (
              transfersQuery.isLoading ? (
                <div className="space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
              ) : transfersQuery.isError ? (
                <EmptyState title="Could not load approvals" description="The transfer service returned an error." />
              ) : transfers.length > 0 ? (
                <div className="divide-y divide-hairline border-y border-hairline">
                  {transfers.slice(0, 6).map((transfer: any) => (
                    <div key={transfer.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-[14px] font-semibold">{transfer.from_facility_code} → {transfer.to_facility_code}</p>
                        <p className="text-[12px] text-ink-muted">{transfer.medicine_code} · {transfer.quantity.toLocaleString()} units</p>
                      </div>
                      <Button asChild variant="outline" size="sm"><Link href="/transfers">Review</Link></Button>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="No pending approvals" description="No proposed transfers need review." />
              )
            ) : (
              <EmptyState title="Approval permission required" description="Transfer approval is available to district and state officers." />
            )}
          </CardContent>
        </Card>

        {/* 3. Map summary */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Facility stock map</CardTitle>
            <SourceBadge source="SIMULATED" />
          </CardHeader>
          <CardContent>
            {heatQuery.isLoading ? (
              <Skeleton className="h-48 w-full" />
            ) : heatQuery.isError ? (
              <EmptyState title="Could not load map data" description="The facility stock service returned an error." />
            ) : canViewMap ? (
              stockHeat.length > 0 ? (
                <StockHeatChart data={stockHeat.map((facility: any) => ({
                  facility: facility.facility_code,
                  stockLevel: facility.days_of_cover !== null ? Math.min(100, Math.max(0, (facility.days_of_cover / 30) * 100)) : 0,
                  color: facility.days_of_cover === null ? "var(--ink-muted)" : facility.days_of_cover <= 7 ? "var(--error)" : facility.days_of_cover <= 14 ? "var(--warning)" : "var(--success)",
                }))} />
              ) : (
                <EmptyState title="No facility map data" description="No stock locations are available for this scope." />
              )
            ) : (
              <EmptyState title="Map permission required" description="The facility map is available to state and national roles." />
            )}
          </CardContent>
        </Card>

        {/* 4. KPI strip */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>KPI summary</CardTitle>
            <SourceBadge source="DERIVED" />
          </CardHeader>
          <CardContent>
            {overviewQuery.isLoading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-24 w-full" />)}</div>
            ) : overviewQuery.isError ? (
              <EmptyState title="Could not load KPI summary" description="The dashboard service returned an error." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {statCards.map((stat) => (
                  <Card key={stat.label} className="rounded-[8px]">
                    <CardContent className="p-4">
                      <p className="text-[14px] text-ink-muted">{stat.label}</p>
                      <p className="mt-1 text-[32px] font-normal tabular-nums text-ink">{stat.value}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Facility stock details</CardTitle>
              <SourceBadge source="SIMULATED" />
            </CardHeader>
            <CardContent>
              {heatQuery.isLoading ? <Skeleton className="h-64 w-full" /> :
                heatQuery.isError ? <EmptyState title="Could not load facility stock" description="The stock service returned an error." /> :
                stockHeat.length > 0 ? <StockHeatTable data={stockHeat} /> :
                <EmptyState title="No facility stock data" description="No records are available in the current scope." />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Quick actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {["pharmacist", "asha"].includes(currentRole) && (
                <QuickAction icon={Mic} label="Log voice report" href="/voice" description="Permitted role" />
              )}
              {canManage && (
                <QuickAction icon={Truck} label="Review transfers" href="/transfers" description="District officer+" />
              )}
              {canManage && (
                <QuickAction icon={Brain} label="Run forecast" href="/forecasts" description="District officer+" />
              )}
              {currentRole && (
                <QuickAction icon={Users} label="Log footfall" href="/operational" description="Permitted scope" />
              )}
              {canViewMap && (
                <QuickAction icon={MapPin} label="View facility map" href="/map" description="State/national" />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}

function QuickAction({
  icon: Icon,
  label,
  href,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  href: string
  description: string
}) {
  return (
    <Link href={href} className="flex min-h-12 items-center gap-3 border border-hairline px-3 py-2 text-ink hover:bg-surface-1">
      <Icon className="h-5 w-5 shrink-0 text-primary" />
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold">{label}</span>
        <span className="block text-[12px] text-ink-muted">{description}</span>
      </span>
    </Link>
  )
}
