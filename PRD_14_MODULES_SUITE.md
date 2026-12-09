# PRD: Anuman App — 14-Module Multi-Sector Construction Management Suite (V3)

**Document ID:** PRD-ANUMAN-SUITE-V3 · **Version:** 3.0 · **Date:** 7 Dec 2026  
**Target Git Branch:** `feat/14-module-construction-suite` *(Isolated from standalone QC `main` branch for dedicated Vercel hosting)*  
**Product Owners:** @Siddharth · **Contributors:** Prathmesh  
**Status:** Implemented & Verified (`npm run build` across 37 routes · `tsc --noEmit` exit `0`)  
**Related Documents:**
- [PRD.md](file:///c:/00_Storage/Contech%20App/ConTech-App/PRD.md) — Core SiteCheck RFI & Sync/Async WBS PRD (`main` branch baseline)
- [BRD.md](file:///c:/00_Storage/Contech%20App/ConTech-App/BRD.md) — Business Requirements Document
- [ARCHITECTURE.md](file:///c:/00_Storage/Contech%20App/ConTech-App/ARCHITECTURE.md) — Technical & Security Architecture
- [schema.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/schema.sql) · [003_14_modules_suite.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/migrations/003_14_modules_suite.sql) · [004_v3_perf_and_rfi_qty.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/migrations/004_v3_perf_and_rfi_qty.sql)

---

## 1. Executive Summary & Scope

The **`feat/14-module-construction-suite`** branch expands **SiteCheck RFI** into **Anuman App — an integrated 14-Module, 5-Project-Type Construction Management Suite** built for **PMC**, **Contractors**, and **Clients** across Desktop Web (`/home`, `/projects/*`, `/engine/*`) and Mobile Field PWA (`/m/*`).

This branch is intentionally isolated from `main` (`3f4ff54`) so the existing standalone QC RFI deployment remains unaffected while this expanded suite is hosted on its own Vercel project and Supabase environment.

### Core Capabilities in This Branched Release
1. **5 Asset-Class Templates & Master Catalogs:** `industrial`, `water`, `metro`, `infrastructure`, and `commercial` projects backed by **535 Schema-Driven Key Points** and **386 Clean Master Items & Sub-Items**.
2. **All 14 Enterprise Construction Modules:** RFI's (split into IR & RFI), Site Photographs, Document Management, Safety Checks, Contracts (BOQ), Quality Checks, IPC Bills, DPR, MPR, Hindrances, Manpower Report, Schedule, MOM, and Executive Dashboards.
3. **Personalized `"Good Morning, [User]"` Home & Composite Priority Alerts:** Role-aware cross-project dashboard feed ranking `High`, `Medium`, and `Low` alerts alongside Assigned Tasks.
4. **Subscription-Aware Modular Navigation (`enabled_modules`):** Flat, clutter-free single-module mode (e.g., `["rfi"]` QC-only clients) and grouped multi-module mode with Active Module Switcher.
5. **Separated Inspection Requests (`IR`) & Information Requests (`RFI`):** Quantity-free site inspections (`PRJ-DISC-IR-XXXX`) vs. technical/drawing queries with conditional BOQ quantity impact validation (`PRJ-DISC-RFI-XXXX`).
6. **Synchronous & Asymmetric WBS (`L1`–`L6`) + CSV Export & MSP/P6 Import:** Blank-row-free asymmetric hierarchy CSV export plus MS Project (`.xml`/`.csv`), Primavera P6 (`.xer`), Level Mapper, and Activity Quantity Roll-Up.
7. **Built-In Acronym Glossary (`23` terms):** Interactive inline tooltips and searchable glossary drawer across desktop and mobile.
8. **Production Max-Performance Architecture:** Split Supabase boot/project queries, client-side image compression (`<=1280px` JPEG), IndexedDB + `rfi-photos` Storage pipeline, 4 memoized split React Contexts, `O(N)` WBS tree indexing, and dynamic sector catalog code-splitting.

---

## 2. Personas, Roles & Visibility Isolation

| Role Key | Organization Type | Scope & Permissions |
|---|---|---|
| `contractor_engineer` | Contractor | Raises IRs/RFIs, Site Photos, Documents, Safety, Quality Checks, DPRs, Hindrances, and Manpower Logs strictly scoped to own `contractorOrgId`. Cannot view competing contractors' records or `PMC only` docs. |
| `pm_contractor` | Contractor | Same strict org isolation; monitors contractor submissions, returned drafts, IPC claims, and hindrances. |
| `qc_lead` | QC / PMC | Full project read access; manages QC Lead Queue (`Assigned`), assigns/reassigns inspectors, reviews documents, certifies/oversees field QA. |
| `qc_inspector` | QC / PMC | Reviews assigned IR/RFIs (`In Review`), records 4 mutually exclusive outcomes (`Approved`, `Approved with comments`, `Returned`, `Rejected`) with compressed QC verification photos. |
| `pm_qc` | QC / PMC | Full governance across all 14 modules; revokes IR/RFI approvals with mandatory reason, verifies DPRs/MPRs, certifies IPCs, views `PMC only` docs and portfolio KPIs. |
| `client` | Client | Read access scoped strictly to non-confidential deliverables (`accessPermission = 'Client'` in Document Management), performs `Client Approved` step on certified IPCs, and monitors Executive Client View Dashboard. |
| `admin` | System / PMC | Full cross-project access, `Engine > People` user provisioning/invites (`/api/admin/invite-user`), `Master Catalogs` browser (`/engine/items`), and Project Module Subscriptions. |

Row-level enforcement is handled symmetrically in PostgreSQL RLS ([schema.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/schema.sql)) and client filters (`canUserSeeRfi`, `canUserSeeModuleRecord` in [workflow.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/workflow.ts)).

---

## 3. Multi-Sector Schemas & Master Catalogs

Every project selects a `projectType` at creation or setup ([projects/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/projects/page.tsx)), dynamically configuring module checklists, `extra_data jsonb` fields, Dashboard KPIs, and WBS templates:

| `ProjectType` | Sector Coverage | Common Fields | Type-Specific Fields | Master Items & Sub-Items |
|---|---|---:|---:|---:|
| `industrial` | Plants, factories, PEB sheds & industrial utilities | 199 | 63 | 67 |
| `water` | STP, WTP, pipelines, reservoirs & pump stations | 199 | 68 | 52 |
| `metro` | Viaduct, elevated/underground stations, tunnelling & systems | 199 | 69 | 57 |
| `infrastructure` | Roads, highways, bridges, flyovers & retaining walls | 199 | 68 | 167 |
| `commercial` | High-rise towers, malls, IT parks & hotels | 199 | 68 | 43 |
| **Total** | **All 5 Project Types** | **199** | **336** *(535 total)* | **386 Clean Entries** |

- **Schema Registry & Lazy Loading:** Sector field and item arrays live in chunked TypeScript modules under `src/lib/modules/sectors/*` and load on demand via `loadFieldCatalogForProjectType` / `useModuleFieldCatalog` ([catalogLoader.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/modules/catalogLoader.ts)), with full catalog browsing at `/engine/items` ([engine/items/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/engine/items/page.tsx)).
- **Clean Spelling Guarantee:** All 386 Items & Sub-Items and 535 Key Points use normalized engineering terminology without sample spreadsheet typos.

---

## 4. Personalized Home, Composite Alerts & Assigned Tasks

Replacing direct redirects to `/projects`, `/` and `/login` now route authenticated users to **`/home`** on web ([home/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/home/page.tsx)) and enhanced **`/m`** on mobile ([m/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/m/page.tsx)).

- **Greeting Hero:** Time-of-day greeting (`getTimeGreeting`: Good Morning / Afternoon / Evening + `firstName`), active organization/role banner, and live counts (`High Alerts`, `Medium`, `My Tasks`).
- **Composite Priority Alerts ([notifications.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/notifications.ts)):**
  - **`High`:** Breached IR/RFI SLAs, Rejected/Revoked requests, `Critical` or `High` open Safety findings, Critical-Path Hindrances, Overdue Documents (`reviewDueDate < today`), Overdue Schedule Milestones, Overdue MOM action items.
  - **`Medium`:** Returned IR/RFI drafts awaiting resubmission, Near-SLA breach (<2h), Pending Document Reviews, `Submitted`/`Certified` IPC bills awaiting certification or client approval, Non-critical Hindrances.
  - **`Low`:** Newly Submitted/Assigned IR/RFIs, Pending DPR verifications, Milestones due within 7 days, Open non-overdue MOM actions.
- **Persistent Dismissals:** Users can dismiss individual alerts (`dismissAlert`), persisted in `company_people.dismissed_alert_ids`.
- **Cross-Project Assigned Tasks Feed:** Role-filtered actionable tasks (inspecting assigned IRs, answering technical RFIs, triaging submitted queue, resubmitting returned drafts, approving submittals, certifying/client-approving IPCs, and closing MOM items).
- **Upgraded Bell Popovers:** Both [WebShell.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/components/WebShell.tsx) and [MobileShell.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/components/MobileShell.tsx) include `All | High | Medium | Low` filter tabs inside the bell drawer.

---

## 5. Subscription-Aware Modular Navigation (`enabled_modules`)

Projects store an `enabled_modules` array (`projects.enabled_modules jsonb`), configurable via **Project Setup → Modules & Subscription** ([setup/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/projects/%5Bid%5D/setup/page.tsx)) with presets (`Single Module (IR / RFI Only)`, `Field Starter (6)`, `Enable All 14 Modules`) or per-module checkboxes:

1. **Single-Module Mode (`enabledModules.length === 1`):**
   - Hides `Site Data` and category section headers (`Quality & Field`, etc.) in `WebShell` and hides irrelevant field tiles + the `Field` bottom nav tab in `MobileShell` / `/m`, providing a flat direct experience identical to a focused single-module product.
2. **Multi-Module Mode (`enabledModules.length > 1`):**
   - Renders only enabled modules grouped cleanly in `WebShell` and `/projects/[id]/site-data` ([site-data/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/projects/%5Bid%5D/site-data/page.tsx)), plus a top-bar **Switch Module (`N`)** dropdown for 1-click module switching.

---

## 6. Module 1 Split: Inspection Requests (`IR`) vs. Information Requests (`RFI`)

Module 1 ([quality/rfi/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/projects/%5Bid%5D/quality/rfi/page.tsx), [m/raise/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/m/raise/page.tsx), [m/rfis/page.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/app/m/rfis/page.tsx)) separates site inspections from engineering/commercial queries while sharing the immutable revision history and audit trail:

| Capability | Inspection Request (`IR`) | Information Request (`RFI`) |
|---|---|---|
| **Auto Numbering** | `{PRJ}-{DISC}-IR-{XXXX}` *(starting `0417`)* | `{PRJ}-{DISC}-RFI-{XXXX}` *(starting `0001`)* |
| **Sub-Types (`rfiType`)** | `Inspection`, `Material approval` | `Technical query`, `Drawing clarification`, `Change` |
| **Quantity Involvement** | **Strictly quantity-free** *(blocked/hidden)* | **Conditional BOQ Quantity Impact (`affectsQuantity` toggle):** when enabled, requires `boqItemId` (from Module 5), non-zero `qtyDelta (+/-)`, `qtyUnit`, and optional `costImpactEstimate` |
| **Submission Rules (`validateRevisionForSubmit`)** | Requires WBS leaf/allowRfi, `subLocation`, `discipline`, `drawingNumber`, `workDescription`, `>=24h` prior inspection notice, `declarationAccepted`, and `>=1` compressed verification image | Requires WBS location, `discipline`, `workDescription`; photos & 24h notice optional; validates `boqItemId`, `qtyDelta`, and `qtyUnit` **only** when `affectsQuantity = true` |
| **Navigation & Filters** | Dedicated sidebar entry `1a. Inspection (IR)` (`?cat=inspection`) + Mobile card | Dedicated sidebar entry `1b. Information (RFI)` (`?cat=information`) + Mobile card |

---

## 7. Sync/Async WBS, Asymmetric CSV Export & MSP / P6 Import

### 7.1 Synchronous & Asynchronous WBS Engine ([wbs.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/wbs.ts))
- Supports **`Hybrid`** (default), **`Synchronous`** (parallel streams at aligned depths), and **`Asynchronous`** (variable depth branches from `L1` up to `MAX_WBS_DEPTH = 6`), with per-node `executionMode` (`parallel | sequential`), optional intermediate `allowRfi` override, **Synchronous Matrix View** with `Sync Structure to Parallel Siblings`, and `buildWbsIndex` (`O(N)` single-pass `Map` lookups).

### 7.2 Blank-Row-Free Asymmetric WBS CSV Export ([wbsExport.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/wbsExport.ts))
- Exports the full hierarchical tree in pre-order traversal with dynamic `Level 1 .. Level N` columns, `WBS Code`, `Depth`, `Level Type`, `Execution Mode`, `Stream Group`, `RFI Target Node`, `Planned Qty`, `Qty Unit`, and `Rolled-Up Activities`.
- **Zero Blank Spacer Rows:** Shallow L2 asymmetric branches stay on a single row with empty deeper `L3..L6` cells rather than inserting empty separator lines. Sanitizes leading formula characters (`=`, `+`, `-`, `@`).

### 7.3 MS Project & Primavera P6 Importer + Roll-Up ([scheduleImport.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/scheduleImport.ts), [WbsMspP6ImportModal.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/components/WbsMspP6ImportModal.tsx))
- Accessible from both **Project Setup → WBS** and **Module 12 (Schedule)**:
  - Parses **MS Project XML (`.xml`)**, **Primavera P6 native `.xer`** (`%T PROJWBS`, `%T TASK`, `%T TASKRSRC`), and **`.csv`** exports purely in TypeScript.
  - Detects binary `.mpp` uploads cleanly and prompts users to `File -> Save As -> XML Format (*.xml)` or CSV.
  - **Interactive Depth Mapper & Activity Roll-Up:** Maps imported depths (`L1`..`L6`) to Anuman `levelType`, `executionMode`, and `allowRfi`, and optionally rolls up sub-steps deeper than a chosen threshold (e.g., `L5+ -> L4`) while summing `plannedQty` and `rolledUpActivityCount` atomically into both `wbs_nodes` and `schedule_activities`.

---

## 8. Software Modules 2–14 Summary & Built-In Glossary

| # | Module | Route (`/projects/[id]/...`) | Core Capabilities & `System (auto)` Metrics |
|---:|---|---|---|
| **2** | Site Photographs | `/photos`, `/m/field?module=photos` | Geotagged `Before / During / After` progress/safety/hindrance photos (`<=1280px` compressed, Supabase Storage `rfi-photos` + offline IndexedDB) |
| **3** | Document Management | `/documents` | Submittals, transmittals, revisions, Review Codes `A–D`, and access tiering (`PMC only \| Contractor \| Client`) |
| **4** | Safety Checks | `/safety`, `/m/field?module=safety` | HSE inspections, PTW, TBT attendance, LTI/first-aid/safe man-hours tracking & open/closed workflow |
| **5** | Contracts & BOQ | `/contracts` | Contract headers (`agreementDate`, `dlpMonths`, `retentionPct`, PBG/LD/EOT) and BOQ items with auto `amount = qty * rate` |
| **6** | Quality Checks | `/quality/checks` | Concrete/rebar/weld/hydrotest logs, ITP `Hold / Witness / Review` stages, NCR tracking & closure |
| **7** | IPC Bills | `/ipc` | BOQ-linked running/final bills auto-computing `cumulativeQty`, `amount`, `netPayableAmount`, `cumulativeBilledPct`; multi-step `Draft -> Submitted -> Certified -> Client Approved -> Paid` |
| **8** | DPR (Daily Report) | `/dpr`, `/m/field?module=dpr` | Weather, work-hours lost, planned vs executed qty, manpower/equipment logs & PMC verification |
| **9** | MPR (Monthly Report) | `/mpr` | One-click `compileMonthlyMprFromProjectData` aggregating DPR, Quality, Safety, Hindrances, IPC, Schedule, Manpower & IR/RFIs for any month |
| **10** | Hindrances | `/hindrances`, `/m/field?module=hindrances` | Cause-categorized blockers (`Utility`, `ROW`, `Drawing delay`, etc.), days lost, responsible party, critical-path flag & EOT links |
| **11** | Manpower Report | `/manpower`, `/m/field?module=manpower` | Trade headcount vs plan, induction status & auto `manDays = headcount * (workingHours + overtimeHours) / 8` |
| **12** | Schedule | `/schedule` | Baseline/revised tasks, MSP/P6 import + WBS CSV export, milestones, critical path & live weighted `SPI` |
| **13** | MOM | `/mom` | Meeting minutes, attendees, open/closed action items with owners & due dates (feeding Priority Alerts) |
| **14** | Dashboards | `/dashboard` | Role switcher (`PMC \| Contractor \| Client`), `SPI`, `CPI`, S-curve, cash flow, sector KPIs per `ProjectType`, hindrance breakdown, 3-week look-ahead & Quality IR/RFI WBS roll-up |

- **Built-In Acronym Glossary ([glossary.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/glossary.ts), [GlossaryTooltip.tsx](file:///c:/00_Storage/Contech%20App/ConTech-App/src/components/GlossaryTooltip.tsx)):** `23` searchable industry definitions (`IR`, `RFI`, `WBS`, `SLA`, `Hold Point`, `Witness Point`, `ITP`, `NCR`, `BOQ`, `IPC`, `EOT`, `DLP`, `PBG`, `LD`, `SPI`, `CPI`, `DPR`, `MPR`, `MOM`, `PTW`, `TBT`, `LTI`, `ROW`) accessible via header drawer and inline `?` tooltips.

---

## 9. Max-Performance Architecture & Supabase Migrations

1. **No 24-Query Boot Waterfall:** Boot calls `fetchBootstrapIdentityFromSupabase()` with explicit column projections (no `select("*")` or heavy base64 payloads). Project WBS & enabled module rows load lazily on entry via `ensureProjectLoaded(projectId)` (`fetchProjectWorkspaceFromSupabase`); IR/RFI attachments load on demand (`loadRfiAttachments`).
2. **Compressed Media + Zero `localStorage` Freezes:** Photos downscale to `<=1280px` JPEG `0.75` ([imageCompression.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/media/imageCompression.ts)). Cloud mode uploads straight to Supabase Storage (`rfi-photos`) and disables `localStorage` persistence; demo mode debounces `localStorage` (`800ms`) after stripping base64 strings > 24 KB (`sanitizeStateForLocalStorage`) backed by IndexedDB ([offlineBlobStore.ts](file:///c:/00_Storage/Contech%20App/ConTech-App/src/lib/store/offlineBlobStore.ts)).
3. **4 Split Memoized Contexts + Single-Revision Sync:** `AuthContext`, `ProjectContext`, `RfiContext`, and `SuiteModulesContext` isolate renders per domain while maintaining `useApp()`, and `syncRfiRecordToSupabase(rfi, targetRevisionNo)` upserts only modified revisions.
4. **Bundle Code-Splitting & `O(N)` WBS Tree:** `seed.ts`/`seedModules.ts` load dynamically only in demo mode; sector catalogs load dynamically by `projectType`; `setup/page.tsx` and `WbsCascadingSelector.tsx` use `buildWbsIndex` (`Map` lookups) + isolated child input subcomponents.

### SQL Setup Order for Fresh or Migrated Environments
- **Fresh Database (New Supabase Project for New Vercel Project):** Run [schema.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/schema.sql) in the Supabase SQL Editor.
- **Upgrade Existing Database:** Run [002_sync_async_wbs.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/migrations/002_sync_async_wbs.sql) -> [003_14_modules_suite.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/migrations/003_14_modules_suite.sql) -> [004_v3_perf_and_rfi_qty.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/migrations/004_v3_perf_and_rfi_qty.sql).


---

## V4 Enterprise Lifecycle Expansion (18 Modules + Composite Workflows `00`–`10`)

- **Composite Workflow Explorer (`/projects/[id]/workflows`):** Full `00`–`10` taxonomy covering Governance, RIBA Stage Gates (`01_01`), Statutory Permits (`02`), Design CDE & Formal Mail (`03_04`), CPM & Last Planner System (`04`), Field Production & Gate Logistics (`05`), Quality ITP (`06`), EHS 5-Tab Safety (`07`), Commercial BOQ/PCO/IPC (`08`), Commissioning & 365-Day DNP Handover (`09`), and Executive EVM Dashboards (`10`).
- **Subscription Preset Expansion (`setup/page.tsx`):** Single-module clients (`["rfi"]`) remain isolated with flat navigation; full-suite enterprise projects enable all **18 modules** (`Preset: Enterprise Full Lifecycle (18 + CDE)`).
- **Schema Migration:** Apply `supabase/migrations/006_cde_change_logistics_closeout.sql` (also consolidated in `supabase/schema.sql`) to enable ISO 19650 CDE columns, 2D pin coordinates, Change Events, Stage Gates, Formal Mail, Gate Passes, Inventory Ledger, Asset Cx, Punch List, and Handover TOC/DNP tables.
