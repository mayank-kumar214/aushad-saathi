"use client"

import * as React from "react"
import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ThemeToggle } from "@/components/theme-toggle"
import { BrandMark } from "@/components/brand-mark"
import {
  ROLE_METADATA,
  type RoleSlug,
  getNavItemsForRole,
  resolvePostLoginRedirect,
} from "@/lib/rbac"

interface DemoAccount {
  username: string
  password: string
  roleSlug: RoleSlug
  fullName: string
  scope: string
}

const DEMO_USERS: DemoAccount[] = [
  {
    username: "asha.nagpur",
    password: "demo1234",
    roleSlug: "asha",
    fullName: "Kavita Meshram",
    scope: "PHC Kheda · Frontline",
  },
  {
    username: "pharmacist.kheda",
    password: "demo1234",
    roleSlug: "pharmacist",
    fullName: "Anita Deshmukh",
    scope: "PHC Kheda · Dispensary",
  },
  {
    username: "pharmacist.malhar",
    password: "demo1234",
    roleSlug: "pharmacist",
    fullName: "Ravi Wankhede",
    scope: "PHC Malhar · Dispensary",
  },
  {
    username: "officer.nagpur",
    password: "demo1234",
    roleSlug: "district_officer",
    fullName: "Sneha Kulkarni",
    scope: "Nagpur District",
  },
  {
    username: "officer.state",
    password: "demo1234",
    roleSlug: "state_officer",
    fullName: "Arun Joshi",
    scope: "Maharashtra State",
  },
  {
    username: "policymaker.national",
    password: "demo1234",
    roleSlug: "national_policymaker",
    fullName: "Meera Iyer",
    scope: "National Oversight",
  },
]

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const redirect = searchParams.get("redirect")
  const highlightedRole = searchParams.get("role")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null)

  const submitCredentials = async (uname: string, pass: string) => {
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: uname, password: pass }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail || "Invalid credentials")
      }

      const data = await res.json()
      // Clear cached API data when switching accounts. Multiple PHC users share
      // the same role slug, but their facility-scoped dashboard data differs.
      queryClient.clear()
      localStorage.setItem("access_token", data.access_token)
      localStorage.setItem("user", JSON.stringify(data.user))

      const destination = resolvePostLoginRedirect(data.user?.role_slug, redirect)
      router.push(destination)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed")
      setSelectedDemo(null)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    return submitCredentials(username, password)
  }

  const handleDemoLogin = (account: DemoAccount) => {
    setUsername(account.username)
    setPassword(account.password)
    setSelectedDemo(account.username)
    return submitCredentials(account.username, account.password)
  }

  return (
    <div className="grid min-h-svh bg-canvas lg:grid-cols-[1.05fr_1fr] items-stretch">
      {/* Left Architectural Editorial Visual */}
      <div className="relative hidden overflow-hidden bg-surface-1 lg:flex lg:flex-col lg:justify-between">
        <img
          src="/images/login-editorial-backdrop.jpg"
          alt="Minimalist pharmaceutical research atrium with soft skylight"
          className="absolute inset-0 h-full w-full object-cover"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d10]/88 via-[#0b0d10]/30 to-[#0b0d10]/20" />

        <div className="relative z-10 p-10">
          <Link href="/" className="inline-flex items-center gap-2.5 text-white">
            <BrandMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-[16px] font-semibold tracking-[-0.02em]">
              Aushad Saathi
            </span>
          </Link>
        </div>

        <div className="relative z-10 max-w-lg px-10 pt-10 pb-14 text-white">
          <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-white/75">
            Role-Scoped Clinical Access
          </p>
          <h2 className="mt-3 font-display text-[34px] font-semibold leading-[1.12] tracking-[-0.03em] text-white">
            Clear workflows for every tier of public health.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-white/80">
            Navigation, operational logs, and transfer controls adapt automatically to your role so
            every worker sees only the screens within their authority.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/15 pt-6">
            <div>
              <p className="font-display text-[20px] font-semibold tabular-nums text-white">14d</p>
              <p className="mt-0.5 text-[12px] text-white/70">Demand horizon</p>
            </div>
            <div>
              <p className="font-display text-[20px] font-semibold tabular-nums text-white">270+</p>
              <p className="mt-0.5 text-[12px] text-white/70">Health centres</p>
            </div>
            <div>
              <p className="font-display text-[20px] font-semibold tabular-nums text-white">5</p>
              <p className="mt-0.5 text-[12px] text-white/70">Role workspaces</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Canvas */}
      <div className="flex flex-col justify-between px-5 py-6 sm:px-10 sm:py-8">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to overview
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto my-4 w-full max-w-[520px]">
          <div className="mb-6">
            <div className="mb-4 flex items-center gap-2.5 lg:hidden">
              <BrandMark />
              <span className="font-display text-[15px] font-semibold text-ink">Aushad Saathi</span>
            </div>
            <h1 className="font-display text-[28px] font-semibold tracking-[-0.03em] text-ink">
              Sign in
            </h1>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-muted">
              Enter your credentials or open a role-scoped workspace below.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div
                role="alert"
                aria-live="assertive"
                className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-error/8 px-3.5 py-2.5 text-[13px] text-error"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="username" className="text-[13px] font-medium text-ink">
                  Username
                </Label>
                <Input
                  id="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value)
                    if (error) setError("")
                  }}
                  placeholder="e.g. officer.nagpur"
                  disabled={loading}
                  aria-invalid={Boolean(error)}
                  autoComplete="username"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-[13px] font-medium text-ink">
                  Password
                </Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (error) setError("")
                  }}
                  placeholder="Enter password"
                  disabled={loading}
                  aria-invalid={Boolean(error)}
                  autoComplete="current-password"
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              className="mt-1 w-full rounded-xl"
              disabled={loading}
              size="lg"
              aria-busy={loading}
            >
              {loading && !selectedDemo ? "Signing in..." : "Sign in"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {/* Role Workspace Quick Switcher */}
          <div className="mt-7 border-t border-hairline pt-5">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Role Workspaces
              </p>
              <span className="font-mono text-[11px] text-ink-subtle">Password: demo1234</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {DEMO_USERS.map((account) => {
                const meta = ROLE_METADATA[account.roleSlug]
                const navSummary = getNavItemsForRole(account.roleSlug)
                  .filter((i) => i.href !== "/settings")
                  .slice(0, 3)
                  .map((i) => i.label)
                  .join(" · ")
                const isHighlighted = highlightedRole === account.roleSlug
                const isSubmitting = selectedDemo === account.username && loading

                return (
                  <button
                    key={account.username}
                    type="button"
                    onClick={() => handleDemoLogin(account)}
                    disabled={loading}
                    className={`group flex flex-col justify-between rounded-xl border px-3.5 py-3 text-left transition-all duration-150 cursor-pointer disabled:opacity-50 ${
                      isHighlighted || isSubmitting
                        ? "border-primary bg-primary/8"
                        : "border-hairline bg-canvas hover:border-hairline-strong hover:bg-surface-1/70"
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className="text-[13px] font-semibold leading-snug text-ink">
                        {meta.label}
                      </span>
                      <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </div>
                    <p className="mt-1 truncate text-[12px] text-ink-muted">
                      {account.fullName} · {account.scope}
                    </p>
                    <p className="mt-1.5 truncate text-[11px] text-ink-subtle">
                      {isSubmitting ? "Opening workspace..." : navSummary}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <p className="text-center text-[12px] text-ink-subtle lg:text-left">
          Aushad Saathi · Public Health Drug Supply Intelligence
        </p>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-svh items-center justify-center bg-canvas px-4 py-8">
          <p className="text-[14px] text-ink-muted">Loading workspace sign-in…</p>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
