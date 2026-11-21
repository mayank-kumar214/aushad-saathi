"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { StockHeatChart, StockHeatTable } from "@/components/charts/stock-heat"
import { Package, AlertTriangle, TrendingUp, TrendingDown, Truck, Brain, Users, MapPin, Mic } from "lucide-react"
import { cn } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string): Promise<T> {
  const token = localStorage.getItem("access_token")
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`Failed to fetch ${url}`)
  const data = await res.json()
  // Backend returns envelope { data: ..., total: ... } - unwrap data field
  return data.data ?? data
}

export default function DashboardPage() {
  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ["overview"],
    queryFn: () => fetchJson<any>("/dashboards/overview"),
  })

  const { data: stockHeat, isLoading: heatLoading } = useQuery({
    queryKey: ["stock-heat"],
    queryFn: () => fetchJson<any[]>("/dashboards/stock-heat"),
  })

  const { data: trends, isLoading: trendsLoading } = useQuery({
    queryKey: ["trends"],
    queryFn: () => fetchJson<any[]>("/dashboards/trends"),
  })

  const { data: alerts = [] } = useQuery({
    queryKey: ["alerts"],
    queryFn: () => fetchJson<any[]>("/alerts").then(r => r ?? []),
  })

  const criticalAlerts = alerts?.filter(a => a.severity === "CRITICAL")?.length || 0
  const highAlerts = alerts?.filter(a => a.severity === "HIGH")?.length || 0
  const totalAlerts = alerts?.length || 0

  const statCards = [
    {
      label: "Facilities Monitored",
      value: overview?.total_facilities || 0,
      icon: Package,
      trend: null,
    },
    {
      label: "Critical Alerts",
      value: criticalAlerts,
      icon: AlertTriangle,
      trend: null,
      variant: "destructive" as const,
    },
    {
      label: "High Alerts",
      value: highAlerts,
      icon: TrendingUp,
      trend: null,
      variant: "warning" as const,
    },
    {
      label: "Total Medicines",
      value: overview?.total_medicines || 0,
      icon: Brain,
      trend: null,
    },
  ]

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Dashboard</h1>
            <p className="text-sm text-muted-foreground">Real-time supply chain overview</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm">
              <Truck className="h-4 w-4 mr-2" />
              View Transfers
            </Button>
            <Button variant="outline" size="sm">
              <Brain className="h-4 w-4 mr-2" />
              Run Forecast
            </Button>
          </div>
        </div>

        {/* KPI Stats */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((stat, i) => (
            <Card key={i} className={cn(stat.variant === "destructive" && "border-destructive/30")}>
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{stat.label}</p>
                    <p className="text-3xl font-bold data-num mt-1">{stat.value}</p>
                  </div>
                  <div className={cn(
                    "p-2 rounded-lg",
                    stat.variant === "destructive" && "bg-destructive/10",
                    stat.variant === "warning" && "bg-amber-100",
                    !stat.variant && "bg-primary/10"
                  )}>
                    <stat.icon className={cn(
                      "h-5 w-5",
                      stat.variant === "destructive" && "text-destructive",
                      stat.variant === "warning" && "text-amber-600",
                      !stat.variant && "text-primary"
                    )} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Main grid */}
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Left column */}
          <div className="space-y-6">
            {/* Stock Heatmap */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Stock Health by Facility</CardTitle>
                <Badge variant="info">SIMULATED</Badge>
              </CardHeader>
              <CardContent>
                {heatLoading ? (
                  <div className="h-[300px] flex items-center justify-center text-muted-foreground">Loading...</div>
                ) : stockHeat ? (
                  <StockHeatChart data={stockHeat.map((f: any) => ({
                    facility: f.facility_code,
                    stockLevel: f.days_of_cover !== null ? Math.min(100, Math.max(0, (f.days_of_cover / 30) * 100)) : 0,
                    color: f.days_of_cover === null ? "#94a3b8" :
                      f.days_of_cover <= 0 ? "#c0392b" :
                      f.days_of_cover <= 7 ? "#c77700" :
                      f.days_of_cover <= 14 ? "#0e7490" : "#1a7f4b",
                  }))} />
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-muted-foreground">No data</div>
                )}
              </CardContent>
            </Card>

            {/* Stock Heat Table */}
            <Card>
              <CardHeader>
                <CardTitle>Facility Stock Details</CardTitle>
              </CardHeader>
              <CardContent>
                {heatLoading ? (
                  <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>
                ) : stockHeat ? (
                  <StockHeatTable data={stockHeat} />
                ) : (
                  <div className="h-64 flex items-center justify-center text-muted-foreground">No data</div>
                )}
              </CardContent>
            </Card>

            {/* Trends */}
            <Card>
              <CardHeader>
                <CardTitle>Dispense & Receipt Trends (30 days)</CardTitle>
              </CardHeader>
              <CardContent>
                {trendsLoading ? (
                  <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>
                ) : trends ? (
                  <TrendsChart data={trends} />
                ) : (
                  <div className="h-64 flex items-center justify-center text-muted-foreground">No data</div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right column */}
          <div className="space-y-6">
            {/* Recent Alerts */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Recent Alerts</CardTitle>
                <Badge variant={criticalAlerts > 0 ? "destructive" : highAlerts > 0 ? "warning" : "success"}>
                  {totalAlerts} total
                </Badge>
              </CardHeader>
              <CardContent>
                {alerts && alerts.length > 0 ? (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {alerts.slice(0, 10).map((alert: any) => (
                      <AlertRow key={alert.id} alert={alert} />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-8">No alerts</p>
                )}
              </CardContent>
            </Card>

            {/* Quick Actions */}
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <QuickAction icon={Mic} label="Log Voice Report" href="/voice" desc="ASHA / Pharmacist" />
                <QuickAction icon={Truck} label="Propose Transfer" href="/transfers" desc="District Officer+" />
                <QuickAction icon={Brain} label="Run Forecast" href="/forecasts" desc="District Officer+" />
                <QuickAction icon={Users} label="Log Footfall" href="/operational" desc="All roles" />
                <QuickAction icon={MapPin} label="View Facility Map" href="/map" desc="State/National" />
              </CardContent>
            </Card>

            {/* System Status */}
            <Card>
              <CardHeader>
                <CardTitle>System Status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <StatusRow label="Backend API" status="healthy" detail="v0.1.0" />
                <StatusRow label="AI Engine" status="healthy" detail="StatsForecast + OR-Tools" />
                <StatusRow label="Voice Engine" status="healthy" detail="Whisper + Gemini + edge-tts" />
                <StatusRow label="Database" status="healthy" detail="Supabase PostgreSQL 17.6" />
                <StatusRow label="Cache" status="healthy" detail="Upstash Redis" />
                <StatusRow label="WebSocket" status="healthy" detail="Real-time fan-out active" />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  )
}

function AlertRow({ alert }: { alert: any }) {
  const severityColors = {
    CRITICAL: "status-danger",
    HIGH: "status-warning",
    MEDIUM: "status-info",
    LOW: "status-success",
    INFO: "status-neutral",
  }

  return (
    <div className="flex items-start gap-3 p-3 rounded-md bg-muted/30">
      <span className={cn("status-pill", severityColors[alert.severity as keyof typeof severityColors] || "status-neutral")}>
        {alert.severity}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{alert.alert_type}</p>
        <p className="text-xs text-muted-foreground truncate">{alert.message}</p>
        <p className="text-[11px] text-muted-foreground mt-1">
          {alert.facility_code || alert.district_name || "System"} · {new Date(alert.created_at).toLocaleString()}
        </p>
      </div>
      {alert.status === "OPEN" && (
        <Button variant="ghost" size="sm" className="h-auto px-2 py-1">
          Acknowledge
        </Button>
      )}
    </div>
  )
}

function QuickAction({ icon: Icon, label, href, desc }: { icon: any; label: string; href: string; desc: string }) {
  return (
    <a href={href} className="flex items-center gap-3 p-3 rounded-md border border-border hover:bg-muted/50 transition-colors">
      <Icon className="h-5 w-5 text-muted-foreground" />
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-[11px] text-muted-foreground">{desc}</p>
      </div>
    </a>
  )
}

function StatusRow({ label, status, detail }: { label: string; status: "healthy" | "degraded" | "down"; detail: string }) {
  const statusConfig = {
    healthy: { color: "text-green-600 dark:text-green-400", bg: "bg-green-100 dark:bg-green-900/30", dot: "bg-green-500" },
    degraded: { color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-100 dark:bg-amber-900/30", dot: "bg-amber-500" },
    down: { color: "text-red-600 dark:text-red-400", bg: "bg-red-100 dark:bg-red-900/30", dot: "bg-red-500" },
  }
  const cfg = statusConfig[status]

  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className={cn("h-2 w-2 rounded-full", cfg.dot)} />
        <span className="text-sm font-medium">{label}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className={cn("status-pill text-[11px] px-2 py-0.5", cfg.bg, cfg.color)}>
          {status}
        </span>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </div>
    </div>
  )
}

function TrendsChart({ data }: { data: any[] }) {
  // Simple line chart using recharts
  const { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } = require("recharts")

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 20, left: -20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="total_dispensed" stroke="#c0392b" strokeWidth={2} dot={false} name="Dispensed" />
          <Line type="monotone" dataKey="total_received" stroke="#1a7f4b" strokeWidth={2} dot={false} name="Received" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}