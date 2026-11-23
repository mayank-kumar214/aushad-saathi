"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Bell, CheckCheck } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options?.headers },
    ...options,
  })
  if (!response.ok) throw new Error(`Request failed: ${response.status}`)
  return response.json()
}

export default function NotificationsPage() {
  const queryClient = useQueryClient()
  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetchJson<{ data: any[]; total: number; meta?: { unread?: number } }>("/notifications")
      .then((result) => result ?? { data: [], total: 0, meta: { unread: 0 } }),
  })
  const readMutation = useMutation({
    mutationFn: (id: number) => fetchJson(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  })

  const notifications = notificationsQuery.data?.data ?? []
  const unread = notificationsQuery.data?.meta?.unread ?? notifications.filter((item) => !item.read_at).length

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="carbon-display-md text-[32px]">Notifications</h1>
            <p className="text-[14px] text-ink-muted">Alerts, transfers, voice, and system messages</p>
          </div>
          <Badge variant={unread > 0 ? "destructive" : "success"}>{unread > 0 ? `${unread} unread` : "All caught up"}</Badge>
        </div>

        {readMutation.isError && (
          <div role="alert" className="border-l-2 border-error bg-surface-1 p-3 text-[14px] text-ink">Could not mark notification as read.</div>
        )}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5 text-primary" />Inbox</CardTitle>
            <SourceBadge source="DERIVED" />
          </CardHeader>
          <CardContent>
            {notificationsQuery.isLoading ? (
              <div className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>
            ) : notificationsQuery.isError ? (
              <EmptyState title="Could not load notifications" description="The notification service returned an error." />
            ) : notifications.length > 0 ? (
              <div className="divide-y divide-hairline border-y border-hairline">
                {notifications.map((notification: any) => {
                  const unreadItem = !notification.read_at
                  const notifType = String(notification.notif_type || "system").replace(/_/g, " ")
                  return (
                    <div key={notification.id} className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between ${unreadItem ? "bg-primary/5" : "bg-canvas"} px-3`}>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {unreadItem && <span className="h-2 w-2 rounded-full bg-primary" />}
                          <Badge variant={unreadItem ? "info" : "secondary"}>{notifType}</Badge>
                          <Badge variant="outline">{String(notification.severity || "INFO")}</Badge>
                          <SourceBadge source={notifType.includes("alert") ? "DERIVED" : notifType.includes("transfer") ? "OPERATIONAL" : notifType.includes("voice") ? "DERIVED" : "SIMULATED"} />
                        </div>
                        <p className="mt-2 text-[16px] font-semibold text-ink">{notification.title}</p>
                        {notification.body && <p className="mt-1 text-[14px] text-ink-muted">{notification.body}</p>}
                        <p className="mt-2 text-[12px] text-ink-muted">
                          {notification.ref_type ? `${notification.ref_type} #${notification.ref_id} · ` : ""}{new Date(notification.created_at).toLocaleString()}
                        </p>
                      </div>
                      {unreadItem && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="shrink-0"
                          onClick={() => readMutation.mutate(notification.id)}
                          disabled={readMutation.isPending}
                        >
                          <CheckCheck className="mr-2 h-4 w-4" />Mark read
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <EmptyState title="No notifications" description="There are no messages in this account." />
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
