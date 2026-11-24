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
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Truck, Plus, ArrowRight, Package } from "lucide-react"
import { getRoleCapabilities } from "@/lib/rbac"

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

const statusColor = (s: string) => ({
  PROPOSED: "info",
  APPROVED: "success",
  DISPATCHED: "warning",
  IN_TRANSIT: "info",
  DELIVERED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
}[s] || "secondary")

const priorityColor = (p: string) => ({
  CRITICAL: "destructive",
  HIGH: "warning",
  MEDIUM: "info",
  LOW: "success",
}[p] || "secondary")

export default function TransfersPage() {
  const queryClient = useQueryClient()
  const [currentRole, setCurrentRole] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [rejectTransfer, setRejectTransfer] = React.useState<any>(null)
  const [rejectReason, setRejectReason] = React.useState("")
  const [rejectError, setRejectError] = React.useState("")
  const [detailTransfer, setDetailTransfer] = React.useState<any>(null)
  const [proposeForm, setProposeForm] = React.useState({
    from_facility_code: "",
    to_facility_code: "",
    medicine_code: "",
    quantity: "",
    priority: "MEDIUM",
    reason: "",
  })

  const [proposeError, setProposeError] = React.useState("")

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) setCurrentRole(JSON.parse(raw)?.role_slug || "")
    } catch {}
  }, [])

  const caps = getRoleCapabilities(currentRole)
  const canApproveOrReject = caps.canApproveTransfer
  const canPerformOperations = caps.canOperateTransfer
  const canPropose = caps.canProposeTransfer

  const { data: transfers, isLoading } = useQuery({
    queryKey: ["transfers", statusFilter, page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(
      `/transfers?status=${statusFilter}&page=${page}&limit=20`
    ).then(r => r ?? { data: [], total: 0 }),
  })

  const { data: facilities = [] } = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then(r => r.data ?? []),
  })

  const { data: medicines = [] } = useQuery({
    queryKey: ["medicines"],
    queryFn: () => fetchJson<{ data: any[] }>("/medicines").then(r => r.data ?? []),
  })

  const proposeMutation = useMutation({
    mutationFn: (body: any) => fetchJson("/transfers", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transfers"] })
      setDialogOpen(false)
    },
  })

  const actionMutation = useMutation({
    mutationFn: ({ id, action, body }: { id: number; action: string; body?: any }) =>
      fetchJson(`/transfers/${id}/${action}`, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transfers"] })
      setRejectTransfer(null)
      setRejectReason("")
      setRejectError("")
    },
  })

  const handlePropose = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!proposeForm.from_facility_code || !proposeForm.to_facility_code || !proposeForm.medicine_code || !proposeForm.quantity) {
      setProposeError("Please select source and destination facilities, medicine, and enter quantity.")
      return
    }
    setProposeError("")
    const data = {
      from_facility_code: proposeForm.from_facility_code,
      to_facility_code: proposeForm.to_facility_code,
      medicine_code: proposeForm.medicine_code,
      quantity: parseInt(proposeForm.quantity, 10),
      priority: proposeForm.priority,
      reason: proposeForm.reason || "Manual transfer proposal",
    }
    proposeMutation.mutate(data)
  }

  const statusOptions = ["PROPOSED", "APPROVED", "DISPATCHED", "IN_TRANSIT", "DELIVERED", "REJECTED", "CANCELLED"]
  const priorityOptions = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]

  const openRejectDialog = (transfer: any) => {
    setRejectTransfer(transfer)
    setRejectReason("")
    setRejectError("")
  }

  const submitReject = () => {
    const reason = rejectReason.trim()
    if (!reason) {
      setRejectError("A rejection reason is required.")
      return
    }
    actionMutation.mutate({
      id: rejectTransfer.id,
      action: "rejected",
      body: { action: "REJECTED", note: reason },
    })
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Transfers</h1>
            <p className="text-sm text-ink-muted">Inter-facility stock redistribution</p>
          </div>
          {canPropose && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4" /> Propose Transfer</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Propose New Transfer</DialogTitle>
                <DialogDescription>Create a transfer proposal from source to destination facility.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handlePropose} className="space-y-4">
                {proposeError && (
                  <div role="alert" className="rounded-xl border border-error/25 bg-error/8 px-3.5 py-2.5 text-[13px] text-error">
                    {proposeError}
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="from_facility_code">From Facility (Source)</Label>
                    <Select
                      value={proposeForm.from_facility_code}
                      onValueChange={v => setProposeForm(p => ({ ...p, from_facility_code: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select source facility" /></SelectTrigger>
                      <SelectContent>
                        {facilities?.filter(f => f.facility_type === "DW").map(f => (
                          <SelectItem key={f.facility_code} value={f.facility_code}>
                            {f.facility_code} - {f.name} (DW)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="to_facility_code">To Facility (Destination)</Label>
                    <Select
                      value={proposeForm.to_facility_code}
                      onValueChange={v => setProposeForm(p => ({ ...p, to_facility_code: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select destination facility" /></SelectTrigger>
                      <SelectContent>
                        {facilities?.filter(f => ["PHC", "CHC"].includes(f.facility_type)).map(f => (
                          <SelectItem key={f.facility_code} value={f.facility_code}>
                            {f.facility_code} - {f.name} ({f.facility_type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="medicine_code">Medicine</Label>
                    <Select
                      value={proposeForm.medicine_code}
                      onValueChange={v => setProposeForm(p => ({ ...p, medicine_code: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select medicine" /></SelectTrigger>
                      <SelectContent>
                        {medicines?.map(m => <SelectItem key={m.medicine_code} value={m.medicine_code}>{m.medicine_code} - {m.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="quantity">Quantity</Label>
                    <Input
                      name="quantity"
                      type="number"
                      min="1"
                      placeholder="100"
                      value={proposeForm.quantity}
                      onChange={e => setProposeForm(p => ({ ...p, quantity: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="priority">Priority</Label>
                    <Select
                      value={proposeForm.priority}
                      onValueChange={v => setProposeForm(p => ({ ...p, priority: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select priority" /></SelectTrigger>
                      <SelectContent>
                        {priorityOptions.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <Label htmlFor="reason">Reason / Justification</Label>
                    <Input
                      name="reason"
                      placeholder="e.g., OR-Tools optimization covering 150 units of deficit"
                      value={proposeForm.reason}
                      onChange={e => setProposeForm(p => ({ ...p, reason: e.target.value }))}
                      required
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" type="button" onClick={() => setDialogOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={proposeMutation.isPending}>{proposeMutation.isPending ? "Proposing..." : "Propose"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          )}
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="status_filter">Status</Label>
                <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All statuses" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All statuses</SelectItem>
                    {statusOptions.map(s => <SelectItem key={s} value={s}>{s.replace("_", " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1" />
            </div>
          </CardContent>
        </Card>

        {/* Transfers Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Transfer Proposals</CardTitle>
            <Badge variant="secondary">{transfers?.total || 0} total</Badge>
          </CardHeader>
          <CardContent>
            {actionMutation.isError && (
              <div role="alert" className="mb-4 rounded-xl border border-error/25 bg-error/8 px-4 py-3 text-[13px] text-error">
                {actionMutation.error instanceof Error ? actionMutation.error.message : "Transfer action failed"}
              </div>
            )}
            {isLoading ? (
              <div className="space-y-3" aria-label="Loading transfers">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : transfers && transfers.data.length > 0 ? (
              <>
                <div className="mb-3 flex items-center justify-end">
                  <SourceBadge source="OPERATIONAL" />
                </div>
                <div className="hidden overflow-auto md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ID</TableHead>
                        <TableHead>From → To</TableHead>
                        <TableHead>Medicine</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead className="w-40">Created</TableHead>
                        <TableHead className="w-60">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transfers.data.map((t: any, i: number) => (
                        <TableRow key={t.id} className={i % 2 === 0 ? "bg-surface-1" : ""}>
                          <TableCell className="font-mono text-xs">#{t.id}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 text-sm">
                              <span className="font-semibold">{t.from_facility_code}</span>
                              <ArrowRight className="h-3 w-3 text-ink-muted" />
                              <span>{t.to_facility_code}</span>
                            </div>
                          </TableCell>
                          <TableCell>{t.medicine_code}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{t.quantity.toLocaleString()}</TableCell>
                          <TableCell>
                            <Badge variant={priorityColor(t.priority) as any}>{t.priority}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusColor(t.status) as any} className="capitalize">
                              {t.status.replace("_", " ")}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-xs truncate">{t.reason}</TableCell>
                          <TableCell className="text-xs text-ink-muted">
                            {new Date(t.created_at).toLocaleString()}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              {t.status === "PROPOSED" && (
                                <>
                                  {canApproveOrReject ? (
                                    <>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => actionMutation.mutate({ id: t.id, action: "approved" })}
                                        disabled={actionMutation.isPending}
                                      >
                                        Approve
                                      </Button>
                                      <Button
                                        variant="destructive"
                                        size="sm"
                                        onClick={() => openRejectDialog(t)}
                                        disabled={actionMutation.isPending}
                                      >
                                        Reject
                                      </Button>
                                    </>
                                  ) : (
                                    <span className="text-[12px] text-ink-muted">Approval restricted</span>
                                  )}
                                </>
                              )}
                              {t.status === "APPROVED" && canPerformOperations && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => actionMutation.mutate({ id: t.id, action: "dispatched" })}
                                  disabled={actionMutation.isPending}
                                >
                                  <Truck className="mr-2 h-4 w-4" /> Dispatch
                                </Button>
                              )}
                              {t.status === "DISPATCHED" && canPerformOperations && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => actionMutation.mutate({ id: t.id, action: "in_transit" })}
                                  disabled={actionMutation.isPending}
                                >
                                  <ArrowRight className="mr-2 h-4 w-4" /> In transit
                                </Button>
                              )}
                              {t.status === "IN_TRANSIT" && canPerformOperations && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => actionMutation.mutate({ id: t.id, action: "delivered" })}
                                  disabled={actionMutation.isPending}
                                >
                                  <Package className="mr-2 h-4 w-4" /> Delivered
                                </Button>
                              )}
                              {t.status === "DELIVERED" && (
                                <Badge variant="success">Completed</Badge>
                              )}
                              {t.status === "CANCELLED" && (
                                <Badge variant="secondary">Cancelled</Badge>
                              )}
                              <Button variant="ghost" size="sm" onClick={() => setDetailTransfer(t)}>
                                Details
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="space-y-3 md:hidden">
                  {transfers.data.map((t: any) => (
                    <Card key={t.id} className="bg-canvas">
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[12px] text-ink-muted">#{t.id} · {t.medicine_code}</p>
                            <p className="mt-1 text-[16px] font-semibold text-ink">
                              {t.from_facility_code} <ArrowRight className="inline h-4 w-4" /> {t.to_facility_code}
                            </p>
                          </div>
                          <Badge variant={statusColor(t.status) as any}>{t.status.replace("_", " ")}</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={priorityColor(t.priority) as any}>{t.priority}</Badge>
                          <span className="text-[14px] text-ink">{t.quantity.toLocaleString()} units</span>
                        </div>
                        <p className="text-[14px] text-ink-muted">{t.reason || "No reason provided"}</p>
                        <div className="flex flex-wrap gap-2">
                          {t.status === "PROPOSED" && canApproveOrReject && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                className="flex-1"
                                onClick={() => actionMutation.mutate({ id: t.id, action: "approved" })}
                                disabled={actionMutation.isPending}
                              >
                                Approve
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                className="flex-1"
                                onClick={() => openRejectDialog(t)}
                                disabled={actionMutation.isPending}
                              >
                                Reject
                              </Button>
                            </>
                          )}
                          {t.status === "APPROVED" && canPerformOperations && (
                            <Button variant="outline" size="sm" onClick={() => actionMutation.mutate({ id: t.id, action: "dispatched" })}>
                              <Truck className="mr-2 h-4 w-4" /> Dispatch
                            </Button>
                          )}
                          {t.status === "DISPATCHED" && canPerformOperations && (
                            <Button variant="outline" size="sm" onClick={() => actionMutation.mutate({ id: t.id, action: "in_transit" })}>
                              <ArrowRight className="mr-2 h-4 w-4" /> In transit
                            </Button>
                          )}
                          {t.status === "IN_TRANSIT" && canPerformOperations && (
                            <Button variant="outline" size="sm" onClick={() => actionMutation.mutate({ id: t.id, action: "delivered" })}>
                              <Package className="mr-2 h-4 w-4" /> Delivered
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => setDetailTransfer(t)}>
                            Details
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
                {/* Pagination */}
                <div className="flex items-center justify-between mt-4">
                  <p className="text-sm text-ink-muted">
                    Showing {((page - 1) * 20) + 1} to {Math.min(page * 20, transfers.total)} of {transfers.total}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
                    <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 20 >= transfers.total}>Next</Button>
                  </div>
                </div>
              </>
            ) : (
              <EmptyState
                title="No transfer proposals"
                description={statusFilter ? `No transfers match ${statusFilter}.` : "There are no transfers in the current scope."}
                action={canApproveOrReject ? <Button variant="outline" onClick={() => setStatusFilter("")}>Clear filter</Button> : undefined}
              />
            )}
          </CardContent>
        </Card>

        <Dialog open={Boolean(rejectTransfer)} onOpenChange={(open) => { if (!open) setRejectTransfer(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reject transfer</DialogTitle>
              <DialogDescription>
                A rejection reason is required and will appear in the transfer timeline.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="reject_reason">Rejection reason</Label>
              <Input
                id="reject_reason"
                value={rejectReason}
                onChange={(event) => {
                  setRejectReason(event.target.value)
                  if (rejectError) setRejectError("")
                }}
                placeholder="Explain why this transfer is rejected"
                aria-invalid={Boolean(rejectError)}
                className={rejectError ? "border-b-2 border-error" : ""}
              />
              {rejectError && <p className="text-[12px] text-error">{rejectError}</p>}
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setRejectTransfer(null)}>Cancel</Button>
              <Button
                variant="destructive"
                type="button"
                onClick={submitReject}
                disabled={actionMutation.isPending}
              >
                {actionMutation.isPending ? "Rejecting..." : "Reject transfer"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(detailTransfer)} onOpenChange={(open) => { if (!open) setDetailTransfer(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Transfer #{detailTransfer?.id}</DialogTitle>
              <DialogDescription>
                {detailTransfer?.from_facility_code} to {detailTransfer?.to_facility_code}
              </DialogDescription>
            </DialogHeader>
            {detailTransfer && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusColor(detailTransfer.status) as any}>{detailTransfer.status.replace("_", " ")}</Badge>
                  <Badge variant={priorityColor(detailTransfer.priority) as any}>{detailTransfer.priority}</Badge>
                  <SourceBadge source="OPERATIONAL" />
                </div>
                <dl className="grid grid-cols-2 gap-3 border-y border-hairline py-4 text-[14px]">
                  <div><dt className="text-ink-muted">Medicine</dt><dd className="font-semibold">{detailTransfer.medicine_name || detailTransfer.medicine_code}</dd></div>
                  <div><dt className="text-ink-muted">Quantity</dt><dd className="font-semibold">{detailTransfer.quantity.toLocaleString()}</dd></div>
                  <div className="col-span-2"><dt className="text-ink-muted">Reason</dt><dd>{detailTransfer.reason || "No reason provided"}</dd></div>
                </dl>
                <div>
                  <p className="mb-3 text-[14px] font-semibold">Timeline</p>
                  <ol className="space-y-3 border-l border-hairline pl-4">
                    {(detailTransfer.events || []).map((event: any) => (
                      <li key={event.id} className="relative">
                        <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-primary" />
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary">{event.event_type}</Badge>
                          <span className="text-[12px] text-ink-muted">{new Date(event.timestamp).toLocaleString()}</span>
                        </div>
                        {event.note && <p className="mt-1 text-[14px] text-ink">{event.note}</p>}
                      </li>
                    ))}
                    {(detailTransfer.events || []).length === 0 && (
                      <li className="text-[14px] text-ink-muted">No timeline events available.</li>
                    )}
                  </ol>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* OR-Tools Optimizer — visible only to roles permitted to propose/approve */}
        {canApproveOrReject && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Brain className="h-5 w-5 text-primary" />
                Redistribution Optimizer
              </CardTitle>
              <SourceBadge source="DERIVED" />
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-[14px] text-ink-muted">
                Run the OR-Tools MIP optimizer to generate transfer proposals for a district based on
                current stock, demand forecasts, distance constraints, and fairness rules.
              </p>
              <OptimizerForm />
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  )
}

function OptimizerForm() {
  const [district, setDistrict] = React.useState("")
  const [running, setRunning] = React.useState(false)
  const [results, setResults] = React.useState<any[]>([])
  const [optError, setOptError] = React.useState("")

  const { data: districts } = useQuery({
    queryKey: ["districts"],
    queryFn: () => fetchJson<{ data: any[] }>("/districts").then(r => r.data),
  })

  const runOptimizer = async () => {
    if (!district) return
    setRunning(true)
    setOptError("")
    try {
      const res = await fetch(`${API_BASE}/ai/optimize/transfers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ district_id: parseInt(district), horizon_days: 14 }),
      })
      if (!res.ok) throw new Error("Optimization failed")
      const data = await res.json()
      setResults((data.data?.proposals) || [])
    } catch (err) {
      setOptError(err instanceof Error ? err.message : "Optimization failed")
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-4">
      {optError && (
        <div role="alert" className="rounded-xl border border-error/25 bg-error/8 px-3.5 py-2.5 text-[13px] text-error">
          {optError}
        </div>
      )}
      <div className="flex flex-col sm:flex-row gap-4 items-end">
        <div className="space-y-2 w-full sm:w-64">
          <Label htmlFor="district">District</Label>
          <Select value={district} onValueChange={setDistrict}>
            <SelectTrigger><SelectValue placeholder="Select district" /></SelectTrigger>
            <SelectContent>
              {districts?.map(d => <SelectItem key={d.id} value={d.id.toString()}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={runOptimizer} disabled={running || !district} className="w-full sm:w-auto">
          {running ? "Optimizing..." : "Run Optimizer"}
        </Button>
      </div>

      {results.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Optimizer Proposals ({results.length})</h4>
          <div className="overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>Medicine</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((p: any, i: number) => (
                  <TableRow key={i} className={i % 2 === 0 ? "bg-surface-1" : ""}>
                    <TableCell>{p.from_facility_code}</TableCell>
                    <TableCell>{p.to_facility_code}</TableCell>
                    <TableCell>{p.medicine_code}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{p.quantity}</TableCell>
                    <TableCell><Badge variant={priorityColor(p.priority) as any}>{p.priority}</Badge></TableCell>
                    <TableCell className="text-xs text-ink-muted">{p.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}

// Icons
function Brain({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}><path d="M12 5a3 3 0 1 0-3 3c0 1.5 1.5 3 3 3s3-1.5 3-3a3 3 0 0 0-3-3z"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M4.93 4.93l2.12 2.12"/><path d="M16.95 16.95l2.12 2.12"/><path d="M2 12h3"/><path d="M19 12h3"/><path d="M4.93 19.07l2.12-2.12"/><path d="M16.95 7.05l2.12-2.12"/></svg>
}