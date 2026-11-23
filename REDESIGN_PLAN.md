# Aushad Saathi Redesign Plan

## 1. Product and redesign intent

Aushad Saathi is a federated-AI medicine stock system for Indian primary health care workflows. It supports:

- **Pharmacist:** record stock movements, inspect local balances, acknowledge alerts, and execute approved transfers.
- **District officer:** monitor district stock, approve or reject transfers, run and review forecasts, and investigate anomalies.
- **State officer:** review state and district coverage, compare facilities, approve redistribution, and operate federated-learning views.
- **National policymaker:** monitor national readiness, compare states and districts, review model quality, and govern federated learning.
- **ASHA worker:** submit voice-first facility reports quickly and review whether they were processed correctly.

The redesign is an operational Carbon-style interface, not a marketing page. It uses IBM Plex Sans and IBM Plex Sans Devanagari, a light-first surface system, square/Carbon geometry, teal as the sole interactive accent, restrained status semantics, and high-density but readable information.

### Source precedence

1. `DESIGN-OVERRIDES.md` wins where it conflicts with `DESIGN.md`.
2. `DESIGN.md` supplies the default IBM/Carbon foundation, spacing, typography, component hierarchy, and responsive behavior.
3. Product requirements and existing API behavior fill the operational gaps.

### Override decisions

- Primary teal: `#0F766E`; hover: `#0B5F58`.
- No IBM blue remains as an accent. IBM Blue tokens are removed or alias-mapped to teal.
- Status colors are used only for stock or operational status:
  - Red: stock-out or error.
  - Amber: low stock or expiring.
  - Green: healthy or successful.
  - Grey: simulated, unknown, disabled, or no data.
- Cards use an 8px radius, 1px border, and no shadow.
- Buttons use square or very lightly squared geometry except badges and status pills.
- Every data point is paired with a source badge: **Official**, **Reference**, **Derived**, **Operational**, or **Simulated**.
- Dashboard priority is alerts and pending approvals, then the map, then KPIs.
- Dark mode is fully dark with no mixed light/dark surfaces.
- Minimum 44px touch targets; 48px where practical for touch and Carbon controls.

### Provenance normalization

The existing backend provenance values include `OFFICIAL`, `REFERENCE_SEED`, `DERIVED`, `OPERATIONAL`, and `SIMULATED`. The UI should display:

- `OFFICIAL`
- `REFERENCE`
- `DERIVED`
- `OPERATIONAL`
- `SIMULATED`

`REFERENCE_SEED` should be normalized to `REFERENCE` at the frontend boundary or by a small shared formatter. Source badges must remain visible beside numeric values, chart summaries, tables, and model outputs.

---

## 2. Existing implementation audit

### Routes

The frontend currently contains 17 routes:

- `/`
- `/login`
- `/dashboard`
- `/inventory`
- `/alerts`
- `/transfers`
- `/forecasts`
- `/anomalies`
- `/voice`
- `/operational`
- `/map`
- `/facilities`
- `/medicines`
- `/federated`
- `/model`
- `/notifications`
- `/settings`

### Shared foundation

- `frontend/app/globals.css`: current global tokens and utility classes.
- `frontend/app/layout.tsx`: font loading and provider composition.
- `frontend/components/providers.tsx`: TanStack Query provider.
- `frontend/components/theme-provider.tsx`: light/dark theme behavior.
- `frontend/components/layout/app-shell.tsx`: sidebar, top bar, scope selector, search, notifications, and profile controls.
- `frontend/components/ui/*`: button, card, input, label, badge, table, tabs, dialog, select, toast, and chart primitives.
- `frontend/components/charts/stock-heat.tsx`: stock visualization.
- `frontend/components/map-view.tsx`: Leaflet, clustering, heatmap, and map popups.

### Current behavior that must be preserved

- JWT-backed API calls and role-scoped navigation.
- TanStack Query cache and mutation invalidation.
- Stock ledger append-only movement logic.
- Voice recording, transcription, extraction, and playback.
- Transfer state machine and stock movement on delivery.
- Forecast, anomaly, optimization, and federated endpoints.
- Facility map filters and modes.
- Existing route URLs and copy meaning.
- Demo-account login flow and password-change flow.

### Identified redesign gaps

- The current shell and primitives still contain previous Apple-style values and geometry.
- Cards, inputs, and buttons are not consistently aligned with the Carbon/override system.
- Dark mode is mixed and is not yet fully dark.
- Status and source badges do not cover every data point.
- The dashboard still gives KPIs/visualizations precedence over alerts and approvals.
- Transfer rejection currently accepts an optional note. The redesign requires rejection reasons and should expose a required reason field.
- Source provenance is not consistently rendered in all list, chart, and detail surfaces.
- Several pages place status information below the primary action instead of near the decision.
- Mobile navigation and role-specific task flows need stronger prioritization.

---

## 3. Role and task model

## Pharmacist

Primary jobs:

1. Confirm the medicines and facilities under their responsibility.
2. Review open shortages and expiring/low stock.
3. Record receipts, dispensations, adjustments, and wastage.
4. Start, review, and complete assigned transfers.
5. Record daily footfall, attendance, or bed status when permitted.
6. Process voice reports if used for local stock entry.

Default landing page: `/dashboard`.

Recommended navigation:

1. Overview
2. Inventory
3. Alerts
4. Transfers
5. Voice Reports
6. Operational
7. Medicines
8. Facilities
9. Notifications
10. Settings

## District officer

Primary jobs:

1. Review district alerts and pending transfer approvals.
2. Approve or reject redistribution proposals.
3. Inspect facility-level stock and projected shortages.
4. Run or review demand forecasts.
5. Investigate anomalies.
6. Coordinate district operational data.

Default landing page: `/dashboard`.

Recommended navigation:

1. Overview
2. Alerts
3. Transfers
4. Inventory
5. Facility Map
6. Forecasts
7. Anomalies
8. Facilities
9. Operational
10. Medicines
11. Notifications
12. Settings

## State officer

Primary jobs:

1. Compare district and facility readiness.
2. Review statewide alerts and approval queues.
3. Investigate forecast, anomaly, and model-quality trends.
4. Review federated participation and transfer flows.
5. Use the map to locate stock concentration or shortage clusters.

Default landing page: `/dashboard`.

Recommended navigation:

1. Overview
2. Alerts
3. Transfers
4. Facility Map
5. Inventory
6. Forecasts
7. Anomalies
8. Federated Learning
9. Facilities
10. Operational
11. Medicines
12. Notifications
13. Settings

## National policymaker

Primary jobs:

1. Assess national and state-level readiness.
2. Review critical alert and unresolved approval queues.
3. Compare forecast coverage and model quality.
4. Monitor federated-learning rounds and participation.
5. Inspect geospatial shortages without losing national context.

Default landing page: `/dashboard`.

Recommended navigation:

1. Overview
2. Alerts
3. Transfers
4. Facility Map
5. Forecasts
6. Anomalies
7. Federated Learning
8. Model Hub
9. Inventory
10. Facilities
11. Medicines
12. Operational
13. Notifications
14. Settings

## ASHA worker

Primary jobs:

1. Open the voice report task.
2. Record or type a stock report.
3. Review extracted medicines, quantities, and actions.
4. Confirm the facility or correct extraction.
5. Hear or review the system confirmation.

Default landing page: `/voice`.

Recommended navigation:

1. Voice Reports
2. Operational
3. Notifications
4. Settings

Inventory and alert access for ASHA should remain role-aware and only expose the facility scope.

---

## 4. Global navigation and shell

## Desktop

- Replace the Apple-style sidebar treatment with a 248px Carbon navigation rail.
- Use a 48px utility/top bar and a 32px utility ribbon where needed.
- The utility ribbon may show scope, live state, and data refresh status.
- The top bar should show:
  - role and scope,
  - global search,
  - notification count,
  - theme control,
  - profile/menu.
- The sidebar may remain fixed, but its active item uses the teal accent and a 2px left indicator or selected surface.
- No large logo tile or decorative icon is needed.

## Mobile and tablet

- Collapse below 672px: utility ribbon hidden, sidebar replaced by a hamburger/drawer.
- Keep the brand name, search trigger, notifications, and menu in the compact top bar.
- For ASHA and pharmacist use cases, prioritize large 48px targets and a short task-first navigation.
- Avoid five-column toolbars; move filters into a sheet or an expandable filter row.
- Tables must become stacked records/cards or horizontally scrollable with the key field first.

## Scope behavior

The existing scope selector should reflect the signed-in user's authoritative scope, not a free choice that could imply broader access. UI scope options should be:

- ASHA/PHC: facility name.
- Pharmacist: facility name.
- District officer: district name.
- State officer: state name.
- National policymaker: National.

Every page header should show the active scope and a source badge for the primary dataset.

---

## 5. Page-by-page information priority

## `/login`

1. Product name and concise purpose.
2. Username and password.
3. Sign-in action.
4. Demo accounts, clearly identified as `SIMULATED`.
5. Inline validation and authentication error.

States:

- Default
- Entered/valid
- Required-field error
- Invalid credentials
- Loading
- Redirecting
- Demo-account loading

The login card is a 8px bordered surface, 24px padding, and not a marketing hero.

## `/`

This public landing page should present Aushad Saathi as an operational public-health system:

1. Purpose statement.
2. Sign-in action.
3. System capabilities.
4. Data/source honesty.
5. Demo account/role context.

Preserve copy meaning, but remove promotional marketing density and previous Apple-style section pacing. Use plain white and surface-1 bands rather than full-bleed alternating dark tiles.

## `/dashboard`

Override priority:

1. Open alerts and stock-out items.
2. Pending transfer approvals and rejected/blocked work.
3. Facility map or district map summary.
4. KPI strip last.
5. Recent activity/system status.

Recommended structure:

- Page header: scope, refresh time, source badges.
- Alert/action queue first.
- Pending transfer queue second.
- Map summary third.
- KPI strip fourth.
- Recent trends and stock details below.
- Quick actions only for permitted roles.

Every alert should show severity, medicine/facility, created time, source, and action.
Every pending transfer should show route, quantity, medicine, priority, requester, age, source, and Approve/Reject.

States:

- Loading/skeleton
- Empty
- Partial API failure
- Permission-limited scope
- Live update
- Refresh stale

## `/inventory`

Priority:

1. Low/stock-out/expiring items.
2. Current balances and days of cover.
3. Search and filters.
4. Append-only movement log action.

Recommended structure:

- Page header and **Log movement** primary action.
- Low-stock summary strip.
- Search/filter controls.
- Current balance table.
- Pagination.
- Low-stock detail area.

Table key fields:

- Facility
- Medicine
- Current balance
- Reorder threshold
- Days of cover
- Status
- Last movement
- Source

Movement dialog fields:

- Facility
- Medicine
- Quantity/delta
- Reason
- Note
- Save and cancel

States:

- Loading
- Empty balances
- No filter matches
- Negative/invalid quantity
- Unsupported medicine/facility
- Save pending
- Save success
- Save error
- Expiry/low-stock emphasis

## `/alerts`

Priority:

1. Open critical/high alerts.
2. Status and severity filters.
3. Alert list.
4. Historical closed alerts.

Each row includes:

- Severity
- Status
- Alert type
- Message
- Facility/district/medicine
- Source badge
- Created time
- Acknowledge and close actions

States:

- Open
- Acknowledge pending
- Acknowledged
- Closed
- Empty
- Loading
- Mutation error

Status colors may not become a second brand accent. All interactive controls remain teal.

## `/transfers`

Priority:

1. Pending approvals and immediate action.
2. Transfers in dispatch/transit.
3. Transfer history.
4. Optimizer output.

Every transfer row shows:

- Transfer code
- Source and destination
- Medicine
- Quantity
- Priority
- Status
- Proposed reason
- Optimization source or manual source
- Age/created time
- Provenance
- Required actions

Required workflow:

- PROPOSED: Approve and Reject.
- APPROVED: Dispatch.
- DISPATCHED: Mark in transit.
- IN_TRANSIT: Mark delivered.
- DELIVERED: final success.
- REJECTED/CANCELLED: final state.

Reject implementation requirement:

- Rejection requires a non-empty reason in the UI and API.
- Use a confirmation dialog or inline reason field.
- Show the rejection reason in the event timeline and transfer detail.
- The backend `TransferAction.note` must be validated for `REJECTED`; a missing reason is a 422/400, not a best-effort cancellation.

States:

- Proposed
- Approve pending
- Reject reason required
- Rejected
- Approved
- Dispatched
- In transit
- Delivered
- Delivery error
- Cancelled
- Optimizer loading/result/error/empty

## `/forecasts`

Priority:

1. Run status and latest completion.
2. High and critical projected stock-out rows.
3. Prediction table.
4. Risk summary chart.

Every forecast row shows:

- Facility
- Medicine
- Forecast date
- q10/q50/q90
- Stockout risk
- Risk level
- Projected stockout date
- Model
- **Derived** source badge

States:

- Run queued
- Running
- Completed
- Partial
- Failed
- No runs
- No selected run
- Prediction loading
- Empty prediction

## `/anomalies`

Priority:

1. High-confidence anomalies.
2. Facility and medicine context.
3. Z-score/confidence and AI backend.
4. Explanation and provenance.

Anomaly detail states:

- Loading
- Selected
- High confidence
- Medium confidence
- Low confidence
- Empty
- Data unavailable

No red/amber/green color should imply model quality outside the stock semantics. Use neutral surfaces and a teal confidence indicator or textual confidence tier.

## `/voice`

This is a mobile-first role task and should be visually dense but one-action clear.

Priority:

1. Recording status and facility.
2. Start/stop recording.
3. Transcript.
4. Extracted stock items.
5. Confirmation audio and manual extraction fallback.

States:

- Ready
- Microphone permission pending
- Recording
- Processing
- STT success
- STT failure
- Extraction success
- Extraction fallback/rule
- Low-confidence extraction
- No items detected
- Audio playback
- Cleared
- Offline/API error

Use a fixed bottom action area on small screens for Start/Stop and Confirm if confirmation is added.

## `/operational`

Priority:

1. Active tab and next required entry.
2. Footfall, staff, or bed form.
3. Historical records.
4. Data source.

Tabs:

- Footfall
- Staff
- Beds

States:

- Loading
- Empty per tab
- Save pending
- Save success
- Validation error
- API error
- `SIMULATED` or `OPERATIONAL` source indication

## `/map`

Priority:

1. Stock-out and low-stock markers.
2. Map mode and filters.
3. Facility details/popups.
4. Aggregate KPI count.

Map controls must remain legible over the map and must use teal for interactive controls. Stock statuses use red/amber/green/grey where those meanings are valid.

States:

- Loading
- No coordinates
- Filtered no results
- Marker mode
- Heatmap mode
- Both
- Popup selected
- Plugin unavailable
- Map tile unavailable

No box shadow on page cards or controls. Map popup may use only a 1px border and flat geometry.

## `/facilities`

Priority:

1. Operational status.
2. District/state/block context.
3. Facility identity and type.
4. Beds and medicines tracked.
5. Detail dialog.

States:

- Loading
- Empty
- No matches
- Operational
- Partial/degraded
- Closed
- Details open

## `/medicines`

Priority:

1. Name and medicine code.
2. Criticality.
3. Category and unit.
4. Reorder threshold.
5. NLEM year and active status.
6. Reference source.

States:

- Loading
- Empty
- Filtered no matches
- Active
- Inactive
- Low/medium/high/critical

## `/federated`

Priority:

1. Run controls and execution state.
2. Latest round/global metric.
3. Round history.
4. Client/sample/model context.

States:

- Idle
- Running
- Complete
- Failed
- Invalid round/client count
- Empty history
- Stale/partial metric

Every model result is **Derived** or **Simulated** as appropriate.

## `/model`

Priority:

1. Model registry and purpose.
2. Latest quality signal.
3. Run history.
4. Provenance and limitations.

For each model show:

- Name
- Stack
- Role
- Output
- Provenance
- Current status

## `/notifications`

Priority:

1. Unread notifications.
2. Alert/transfer/voice/model grouping.
3. Mark-read action.
4. Timestamp and reference.

States:

- Loading
- Empty
- Unread
- Read
- Mutation pending/error
- Badge count

## `/settings`

Priority:

1. Profile and scope.
2. Password/security.
3. Theme and user preferences.
4. System health and data-source status.

States:

- Loading profile
- Profile unavailable
- Password mismatch
- Password too short
- Updating
- Success
- Failure
- Health reachable/degraded

Dark theme should be fully dark: same component geometry and hierarchy, but all surfaces, borders, inputs, menus, dialogs, tables, and disabled states use the dark palette.

---

## 6. Component inventory

### AppShell

- Fixed desktop sidebar
- Mobile drawer
- Utility/top bar
- Active navigation
- Scope label
- Global search
- Notification control
- Theme control
- Profile menu
- Role-aware navigation
- Loading/empty/permission states

### Button

Variants:

- Primary
- Secondary
- Tertiary
- Ghost
- Danger
- Icon
- Text/link

States:

- Default
- Hover
- Pressed
- Focused
- Disabled
- Loading
- Selected where used as a toggle

Rules:

- 48px minimum height for primary operational actions.
- 8px card radius; buttons are square or up to 4px radius.
- Primary uses teal `#0F766E`.
- Pressed uses `#0B5F58`.
- Danger uses semantic red and requires clear confirmation.

### Card

Variants:

- Feature/data card
- Elevated surface card using surface-1
- Product/detail card
- Alert/action card
- Map card
- Dialog surface

States:

- Default
- Hover
- Selected
- Loading
- Empty
- Error
- Disabled

Cards use 8px radius, 1px border, no shadow.

### Text input

States:

- Default
- Hover
- Focused
- Filled
- Placeholder
- Disabled
- Read-only
- Error
- Success only where validation is meaningful

Base background is surface-1. Focus has a 2px teal bottom underline and 1px strong bottom rule behavior. Error has a 2px semantic-red bottom underline and a text error message.

### Search input

- Search icon
- Clear action
- Loading indicator
- Empty state
- No-result state
- Keyboard focus

Search should not appear pill-shaped under this design.

### Select

States:

- Closed
- Open
- Selected
- Placeholder
- Disabled
- Loading
- Error

Use square/4px menu surfaces and 44px options.

### Tabs

States:

- Default
- Hover
- Selected
- Focused
- Disabled

Selected tab has a 2px teal underline. Tabs remain square and touch-safe.

### Table

States:

- Loading
- Empty
- Error
- Filtered
- Selected row
- Sortable header
- Paginated
- Mobile collapsed

Rules:

- Key identifier first.
- Status/source badges in dedicated columns.
- Numeric values right-aligned with tabular numerals.
- Sticky header only where useful.
- No card-like row rounding.

### Badge

Badge types:

- Stock status
- Operational status
- Transfer status
- Model status
- Source provenance

States:

- Neutral
- Success
- Warning
- Error
- Info (teal)
- Loading/unknown

Pills are allowed only for badges and status labels. The badge height is at least 24px; status indicators used in compact mobile layouts must be at least 44px hit areas where interactive.

### Source badge

Required variants:

- Official
- Reference
- Derived
- Operational
- Simulated

Every data region must identify the source immediately adjacent to:

- page KPIs,
- chart titles,
- table summaries,
- forecast values,
- anomaly results,
- transfer proposals,
- voice extraction,
- operational records,
- federated metrics,
- map aggregates.

Use neutral/grey or teal for provenance; never use stock status colors for provenance.

### Dialog/modal

States:

- Open
- Focus trapped
- Loading
- Confirmation
- Validation error
- Success
- Destructive confirmation
- Mobile full-height

All dialogs use 8px radius, 1px border, no shadow.

### Alert

States:

- Info
- Success
- Warning
- Error
- Dismissible
- Loading

Semantic colors are permitted only for true system or stock meaning. They are not brand accents.

### Toast

States:

- Success
- Error
- Warning
- Info
- Loading/saving
- Dismissed

Toast surfaces use flat/8px border treatment and no shadows.

### Transfer action strip

States:

- Proposed
- Approve pending
- Reject reason required
- Reject pending
- Approved
- Rejected
- Dispatched
- In transit
- Delivered
- Cancelled
- API error

Reject reason is mandatory and visible in the event timeline.

### Empty state

Every list and panel needs:

- Neutral icon or simple typographic symbol
- Short explanation
- Current filter/source context
- A clear permitted action if one exists

### Skeleton/loading state

- Preserve layout height.
- Use surface-1 shimmer or flat opacity.
- Avoid decorative animation in low-bandwidth/mobile contexts.

### Chart

- Flat/compact plot area.
- Teal for primary interactive or baseline data.
- Red for stock-out.
- Amber for low/expiring.
- Green for healthy.
- Grey for unknown/simulated.
- Accessible labels and table alternatives.
- Source badge near title and refresh time.

### Map

- 1px flat container border.
- Teal controls.
- Red stock-out marker.
- Amber low-stock marker.
- Green adequate-stock marker.
- Grey unknown/no-data marker.
- Accessible popup details and source badge.
- Keyboard/fallback list when coordinates or map tiles are unavailable.

### Voice recording control

- Ready
- Permission requested
- Recording
- Processing
- Success
- Partial extraction
- Failure
- Retry

Keep recording as a clear teal primary action. Recording/stop state may use semantic red as a status, not as a brand accent.

---

## 7. Token plan

## Color tokens

Replace the current Apple-era token set with:

- `--primary: #0F766E`
- `--primary-hover: #0B5F58`
- `--primary-pressed: #084F49`
- `--primary-contrast: #FFFFFF`
- `--ink: #161616`
- `--ink-muted: #525252`
- `--ink-subtle: #8C8C8C`
- `--canvas: #FFFFFF`
- `--surface-1: #F4F4F4`
- `--surface-2: #E0E0E0`
- `--hairline: #E0E0E0`
- `--hairline-strong: #161616`
- `--inverse-canvas: #161616`
- `--inverse-surface-1: #262626`
- `--inverse-ink: #FFFFFF`
- `--inverse-ink-muted: #C6C6C6`
- `--success: #24A148`
- `--warning: #F1C21B`
- `--error: #DA1E28`
- `--info: #0F766E`
- `--simulated: #8C8C8C`

Dark theme requirement:

- `--canvas: #161616`
- `--surface-1: #262626`
- `--surface-2: #393939`
- `--ink: #FFFFFF`
- `--ink-muted: #C6C6C6`
- `--ink-subtle: #A8A8A8`
- `--hairline: #525252`
- `--inverse-canvas: #F4F4F4`
- `--inverse-surface-1: #E0E0E0`
- `--inverse-ink: #161616`

Keep dark status text and fills at contrast-safe combinations; do not simply invert the light palette or leave inputs as mixed light surfaces.

## Typography tokens

- IBM Plex Sans for Latin text.
- IBM Plex Sans Devanagari for Hindi labels, fallback and mixed text.
- Display XL: 76px/300/1.17/-0.5px, responsive to 42px on mobile.
- Display LG: 60px/300/1.17/-0.4px.
- Display MD: 42px/300/1.20.
- Headline: 32px/400/1.25.
- Card title: 24px/400/1.33.
- Subhead: 20px/400/1.40.
- Body large: 18px/400/1.50.
- Body: 16px/400/1.50/0.16px.
- Body small: 14px/400/1.29/0.16px.
- Emphasis: 14px/600/1.29/0.16px.
- Caption: 12px/400/1.33/0.32px.
- Button: 14px/400/1.29/0.16px.

Display type scales down without changing weight. No 500 weight; no Apple tracking or Apple font stack.

## Spacing

- 4px base grid:
  - 4, 8, 12, 16, 24, 32, 48, 96.
- 24px default card padding.
- 32px product/detail card padding.
- 48px hero/CTA padding.
- 96px marketing section spacing only where used; operational pages should be denser.
- 48px mobile page gutters where the existing mobile shell needs simplification, otherwise 16px.

## Radius and border

- Cards: 8px override.
- Buttons: 0px default; 4px only for compact utility controls.
- Inputs: 0px.
- Dialog: 8px.
- Tabs: 0px.
- Badges/status pills: pill/full only.
- Map/dialog/menu: 4px or 8px, never decorative rounded containers.

All cards and panels use 1px border and no shadow.

## Breakpoints

- Mobile: 320px+
- Tablet: 672px
- Desktop: 1056px
- Desktop XL: 1312px
- Carbon max grid: 1584px

Grid:

- 4 columns at wide desktop.
- 2 columns at 1056px.
- 1 column below 672px.
- 16/8/4 conceptual Carbon grid.

## Touch and accessibility

- 44px minimum, 48px preferred.
- Visible 2px teal focus ring.
- 2px red error underline.
- 4.5:1 text contrast for normal text.
- 3:1 for interface boundaries and focus indicators where applicable.
- Keyboard-operable menus, drawers, dialogs, tabs, map fallback, and transfer actions.
- Screen-reader names for icon buttons.
- Status is never conveyed by color alone.
- Source badges are accompanied by text.

---

## 8. Phased implementation order

## Phase 1 — Foundation and tokens

Files:

- `frontend/app/globals.css`
- `frontend/app/layout.tsx`
- `frontend/package.json`
- `frontend/components/providers.tsx`
- `frontend/components/theme-provider.tsx`

Tasks:

1. Add IBM Plex Sans and IBM Plex Sans Devanagari.
2. Replace Apple/blue CSS variables with Carbon + override teal tokens.
3. Implement complete light and dark token sets.
4. Remove previous shadows and 500/Apple style rules.
5. Add Carbon 4px spacing and breakpoint utilities.
6. Create shared CSS utility classes for cards, data regions, source badges, page sections, status text, and dark surfaces.

Exit check:

- No Apple font, Apple radius, previous blue, or mixed dark/light surface remains in the foundation.
- Build/typecheck passes.

## Phase 2 — Shared UI and shell

Files:

- `frontend/components/ui/button.tsx`
- `frontend/components/ui/card.tsx`
- `frontend/components/ui/input.tsx`
- `frontend/components/ui/label.tsx`
- `frontend/components/ui/badge.tsx`
- `frontend/components/ui/select.tsx`
- `frontend/components/ui/dialog.tsx`
- `frontend/components/ui/table.tsx`
- `frontend/components/ui/tabs.tsx`
- `frontend/components/ui/toast.tsx`
- `frontend/components/layout/app-shell.tsx`
- `frontend/components/ui/source-badge.tsx` — new shared component
- `frontend/components/ui/status-badge.tsx` — new shared component
- `frontend/components/ui/empty-state.tsx` — new shared component
- `frontend/components/ui/skeleton.tsx` — new shared component

Tasks:

1. Replace previous Apple-style button, card, input, and badge geometry.
2. Implement all default, hover, press, focus, disabled, loading, empty, and error states.
3. Add one shared source badge formatter and one source badge component.
4. Rebuild the desktop sidebar and mobile drawer.
5. Make navigation role-aware and scope-aware.
6. Move search and notifications to the top utility bar.
7. Add a complete dark-theme component pass.

Exit check:

- A component showcase route can visually validate every state, or existing story/test tooling is used.
- Shared components meet 44px targets and 4.5:1 text contrast.

## Phase 3 — Login and role entry

Files:

- `frontend/app/page.tsx`
- `frontend/app/login/page.tsx`

Tasks:

1. Rebuild public entry and login surfaces with 8px bordered cards.
2. Mark demo users and simulated data clearly.
3. Improve validation/error/loading states.
4. Redirect ASHA workers to `/voice`; retain existing role routing for others.

Exit check:

- All role accounts can authenticate and land on the correct role task.
- Login is usable at 320px width.

## Phase 4 — Dashboard, alerts, and transfers

Files:

- `frontend/app/dashboard/page.tsx`
- `frontend/app/alerts/page.tsx`
- `frontend/app/transfers/page.tsx`
- `frontend/components/charts/stock-heat.tsx`
- `backend/app/routers/transfers.py`
- `backend/app/schemas/intelligence_schemas.py`

Tasks:

1. Reorder dashboard: alert queue, approval queue, map, KPI strip.
2. Add role-specific empty and permission states.
3. Add source badges beside every dashboard data region.
4. Add transfer timeline/detail and required rejection reason.
5. Enforce rejection reason in the backend.
6. Ensure Approve and Reject both exist wherever a proposed transfer is visible.
7. Preserve all existing transfer state transitions and ledger behavior.

Exit check:

- District/state officers see pending approvals first.
- Reject cannot submit without a reason.
- Delivery still posts one transfer-out and transfer-in ledger entry.

## Phase 5 — Inventory and operational reporting

Files:

- `frontend/app/inventory/page.tsx`
- `frontend/app/operational/page.tsx`
- `frontend/app/voice/page.tsx`
- `frontend/app/notifications/page.tsx`
- `frontend/app/facilities/page.tsx`
- `frontend/app/medicines/page.tsx`

Tasks:

1. Make low/stock-out items the first inventory view.
2. Add provenance to balances and movement records.
3. Rebuild movement and operational forms with validation.
4. Optimize voice reporting for 320–672px screens.
5. Add extracted-item correction/confirmation UI if current API flow permits it.
6. Convert notification records to source-aware flat cards.
7. Rebuild facility and medicine tables for mobile.

Exit check:

- Pharmacist and ASHA tasks are one-to-two actions from landing.
- Voice success/error and no-item states are readable.
- No stock status is shown without source context.

## Phase 6 — Intelligence and analysis

Files:

- `frontend/app/forecasts/page.tsx`
- `frontend/app/anomalies/page.tsx`
- `frontend/app/federated/page.tsx`
- `frontend/app/model/page.tsx`
- `frontend/app/map/page.tsx`
- `frontend/components/map-view.tsx`
- `frontend/components/ui/chart.tsx`

Tasks:

1. Surface derived values with explicit source badges.
2. Prioritize forecast stock-out risk and anomaly confidence.
3. Replace mixed accent/chart colors with neutral, teal, and stock semantics.
4. Rebuild map markers/popups and add a coordinate/map fallback.
5. Add federated and model run quality/error states.
6. Provide table alternatives for charts and map summaries.

Exit check:

- No data visualization uses a status color as decoration.
- All derived/simulated model outputs are labelled.

## Phase 7 — Settings and system surfaces

Files:

- `frontend/app/settings/page.tsx`
- `frontend/app/notifications/page.tsx`
- `frontend/app/layout.tsx`
- `frontend/components/theme-provider.tsx`

Tasks:

1. Rebuild profile and security information.
2. Add theme preference persistence and no-mixed-theme behavior.
3. Add source/data health and refresh status.
4. Verify password, profile, and health states.

Exit check:

- Theme toggles every surface.
- Profile scope matches backend authorization.

## Phase 8 — Responsive/accessibility/QA

Files:

- All files above
- `frontend/eslint.config.mjs`
- `frontend/package.json`
- Optional Playwright or existing test tooling

Tasks:

1. Validate 320, 672, 1056, 1312, and 1584px layouts.
2. Test desktop, tablet, and phone navigation.
3. Test keyboard focus and screen-reader names.
4. Verify 44px/48px targets.
5. Verify normal-text 4.5:1 contrast in light and dark themes.
6. Remove all previous Apple-era classes and inline colors.
7. Add or run visual regression snapshots for all pages.
8. Run typecheck, lint, and production build.

Exit check:

- No route, API, copy meaning, or authorization behavior changes.
- Full build succeeds.
- Every role task is reachable in its role shell.

---

## 9. Validation matrix

| Test | Pharmacist | District | State | National | ASHA |
|---|---|---|---|---|---|
| Login and role scope | Pass | Pass | Pass | Pass | Pass |
| Overview alert priority | Open | Open | Open | Open | Limited |
| Pending transfer approval | Execute | Approve/reject | Approve/reject | View | N/A |
| Inventory movement | Own facility | Scope | Scope | Scope | Limited |
| Voice report | Optional | Optional | N/A | N/A | Primary |
| Forecast review | Limited | Primary | Primary | Primary | N/A |
| Map review | N/A | District | State | National | N/A |
| Federated model | N/A | N/A | Primary | Primary | N/A |
| Rejection reason | N/A | Required | Required | N/A | N/A |
| Mobile layout | Pass | Pass | Pass | Pass | Primary |
| Dark theme | Pass | Pass | Pass | Pass | Pass |

---

## 10. Acceptance criteria

The redesign is complete when:

1. Aushad Saathi uses teal `#0F766E` and no IBM blue or previous Apple accent.
2. Cards use 8px radius, 1px border, and no shadow.
3. All buttons, inputs, and cards use the documented flat or low-radius geometry.
4. All text meets 4.5:1 contrast.
5. Every interactive target is at least 44px, with 48px for major actions.
6. Light mode is the default and dark mode has fully dark surfaces.
7. Dashboard priority is alerts, approvals, map, then KPIs.
8. Every data region has a source badge.
9. Every transfer page/row exposes Approve/Reject for authorized proposed transfers.
10. Reject requires a reason in UI and API.
11. Pharmacist, district officer, state officer, national policymaker, and ASHA tasks are role-specific.
12. Mobile navigation, tables, voice workflow, and dialogs are usable.
13. Routes, copy meaning, API behavior, and authorization remain intact.
14. Typecheck, lint, and production build pass.
