"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Building2, Search } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"
async function fetchJson<T>(url: string): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(`Request failed: ${response.status}`)
  return response.json()
}

export default function FacilitiesPage() {
  const [search, setSearch] = React.useState("")
  const [typeFilter, setTypeFilter] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("")
  const [accountScope, setAccountScope] = React.useState<string | null>(null)

  React.useEffect(() => {
    try {
      const rawUser = localStorage.getItem("user")
      const user = rawUser ? JSON.parse(rawUser) : null
      setAccountScope(String(user?.id ?? user?.username ?? "anonymous"))
    } catch {
      setAccountScope("anonymous")
    }
  }, [])

  const facilitiesQuery = useQuery({
    queryKey: ["facilities", accountScope],
    enabled: accountScope !== null,
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then((result) => result ?? { data: [] }),
  })
  const facilities = facilitiesQuery.data?.data ?? []
  const filtered = facilities.filter((facility) =>
    (!typeFilter || facility.facility_type === typeFilter) &&
    (!statusFilter || facility.operational_status === statusFilter) &&
    (!search.trim() || `${facility.name} ${facility.facility_code} ${facility.district || ""}`.toLowerCase().includes(search.trim().toLowerCase()))
  )

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><h1 className="carbon-display-md text-[32px]">Facilities</h1><p className="text-[14px] text-ink-muted">Facility directory and operational status</p></div>
          <div className="flex items-center gap-2"><SourceBadge source="OFFICIAL" /><Badge variant="secondary">{filtered.length} facilities</Badge></div>
        </div>
        <Card>
          <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" /><Input className="pl-10" placeholder="Search name, code, district" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
            <Select value={typeFilter} onValueChange={setTypeFilter}><SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="All types" /></SelectTrigger><SelectContent><SelectItem value="">All types</SelectItem>{["DW", "CHC", "PHC", "SDH"].map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent></Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All status" /></SelectTrigger><SelectContent><SelectItem value="">All status</SelectItem>{["OPERATIONAL", "DEGRADED", "CLOSED"].map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Facility list</CardTitle><SourceBadge source="OFFICIAL" /></CardHeader>
          <CardContent>
            {facilitiesQuery.isLoading ? <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div> :
              facilitiesQuery.isError ? <EmptyState title="Could not load facilities" description="The facility service returned an error." /> :
              filtered.length > 0 ? (
                <div className="divide-y divide-hairline border-y border-hairline">
                  {filtered.map((facility: any) => (
                    <div key={facility.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><Building2 className="h-4 w-4 text-primary" /><p className="text-[16px] font-semibold">{facility.name}</p><Badge variant="outline">{facility.facility_type}</Badge></div>
                        <p className="mt-1 text-[12px] text-ink-muted">{facility.facility_code} · {facility.district || "District unavailable"} · {facility.state_code || ""}</p>
                        <p className="mt-1 text-[12px] text-ink-muted">{facility.beds_total ?? "—"} beds · {facility.medicines_tracked ?? 0} medicines tracked</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:justify-end">
                        <Badge variant={facility.operational_status === "OPERATIONAL" ? "success" : facility.operational_status === "DEGRADED" ? "warning" : "destructive"}>{facility.operational_status || "UNKNOWN"}</Badge>
                        <FacilityDetails facility={facility} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No facilities match" description="Clear or change the current filters." />}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}

function FacilityDetails({ facility }: { facility: any }) {
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline" size="sm">Details</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{facility.name}</DialogTitle><DialogDescription>{facility.facility_code} · {facility.facility_type}</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-4 text-[14px]">
          <div><p className="text-ink-muted">District</p><p className="font-semibold">{facility.district || "—"}</p></div>
          <div><p className="text-ink-muted">State</p><p className="font-semibold">{facility.state_code || "—"}</p></div>
          <div><p className="text-ink-muted">Block</p><p className="font-semibold">{facility.block || "—"}</p></div>
          <div><p className="text-ink-muted">Beds</p><p className="font-semibold">{facility.beds_total ?? "—"}</p></div>
          <div><p className="text-ink-muted">Medicines tracked</p><p className="font-semibold">{facility.medicines_tracked ?? 0}</p></div>
          <div><p className="text-ink-muted">Status</p><p className="font-semibold">{facility.operational_status || "—"}</p></div>
          <div className="col-span-2"><SourceBadge source="OFFICIAL" /></div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
