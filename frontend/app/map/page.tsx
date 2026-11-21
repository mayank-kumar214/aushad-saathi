"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import { MapPin, Layers, Activity, AlertTriangle, Building2, Package } from "lucide-react"
import type { MapPoint, MapViewMode } from "@/components/map-view"

const MapView = dynamic(() => import("@/components/map-view"), { ssr: false })

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const res = await fetch(`${API_BASE}${url}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options?.headers,
    },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }))
    throw new Error(err.detail || `Failed: ${res.status}`)
  }
  return res.json()
}

const TYPE_OPTIONS = ["DW", "CHC", "PHC"]

export default function MapPage() {
  const [typeFilter, setTypeFilter] = React.useState("")
  const [showOnly, setShowOnly] = React.useState("")
  const [viewMode, setViewMode] = React.useState<MapViewMode>("both")

  const { data: facilities, isLoading: facilitiesLoading } = useQuery({
    queryKey: ["facilities"],
    queryFn: () =>
      fetchJson<{ data: any[]; total: number }>("/facilities").then(
        (r) => r ?? { data: [], total: 0 }
      ),
  })

  const { data: heat } = useQuery({
    queryKey: ["stock-heat-national"],
    queryFn: () =>
      fetchJson<{ data: any[]; total: number }>(
        "/dashboards/stock-heat?scope=national"
      ).then((r) => r ?? { data: [], total: 0 }),
  })

  const points = React.useMemo<MapPoint[]>(() => {
    const statusByCode = new Map<string, any>()
    for (const row of heat?.data || []) statusByCode.set(row.facility_code, row)
    const merged: MapPoint[] = []
    for (const f of facilities?.data || []) {
      const statusRow = statusByCode.get(f.facility_code)
      if (typeFilter && f.facility_type !== typeFilter) continue
      if (showOnly && statusRow?.status !== showOnly) continue
      merged.push({
        facility_code: f.facility_code,
        name: f.name,
        facility_type: f.facility_type,
        district: f.district,
        state_code: f.state_code,
        latitude: f.latitude,
        longitude: f.longitude,
        beds_total: f.beds_total,
        operational_status: f.operational_status,
        status: statusRow?.status,
        days_of_cover: statusRow?.days_of_cover,
        stock_out: statusRow?.stock_out,
        stock_low: statusRow?.stock_low,
        medicines_tracked: statusRow?.medicines_tracked ?? f.medicines_tracked,
      })
    }
    return merged
  }, [facilities, heat, typeFilter, showOnly])

  // Computed stats
  const stats = React.useMemo(() => {
    const withCoords = points.filter(
      (p) =>
        typeof p.latitude === "number" &&
        typeof p.longitude === "number" &&
        Number.isFinite(p.latitude) &&
        Number.isFinite(p.longitude)
    )
    const stockOut = points.filter((p) => p.status === "OUT").length
    const stockLow = points.filter((p) => p.status === "LOW").length
    const stockOk = points.filter((p) => p.status === "OK").length
    const withCover = points.filter(
      (p) => typeof p.days_of_cover === "number" && p.days_of_cover !== null
    )
    const avgCover =
      withCover.length > 0
        ? Math.round(
            withCover.reduce((s, p) => s + (p.days_of_cover || 0), 0) /
              withCover.length
          )
        : 0
    const totalBeds = points.reduce((s, p) => s + (p.beds_total || 0), 0)
    const typeCounts: Record<string, number> = {}
    for (const p of facilities?.data || []) {
      typeCounts[p.facility_type] = (typeCounts[p.facility_type] || 0) + 1
    }
    return {
      total: points.length,
      withCoords: withCoords.length,
      stockOut,
      stockLow,
      stockOk,
      avgCover,
      totalBeds,
      typeCounts,
    }
  }, [points, facilities])

  return (
    <AppShell>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">Facility Map</h1>
            <p className="text-sm text-muted-foreground">
              Geospatial stock-health view of India&apos;s public-health drug supply
              network
            </p>
          </div>
          <Badge variant="info" className="text-xs">
            {facilitiesLoading
              ? "Loading…"
              : `${stats.total.toLocaleString()} facilities`}
          </Badge>
        </div>

        {/* Stats cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard
            icon={<Building2 className="h-4 w-4" />}
            label="Total Facilities"
            value={stats.total.toLocaleString()}
            sub={`${stats.withCoords.toLocaleString()} geocoded`}
          />
          <StatCard
            icon={<AlertTriangle className="h-4 w-4 text-red-500" />}
            label="Stock Out"
            value={stats.stockOut.toLocaleString()}
            variant={stats.stockOut > 0 ? "destructive" : "default"}
          />
          <StatCard
            icon={<Activity className="h-4 w-4 text-amber-500" />}
            label="Low Stock"
            value={stats.stockLow.toLocaleString()}
            variant={stats.stockLow > 0 ? "warning" : "default"}
          />
          <StatCard
            icon={<Package className="h-4 w-4 text-green-500" />}
            label="Avg Cover"
            value={`${stats.avgCover}d`}
            sub={`across ${stats.total} facilities`}
          />
        </div>

        {/* Filters + view mode */}
        <Card>
          <CardContent className="pt-4">
            <div className="flex flex-col sm:flex-row gap-4 items-end">
              <div className="space-y-2 w-full sm:w-44">
                <Label>Facility Type</Label>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    {TYPE_OPTIONS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t === "DW"
                          ? "Drug Warehouse"
                          : t === "CHC"
                            ? "Community Health Centre"
                            : "Primary Health Centre"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:w-44">
                <Label>Stock Status</Label>
                <Select value={showOnly} onValueChange={setShowOnly}>
                  <SelectTrigger>
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="OUT">Stock out</SelectItem>
                    <SelectItem value="LOW">Low stock</SelectItem>
                    <SelectItem value="OK">Adequately stocked</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:w-44">
                <Label>Map View</Label>
                <Select
                  value={viewMode}
                  onValueChange={(v) => setViewMode(v as MapViewMode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="both">Markers + Heatmap</SelectItem>
                    <SelectItem value="markers">Markers only</SelectItem>
                    <SelectItem value="heatmap">Heatmap only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground ml-auto">
                <MapPin className="h-4 w-4" />
                <span>
                  {stats.stockOut > 0 && (
                    <span className="text-red-600 font-medium">
                      {stats.stockOut} stock-outs
                    </span>
                  )}
                  {stats.stockOut > 0 && stats.stockLow > 0 && " · "}
                  {stats.stockLow > 0 && (
                    <span className="text-amber-600 font-medium">
                      {stats.stockLow} low
                    </span>
                  )}
                  {stats.stockOut === 0 && stats.stockLow === 0 && (
                    <span className="text-green-600 font-medium">All stocked</span>
                  )}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Map */}
        <Card>
          <CardContent className="pt-4">
            <MapView points={points} mode={viewMode} />
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}

// ── Stat card helper ────────────────────────────────────────────────

function StatCard({
  icon,
  label,
  value,
  sub,
  variant = "default",
}: {
  icon: React.ReactNode
  label: string
  value: string
  sub?: string
  variant?: "default" | "destructive" | "warning"
}) {
  const bgClass =
    variant === "destructive"
      ? "bg-red-50 dark:bg-red-950/30"
      : variant === "warning"
        ? "bg-amber-50 dark:bg-amber-950/30"
        : ""

  return (
    <div
      className={`rounded-lg border border-border p-3 ${bgClass}`}
    >
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
        {icon}
        {label}
      </div>
      <div className="text-xl font-semibold">{value}</div>
      {sub && (
        <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>
      )}
    </div>
  )
}
