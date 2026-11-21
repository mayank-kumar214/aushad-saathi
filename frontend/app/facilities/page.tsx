"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Building2, Search, MapPin } from "lucide-react"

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

const TYPE_OPTIONS = ["DW", "CHC", "PHC", "SDH"]
const STATUS_OPTIONS = ["OPERATIONAL", "DEGRADED", "CLOSED"]

export default function FacilitiesPage() {
  const [search, setSearch] = React.useState("")
  const [typeFilter, setTypeFilter] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("")

  const { data: facilities, isLoading } = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/facilities")
      .then(r => r ?? { data: [], total: 0 }),
  })

  const filtered = React.useMemo(() => {
    const list = facilities?.data || []
    const q = search.trim().toLowerCase()
    return list.filter(f =>
      (!typeFilter || f.facility_type === typeFilter) &&
      (!statusFilter || f.operational_status === statusFilter) &&
      (!q || f.name.toLowerCase().includes(q) || f.facility_code.toLowerCase().includes(q) ||
        (f.district && f.district.toLowerCase().includes(q)))
    )
  }, [facilities, search, typeFilter, statusFilter])

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Facilities</h1>
            <p className="text-sm text-muted-foreground">Directory, staffing, and operational status across the network</p>
          </div>
          <Badge variant="secondary">{facilities?.data?.length || 0} total</Badge>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search name, code, district..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
              </div>
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="type_filter">Facility Type</Label>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger><SelectValue placeholder="All types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All types</SelectItem>
                    {TYPE_OPTIONS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="status_filter">Operational Status</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger><SelectValue placeholder="All statuses" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All statuses</SelectItem>
                    {STATUS_OPTIONS.map(s => <SelectItem key={s} value={s}>{s.replace("_", " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent>
            {isLoading ? (
              <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>
            ) : filtered.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Facility</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>District / State</TableHead>
                    <TableHead>Block</TableHead>
                    <TableHead className="text-right">Beds</TableHead>
                    <TableHead className="text-right">Medicines</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-24">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((f: any, i: number) => (
                    <TableRow key={f.id} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{f.name}</p>
                          <p className="text-xs font-mono text-muted-foreground">{f.facility_code}</p>
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="outline">{f.facility_type}</Badge></TableCell>
                      <TableCell>
                        <p className="text-sm">{f.district || "—"}</p>
                        <p className="text-xs text-muted-foreground">{f.state_code || ""}</p>
                      </TableCell>
                      <TableCell className="text-sm">{f.block || "—"}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{f.beds_total ?? "—"}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{f.medicines_tracked}</TableCell>
                      <TableCell>
                        <Badge variant={
                          f.operational_status === "OPERATIONAL" ? "success" :
                          f.operational_status === "DEGRADED" ? "warning" : "destructive"
                        }>{f.operational_status.replace("_", " ")}</Badge>
                      </TableCell>
                      <TableCell>
                        <FacilityDetails facility={f} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-12 text-muted-foreground">No facilities match the current filters</div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}

function FacilityDetails({ facility }: { facility: any }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="View details">
          <Building2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{facility.name}</DialogTitle>
          <DialogDescription className="font-mono">{facility.facility_code} · {facility.facility_type}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">District</p>
            <p className="font-medium">{facility.district || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">State</p>
            <p className="font-medium">{facility.state_code || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Block</p>
            <p className="font-medium">{facility.block || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Status</p>
            <p className="font-medium">{facility.operational_status?.replace("_", " ")}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Beds</p>
            <p className="font-medium font-mono">{facility.beds_total ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Medicines tracked</p>
            <p className="font-medium font-mono">{facility.medicines_tracked}</p>
          </div>
          <div className="col-span-2">
            <p className="text-xs text-muted-foreground">Coordinates</p>
            <p className="font-medium font-mono">
              {facility.latitude?.toFixed(5)}, {facility.longitude?.toFixed(5)}
            </p>
          </div>
        </div>
        {facility.staff && facility.staff.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-2">Staff ({facility.staff.length})</p>
            <div className="space-y-1">
              {facility.staff.map((s: any) => (
                <div key={s.id} className="flex items-center justify-between text-sm border-b border-border last:border-0 pb-1">
                  <span className="font-medium">{s.full_name}</span>
                  <span className="text-xs text-muted-foreground">{s.staff_category} · {s.shift}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <MapPin className="h-3 w-3" /> Coordinates are recorded from the facility register
        </div>
      </DialogContent>
    </Dialog>
  )
}