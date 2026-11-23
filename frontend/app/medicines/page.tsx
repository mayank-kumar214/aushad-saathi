"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Search, Pill } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"
async function fetchJson<T>(url: string): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) throw new Error(`Request failed: ${response.status}`)
  return response.json()
}

export default function MedicinesPage() {
  const [search, setSearch] = React.useState("")
  const [category, setCategory] = React.useState("")
  const [criticality, setCriticality] = React.useState("")
  const medicinesQuery = useQuery({
    queryKey: ["medicines"],
    queryFn: () => fetchJson<{ data: any[] }>("/medicines").then((result) => result ?? { data: [] }),
  })
  const medicines = medicinesQuery.data?.data ?? []
  const filtered = medicines.filter((medicine) =>
    (!category || medicine.category === category) &&
    (!criticality || medicine.criticality === criticality) &&
    (!search.trim() || `${medicine.name} ${medicine.medicine_code}`.toLowerCase().includes(search.trim().toLowerCase()))
  )
  const categories = Array.from(new Set(medicines.map((medicine: any) => medicine.category).filter(Boolean))).sort()

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><h1 className="carbon-display-md text-[32px]">Medicines</h1><p className="text-[14px] text-ink-muted">National Essential Medicines formulary</p></div>
          <div className="flex items-center gap-2"><SourceBadge source="OFFICIAL" /><Badge variant="secondary">{filtered.length} of {medicines.length}</Badge></div>
        </div>
        <Card>
          <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" /><Input className="pl-10" placeholder="Search name or code" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
            <Select value={category} onValueChange={setCategory}><SelectTrigger className="w-full sm:w-52"><SelectValue placeholder="All categories" /></SelectTrigger><SelectContent><SelectItem value="">All categories</SelectItem>{categories.map((value: any) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select>
            <Select value={criticality} onValueChange={setCriticality}><SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="All criticality" /></SelectTrigger><SelectContent><SelectItem value="">All criticality</SelectItem>{["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Medicine formulary</CardTitle><SourceBadge source="OFFICIAL" /></CardHeader>
          <CardContent>
            {medicinesQuery.isLoading ? <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div> :
              medicinesQuery.isError ? <EmptyState title="Could not load medicines" description="The medicine service returned an error." /> :
              filtered.length > 0 ? (
                <div className="divide-y divide-hairline border-y border-hairline">
                  {filtered.map((medicine: any) => (
                    <div key={medicine.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 gap-3">
                        <Pill className="mt-1 h-5 w-5 shrink-0 text-primary" />
                        <div><p className="text-[16px] font-semibold">{medicine.name}</p><p className="text-[12px] text-ink-muted">{medicine.medicine_code} · {medicine.category} · {medicine.unit}</p></div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={medicine.criticality === "CRITICAL" ? "destructive" : medicine.criticality === "HIGH" ? "warning" : medicine.criticality === "MEDIUM" ? "info" : "success"}>{medicine.criticality}</Badge>
                        <Badge variant="outline">Reorder {medicine.reorder_threshold}</Badge>
                        <Badge variant={medicine.is_active ? "success" : "secondary"}>{medicine.is_active ? "Active" : "Inactive"}</Badge>
                        {medicine.nlem_year && <span className="text-[12px] text-ink-muted">NLEM {medicine.nlem_year}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No medicines match" description="Clear or change the current filters." />}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
