"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import {
  LayoutDashboard,
  Package,
  AlertTriangle,
  Truck,
  Brain,
  Mic,
  Users,
  Map,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  Activity,
  Database,
  Network,
  Building2,
  Pill,
  Lock,
  ArrowRight,
  type LucideIcon,
} from "lucide-react"
import {
  type NavGroup,
  type NavIconKey,
  canViewRoute,
  getDefaultRouteForRole,
  getNavItemsForRole,
  getRoleMeta,
  getRouteMeta,
} from "@/lib/rbac"

const ICON_MAP: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  inventory: Package,
  alerts: AlertTriangle,
  transfers: Truck,
  forecasts: Brain,
  anomalies: Activity,
  voice: Mic,
  operational: Users,
  facilities: Building2,
  medicines: Pill,
  map: Map,
  federated: Network,
  model: Database,
  notifications: Bell,
  settings: Settings,
}

const GROUP_ORDER: NavGroup[] = ["Workspace", "Intelligence", "Network", "Account"]

function getScopeDisplay(user: any): string {
  if (!user) return ""
  if (user.access_scope === "phc" || user.access_scope === "asha") {
    return user.facility_name || "PHC Facility"
  }
  if (user.access_scope === "district") {
    return user.district_name ? `${user.district_name} District` : "District"
  }
  if (user.access_scope === "state") {
    return user.state_code === "MH" ? "Maharashtra" : user.state_code || "State"
  }
  return "National Network"
}

function getInitials(name: string | undefined): string {
  if (!name) return "AS"
  const parts = name.trim().split(/\s+/)
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("")
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [sidebarOpen, setSidebarOpen] = React.useState(false)
  const [authReady, setAuthReady] = React.useState(false)
  const [currentUser, setCurrentUser] = React.useState<any>(null)

  React.useEffect(() => {
    try {
      const token = localStorage.getItem("access_token")
      const raw = localStorage.getItem("user")
      if (!token || !raw) {
        router.replace(`/login?redirect=${encodeURIComponent(pathname || "/dashboard")}`)
        return
      }
      const parsed = JSON.parse(raw)
      setCurrentUser(parsed)
      setAuthReady(true)

      // Redirect ASHA workers directly to their voice home if they land on /dashboard
      if (parsed?.role_slug === "asha" && pathname === "/dashboard") {
        router.replace("/voice")
      }
    } catch {
      router.replace("/login")
    }
  }, [pathname, router])

  const roleSlug = currentUser?.role_slug as string | undefined
  const roleMeta = getRoleMeta(roleSlug)
  const navItems = getNavItemsForRole(roleSlug)
  const routeMeta = getRouteMeta(pathname || "")
  const isAuthorized = !authReady || canViewRoute(roleSlug, pathname || "")
  const defaultRoute = getDefaultRouteForRole(roleSlug)
  const scopeLabel = getScopeDisplay(currentUser)

  const groupedNav = GROUP_ORDER.map((group) => ({
    group,
    items: navItems.filter((item) => item.group === group),
  })).filter((entry) => entry.items.length > 0)

  const handleLogout = () => {
    localStorage.removeItem("access_token")
    localStorage.removeItem("user")
    router.replace("/login")
  }

  return (
    <div className="min-h-svh bg-surface-1/50 text-ink">
      {/* Mobile Sidebar Backdrop */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-ink/35 backdrop-blur-[2px] transition-opacity lg:hidden",
          sidebarOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      {/* Left Navigation Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col border-r border-hairline bg-canvas transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
        aria-label="Workspace navigation"
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-hairline px-5">
          <Link
            href={defaultRoute}
            className="flex items-center gap-2.5 whitespace-nowrap"
            onClick={() => setSidebarOpen(false)}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-[12px] font-semibold text-primary-foreground">
              AS
            </span>
            <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">
              Aushad Saathi
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Role Scope Context */}
        {authReady && roleMeta && (
          <div className="border-b border-hairline px-5 py-3.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-primary">
              {roleMeta.label}
            </p>
            <p className="mt-0.5 truncate text-[13px] text-ink-muted">{scopeLabel}</p>
          </div>
        )}

        {/* Role-Filtered Navigation Groups */}
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Main">
          {groupedNav.map(({ group, items }) => (
            <div key={group}>
              <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-subtle">
                {group}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = ICON_MAP[item.icon]
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/" && pathname?.startsWith(`${item.href}/`))
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        "flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-colors duration-150",
                        isActive
                          ? "bg-primary/10 font-medium text-primary"
                          : "text-ink-muted hover:bg-surface-1 hover:text-ink"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom User Profile */}
        <div className="border-t border-hairline p-3.5">
          <div className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[12px] font-semibold text-ink">
                {getInitials(currentUser?.full_name)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-ink">
                  {currentUser?.full_name || "Signed in"}
                </p>
                <p className="truncate text-[11px] text-ink-subtle">
                  {currentUser?.username || roleMeta?.shortLabel || ""}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-ink-muted hover:text-ink"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="lg:pl-[256px]">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-hairline bg-canvas/85 backdrop-blur-md">
          <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 lg:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </Button>

              <div className="flex min-w-0 items-center gap-2 text-[13px]">
                <span className="hidden text-ink-subtle sm:inline">{scopeLabel || "Workspace"}</span>
                {scopeLabel && <span className="hidden text-ink-subtle/60 sm:inline">/</span>}
                <span className="truncate font-display text-[15px] font-semibold text-ink">
                  {routeMeta?.label || "Workspace"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-ink-muted hover:text-ink">
                <Link href="/notifications" aria-label="Notifications">
                  <Bell className="h-4 w-4" />
                </Link>
              </Button>
              <ThemeToggle className="h-9 w-9" />
              <div className="hidden h-5 w-px bg-hairline sm:block mx-1" />
              <Link
                href="/login"
                className="hidden h-9 items-center rounded-xl px-3 text-[13px] font-medium text-ink-muted transition-colors hover:bg-surface-1 hover:text-ink sm:inline-flex whitespace-nowrap"
              >
                Switch role
              </Link>
            </div>
          </div>
        </header>

        {/* Main Viewport with Strict Route-Level RBAC Guard */}
        <main
          className="mx-auto min-h-[calc(100svh-4rem)] max-w-[1360px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9"
          role="main"
        >
          {!authReady ? (
            <div className="flex min-h-[45vh] items-center justify-center">
              <p className="text-[14px] text-ink-muted">Loading workspace…</p>
            </div>
          ) : !isAuthorized ? (
            <div className="mx-auto mt-12 max-w-lg rounded-2xl border border-hairline bg-canvas p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-1 text-ink-muted">
                <Lock className="h-5 w-5" />
              </div>
              <p className="mt-5 text-[11px] font-medium uppercase tracking-[0.1em] text-primary">
                {roleMeta?.label || "Role Restricted"}
              </p>
              <h1 className="mt-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">
                {routeMeta?.label || "This screen"} is not part of your workspace
              </h1>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ink-muted">
                Your current role ({roleMeta?.label || roleSlug}) does not have access to this
                module. Return to your primary workspace or sign in with an authorized role.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button asChild className="rounded-xl">
                  <Link href={defaultRoute}>
                    Go to my workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="rounded-xl">
                  <Link href="/login">Switch role</Link>
                </Button>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  )
}