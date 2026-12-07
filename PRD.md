# PRD: Anuman App — 14-Module Civil Construction Suite & SiteCheck RFI

**Date:** 7 Dec 2026 · **Owner:** @Siddharth · **Contributors:** Prathmesh · **Status:** v2.2 Build Alignment (14-Module Enterprise Suite + 5 Project Types + Sync/Async WBS)  
**Version:** 2.2 (Expanded from SiteCheck RFI v2.1 to full 14-Module PMC/Contractor/Client Suite)  
**References:**
- Original MVP PRD (1 Dec / revised 3 Dec 2026)
- [BRD.md](file:///c:/00_Storage/Contech%20App/ConTech-App/BRD.md)
- [ARCHITECTURE.md](file:///c:/00_Storage/Contech%20App/ConTech-App/ARCHITECTURE.md)
- [schema.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/schema.sql)
- [003_14_modules_suite.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/migrations/003_14_modules_suite.sql)

---

## 1. Overview & Problem

The **RFI (Request for Inspection)** module—branded **SiteCheck RFI** within the **Anuman App** construction management suite—gives contractors and QC teams a single traceable system to request, assign, review, and decide site inspections so no work is covered or built over without a recorded approval.

Today, requests move through paper forms, phone calls, and WhatsApp, causing:
- Rework when work proceeds before approval
- Rejections caused by incomplete paperwork rather than poor workmanship
- No shared view of what is pending, with whom, and for how long
- Weak records when disputes or claims arise later

**Value proposition:** Every inspection has a clear owner, a time-stamped audit trail, and a recorded decision—pairing a **mobile-first field experience** (`/m/*`) for site engineers and inspectors with a **desktop web workspace** (`/projects/*`, `/engine/*`) for project setup, QC lead queue triage, evidence review, and quality analytics.

---

## 2. Goals, Non-Goals & Success Metrics

### Goals
1. Replace paper and WhatsApp for raising, assigning, reviewing, and deciding RFIs.
2. Make every action attributable: who did what, in which role/company, and when.
3. Separate incomplete paperwork (**Returned**) from failed workmanship (**Rejected**) so the cause of delay is measurable.
4. Make waiting time visible per party through live **Assignment SLA** and **Review SLA** clocks.
5. Support project-level master data (**WBS**, **People**, **Forms/Checklists**, **Invite Codes**, **SLA Config**) via the **Anuman Engine** and **Project Setup** so field engineers tap dropdowns instead of typing.
6. Enforce strict multi-contractor data isolation via Supabase PostgreSQL Row-Level Security (RLS) and client-side role scoping.

### Non-Goals for v1.0 MVP
- Blocking schedule activities until an RFI is approved (recorded only, not enforced)
- Different workflow gating for Hold vs. Witness points (`PointType` is displayed as a badge/field; no gating difference in v1.0)
- Digital e-signatures and server-generated stamped PDFs (v1.0 uses print-ready `Export PDF` via browser print)
- WhatsApp notifications
- True offline *submission* or background IndexedDB sync queue (drafts are supported in-app; full IndexedDB offline blob sync is scoped for Phase 2)
- Working-hours / holiday calendars for SLA clocks (plain clock hours in v1.0)
- Safety module implementation (shown in `Site Data` and `Project Setup` navigation as a sibling Anuman App module; out of scope for RFI MVP)

### Success Metrics

| Metric | Definition | Purpose |
|---|---|---|
| First-time approval rate | RFIs decided `Approved` or `Approved with comments` at R1 ÷ RFIs decided at R1 (withdrawn excluded) | North star quality metric |
| Request-to-decision time | `Submitted` to `Decision`, per revision | End-to-end speed |
| Assignment time | `Submitted` to `Assigned` (tracked via median & SLA breach rate) | QC lead responsiveness |
| Returned vs. Rejected share | Count of each outcome | Paperwork vs. workmanship split |
| Adoption | RFIs raised in system ÷ total RFIs on pilot project (manual baseline count) | Field usage |

---

## 3. Platform Architecture & Design System

The application is built as a **dual-platform Next.js App Router** product under a unified **Crisp Architectural** design system:

- **Web App (`Anuman App`):** Fixed `240px` left navigation rail + fluid main workspace (`max-w-7xl`). Covers `/login`, `/projects`, `/engine`, `/engine/people`, `/engine/forms`, `/projects/[id]/setup`, `/projects/[id]/site-data`, `/projects/[id]/quality/rfi`, `/projects/[id]/quality/queue`, `/projects/[id]/quality/rfi/[rfiId]`, and `/projects/[id]/dashboard`.
- **Mobile App (`SiteCheck RFI`):** Single-column `390px` layout with sticky contextual header, `16px` horizontal padding, bottom tab navigation (`Project` / `QC` / `Alerts` or `My RFIs` / `Drafts` / `Alerts`), and sticky bottom action docks. Covers `/m/login`, `/m`, `/m/rfis`, `/m/raise`, `/m/assign`, `/m/assigned`, and `/m/rfi/[rfiId]`.
- **Visual Language:**
  - Palette: Cool neutral canvas (`#F7F9FB`), cobalt blue primary actions (`#0037B0`), deep teal secondary accents (`#006A63`), semantic status colors (`success` `#15803D`, `warning` `#B45309`, `error` `#BA1A1A`, `info` `#0369A1`).
  - Typography: **Manrope** (headlines/titles), **Lato** (body/forms/checklists), **Red Hat Mono** (`tabular-nums` for RFI IDs like `RFI-0412 · R2`, dates, drawing revisions, and SLA countdowns).

---

## 4. Users, Roles & Access Control

Six roles (`UserRole`) operate across two organization types (**Contractor** `contractor` and **QC Team / PMC / Consultant** `qc_team`), mapped to designations and departments in **Engine > Company People**:

| Role (`UserRole`) | Organization | Primary Surface | Sees | Can Do |
|---|---|---|---|---|
| **Contractor Engineer** (`contractor_engineer`) | Contractor | Mobile & Web | Only RFIs created by their own company | Create/edit/discard drafts, submit, withdraw (`Submitted`/`Assigned` only), resubmit `R2+` |
| **QC Lead** (`qc_lead`) | QC Team | Web Queue & Mobile Assign | All RFIs on the project | Triage queue, assign/reassign (with reason), self-assign, decide any team RFI |
| **QC Inspector** (`qc_inspector`) | QC Team | Mobile & Web Review | All project RFIs (Assigned tab scoped to own assignments) | Open review (`In Review`), inspect photos/attachments, record 1 of 4 decisions + remarks + QC photos |
| **PM — QC Side** (`pm_qc`) | QC Team / Client | Web | All RFIs on the project | View all, monitor SLA breaches/analytics, reassign, **revoke** an approval with mandatory reason |
| **PM — Contractor Side** (`pm_contractor`) | Contractor | Web | Only their own company's RFIs | View dashboard & RFI status, track delays/bottlenecks; cannot reassign or revoke |
| **Admin** (`admin`) | Either (scoped to org) | Web (`Engine` & `Project Setup`) | Setup data & org-scoped RFIs | Manage `Company People` (incl. `Department`, `Status: Active/In-Active`, email invite or initial password), `Forms`, `Projects` (incl. Delete), `WBS`, `Invite Codes`, and `SLA Config` |

### Access Rules
1. **Strict Contractor Isolation:** Contractors (`contractor_engineer`, `pm_contractor`) never see other contractors' RFIs—enforced both in `canUserSeeRfi()` and in Supabase PostgreSQL RLS policies.
2. **Assigned Tab Visibility:** On `Quality > RFI`, the `Assigned` tab shows all assigned RFIs to `admin`, `pm_qc`, `pm_contractor`, `Management`, and `CXO`, and only RFIs assigned to the logged-in user for other roles.
3. **Shared Official Record:** Everyone authorized to view an RFI sees the same remarks, attachments, revision history, and audit log.
4. **No Deletion of Submitted RFIs:** Only `Draft` records can be discarded; submitted RFIs can only be `Withdrawn` (before `In Review`) and remain in history.

---

## 5. Authentication & Onboarding

### 5.1 Live Supabase Auth (`/login`, `/m/login`, `/auth/set-password`)
- **Web (`/login`) & Mobile (`/m/login`):** Both support three modes:
  1. **Sign In:** Email + Password via Supabase Auth (`signInWithPassword`).
  2. **Invite Code Sign Up:** Requires a valid, unused, non-expired **Invite Code** (generated in `Project Setup > Invite Codes`), `First Name`, `Last Name`, `Phone`, `Work Email`, and `Password` (min 6 chars). Automatically binds the user to the invite's `project_id`, `org_id`, `role`, and `discipline`, creates their `company_people` and `project_members` records, and marks the invite code used.
  3. **Forgot Password:** Sends a Supabase password reset email redirecting to `/auth/set-password`.
- **Admin User Provisioning (`Engine > Company People` + `/api/admin/invite-user`):**
  - Admins can create a person with either:
    - **Email Invite:** Sends an invite link via `supabase.auth.admin.inviteUserByEmail` (requires `SUPABASE_SERVICE_ROLE_KEY`).
    - **Initial Password:** Creates and auto-confirms the Auth user immediately via `supabase.auth.admin.createUser({ email_confirm: true })`, bypassing email rate limits so field teams can sign in immediately.
- **Local Fallback Mode:** If `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` are not configured (`isSupabaseConfigured() === false`), the app runs cleanly in local seeded mode without requiring `.env.local`.

---

## 6. Application Structure & Screen Map

### 6.1 Global Workspace: Projects & Engine
- **Top Navigation:** `Project` | `Engine` + Notifications Bell & User Profile / Sign Out.
- **Projects (`/projects`):**
  - Search bar + `Create Project` modal (`Project Code`, `Project Name`, `Client Name`, `Location`, `Currency` [INR/USD], `WBS Mode` [Hybrid / Synchronous / Asynchronous], `Schedule / Template` [Blank WBS / Standard Residential / Asymmetric Infrastructure], `Start Date`, `End Date`).
  - Project cards display code, currency, name, location/client, PM, date range, schedule type, module tags (`Design`, `Execution`, `Daily Log`, `Quality`, `Safety`), `Open Project`, and `Delete`.
- **Engine (`/engine`, `/engine/people`, `/engine/forms`):**
  - **Company People:** Global employee directory with `Add People` (supporting initial password or email invite), `Employee ID`, `First/Last Name`, `Contact`, `Email`, `Designation`, `Department` (`Architect`, `Structural`, `MEP`, `QC`, `Safety`, `Contractor`, `Management`, `CXO`, `PM`, `Other`), `Role`, `Discipline`, and `Status` (`Active` / `In-Active`).
  - **Forms:** Configure checklist templates (`discipline`, `activityName`, `pointType`, checklist items with `mandatoryPhoto` flags).

### 6.2 Project Workspace (Web & Mobile)
- **Web Left Rail:** `Project Setup`, `Site Data`, `Dashboard`, `Setting`.
- **Project Setup (`/projects/[id]/setup`):**
  - **WBS:** Multi-depth (up to **6 levels**) Synchronous & Asynchronous (Asymmetric) WBS builder with search, `Parallel` vs. `Sequential` workstream toggles, optional per-node `Allow RFI` flag on intermediate nodes, **Tree / Asymmetric View**, and **Synchronous Parallel Matrix View** (with sibling structure cloning). See Section 6.3.
  - **People:** Assign active employees from `Engine > Company People` to the project.
  - **Invite Codes:** Generate and manage project/org/role-scoped invite codes with expiry.
  - **SLA & Notice:** Configure per-project `assignmentHours` (default `4h`), `reviewHours` (default `24h`), `nearBreachHours` (default `2h`), and `noticePeriodHours` (default `24h`).
- **Site Data (`/projects/[id]/site-data`):** Module cards for `Quality` (RFIs, Inspector Reviews, QC Lead Queue) and `Safety` (sibling module).
- **Dashboard (`/projects/[id]/dashboard`):** Live quality analytics computed from the RFI event log:
  - KPI Cards: `First-Time Approval Rate` (R1), `Returned (Paperwork)`, `Rejected (Workmanship)`, `Active SLA Breaches`.
  - Breakdowns: `RFI Aging Buckets` (`< 4 hrs`, `4–24 hrs`, `1–3 days`, `> 3 days`), `Location-wise RFI Status` (with WBS roll-up selector across Level 1 Workstreams, Level 2, or Leaf Nodes), `Activity / Discipline-wise Status`, `Parallel Workstream & Depth Summary`, and `SLA Health Breakdown`.
- **Mobile Project Home & QC Hub (`/m`):**
  - Active project switcher, quick links, and role-aware QC Hub cards (`Create & track RFIs`, `Assign RFIs` with breach count, `QC assigned to me` with pending count), plus bottom navigation (`Project`, `QC`, `Alerts`).

### 6.3 WBS Architecture: Synchronous & Asynchronous (Asymmetric) Support *(Entry from Prathmesh — 7 Dec 2026)*
SiteCheck RFI supports **both** WBS patterns within a project (defaulting to **`Hybrid`** mode, with project-level `Synchronous`, `Asynchronous`, and `Hybrid` configuration):
- **Synchronous WBS:** Organizes parallel deliverables or workstreams that progress simultaneously across the same hierarchical levels, rather than strictly sequentially (e.g., `Tower A`, `Tower B`, `Tower C` or parallel `Civil`, `MEP`, `Facade` packages advancing concurrently across Level 1 → Level 2 → Level 3). Supported via `executionMode: "parallel" | "sequential"`, optional `streamGroup` labels, a **Parallel Matrix View**, and one-click child structure cloning across parallel siblings.
- **Asynchronous (Asymmetric) WBS:** Supports a project hierarchy where different branches are decomposed to varying depths (levels) depending on the complexity, risk, or timeline of each deliverable. Instead of forcing every branch to have the exact same number of levels, simple components stop at Level 2 or 3 (e.g., `External Works › Boundary Wall`), while complex components break down to Level 4, 5, or 6 (e.g., `Viaduct Package › Span 14 › Pier P-14 › Pier Cap › PT Anchor Zone › Tendon Group A`).
- **RFI Targeting Rules:** Leaf nodes at any depth (`L1`–`L6`) are RFI-eligible without requiring dummy child levels. Intermediate parent nodes may optionally enable `allowRfi` so teams can inspect milestone/parent scopes directly when needed.

---

## 7. RFI Workflow, Statuses & Revision Loop

### Status Lifecycle

| Status | Meaning | Set By | Clock / Lock State |
|---|---|---|---|
| `Draft` | Preparing RFI; may be edited or discarded | Contractor | No clock running; editable |
| `Submitted` | Locked and waiting in QC discipline queue | Contractor | Starts **Assignment SLA** clock; locked |
| `Assigned` | Assigned to a specific QC inspector | QC Lead | Stops Assignment clock; starts **Review SLA** clock |
| `In Review` | Inspector has opened the RFI for review | QC Inspector | Review clock continues; **Withdraw** disabled |
| `Approved` | Work accepted; final; next activity may proceed | Inspector / QC Lead | Stops Review clock; final |
| `Approved with comments` | Work accepted with official remarks; final; non-blocking | Inspector / QC Lead | Stops Review clock; final |
| `Returned` | Paperwork/photos incomplete or wrong; no site visit needed | Inspector / QC Lead | Stops Review clock; opens `R(n+1)` Draft for resubmission |
| `Rejected` | Site work inspected and failed; rectification required | Inspector / QC Lead | Stops Review clock; **Final** (cannot resubmit; must raise a new RFI) |
| `Withdrawn` | Cancelled by contractor from `Submitted` or `Assigned` with reason | Contractor | Stops active clock; stays in history |
| `Revoked` | Approval reversed by QC-side PM (`pm_qc`) with mandatory reason | PM (QC side) | Original approval preserved; opens `R(n+1)` Draft |

### Revision Rules
- **Only `Returned` and `Revoked`** open the next revision (`R2`, `R3`, ...) under the same RFI number (e.g., `RFI-0412 · R2`), prefilled with previous data.
- **`Rejected` is final** on that RFI record; after rectifying the work, the contractor must raise a **new RFI**.
- Earlier revisions remain frozen (`isLocked = true`) and viewable in the Revision & Audit Log.
- On resubmission of a `Returned` RFI, the contractor must provide a **Resubmission response** addressing the prior return comments.

---

## 8. Timestamps & SLA Clocks

Every audit event logs: `actorId`, `actorName`, `actorRole`, `actorCompany`, `serverTime`, and `deviceTime` (with optional `onBehalfOfName`, `reason`, and `details`).

| SLA Clock | Starts | Stops | Default Target & Warning (Configurable per Project) | Owner |
|---|---|---|---|---|
| **Assignment SLA** | `Submitted` | `Assigned` | `4h` target from submission; near-breach warning at `< 2h` left | QC Lead |
| **Review SLA** | `Assigned` | `Decision` | `24h` after `Requested inspection time` (or `Assigned + 24h`, whichever is later). Reassignment does **not** reset the clock. | Assigned Inspector |

- **Breach Display:** Breached RFIs display elapsed breach time (e.g., `Breached +1h 12m`) in the QC Queue, Review header, and Dashboard. The system **never** auto-approves on breach.

---

## 9. RFI Screens & Functional Specifications

### 9.1 Contractor: My RFIs (`/m/rfis`) & Web RFI List (`/projects/[id]/quality/rfi`)
- **Mobile (`/m/rfis`):** Filter tabs (`All`, `Action needed`, `With QC`, `Approved`) with live counts, status/point badges, location, latest QC remark, and owner.
- **Web (`/projects/[id]/quality/rfi`):** Breadcrumb `Site Data > Quality > RFI`, `+ RFI` button, quick links to `QC Lead Queue`, filter tabs (`All`, `Draft`, `Submitted`, `Assigned`, `In Review`, `Returned`, `Rejected`, `Approved`), and RFI table/cards.

### 9.2 Contractor: Raise / Edit RFI (`/m/raise` & Web Modal/Drawer)
- **Location:** Dynamic cascading WBS selector (`WbsCascadingSelector`) supporting variable branch depths (`L1`–`L6`) and synchronous/asynchronous paths, resolving to `wbsNodeId` + full `wbsPath` breadcrumb (while preserving backward-compatible `tower` / `floor` fields), plus `Sub Location / Grid` and `Element / Member` inputs.
- **Activity & Timing:**
  - `Activity / Discipline` dropdown (`Structure`, `Architecture`, `Electrical`, `Plumbing`, `HVAC`, `Masonry`, `Finishing`, `External`, `Other` — selecting `Other` reveals a required custom activity input).
  - `Point Type` (`Hold` / `Witness`), `Drawing number & revision`, `Requested inspection date & time`, `Activity details`.
  - **Self-checked by** is automatically populated from the logged-in user.
- **Verification & Submit Validation (`validateRevisionForSubmit`):**
  - Blocks submission unless all required fields are filled, the **requested inspection time meets the project notice period** (default `24h`), the **Self-inspection declaration** checkbox is checked, **at least one inspection photo/image** is attached, and (for `R2+`) a **Resubmission response** is provided.

### 9.3 QC Lead: Triage Queue & Assignment (`/projects/[id]/quality/queue`, `/m/assign`)
- **Web Queue:** KPI Strip (`Unassigned in queue`, `Near SLA breach`, `SLA breached`, `Median assignment`), discipline filter chips, search, status filter, and queue table with live SLA clocks.
- **Assignment Controls:** Inspector dropdown is scoped to active QC team members assigned to the current project in `Project Setup > People` (plus `Self-assign`). Reassignment requires a reason and preserves the existing Review SLA clock.

### 9.4 QC Inspector: Assigned List & Review (`/m/assigned`, `/projects/[id]/quality/rfi/[rfiId]`, `/m/rfi/[rfiId]`)
- **Single-Screen Review:** Displays RFI header, `Export PDF` button (web), Review SLA clock, location/drawing/self-check metadata, `R2+` resubmission callout, contractor photos & attachments, and chronological Revision & Audit Log.
- **Decision Panel:** 4 mutually exclusive outcomes (`Approved`, `Approved with comments`, `Returned`, `Rejected`), `Official remarks` (optional for `Approved`, required for the other 3), **QC Inspection Photo(s)** upload, and `Record decision` CTA.
- **PM Revoke:** QC-side PM (`pm_qc`) can revoke an `Approved` or `Approved with comments` RFI with a mandatory reason, preserving history and opening `R(n+1)` Draft.

---

## 10. Technical Stack & Database Schema

- **Frontend:** Next.js 15 (App Router, TypeScript), React 19, Tailwind CSS v4, `lucide-react`.
- **Backend & Database:** Supabase (PostgreSQL with RLS, Supabase Auth, Admin API route `/api/admin/invite-user` for email invites and initial-password provisioning).
- **Schema (`supabase/schema.sql` & `supabase/migrations/003_14_modules_suite.sql`):** Core identity/WBS/RFI tables (`organizations`, `company_people`, `projects`, `project_members`, `wbs_nodes`, `checklist_templates`, `invite_codes`, `rfis`, `rfi_revisions`, `rfi_audit_events`) plus `project_items` and Modules 2–13 operational tables (`site_photos`, `project_documents`, `safety_records`, `contracts_boq`, `quality_checks`, `ipc_bills`, `dpr_entries`, `mpr_reports`, `hindrances`, `manpower_logs`, `schedule_activities`, `mom_meetings`, `project_role_delegations`).

---

## 11. Full 14-Module & 5-Project-Type Expansion (v2.2)

### 11.1 Project Types & Master Catalogs
Every project declares a `projectType` (`industrial` | `water` | `metro` | `infrastructure` | `commercial`) at creation/setup and stores both **199 Common Key Points** (typed fields/columns) and **63–69 Sector-Specific Key Points** per project type (`extra_data jsonb`, 535 fields total via `src/lib/modules/fieldCatalog.ts`):
- `industrial`: 63 extra fields (`67` Master Items & Sub-Items) — plants, factories, PEB sheds & industrial utilities
- `water`: 68 extra fields (`52` Master Items & Sub-Items) — STP, WTP, pipelines, reservoirs & pump stations
- `metro`: 69 extra fields (`57` Master Items & Sub-Items) — viaduct, stations, tunnelling & systems
- `infrastructure`: 68 extra fields (`167` Master Items & Sub-Items) — highways, bridges, flyovers & retaining walls
- `commercial`: 68 extra fields (`43` Master Items & Sub-Items) — towers, malls, IT parks & hotels

Master catalog browsing lives at `/engine/items`, and projects can one-click seed WBS nodes directly from their project type's clean-formatted **386 Items & Sub-Items** (`src/lib/modules/itemsCatalog.ts`).

### 11.2 14 Software Modules & Routes
1. **Module 1 — RFI's (`/projects/[id]/quality/rfi`, `/m/raise`, `/m/rfis`):** Extended with `rfiType` (`Inspection | Material approval | Technical query | Drawing clarification | Change`), `costOrTimeImpact`, `linkedHindranceId`, `linkedItemId`, and `extraData` jsonb without breaking existing RFI records.
2. **Module 2 — Site Photographs (`/projects/[id]/photos`, `/m/field?module=photos`):** Geotagged `Before / During / After` visual progress, safety, hindrance & material test photos linked to WBS paths and RFIs.
3. **Module 3 — Document Management (`/projects/[id]/documents`):** Drawing/ITP/method-statement control with revision status (`For approval | Approved for construction | As-built | Superseded`), review codes (`A–D`), and stakeholder access permissions (`PMC only | Contractor | Client`).
4. **Module 4 — Safety Checks (`/projects/[id]/safety`, `/m/field?module=safety`):** HSE checklists, PTW numbers, toolbox talks (TBT), LTI/first-aid/safe man-hours tracking, and open-to-closed corrective action workflow.
5. **Module 5 — Contracts & BOQ (`/projects/[id]/contracts`):** Contract register (`agreementDate`, `dlpMonths`, `retentionPct`, PBG/LD/EOT metadata) and BOQ line items (`contractQty`, `revisedQty`, `rate`, auto-computed `amount`, variation orders).
6. **Module 6 — Quality Checks (`/projects/[id]/quality/checks`):** Concrete cubes, rebar/weld/hydrotest/aggregate lab & field logs, ITP stages (`Hold | Witness | Review`), NCR numbers, root cause, and closure tracking.
7. **Module 7 — IPC Bills (`/projects/[id]/ipc`):** Running/Final/Advance/Escalation/Extra-item billing linked to BOQ items with automated `cumulativeQty`, `netPayableAmount`, `cumulativeBilledPct`, and multi-step `Draft -> Submitted -> Certified -> Client Approved -> Paid` approval flow (including Client approval permissions).
8. **Module 8 — Daily Progress Report (`/projects/[id]/dpr`, `/m/field?module=dpr`):** Weather, work-hours lost, planned vs executed quantity, manpower/equipment/material logs, and PMC verification.
9. **Module 9 — Monthly Progress Report (`/projects/[id]/mpr`):** One-click `Auto-Compile from Project Data` aggregating DPR, Quality, Safety, Hindrances, IPC, Schedule, Manpower, and RFIs for any reporting month (`YYYY-MM`).
10. **Module 10 — Hindrance Log (`/projects/[id]/hindrances`, `/m/field?module=hindrances`):** Categorized delay tracker (`Utility`, `ROW`, `Drawing delay`, `Material`, `Weather`, `Approval`), days lost, responsible party, critical-path flag, and EOT linkage.
11. **Module 11 — Manpower Report (`/projects/[id]/manpower`, `/m/field?module=manpower`):** Trade-wise planned vs actual headcount, induction status, working/overtime hours, and automated `manDays = round(actualHeadcount * (workingHours + overtimeHours) / 8, 2)`.
12. **Module 12 — Project Schedule (`/projects/[id]/schedule`):** Baseline/revised WBS-linked tasks, planned vs actual %, weightage %, milestone/critical-path markers, and live weighted `SPI`.
13. **Module 13 — MOM (`/projects/[id]/mom`):** Structured meeting minutes, attendees, open/closed action items with owners and due dates.
14. **Module 14 — Dashboards (`/projects/[id]/dashboard`):** Role-based (`PMC | Contractor | Client`) executive portfolio KPIs (`SPI`, `CPI`, S-curve, cash flow, test pass rate, safe man-hours, hindrance days by cause, 3-week look-ahead), project-type-specific KPI strips, and full Module 1 Quality RFI WBS roll-up charts.

---

## 12. Phase 2 Roadmap (Next Enhancements)

1. **Offline IndexedDB Queue & Sync:** Persist offline `Draft` RFIs, field capture logs, and photo blobs in IndexedDB on mobile PWA with automatic background sync when connectivity returns.
2. **Supabase Storage for Attachments:** Upload contractor & QC verification photos and document PDFs to private Supabase Storage buckets with signed URLs instead of inline data URLs.
3. **Push & Email Notifications + SLA Cron:** Automated notifications on Submit, Assign/Reassign, Decision, Withdraw, Revoke, IPC certification, and scheduled SLA escalations.
4. **Role Delegation Execution:** Time-bound delegation execution enforcing `project_role_delegations` dates and recording `onBehalfOfName` in audit events.
5. **Server-Side Stamped PDF Export:** Generate archival PDFs (RFIs, IPCs, MPRs, MOMs) stored in Supabase Storage.
