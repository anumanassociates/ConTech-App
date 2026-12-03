# PRD: SiteCheck RFI (Anuman App) — Request for Inspection Management

**Date:** 3 Dec 2026 · **Owner:** @Siddharth · **Status:** Ready for build alignment  
**References:**
- Original MVP PRD (`PRD: Request for Inspection (RFI) Management, MVP`, 1 Dec / revised 3 Dec 2026)
- Stitch UI Screens & Design System (`SiteCheck RFI` / `Anuman App`, 18 screens + `sitecheck_rfi_design_system.md`)

---

## 1. Overview & Problem

The **RFI (Request for Inspection)** module—branded **SiteCheck RFI** within the **Anuman App** construction management suite—gives contractors and QC teams a single traceable system to request, assign, review, and decide site inspections so no work is covered or built over without a recorded approval.

Today, requests move through paper forms, phone calls, and WhatsApp, causing:
- Rework when work proceeds before approval
- Rejections caused by incomplete paperwork rather than poor workmanship
- No shared view of what is pending, with whom, and for how long
- Weak records when disputes or claims arise later

**Value proposition:** Every inspection has a clear owner, a time-stamped audit trail, and a recorded decision—pairing a **mobile-first field experience** for site engineers and inspectors with a **desktop web workspace** for project setup, QC lead queue triage, and evidence review.

---

## 2. Goals, Non-Goals & Success Metrics

### Goals
1. Replace paper and WhatsApp for raising, assigning, reviewing, and deciding RFIs.
2. Make every action attributable: who did what, in which role/company, and when.
3. Separate incomplete paperwork (**Returned**) from failed workmanship (**Rejected**) so the cause of delay is measurable.
4. Make waiting time visible per party through live **Assignment SLA** and **Review SLA** clocks.
5. Support project-level master data (**WBS**, **People**, **Forms/Checklists**) via the **Anuman Engine** and **Project Setup** so field engineers tap dropdowns instead of typing.

### Non-Goals for MVP
- Blocking schedule activities until an RFI is approved (recorded only, not enforced)
- Different workflow behavior for Hold vs. Witness points (point type is displayed as a badge/read-only field, no gating difference in MVP)
- Digital e-signatures and stamped PDFs
- WhatsApp notifications
- Offline *submission* (offline **drafts** with checklist & photo capture are in scope; submitting requires connectivity)
- Working-hours / holiday calendars for SLA clocks (plain clock hours in MVP)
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

The screens establish a **dual-platform** product under a unified **Crisp Architectural** design system (`sitecheck_rfi_design_system.md`):

- **Web App (`Anuman App`):** Fixed `240px` left navigation rail + fluid main workspace (`max-w-7xl`, 12-column grid, `24px` gutters). Used for global Engine configuration, Project creation, Project Setup (WBS, People), Site Data / RFI list, QC Lead Queue triage, and full-screen Inspector Review.
- **Mobile App (`SiteCheck RFI`):** Single-column `390px` layout with sticky contextual header, `16px` horizontal padding, bottom tab navigation (`Project` / `QC` / `Alerts` or `My RFIs` / `Drafts` / `Alerts`), and fixed bottom action docks. Used for raising RFIs (including offline drafts), tracking contractor RFIs, mobile QC assignment, and on-site inspection decisions.
- **Visual Language:**
  - Palette: Cool neutral canvas (`#F7F9FB`), cobalt blue primary actions (`#0037B0` / `#1D4ED8`), deep teal secondary accents (`#006A63`), semantic status colors (`success` `#15803D`, `warning` `#B45309`, `error` `#BA1A1A`, `info` `#0369A1`).
  - Typography: **Manrope** (headlines/titles), **Lato** (body/forms/checklists), **Red Hat Mono** (`tabular-nums` for RFI IDs like `RFI-0412 · R2`, dates, drawing revisions, and SLA countdowns).

---

## 4. Users, Roles & Access Control

Five core roles operate across two organizations (**Contractor** and **QC Team / PMC / Consultant**), mapped to designations in **Engine > Company People** (e.g., `PM`, `Engineer`, `Quality Head`):

| Role | Organization | Primary Surface | Sees | Can Do |
|---|---|---|---|---|
| **Contractor Engineer** (incl. Contractor QC self-checker) | Contractor | Mobile & Web | Only RFIs created by their own company | Create/edit/discard drafts (incl. offline), submit, withdraw (`Submitted`/`Assigned` only), resubmit `R2+` |
| **QC Lead** (`Quality Head` / Lead) | QC Team | Web Queue & Mobile Assign | All RFIs routed to their discipline queue | Triage queue, assign/reassign (with reason), self-assign, decide any team RFI, delegate role with start/end dates |
| **QC Inspector** | QC Team | Mobile & Web Review | RFIs assigned to them; other team RFIs read-only | Open review (`In Review`), inspect checklist/photos/attachments, record 1 of 4 decisions + remarks |
| **Project Manager (PM — QC Side)** | QC Team / Client | Web | All RFIs on the project | View all, monitor SLA breaches/escalations, reassign, revoke an approval with mandatory reason |
| **Project Manager (PM — Contractor Side)** | Contractor | Web | Only their own company's RFIs | View, track delays/bottlenecks; cannot reassign or revoke |
| **Admin** | Either (scoped to org) | Web (`Engine` & `Project Setup`) | Setup data & all project RFIs | Manage `Company People` (incl. **Department** & **Make In-Active**), `WBS`, `Projects` (incl. **Delete Project**), and project team assignments |

### Access Rules
1. **Strict Contractor Isolation:** On multi-contractor projects (e.g., `Apex Infra` vs. `VoltMech MEP`), contractors—including contractor-side PMs and Admins—never see each other's RFIs.
2. **Shared Official Record:** Everyone who can view an RFI sees the same comments, audit log, and PDF export. No hidden internal notes in MVP.
3. **Time-Bound Delegation:** QC Lead delegation (`Delegate role` in left rail) logs actions as "on behalf of" during the active date window.
4. **No Deletion of Submitted RFIs:** Only `Draft` records can be discarded; submitted RFIs can only be `Withdrawn` (before `In Review`) and remain in history.

---

## 5. Application Structure & Screen Map

The Stitch screens expand the old PRD into a complete multi-level application:

### 5.1 Authentication (`login_web`, `login_sign_up_mobile`)
- **Web (`login_web`):** Email + Password sign-in, "Forgot password?" link. New users are directed to contact their project admin (admin-provisioned).
- **Mobile (`login_sign_up_mobile`):** Tabbed `Sign in` / `Sign up` flow. Sign-up captures `Invite Code` (required, issued by Project/Org Admin to bind the user to their Organization and Project), `Full name`, `Organization` (`Contractor` / `QC Team (PMC / Consultant)`), `Work email`, and `Password`, with notice that offline drafts sync automatically when connectivity returns.

### 5.2 Global Workspace: Projects & Engine (`projects_web`, `engine_web`, `engine_company_people_web`)
- **Top Navigation:** `Project` | `Engine` + Notifications & User Profile.
- **Projects (`projects_web`):**
  - Search bar + `Create Project` modal (`Project Code`, `Project Name`, `Client Name`, `Location`, `Currency` [INR/USD], `Schedule` [Blank WBS / Standard Residential], `Start Date`, `End Date`).
  - Project cards display code, currency, name, location/client, PM, date range, schedule type, module tags (`Design`, `Execution`, `Daily Log`, `Quality`, `Safety`), `Open Project`, and `Delete`.
- **Engine (`engine_web`, `engine_company_people_web`):**
  - **WBS:** Master work breakdown structure and standard activity templates.
  - **Company People:** Global employee directory (`Add People`, table with `Employee ID`, `First Name`, `Last Name`, `Contact`, `Mail ID`, `Designation`, `Department` [Architect, Structural, MEP, QC, Safety, Contractor, Management, CXO, PM, Other], `Status`: `Active` / `In-Active` with Admin-only deactivation).
  - **Forms:** Configure RFI, quality checklist, and safety form schemas (checklist items, mandatory photo flags, mandatory attachments, Hold/Witness point type).

### 5.3 Project Workspace (Web & Mobile)
- **Web Left Rail:** `Project Setup`, `Site Data`, `Dashboard`, `Delegate role` (QC Lead), `Setting`.
- **Project Setup (`project_setup_web`, `project_setup_wbs_web`, `project_setup_people_web`):**
  - Tabs: `WBS`, `People`, `Quality`, `Safety`.
  - **WBS:** Cascading hierarchy builder/browser (`Tower` → `Tower A/B/C` → `Floor` → `Floor 1/2/3` → Zone/Element) with search.
  - **People:** Assign employees from `Engine > Company People` to the active project via checkboxes, filterable by search.
- **Site Data (`project_site_data_web`):**
  - Module cards for `Quality` (RFIs, inspector reviews, QC lead triage queue) and `Safety` (sibling module).
- **Mobile Project Home & QC Hub (`project_home_qc_hub_mobile`):**
  - Active project switcher dropdown (e.g., `Metro Line 4 — Viaduct`, `Apex Commercial Tower B`, `Eastside Substation B1`).
  - Workspace quick links: `QC / RFI`, `Drawings`, `Schedule`.
  - QC Hub summary (`6 active RFIs`) with role-aware cards:
    - `Create & track RFIs` (My RFIs, offline drafts & raise new)
    - `Assign RFIs` (shows live badge, e.g., `3 unassigned · 1 SLA breached`)
    - `QC assigned to me` (shows pending count, e.g., `2 inspections ready for decision`)
  - Bottom navigation: `Project`, `QC`, `Alerts (2)`.

---

## 6. RFI Workflow, Statuses & Revision Loop

### Status Lifecycle

| Status | Meaning | Set By | Clock / Lock State |
|---|---|---|---|
| `Draft` | Preparing RFI; may be edited or discarded; works offline | Contractor | No clock running; editable |
| `Submitted` | Locked and waiting in QC discipline queue | Contractor | Starts **Assignment SLA** clock; locked |
| `Assigned` | Assigned to a specific QC inspector | QC Lead | Stops Assignment clock; starts **Review SLA** clock |
| `In Review` | Inspector has opened the RFI for review | QC Inspector | Review clock continues; **Withdraw** no longer allowed |
| `Approved` | Work accepted; final; next activity may proceed | Inspector / QC Lead | Stops Review clock; final |
| `Approved with comments` | Work accepted with official remarks; final; never blocks next activity | Inspector / QC Lead | Stops Review clock; final |
| `Returned` | Paperwork/photos incomplete or wrong; no site visit needed | Inspector / QC Lead | Stops Review clock; opens `R(n+1)` Draft for resubmission |
| `Rejected` | Site work inspected and failed; rectification required | Inspector / QC Lead | Stops Review clock; **Final** (cannot resubmit; must start a new RFI) |
| `Withdrawn` | Cancelled by contractor from `Submitted` or `Assigned` with reason | Contractor | Stops active clock; stays in history |
| `Revoked` | Approval reversed by QC-side PM with mandatory reason | PM (QC side) | Original approval preserved; opens `R(n+1)` Draft |

### Revision Rules
- Only `Returned` and `Revoked` open the next revision (`R2`, `R3`, ...) under the same RFI number (e.g., `RFI-0412 · R2`), prefilled with previous data.
- `Rejected` is **final** on that RFI record; after rectifying the work, the contractor must raise a **new RFI**.
- Earlier revisions remain frozen and viewable in the Revision & Audit Log.
- On resubmission of a `Returned` RFI, the contractor must provide a **Resubmission response** addressing the prior return comments.

---

## 7. Timestamps & SLA Clocks

Every event logs: `user`, `role`, `company`, `server timestamp`, and `device timestamp` (for mobile/offline-initiated work).

| SLA Clock | Starts | Stops | Target & Warning (Configurable per Project) | Owner |
|---|---|---|---|---|
| **Assignment SLA** | `Submitted` | `Assigned` | Target hours from submission (e.g., `4h` shown in `qc_lead_queue_web`). Near-breach warning at configurable threshold (e.g., `< 2h left`). | QC Lead |
| **Review SLA** | `Assigned` | `Decision` | Target hours after `Requested inspection time` (or `Assigned + target`, whichever is later). Reassignment does **not** reset the clock. | Assigned Inspector |

- **Breach Escalation:** Breached RFIs display elapsed breach time (e.g., `Breached +1h 12m`) and escalate to QC Lead → PM. The system **never** auto-approves on breach.
- **Court Tracking:** Time spent in Contractor's court vs. QC Team's court is tracked per revision for bottleneck reporting.

---

## 8. RFI Screens & Functional Specifications

### 8.1 Contractor: My RFIs (`contractor_my_rfis_mobile`) & Web RFI List (`project_quality_create_rfi_web`)
- **Mobile (`contractor_my_rfis_mobile`):**
  - Filter tabs with live counts: `All`, `Action needed` (Drafts, Returned, Rejected), `With QC` (Submitted, Assigned, In Review), `Approved`.
  - Cards show: `RFI-XXXX · R#`, Point badge (`Hold` / `Witness`), Activity title, Status badge (with `cloud_off` icon for offline drafts), Location, latest QC remark/prompt (e.g., *"Tap to resubmit R2"*), Current Owner (`Your court` / `QC team (Name)`), Age or Draft progress (`2 of 4 checklist items done | Saved 09:14`).
  - Bottom tabs: `My RFIs`, `Drafts`, `Alerts`.
- **Web (`project_quality_create_rfi_web`):**
  - Breadcrumb `Site Data > Quality > RFI`, `+ RFI` button, quick navigation to `Inspector Reviews` and `QC lead Queue`.
  - List/cards showing `RFI No.`, Status, `Location`, `Sub Location`, `Discipline`, `Raised By`, `Raised on`, `Check By`, `Checking time`, `Revision Number`.

### 8.2 Contractor: Raise / Edit RFI (`contractor_raise_rfi_mobile`)
- **Header:** `New RFI · Draft`, sync indicator (`Saved offline · 09:14`), `Discard` button.
- **Section 1 — Location:** Cascading `Tower / Zone` and `Floor / Level` dropdowns (connected directly to Project WBS), plus `Sub Location / Grid` text input.
- **Section 2 — Activity & Timing:**
  - `Activity` dropdown (`Structure`, `Architecture`, `Electrical`, `Plumbing`, `HVAC`, `Masonry`, `Finishing`, `External`, `Other` — selecting `Other` reveals a required text input to specify the activity).
  - `Point Type` (`Hold point` / `Witness point`), `Drawing number & revision`, `Requested inspection date & time` (validates 24h project notice period), `Element / Member`, `Activity details`.
  - **Self-checked by** is automatically populated from the logged-in user (no manual input required); **Self-Inspection Checklist** is omitted in favor of **mandatory Site Verification Photo(s)** upload.
  - Mandatory **Declaration checkbox** and `Resubmission response` (required on `R2+` after `Returned`).
- **Visibility & Tabs (`Quality > RFI`):**
  - `Approved` tab includes both `Approved` and `Approved with comments`.
  - `Assigned` tab shows all assigned RFIs to Admin / PM / Management / CXO, and **only** RFIs assigned to the logged-in user for everyone else.
  - `Returned` notifications & return reasons are highlighted in the Notifications Bell, RFI list banner, and Resubmit modal.
- **Sticky Bottom Dock:** `Save draft` | `Submit RFI`.
- **Submit Validation:** Blocks submission and highlights missing items if any required field, checklist item, mandatory photo/attachment, declaration, or notice period is unsatisfied.

### 8.3 QC Lead: Triage Queue & Assignment (`qc_lead_queue_web`, `assign_rfi_mobile`)
- **Web (`qc_lead_queue_web`):**
  - **KPI Strip:** `Unassigned in queue`, `Near SLA breach` (`< 2h left`), `SLA breached` (`Escalated to PM`), `Median assignment` (vs. target).
  - **Filters:** Discipline chips with counts (`All`, `Structural`, `MEP`, `Civil`, etc.), search by RFI number/grid/drawing, status dropdown (`All statuses`, `Submitted (Unassigned)`, `Assigned`, `In Review`).
  - **Queue Table:** `RFI & Point`, `Activity & Location` (+ Contractor name), `Requested` date/time, `Status & Owner`, `SLA Clock` (Assignment or Review clock), `Action` (`Assign`, `Reassign`, `Open review`).
  - **Assignment Controls:** Inspector dropdown is **strictly scoped** to active QC team members assigned to the current project in `Project Setup > People`, showing department and active workload + `Self-assign (QC Lead)` option, `Confirm assignment` / `Cancel`. Reassignment requires a reason and preserves the existing Review SLA clock.
- **Mobile (`assign_rfi_mobile`):**
  - Header with project/role and breach count (`1 breached`).
  - Card list of unassigned RFIs with SLA badge, inline inspector selector (with active counts + self-assign), and `Confirm assignment` button.

### 8.4 QC Inspector: Assigned List & Single-Screen Review (`qc_team_assigned_rfis_mobile`, `inspector_review_web`, `rfi_detail_qc_decision_mobile`)
- **Mobile Assigned List (`qc_team_assigned_rfis_mobile`):** Shows `Assigned to me`, pending count, RFI cards with Review SLA countdown, and `Open & decide →`.
- **Web Single-Screen Review (`inspector_review_web`) & Mobile Decision (`rfi_detail_qc_decision_mobile`):**
  - **Header:** `RFI-XXXX · R#`, Point badge, Status badge, `Export PDF` button (web), Review SLA clock (`02h 14m remaining | Due ...`).
  - **Context & Metadata:** `Location`, `Element`, `Drawing & Rev`, `Requested Inspection`, `Self-checked by`, `Prerequisite RFI` status.
  - **Resubmission Callout (R2+):** Highlights contractor's response to prior Return/Rejection.
  - **Contractor Checklist (Locked):** All items with contractor remarks, Pass/Fail/N/A pills, and attached photos.
  - **Attachments:** Viewable files (e.g., mill certs, survey records).
  - **Revision & Audit Log:** Chronological trail of every revision, review start, decision, and comment.
  - **Decision Panel:** 4 mutually exclusive outcomes (`Approved`, `Approved with comments`, `Returned (Paperwork)`, `Rejected (Workmanship)`), `Official remarks` textarea (optional for `Approved`, required for the other 3), **QC Inspection Photo(s)** upload so the inspector can attach verification photos, and `Record decision` primary CTA.

---

## 9. Offline, Notifications, Audit & PDF Export

- **Offline Support:** Contractor engineers can create/edit drafts, fill checklists, and capture photos offline (`Saved offline · HH:MM`, `cloud_off` indicator). Drafts sync automatically when connectivity returns; submission requires an active connection so `Submitted` uses server time.
- **Notifications (Push & Email):** Triggered on Submit/Resubmit (to QC Lead), Assign/Reassign (to new & previous inspector), Decision (to contractor creator/submitter), Withdraw after assignment (to QC Lead & inspector), Revoke (to Contractor, QC Lead, inspector), and SLA Near-Breach / Breach (to Inspector/QC Lead → PM).
- **Audit Trail:** Append-only event log; locked contractor data post-submit; separated contractor vs. QC fields; PM `Revoke` preserves original approval alongside revocation reason.
- **PDF Export:** Available to any authorized viewer (`Export PDF` button); includes all revisions, checklist results, photos, attachments list, comments, decisions, and full timestamped timeline.

---

## 10. Technical Stack & Confirmed Decisions

- **Frontend (Web + Mobile PWA):** Next.js (App Router, TypeScript) + Tailwind CSS configured with the **Crisp Architectural** tokens (`sitecheck_rfi_design_system.md`: Manrope, Lato, Red Hat Mono, cobalt blue `#0037B0` / deep teal `#006A63`). Responsive dual-layout: `240px` left-rail desktop workspace + `390px` mobile-first field UI.
- **Backend, Auth & Database:** Supabase (PostgreSQL with Row-Level Security for strict contractor isolation, Supabase Auth, Supabase Storage for inspection photos, test certs, and PDF exports).
- **Offline Drafts:** Client-side IndexedDB queue for offline RFI drafts, checklist responses, and photo blobs, syncing automatically when connectivity returns.
- **Onboarding Security:** Mobile self-signup requires a valid **Invite Code** tied to an Organization and Project role.

---

## 11. Remaining Build Defaults (Proposed)

1. **PM Revoke UI Placement:** QC-side PM triggers `Revoke` from the `inspector_review_web` header/action bar when an RFI is `Approved` or `Approved with comments` (with mandatory reason modal).
2. **Default SLA & Notice Values:** `4h` Assignment SLA, `24h` Review SLA (after requested inspection time or assignment, whichever is later), `< 2h` near-breach warning, `24h` minimum inspection notice period (all configurable per project).
3. **Raise RFI Layout:** Single scrollable form with sticky section headers (`1. Location`, `2. Activity & timing`, `3. Checklist & photos`, `4. Attachments & declaration`) and sticky bottom dock (`Save draft` | `Submit RFI`).
