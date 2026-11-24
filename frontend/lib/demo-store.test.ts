import test from "node:test"
import assert from "node:assert/strict"
import { DemoStore } from "./demo-store"
import { extractStockReport } from "./voice-extractor"

test("demo store seeds real CSV medicines, districts, facilities, and demo users", () => {
  const store = new DemoStore()
  assert.ok(store.medicines.length >= 6, "should load NLEM medicines")
  assert.ok(store.districts.length >= 3, "should load districts")
  assert.ok(store.facilities.some((f) => f.facility_code === "MH-13-PHC-036"), "should include PHC Kheda")
  assert.ok(store.facilities.some((f) => f.facility_code === "MH-13-DW-000"), "should include DW Nagpur")

  const auth = store.authenticate("officer.nagpur", "demo1234")
  assert.equal(auth.user.role_slug, "district_officer")
  assert.equal(auth.user.district_name, "Nagpur")
})

test("append-only stock ledger updates balances and auto-resolves stock-out alerts", () => {
  const store = new DemoStore()
  const officer = store.users.find((u) => u.username === "officer.nagpur")!
  const kheda = store.facilities.find((f) => f.facility_code === "MH-13-PHC-036")!
  const ors = store.medicines.find((m) => m.medicine_code === "ORS_LOW")!

  assert.equal(store.getBalance(kheda.id, ors.id), 0)
  const openOrsAlertBefore = store.alerts.find(
    (a) => a.facility_id === kheda.id && a.medicine_id === ors.id && a.status === "OPEN"
  )
  assert.ok(openOrsAlertBefore, "ORS stock-out alert should start OPEN")

  const entry = store.postMovement(officer, {
    facility_code: "MH-13-PHC-036",
    medicine_code: "ORS_LOW",
    delta: 250,
    reason: "RECEIVED",
    note: "Emergency restock",
  })
  assert.equal(entry.quantity_after, 250)
  assert.equal(store.getBalance(kheda.id, ors.id), 250)
  assert.equal(openOrsAlertBefore.status, "CLOSED")
})

test("transfer state machine enforces transitions and updates stock ledger on delivery", () => {
  const store = new DemoStore()
  const officer = store.users.find((u) => u.username === "officer.nagpur")!
  const proposed = store.transfers.find((t) => t.status === "PROPOSED")!
  const srcBefore = store.getBalance(proposed.from_facility_id, proposed.medicine_id)
  const dstBefore = store.getBalance(proposed.to_facility_id, proposed.medicine_id)

  store.actOnTransfer(officer, proposed.id, "approved")
  assert.equal(proposed.status, "APPROVED")

  store.actOnTransfer(officer, proposed.id, "dispatched")
  assert.equal(proposed.status, "DISPATCHED")

  store.actOnTransfer(officer, proposed.id, "delivered")
  assert.equal(proposed.status, "DELIVERED")
  assert.equal(store.getBalance(proposed.from_facility_id, proposed.medicine_id), srcBefore - proposed.quantity)
  assert.equal(store.getBalance(proposed.to_facility_id, proposed.medicine_id), dstBefore + proposed.quantity)
})

test("redistribution optimizer generates proposals for Nagpur district", () => {
  const store = new DemoStore()
  const nagpur = store.districts.find((d) => d.name === "Nagpur")!
  const result = store.solveTransfers(nagpur.id, 14)
  assert.equal(result.district, "Nagpur")
  assert.ok(result.proposals.length > 0, "should propose transfers for low/out items")
  assert.equal(result.proposals[0].priority, "CRITICAL")
})

test("voice extractor parses Hindi and English medicine quantities and actions", () => {
  const res = extractStockReport(
    "Received 200 Paracetamol tablets and ORS 50 sachets low urgent",
    "MH-13-PHC-036",
    "hi"
  )
  assert.equal(res.urgency, "CRITICAL")
  assert.equal(res.items.length, 2)
  assert.equal(res.items[0].medicine, "Paracetamol 500mg")
  assert.equal(res.items[0].qty, 200)
  assert.equal(res.items[0].action, "received")
})
