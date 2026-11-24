"use client"

import * as React from "react"
import Link from "next/link"
import { useTheme } from "next-themes"
import { useMutation, useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertCircle, CheckCircle2, KeyRound, ShieldCheck, Sun, Moon, User, Check, X } from "lucide-react"
import { getNavItemsForRole, getRoleCapabilities, getRoleMeta } from "@/lib/rbac"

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
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  const [oldPassword, setOldPassword] = React.useState("")
  const [newPassword, setNewPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")
  const [passwordMessage, setPasswordMessage] = React.useState<{ ok: boolean; text: string } | null>(null)

  React.useEffect(() => setMounted(true), [])

  const profileQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => fetchJson<{ user: any }>("/auth/me").then((result) => result ?? { user: null }),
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

  const user = profileQuery.data?.user
  const roleMeta = getRoleMeta(user?.role_slug)
  const caps = getRoleCapabilities(user?.role_slug)
  const permittedScreens = getNavItemsForRole(user?.role_slug)

  const scopeLabel =
    user?.access_scope === "phc" || user?.access_scope === "asha"
      ? user.facility_name || "Facility scope"
      : user?.access_scope === "district"
        ? user.district_name || "District scope"
        : user?.access_scope === "state"
          ? user.state_code || "State scope"
          : user?.access_scope === "national"
            ? "National"
            : "—"

  const permissionRows = [
    { label: "Log stock movements", allowed: caps.canLogMovement },
    { label: "Log operational footfall & beds", allowed: caps.canLogOperational },
    { label: "Acknowledge & close alerts", allowed: caps.canMutateAlerts },
    { label: "Approve or reject transfers", allowed: caps.canApproveTransfer },
    { label: "Voice reporting (Hindi / English)", allowed: caps.canUseVoice },
    { label: "Run demand forecasts", allowed: caps.canRunForecast },
  ]

  return (
    <AppShell>
      <div className="space-y-8">
        <div className="border-b border-hairline pb-6">
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary">Account</p>
          <h1 className="mt-1.5 font-display text-[28px] font-semibold tracking-[-0.025em] text-ink">
            Settings &amp; Permissions
          </h1>
          <p className="mt-1 text-[14px] text-ink-muted">
            Manage your profile, password, appearance, and active role scope.
          </p>
        </div>

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />
                Profile
              </CardTitle>
              <CardDescription>Signed-in identity and assigned health network scope</CardDescription>
            </CardHeader>
            <CardContent>
              {profileQuery.isLoading ? (
                <Skeleton className="h-36 w-full" />
              ) : profileQuery.isError ? (
                <EmptyState title="Profile unavailable" description="Could not load account details." />
              ) : user ? (
                <dl className="grid grid-cols-1 gap-4 border-t border-hairline pt-4 text-[14px] sm:grid-cols-2">
                  <div>
                    <dt className="text-[12px] text-ink-subtle">Full name</dt>
                    <dd className="mt-0.5 font-medium text-ink">{user.full_name}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-ink-subtle">Username</dt>
                    <dd className="mt-0.5 font-mono text-[13px] text-ink">{user.username}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-ink-subtle">Role</dt>
                    <dd className="mt-0.5 font-medium text-primary">
                      {roleMeta?.label || user.role_slug}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-ink-subtle">Access scope</dt>
                    <dd className="mt-0.5 font-medium text-ink">{scopeLabel}</dd>
                  </div>
                </dl>
              ) : (
                <EmptyState title="Profile unavailable" description="No signed-in profile was returned." />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Role Capabilities
                </CardTitle>
                <CardDescription>
                  Actions and screens enabled for {roleMeta?.label || "your role"}
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="rounded-lg">
                <Link href="/login">Switch role</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="divide-y divide-hairline border-y border-hairline">
                {permissionRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between py-2.5 text-[13px]"
                  >
                    <span className={row.allowed ? "text-ink" : "text-ink-subtle"}>{row.label}</span>
                    {row.allowed ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-success">
                        <Check className="h-3.5 w-3.5" /> Enabled
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[12px] text-ink-subtle">
                        <X className="h-3.5 w-3.5" /> Hidden
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Visible screens ({permittedScreens.length})
                </p>
                <p className="mt-1 text-[13px] text-ink-muted">
                  {permittedScreens.map((s) => s.label).join(" · ")}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                Password &amp; Security
              </CardTitle>
              <CardDescription>Update the password for your account</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={changePassword} className="space-y-4">
                {passwordMessage && (
                  <div
                    role={passwordMessage.ok ? "status" : "alert"}
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] ${
                      passwordMessage.ok
                        ? "border-success/25 bg-success/8 text-success"
                        : "border-error/25 bg-error/8 text-error"
                    }`}
                  >
                    {passwordMessage.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{passwordMessage.text}</span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="old-password">Current password</Label>
                  <Input
                    id="old-password"
                    type="password"
                    value={oldPassword}
                    onChange={(event) => setOldPassword(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-password">New password</Label>
                  <Input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                    placeholder="8+ characters"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm-password">Confirm new password</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={passwordMutation.isPending}>
                  {passwordMutation.isPending ? "Updating..." : "Update password"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Appearance</CardTitle>
              <CardDescription>Choose light or dark clinical display mode</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant={mounted && resolvedTheme === "light" ? "default" : "outline"}
                  onClick={() => setTheme("light")}
                >
                  <Sun className="h-4 w-4" />
                  Light
                </Button>
                <Button
                  type="button"
                  variant={mounted && resolvedTheme === "dark" ? "default" : "outline"}
                  onClick={() => setTheme("dark")}
                >
                  <Moon className="h-4 w-4" />
                  Dark
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}
