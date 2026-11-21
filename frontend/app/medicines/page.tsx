"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Pill, Search } from "lucide-react"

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

const CRITICALITY_OPTIONS = ["CRITICAL", "HIGH", "MEDIUM", "LOW"]
const CATEGORY_OPTIONS = ["Antimalarial", "Antimicrobial", "Analgesic", "ORS", "Vitamin", "Antipyretic", "Antibiotic", "Antidiarrheal"]

export default function MedicinesPage() {
  const [search, setSearch] = React.useState("")
  const [category, setCategory] = React.useState("")
  const [criticality, setCriticality] = React.useState("")

  const { data: medicines, isLoading } = useQuery({
    queryKey: ["medicines"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/medicines")
      .then(r => r ?? { data: [], total: 0 }),
  })

  const filtered = React.useMemo(() => {
    const list = medicines?.data ?? []
    const q = search.trim().toLowerCase()
    return list.filter(m =>
      (!category || m.category === category) &&
      (!criticality || m.criticality === criticality) &&
      (!q || m.name.toLowerCase().includes(q) || m.medicine_code.toLowerCase().includes(q))
    )
  }, [medicines, search, category, criticality])

  const criticalityColor = (c: string) => ({
    CRITICAL: "destructive",
    HIGH: "warning",
    MEDIUM: "info",
    LOW: "success",
  }[c] || "secondary")

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Medicines</h1>
            <p className="text-sm text-muted-foreground">National Essential Medicines List formulary</p>
          </div>
          <Badge variant="secondary">{filtered.length} of {medicines?.data?.length || 0}</Badge>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search name or code..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
              </div>
              <div className="space-y-2 w-full sm:w-52">
                <Label htmlFor="category_filter">Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger><SelectValue placeholder="All categories" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All categories</SelectItem>
                    {CATEGORY_OPTIONS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="criticality_filter">Criticality</Label>
                <Select value={criticality} onValueChange={setCriticality}>
                  <SelectTrigger><SelectValue placeholder="All" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All</SelectItem>
                    {CRITICALITY_OPTIONS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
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
              <div className="overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Medicine</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Criticality</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead className="text-right">Reorder Threshold</TableHead>
                      <TableHead className="text-right">NLEM</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((m: any, i: number) => (
                      <TableRow key={m.id} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Pill className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="font-medium">{m.name}</p>
                              <p className="text-xs font-mono text-muted-foreground">{m.medicine_code}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{m.category}</TableCell>
                        <TableCell>
                          <Badge variant={criticalityColor(m.criticality) as any}>{m.criticality}</Badge>
                        </TableCell>
                        <TableCell className="text-sm font-mono">{m.unit}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{m.reorder_threshold}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{m.nlem_year ?? "—"}</TableCell>
                        <TableCell>
                          <Badge variant={m.is_active ? "success" : "secondary"}>
                            {m.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">No medicines match the current filters</div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}