"use client"

import * as React from "react"
import { useTheme } from "next-themes"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertCircle, CheckCircle2, KeyRound, RefreshCw, Server, Sun, Moon, User } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options?.headers },
    ...options,
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Request failed" }))
    throw new Error(error.detail || `Request failed: ${response.status}`)
  }
  return response.json()
}

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  const [oldPassword, setOldPassword] = React.useState("")
  const [newPassword, setNewPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")
  const [passwordMessage, setPasswordMessage] = React.useState<{ ok: boolean; text: string } | null>(null)
  const [refreshedAt, setRefreshedAt] = React.useState<string | null>(null)

  React.useEffect(() => setMounted(true), [])

  const profileQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => fetchJson<{ user: any }>("/auth/me").then((result) => result ?? { user: null }),
  })
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: () => fetchJson<any>("/system/health").then((result) => result ?? {}),
  })

  const passwordMutation = useMutation({
    mutationFn: (body: { old_password: string; new_password: string }) =>
      fetchJson("/auth/change-password", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      setPasswordMessage({ ok: true, text: "Password updated successfully." })
      setOldPassword("")
      setNewPassword("")
      setConfirmPassword("")
    },
    onError: (error: Error) => setPasswordMessage({ ok: false, text: error.message }),
  })

  const changePassword = (event: React.FormEvent) => {
    event.preventDefault()
    setPasswordMessage(null)
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ ok: false, text: "New passwords do not match." })
      return
    }
    if (newPassword.length < 8) {
      setPasswordMessage({ ok: false, text: "New password must be at least 8 characters." })
      return
    }
    passwordMutation.mutate({ old_password: oldPassword, new_password: newPassword })
  }

  const refreshHealth = async () => {
    await queryClient.invalidateQueries({ queryKey: ["health"] })
    await healthQuery.refetch()
    setRefreshedAt(new Date().toLocaleString())
  }

  const user = profileQuery.data?.user
  const scopeLabel =
    user?.access_scope === "phc" || user?.access_scope === "asha" ? user.facility_name || "Facility scope" :
    user?.access_scope === "district" ? user.district_name || "District scope" :
    user?.access_scope === "state" ? user.state_code || "State scope" :
    user?.access_scope === "national" ? "National" :
    "—"

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="carbon-display-md text-[32px]">Settings</h1>
          <p className="text-[14px] text-ink-muted">Profile, security, preferences, and system status</p>
        </div>

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between">
              <div><CardTitle className="flex items-center gap-2"><User className="h-5 w-5 text-primary" />Profile</CardTitle><p className="mt-1 text-[12px] text-ink-muted">Signed-in identity and authoritative scope</p></div>
              <SourceBadge source="OPERATIONAL" />
            </CardHeader>
            <CardContent>
              {profileQuery.isLoading ? (
                <Skeleton className="h-40 w-full" />
              ) : profileQuery.isError ? (
                <EmptyState title="Profile unavailable" description="The profile service returned an error." />
              ) : user ? (
                <dl className="grid grid-cols-1 gap-4 border-y border-hairline py-4 text-[14px] sm:grid-cols-2">
                  <div><dt className="text-ink-muted">Full name</dt><dd className="font-semibold">{user.full_name}</dd></div>
                  <div><dt className="text-ink-muted">Username</dt><dd className="font-mono">{user.username}</dd></div>
                  <div><dt className="text-ink-muted">Role</dt><dd><Badge variant="outline">{user.role_slug?.replace("_", " ")}</Badge></dd></div>
                  <div><dt className="text-ink-muted">Access scope</dt><dd className="font-semibold">{scopeLabel}</dd></div>
                  {user.facility_name && <div><dt className="text-ink-muted">Facility</dt><dd className="font-semibold">{user.facility_name}</dd></div>}
                  {user.district_name && <div><dt className="text-ink-muted">District</dt><dd className="font-semibold">{user.district_name}</dd></div>}
                  {user.state_code && <div><dt className="text-ink-muted">State</dt><dd className="font-semibold">{user.state_code}</dd></div>}
                </dl>
              ) : (
                <EmptyState title="Profile unavailable" description="No signed-in profile was returned." />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary" />Security</CardTitle>
              <p className="mt-1 text-[12px] text-ink-muted">Change the password for this account</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={changePassword} className="space-y-4">
                {passwordMessage && (
                  <div role={passwordMessage.ok ? "status" : "alert"} className={`flex items-start gap-2 border-l-2 bg-surface-1 p-3 text-[14px] text-ink ${passwordMessage.ok ? "border-success" : "border-error"}`}>
                    {passwordMessage.ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" /> : <AlertCircle className="h-5 w-5 shrink-0 text-error" />}
                    <span>{passwordMessage.text}</span>
                  </div>
                )}
                <div className="space-y-2"><Label htmlFor="old-password">Current password</Label><Input id="old-password" type="password" value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} required /></div>
                <div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required placeholder="8+ characters" /></div>
                <div className="space-y-2"><Label htmlFor="confirm-password">Confirm new password</Label><Input id="confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></div>
                <Button type="submit" disabled={passwordMutation.isPending}>
                  {passwordMutation.isPending ? "Updating..." : "Update password"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between">
              <div><CardTitle>Appearance</CardTitle><p className="mt-1 text-[12px] text-ink-muted">Theme preference persists across reloads</p></div>
              <Badge variant="secondary">{mounted ? resolvedTheme || "light" : "Loading"}</Badge>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                <Button type="button" variant={mounted && resolvedTheme === "light" ? "default" : "outline"} onClick={() => setTheme("light")}><Sun className="mr-2 h-4 w-4" />Light</Button>
                <Button type="button" variant={mounted && resolvedTheme === "dark" ? "default" : "outline"} onClick={() => setTheme("dark")}><Moon className="mr-2 h-4 w-4" />Dark</Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between">
              <div><CardTitle className="flex items-center gap-2"><Server className="h-5 w-5 text-primary" />Data and system health</CardTitle><p className="mt-1 text-[12px] text-ink-muted">Live backend connectivity and source mode</p></div>
              <Button type="button" variant="outline" size="sm" onClick={refreshHealth} disabled={healthQuery.isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${healthQuery.isFetching ? "animate-spin" : ""}`} />Refresh</Button>
            </CardHeader>
            <CardContent>
              {healthQuery.isLoading ? (
                <div className="space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
              ) : healthQuery.isError ? (
                <EmptyState title="Health check unavailable" description="The system health endpoint could not be reached." />
              ) : (
                <div className="space-y-3">
                  <HealthRow label="Backend API" reachable={healthQuery.data?.status === "ok"} detail={healthQuery.data?.status === "ok" ? "Healthy" : "Degraded"} />
                  <HealthRow label="PostgreSQL" reachable={healthQuery.data?.database === "up"} detail={healthQuery.data?.database === "up" ? "Connected" : "Unreachable"} />
                  <HealthRow label="Redis" reachable={healthQuery.data?.redis === "up"} detail={healthQuery.data?.redis === "up" ? "Connected" : "Unreachable"} />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
                    <div className="flex items-center gap-2"><SourceBadge source={healthQuery.data?.demo_mode ? "SIMULATED" : "OPERATIONAL"} /><Badge variant="secondary">{healthQuery.data?.demo_mode ? "Demo mode" : "Production mode"}</Badge></div>
                    <p className="text-[12px] text-ink-muted">{refreshedAt ? `Refreshed ${refreshedAt}` : "Live health status"}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}

function HealthRow({ label, reachable, detail }: { label: string; reachable: boolean; detail: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-hairline py-3 last:border-0">
      <div className="flex items-center gap-3"><span className={`h-2.5 w-2.5 rounded-full ${reachable ? "bg-success" : "bg-error"}`} /><p className="text-[14px] font-semibold">{label}</p></div>
      <Badge variant={reachable ? "success" : "destructive"}>{detail}</Badge>
    </div>
  )
}
