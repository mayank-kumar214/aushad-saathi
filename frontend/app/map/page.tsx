"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AlertTriangle, Building2 } from "lucide-react"
import type { MapPoint, MapViewMode } from "@/components/map-view"

const MapView = dynamic(() => import("@/components/map-view"), { ssr: false })
const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) throw new Error(`Request failed: ${response.status}`)
  return response.json()
}

export default function MapPage() {
  const [typeFilter, setTypeFilter] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("")
  const [viewMode, setViewMode] = React.useState<MapViewMode>("both")

  const facilitiesQuery = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then((result) => result ?? { data: [] }),
  })
  const heatQuery = useQuery({
    queryKey: ["stock-heat-national"],
    queryFn: () => fetchJson<{ data: any[] }>("/dashboards/stock-heat?scope=national").then((result) => result ?? { data: [] }),
  })

  const facilities = facilitiesQuery.data?.data ?? []
  const heat = heatQuery.data?.data ?? []
  const statusByCode = new Map(heat.map((row: any) => [row.facility_code, row]))

  const points: MapPoint[] = facilities
    .filter((facility: any) => !typeFilter || facility.facility_type === typeFilter)
    .map((facility: any) => {
      const stock = statusByCode.get(facility.facility_code)
      return {
        facility_code: facility.facility_code,
        name: facility.name,
        facility_type: facility.facility_type,
        district: facility.district,
        state_code: facility.state_code,
        latitude: facility.latitude,
        longitude: facility.longitude,
        beds_total: facility.beds_total,
        operational_status: facility.operational_status,
        status: stock?.status,
        days_of_cover: stock?.days_of_cover,
        stock_out: stock?.stock_out,
        stock_low: stock?.stock_low,
        medicines_tracked: stock?.medicines_tracked ?? facility.medicines_tracked,
      }
    })
    .filter((point: MapPoint) => !statusFilter || point.status === statusFilter)

  const geocoded = points.filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude))
  const stockOut = points.filter((point) => point.status === "OUT").length
  const stockLow = points.filter((point) => point.status === "LOW").length

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><h1 className="carbon-display-md text-[32px]">Facility Map</h1><p className="text-[14px] text-ink-muted">Geospatial stock-health summary</p></div>
          <div className="flex items-center gap-2"><SourceBadge source="SIMULATED" /><Badge variant="secondary">{points.length} facilities</Badge></div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card><CardContent className="p-4"><Building2 className="h-4 w-4 text-primary" /><p className="mt-2 text-[12px] text-ink-muted">Facilities</p><p className="text-[24px] tabular-nums">{points.length}</p></CardContent></Card>
          <Card><CardContent className="p-4"><AlertTriangle className="h-4 w-4 text-error" /><p className="mt-2 text-[12px] text-ink-muted">Stock out</p><p className="text-[24px] tabular-nums">{stockOut}</p></CardContent></Card>
          <Card><CardContent className="p-4"><AlertTriangle className="h-4 w-4 text-warning" /><p className="mt-2 text-[12px] text-ink-muted">Low stock</p><p className="text-[24px] tabular-nums">{stockLow}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-[12px] text-ink-muted">Geocoded</p><p className="text-[24px] tabular-nums">{geocoded.length}</p></CardContent></Card>
        </div>

        <Card>
          <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
            <div className="space-y-2"><Label>Facility type</Label><Select value={typeFilter} onValueChange={setTypeFilter}><SelectTrigger><SelectValue placeholder="All types" /></SelectTrigger><SelectContent><SelectItem value="">All types</SelectItem>{["DW", "CHC", "PHC"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Stock status</Label><Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger><SelectValue placeholder="All statuses" /></SelectTrigger><SelectContent><SelectItem value="">All statuses</SelectItem><SelectItem value="OUT">Stock out</SelectItem><SelectItem value="LOW">Low stock</SelectItem><SelectItem value="OK">Healthy</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Map view</Label><Select value={viewMode} onValueChange={(value) => setViewMode(value as MapViewMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="both">Markers</SelectItem><SelectItem value="markers">Markers only</SelectItem><SelectItem value="heatmap">Heatmap fallback</SelectItem></SelectContent></Select></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Map summary</CardTitle><SourceBadge source="SIMULATED" /></CardHeader>
          <CardContent>
            {facilitiesQuery.isLoading || heatQuery.isLoading ? <Skeleton className="h-[420px] w-full" /> :
              facilitiesQuery.isError || heatQuery.isError ? <EmptyState title="Could not load map data" description="The facility or stock service returned an error." /> :
              points.length ? <MapView points={points} mode={viewMode} height="420px" /> :
              <EmptyState title="No facilities match" description="Change the facility type or stock status filter." />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Facility summary table</CardTitle><SourceBadge source="DERIVED" /></CardHeader>
          <CardContent>
            {points.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-[12px]">
                  <thead><tr className="border-b border-hairline text-left text-ink-muted"><th className="p-3">Facility</th><th className="p-3">Type</th><th className="p-3">District</th><th className="p-3">Days of cover</th><th className="p-3">Status</th><th className="p-3">Coordinates</th></tr></thead>
                  <tbody>{points.map((point) => (
                    <tr key={point.facility_code} className="border-b border-hairline"><td className="p-3 font-semibold">{point.name}<br /><span className="text-ink-muted">{point.facility_code}</span></td><td className="p-3">{point.facility_type}</td><td className="p-3">{point.district || "—"}</td><td className="p-3 tabular-nums">{point.days_of_cover ?? "—"}</td><td className="p-3"><Badge variant={point.status === "OUT" ? "destructive" : point.status === "LOW" ? "warning" : "success"}>{point.status === "OUT" ? "Stock out" : point.status === "LOW" ? "Low" : "Healthy"}</Badge></td><td className="p-3 text-ink-muted">{Number.isFinite(point.latitude) ? `${point.latitude.toFixed(3)}, ${point.longitude.toFixed(3)}` : "Unavailable"}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <EmptyState title="No map summary" description="There are no matching facility records." />}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
