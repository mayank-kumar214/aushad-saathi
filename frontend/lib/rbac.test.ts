import test from "node:test"
import assert from "node:assert/strict"
import {
  canViewRoute,
  getDefaultRouteForRole,
  getNavItemsForRole,
  getRoleCapabilities,
  resolvePostLoginRedirect,
} from "./rbac"

test("ASHA worker cannot view or access inventory, operational logs, dashboard, transfers, or forecasts", () => {
  const navHrefs = getNavItemsForRole("asha").map((item) => item.href)

  assert.deepEqual(navHrefs, ["/voice", "/alerts", "/settings"])
  assert.equal(getDefaultRouteForRole("asha"), "/voice")
  assert.equal(canViewRoute("asha", "/voice"), true)
  assert.equal(canViewRoute("asha", "/alerts"), true)
  assert.equal(canViewRoute("asha", "/notifications"), true)
  assert.equal(canViewRoute("asha", "/settings"), true)

  // Screens ASHA must NOT see or access
  for (const forbidden of [
    "/dashboard",
    "/inventory",
    "/operational",
    "/transfers",
    "/forecasts",
    "/anomalies",
    "/map",
    "/federated",
    "/model",
    "/facilities",
    "/medicines",
  ]) {
    assert.equal(canViewRoute("asha", forbidden), false, `ASHA should not access ${forbidden}`)
  }

  const caps = getRoleCapabilities("asha")
  assert.equal(caps.canLogMovement, false)
  assert.equal(caps.canLogOperational, false)
  assert.equal(caps.canMutateAlerts, false)
  assert.equal(caps.canUseVoice, true)
})

test("Pharmacist has facility write permissions but cannot access district/state/national screens", () => {
  const navHrefs = getNavItemsForRole("pharmacist").map((item) => item.href)

  assert.equal(navHrefs.includes("/dashboard"), true)
  assert.equal(navHrefs.includes("/inventory"), true)
  assert.equal(navHrefs.includes("/operational"), true)
  assert.equal(navHrefs.includes("/voice"), true)
  assert.equal(navHrefs.includes("/alerts"), true)
  assert.equal(navHrefs.includes("/medicines"), true)

  for (const forbidden of ["/transfers", "/forecasts", "/anomalies", "/map", "/federated", "/model", "/facilities"]) {
    assert.equal(navHrefs.includes(forbidden), false, `Pharmacist nav must hide ${forbidden}`)
    assert.equal(canViewRoute("pharmacist", forbidden), false, `Pharmacist route guard must block ${forbidden}`)
  }

  const caps = getRoleCapabilities("pharmacist")
  assert.equal(caps.canLogMovement, true)
  assert.equal(caps.canLogOperational, true)
  assert.equal(caps.canApproveTransfer, false)
  assert.equal(caps.canViewMap, false)
})

test("District Officer can approve transfers and run forecasts, while State Officer adds geospatial map & federated learning", () => {
  const districtCaps = getRoleCapabilities("district_officer")
  assert.equal(districtCaps.canApproveTransfer, true)
  assert.equal(districtCaps.canProposeTransfer, true)
  assert.equal(districtCaps.canRunForecast, true)
  assert.equal(districtCaps.canViewMap, false)
  assert.equal(canViewRoute("district_officer", "/voice"), false)
  assert.equal(canViewRoute("district_officer", "/map"), false)
  assert.equal(canViewRoute("district_officer", "/federated"), false)

  const stateCaps = getRoleCapabilities("state_officer")
  assert.equal(stateCaps.canApproveTransfer, true)
  assert.equal(stateCaps.canViewMap, true)
  assert.equal(stateCaps.canViewFederated, true)
  assert.equal(canViewRoute("state_officer", "/map"), true)
  assert.equal(canViewRoute("state_officer", "/federated"), true)
  assert.equal(canViewRoute("state_officer", "/model"), false)
})

test("National Policymaker has strategic read-only visibility without frontline logging screens", () => {
  const navHrefs = getNavItemsForRole("national_policymaker").map((item) => item.href)
  const caps = getRoleCapabilities("national_policymaker")

  assert.equal(navHrefs.includes("/dashboard"), true)
  assert.equal(navHrefs.includes("/model"), false)
  assert.equal(navHrefs.includes("/map"), true)
  assert.equal(navHrefs.includes("/federated"), false)
  assert.equal(navHrefs.includes("/forecasts"), true)
  assert.equal(navHrefs.includes("/inventory"), false)
  assert.equal(navHrefs.includes("/operational"), false)
  assert.equal(navHrefs.includes("/voice"), false)

  assert.equal(caps.canLogMovement, false)
  assert.equal(caps.canLogOperational, false)
  assert.equal(caps.canMutateAlerts, false)
  assert.equal(caps.canApproveTransfer, false)
  assert.equal(caps.canProposeTransfer, false)
  assert.equal(caps.canViewFederated, true)
  assert.equal(caps.canViewModel, true)
})

test("resolvePostLoginRedirect blocks unauthorized requested redirects and defaults cleanly per role", () => {
  assert.equal(resolvePostLoginRedirect("asha", "/inventory"), "/voice")
  assert.equal(resolvePostLoginRedirect("asha", "/alerts"), "/alerts")
  assert.equal(resolvePostLoginRedirect("pharmacist", "/transfers"), "/dashboard")
  assert.equal(resolvePostLoginRedirect("district_officer", "/transfers"), "/transfers")
  assert.equal(resolvePostLoginRedirect("national_policymaker", "/model"), "/model")
  assert.equal(resolvePostLoginRedirect("national_policymaker", "/operational"), "/dashboard")
})
