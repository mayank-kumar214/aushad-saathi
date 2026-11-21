"use client"

import * as React from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Inbox, CheckCheck, Bell } from "lucide-react"
import { cn } from "@/lib/utils"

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

const severityColor = (s: string) => ({
  critical: "destructive",
  high: "warning",
  medium: "info",
  low: "success",
  info: "info",
}[String(s || "info").toLowerCase()] || "secondary")

export default function NotificationsPage() {
  const queryClient = useQueryClient()

  const { data: notifs, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetchJson<{ data: any[]; total: number; meta?: { unread?: number } }>("/notifications")
      .then(r => r ?? { data: [], total: 0, meta: { unread: 0 } }),
  })

  const readMutation = useMutation({
    mutationFn: (id: number) => fetchJson(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  })

  const unread = notifs?.meta?.unread ?? 0

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Notifications</h1>
            <p className="text-sm text-muted-foreground">Your inbox — alerts, model events, and system messages</p>
          </div>
          <Badge variant={unread > 0 ? "destructive" : "success"}>
            {unread > 0 ? `${unread} unread` : "All caught up"}
          </Badge>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-muted-foreground" />
              Inbox
            </CardTitle>
            <Badge variant="secondary">{notifs?.data?.length ?? 0} total</Badge>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-40 flex items-center justify-center text-muted-foreground">Loading...</div>
            ) : notifs?.data && notifs.data.length > 0 ? (
              <div className="space-y-2">
                {notifs.data.map((n: any) => {
                  const isUnread = !n.read_at
                  return (
                    <div
                      key={n.id}
                      className={cn(
                        "rounded-lg border border-border p-4 flex items-start justify-between gap-4",
                        isUnread && "bg-primary/5 border-primary/20"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {isUnread && <span className="h-2 w-2 rounded-full bg-primary shrink-0" />}
                          <Badge variant={severityColor(n.severity) as any} className="capitalize">
                            {String(n.severity || "info").replace("_", " ")}
                          </Badge>
                          <Badge variant="outline" className="capitalize">
                            {String(n.notif_type || "").replace(/[_-]/g, " ")}
                          </Badge>
                          <span className="text-xs text-muted-foreground ml-auto">
                            {new Date(n.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-medium">{n.title}</p>
                        {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
                        {n.ref_type && (
                          <p className="mt-2 text-xs text-muted-foreground">
                            Reference: {n.ref_type} #{n.ref_id}
                          </p>
                        )}
                      </div>
                      {isUnread && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="shrink-0"
                          onClick={() => readMutation.mutate(n.id)}
                          disabled={readMutation.isPending}
                        >
                          <CheckCheck className="h-4 w-4 mr-1" /> Mark read
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="text-center py-16 text-muted-foreground">
                <Inbox className="h-8 w-8 mx-auto mb-2 opacity-50" />
                No notifications yet
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}