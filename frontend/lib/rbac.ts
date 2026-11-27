export type RoleSlug =
  | "asha"
  | "pharmacist"
  | "district_officer"
  | "state_officer"
  | "national_policymaker"

export type NavGroup = "Workspace" | "Intelligence" | "Network" | "Account"

export type NavIconKey =
  | "dashboard"
  | "inventory"
  | "alerts"
  | "transfers"
  | "forecasts"
  | "anomalies"
  | "voice"
  | "operational"
  | "facilities"
  | "medicines"
  | "map"
  | "federated"
  | "model"
  | "notifications"
  | "settings"

export interface NavItemConfig {
  href: string
  label: string
  description: string
  icon: NavIconKey
  group: NavGroup
  roles: RoleSlug[]
  showInSidebar?: boolean
}

export interface RoleCapabilities {
  canViewDashboard: boolean
  canLogMovement: boolean
  canLogOperational: boolean
  canMutateAlerts: boolean
  canProposeTransfer: boolean
  canApproveTransfer: boolean
  canOperateTransfer: boolean
  canRunForecast: boolean
  canViewMap: boolean
  canViewTransfers: boolean
  canViewForecasts: boolean
  canUseVoice: boolean
  canViewFederated: boolean
  canViewModel: boolean
}

export interface RoleMetadata {
  slug: RoleSlug
  label: string
  shortLabel: string
  scopeLabel: string
  summary: string
  workspaceHeadline: string
  workspaceSubheadline: string
  defaultRoute: string
  capabilities: RoleCapabilities
}

export const ROLE_METADATA: Record<RoleSlug, RoleMetadata> = {
  asha: {
    slug: "asha",
    label: "ASHA Worker",
    shortLabel: "Frontline Voice",
    scopeLabel: "Community · PHC catchment",
    summary: "Voice-first Hindi/English stock reporting and read-only local shortage alerts.",
    workspaceHeadline: "Frontline Voice Reporting",
    workspaceSubheadline: "Submit spoken medicine updates and monitor local supply alerts.",
    defaultRoute: "/voice",
    capabilities: {
      canViewDashboard: false,
      canLogMovement: false,
      canLogOperational: false,
      canMutateAlerts: false,
      canProposeTransfer: false,
      canApproveTransfer: false,
      canOperateTransfer: false,
      canRunForecast: false,
      canViewMap: false,
      canViewTransfers: false,
      canViewForecasts: false,
      canUseVoice: true,
      canViewFederated: false,
      canViewModel: false,
    },
  },
  pharmacist: {
    slug: "pharmacist",
    label: "PHC Pharmacist",
    shortLabel: "Facility Dispensary",
    scopeLabel: "Primary Health Centre",
    summary: "Facility inventory ledger, daily operational logs, voice capture, and local alerts.",
    workspaceHeadline: "Facility Supply Overview",
    workspaceSubheadline: "Track essential formulary balances, daily footfall, and local stock alerts.",
    defaultRoute: "/dashboard",
    capabilities: {
      canViewDashboard: true,
      canLogMovement: true,
      canLogOperational: true,
      canMutateAlerts: true,
      canProposeTransfer: false,
      canApproveTransfer: false,
      canOperateTransfer: false,
      canRunForecast: false,
      canViewMap: false,
      canViewTransfers: false,
      canViewForecasts: false,
      canUseVoice: true,
      canViewFederated: false,
      canViewModel: false,
    },
  },
  district_officer: {
    slug: "district_officer",
    label: "District Medical Officer",
    shortLabel: "District Command",
    scopeLabel: "District Warehouse & PHCs",
    summary: "District stock surveillance, transfer approvals, redistribution optimization, and forecasting.",
    workspaceHeadline: "District Supply Command",
    workspaceSubheadline: "Balance inventory across district warehouses and clinics before shortages emerge.",
    defaultRoute: "/dashboard",
    capabilities: {
      canViewDashboard: true,
      canLogMovement: true,
      canLogOperational: true,
      canMutateAlerts: true,
      canProposeTransfer: true,
      canApproveTransfer: true,
      canOperateTransfer: true,
      canRunForecast: true,
      canViewMap: false,
      canViewTransfers: true,
      canViewForecasts: true,
      canUseVoice: false,
      canViewFederated: false,
      canViewModel: false,
    },
  },
  state_officer: {
    slug: "state_officer",
    label: "State Health Officer",
    shortLabel: "State Operations",
    scopeLabel: "Statewide Network",
    summary: "Multi-district readiness, spatial stock mapping, inter-facility transfers, and federated learning.",
    workspaceHeadline: "State Supply Operations",
    workspaceSubheadline: "Coordinate regional cold-chain stock, spatial readiness, and district redistributions.",
    defaultRoute: "/dashboard",
    capabilities: {
      canViewDashboard: true,
      canLogMovement: true,
      canLogOperational: true,
      canMutateAlerts: true,
      canProposeTransfer: true,
      canApproveTransfer: true,
      canOperateTransfer: true,
      canRunForecast: true,
      canViewMap: true,
      canViewTransfers: true,
      canViewForecasts: true,
      canUseVoice: false,
      canViewFederated: true,
      canViewModel: false,
    },
  },
  national_policymaker: {
    slug: "national_policymaker",
    label: "National Policymaker",
    shortLabel: "Strategic Oversight",
    scopeLabel: "National Programme (Read-Only)",
    summary: "National visibility into demand forecasts, stock-out risk, anomalies, spatial maps, and model governance.",
    workspaceHeadline: "National Supply Intelligence",
    workspaceSubheadline: "Strategic oversight across public health networks, forecasts, and model performance.",
    defaultRoute: "/dashboard",
    capabilities: {
      canViewDashboard: true,
      canLogMovement: false,
      canLogOperational: false,
      canMutateAlerts: false,
      canProposeTransfer: false,
      canApproveTransfer: false,
      canOperateTransfer: false,
      canRunForecast: true,
      canViewMap: true,
      canViewTransfers: true,
      canViewForecasts: true,
      canUseVoice: false,
      canViewFederated: true,
      canViewModel: true,
    },
  },
}

export const ALL_NAV_ITEMS: NavItemConfig[] = [
  {
    href: "/dashboard",
    label: "Overview",
    description: "Role-scoped supply summary and live priorities",
    icon: "dashboard",
    group: "Workspace",
    roles: ["pharmacist", "district_officer", "state_officer", "national_policymaker"],
    showInSidebar: true,
  },
  {
    href: "/voice",
    label: "Voice Reports",
    description: "Speak Hindi or English updates for automatic stock extraction",
    icon: "voice",
    group: "Workspace",
    roles: ["asha", "pharmacist"],
    showInSidebar: true,
  },
  {
    href: "/inventory",
    label: "Inventory",
    description: "Live stock balances and append-only ledger movements",
    icon: "inventory",
    group: "Workspace",
    roles: ["pharmacist", "district_officer", "state_officer"],
    showInSidebar: true,
  },
  {
    href: "/alerts",
    label: "Alerts",
    description: "Critical stock-out warnings and anomaly notifications",
    icon: "alerts",
    group: "Workspace",
    roles: ["asha", "pharmacist", "district_officer", "state_officer", "national_policymaker"],
    showInSidebar: true,
  },
  {
    href: "/transfers",
    label: "Transfers",
    description: "Inter-facility redistribution and optimizer proposals",
    icon: "transfers",
    group: "Workspace",
    roles: ["district_officer", "state_officer", "national_policymaker"],
    showInSidebar: true,
  },
  {
    href: "/operational",
    label: "Operational Logs",
    description: "Patient footfall, staff attendance, and bed capacity",
    icon: "operational",
    group: "Workspace",
    roles: ["pharmacist", "district_officer", "state_officer"],
    showInSidebar: true,
  },
  {
    href: "/forecasts",
    label: "Forecasts",
    description: "14-day demand projections and stock-out risk curves",
    icon: "forecasts",
    group: "Intelligence",
    roles: ["district_officer", "state_officer", "national_policymaker"],
    showInSidebar: true,
  },
  {
    href: "/anomalies",
    label: "Anomalies",
    description: "Unusual consumption spikes and reporting drift",
    icon: "anomalies",
    group: "Intelligence",
    roles: ["district_officer", "state_officer", "national_policymaker"],
    showInSidebar: true,
  },
  {
    href: "/federated",
    label: "Federated Learning",
    description: "Privacy-preserving multi-state model aggregation rounds",
    icon: "federated",
    group: "Intelligence",
    roles: ["state_officer", "national_policymaker"],
    showInSidebar: false,
  },
  {
    href: "/model",
    label: "Model Governance",
    description: "Forecasting accuracy benchmarks and release health",
    icon: "model",
    group: "Intelligence",
    roles: ["national_policymaker"],
    showInSidebar: false,
  },
  {
    href: "/map",
    label: "Facility Map",
    description: "Geospatial stock readiness across districts and clinics",
    icon: "map",
    group: "Network",
    roles: ["state_officer", "national_policymaker"],
    showInSidebar: true,
  },
  {
    href: "/facilities",
    label: "Facilities",
    description: "Directory of warehouses, CHCs, and primary health centres",
    icon: "facilities",
    group: "Network",
    roles: ["district_officer", "state_officer", "national_policymaker"],
    showInSidebar: true,
  },
  {
    href: "/medicines",
    label: "Formulary",
    description: "NLEM essential medicines catalog and cold-chain specs",
    icon: "medicines",
    group: "Network",
    roles: ["pharmacist", "district_officer", "state_officer", "national_policymaker"],
    showInSidebar: true,
  },
  {
    href: "/notifications",
    label: "Notifications",
    description: "Role-scoped operational notices and escalations",
    icon: "notifications",
    group: "Account",
    roles: ["asha", "pharmacist", "district_officer", "state_officer", "national_policymaker"],
    showInSidebar: false,
  },
  {
    href: "/settings",
    label: "Settings",
    description: "Account profile, role permissions, and display preferences",
    icon: "settings",
    group: "Account",
    roles: ["asha", "pharmacist", "district_officer", "state_officer", "national_policymaker"],
    showInSidebar: true,
  },
]

export function isRoleSlug(value: string | undefined | null): value is RoleSlug {
  return Boolean(value && value in ROLE_METADATA)
}

export function normalizeRole(role: string | undefined | null): RoleSlug | null {
  if (!role) return null
  const slug = role.trim().toLowerCase()
  return isRoleSlug(slug) ? slug : null
}

export function getRoleMeta(role: string | undefined | null): RoleMetadata | null {
  const slug = normalizeRole(role)
  return slug ? ROLE_METADATA[slug] : null
}

export function getRoleCapabilities(role: string | undefined | null): RoleCapabilities {
  const meta = getRoleMeta(role)
  if (!meta) {
    return {
      canViewDashboard: false,
      canLogMovement: false,
      canLogOperational: false,
      canMutateAlerts: false,
      canProposeTransfer: false,
      canApproveTransfer: false,
      canOperateTransfer: false,
      canRunForecast: false,
      canViewMap: false,
      canViewTransfers: false,
      canViewForecasts: false,
      canUseVoice: false,
      canViewFederated: false,
      canViewModel: false,
    }
  }
  return meta.capabilities
}

export function getDefaultRouteForRole(role: string | undefined | null): string {
  return getRoleMeta(role)?.defaultRoute ?? "/dashboard"
}

export function getNavItemsForRole(role: string | undefined | null): NavItemConfig[] {
  const slug = normalizeRole(role)
  if (!slug) return []
  return ALL_NAV_ITEMS.filter((item) => item.showInSidebar !== false && item.roles.includes(slug))
}

export function normalizePathname(pathname: string): string {
  if (!pathname) return "/"
  const clean = pathname.split("?")[0].split("#")[0]
  if (clean.length > 1 && clean.endsWith("/")) {
    return clean.slice(0, -1)
  }
  return clean
}

export function canViewRoute(role: string | undefined | null, pathname: string): boolean {
  const slug = normalizeRole(role)
  const path = normalizePathname(pathname)
  if (path === "/" || path === "/login") return true
  if (!slug) return false

  const matched = ALL_NAV_ITEMS.find(
    (item) => path === item.href || path.startsWith(`${item.href}/`)
  )
  if (!matched) {
    return path === "/design-system"
  }
  return matched.roles.includes(slug)
}

export function getRouteMeta(pathname: string): NavItemConfig | null {
  const path = normalizePathname(pathname)
  return (
    ALL_NAV_ITEMS.find((item) => path === item.href || path.startsWith(`${item.href}/`)) ?? null
  )
}

export function resolvePostLoginRedirect(
  role: string | undefined | null,
  requestedRedirect: string | null | undefined
): string {
  const fallback = getDefaultRouteForRole(role)
  if (!requestedRedirect) return fallback
  const path = normalizePathname(requestedRedirect)
  if (!path.startsWith("/") || path === "/login" || path === "/") {
    return fallback
  }
  return canViewRoute(role, path) ? path : fallback
}
