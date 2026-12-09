# System Architecture & Data Flow — SiteCheck RFI (Anuman App)

**Date:** 3 Dec 2026 · **References:** [PRD.md](file:///h:/My%20Drive/02%20Anuman%20Projects/Anuman%20QC%20App/QC%20App%20Code/PRD.md) · `sitecheck_rfi_design_system.md`

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Client Layer (Next.js App Router + Tailwind PWA)"]
        Web["Desktop Web Workspace\n(Engine, Setup, QC Lead Queue, Inspector Review)"]
        Mobile["Mobile Field UI\n(Project Hub, Raise RFI, Assign, Decide)"]
        IDB[("IndexedDB Offline Store\n(Drafts, Checklist Answers, Photo Blobs)")]
        Mobile <--> IDB
    end

    subgraph Server["Application & API Layer (Next.js Server Actions / Route Handlers)"]
        AuthGuard["Auth & Invite Code Verifier"]
        RFIEngine["RFI Workflow & Validation Engine\n(Notice Period, Lock on Submit, Revisions)"]
        SLAEngine["SLA Clock Calculator\n(Assignment & Review Clocks)"]
        PDFGen["PDF Export Generator\n(All Revisions + Audit Trail)"]
        Notify["Notification Dispatcher\n(Push & Email)"]
    end

    subgraph Data["Supabase Backend"]
        SupaAuth["Supabase Auth (JWT)"]
        PG[("PostgreSQL + Row-Level Security\n(Strict Contractor Org Isolation)")]
        Storage[("Supabase Storage\n(Inspection Photos, Certs, PDFs)")]
        Cron["Scheduled SLA Monitor\n(Near-Breach & Breach Escalation)"]
    end

    Web --> AuthGuard
    Mobile --> AuthGuard
    AuthGuard --> SupaAuth
    Web --> RFIEngine
    Mobile --> RFIEngine
    Web --> PDFGen
    RFIEngine --> SLAEngine
    RFIEngine --> Notify
    RFIEngine <--> PG
    RFIEngine <--> Storage
    PDFGen --> PG
    PDFGen --> Storage
    Cron --> PG
    Cron --> Notify
```

### Layer Responsibilities
- **Client Layer (Next.js + Tailwind):** Single codebase serving both the `240px` left-rail Desktop Web app (`Anuman App`) and the `390px` Mobile PWA (`SiteCheck RFI`). Uses IndexedDB to persist `Draft` RFIs and captured photos offline, syncing to Supabase when online.
- **Application Layer (Next.js Server Actions / API):** Enforces business rules that cannot be bypassed on the client—invite code validation, 24h notice-period checks, mandatory checklist/photo validation on `Submit`, locking `rfi_revisions` on submission, creating `R(n+1)` on `Return`/`Reject`/`Revoke`, and generating audit PDFs.
- **Data & Security Layer (Supabase):**
  - **PostgreSQL + RLS:** Enforces project membership and strict contractor isolation at the database level.
  - **Storage:** Private buckets with signed URLs for checklist photos and attachments (`Rebar_Mill_Cert_Batch44.pdf`, etc.).
  - **Scheduled SLA Monitor:** Periodically checks `Submitted`, `Assigned`, and `In Review` RFIs for near-breach (`< 2h left`) and breach escalations.

---

## 2. Core Data Model (ER Diagram)

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ COMPANY_PEOPLE : employs
    ORGANIZATIONS ||--o{ PROJECT_MEMBERS : participates
    PROJECTS ||--o{ PROJECT_MEMBERS : has
    PROJECTS ||--o{ WBS_NODES : defines
    PROJECTS ||--o{ CHECKLIST_TEMPLATES : configures
    PROJECTS ||--o{ INVITE_CODES : issues
    PROJECTS ||--o{ RFIS : contains

    COMPANY_PEOPLE ||--o{ PROJECT_MEMBERS : assigned_to
    RFIS ||--|{ RFI_REVISIONS : versions
    RFIS ||--o{ RFI_AUDIT_EVENTS : logs
    RFI_REVISIONS ||--o{ RFI_ATTACHMENTS : includes
    PROJECTS ||--o{ DELEGATIONS : tracks

    ORGANIZATIONS {
        uuid id PK
        text name
        text type "contractor | qc_team"
    }
    COMPANY_PEOPLE {
        uuid id PK
        uuid org_id FK
        text employee_id
        text first_name
        text last_name
        text email
        text phone
        text designation "PM | Engineer | Quality Head"
        text status "Active | In-Active"
    }
    PROJECTS {
        uuid id PK
        text code
        text name
        text client_name
        text location
        text currency "INR | USD"
        text schedule_type "Blank WBS | Standard Residential | Asymmetric Infrastructure"
        text wbs_mode "synchronous | asynchronous | hybrid"
        date start_date
        date end_date
        jsonb sla_config "assign_hrs, review_hrs, warn_hrs, notice_hrs"
    }
    WBS_NODES {
        uuid id PK
        uuid project_id FK
        uuid parent_id FK
        text level_type "Workstream | Tower | Floor | Zone | Package | Element"
        text name
        text code "1, 1.1, 1.1.2"
        int depth "1..6"
        text execution_mode "parallel | sequential"
        text stream_group
        boolean allow_rfi
        int sort_order
    }
    INVITE_CODES {
        uuid id PK
        text code UK
        uuid project_id FK
        uuid org_id FK
        text role
        timestamp expires_at
        uuid used_by FK
    }
    RFIS {
        uuid id PK
        uuid project_id FK
        text rfi_number "RFI-0412"
        int current_revision "1, 2, ..."
        text status
        text discipline
        text point_type "Hold | Witness"
        uuid wbs_node_id FK
        text sub_location
        uuid contractor_org_id FK
        uuid created_by FK
        uuid assigned_to FK
        uuid prerequisite_rfi_id FK
    }
    RFI_REVISIONS {
        uuid id PK
        uuid rfi_id FK
        int revision_no
        text status
        uuid wbs_node_id FK
        text wbs_path
        text tower
        text floor
        timestamp requested_inspection_at
        timestamp submitted_at
        timestamp assigned_at
        timestamp review_started_at
        timestamp decided_at
        uuid decided_by FK
        text decision
        text official_remarks
        text resubmission_response
        jsonb checklist_answers
        boolean is_locked
    }
    RFI_AUDIT_EVENTS {
        uuid id PK
        uuid rfi_id FK
        int revision_no
        text event_type
        uuid actor_id FK
        text actor_role
        uuid actor_org_id FK
        timestamp server_time
        timestamp device_time
        jsonb before_state
        jsonb after_state
        text reason
    }
```

---

## 3. RFI Workflow & State Flow

```mermaid
flowchart TD
    D["Draft\n(Editable, Offline-capable, No SLA)"] -->|Submit + Validation Pass| S["Submitted\n(Locked, Assignment SLA Starts)"]
    D -->|Discard| X1["Discarded\n(Deleted)"]

    S -->|Contractor Withdraw + Reason| W["Withdrawn\n(Final, Clock Stops)"]
    S -->|QC Lead Assigns Inspector| A["Assigned\n(Review SLA Starts)"]

    A -->|Contractor Withdraw + Reason| W
    A -->|QC Lead Reassigns + Reason| A
    A -->|Inspector Opens RFI| IR["In Review\n(Withdraw Disabled, Review SLA Runs)"]

    IR -->|Decision: Approved| AP["Approved\n(Final)"]
    IR -->|Decision: Approved with comments| AWC["Approved with comments\n(Final, Non-blocking)"]
    IR -->|Decision: Returned| RET["Returned\n(Paperwork Incomplete)"]
    IR -->|Decision: Rejected| REJ["Rejected\n(Workmanship Failed)"]

    AP -->|QC-Side PM Revoke + Reason| REV["Revoked\n(History Preserved)"]
    AWC -->|QC-Side PM Revoke + Reason| REV

    RET -->|Auto-opens Next Revision| R2["Draft R(n+1)\n(Prefilled + Response Required)"]
    REJ -->|Auto-opens Next Revision| R2
    REV -->|Auto-opens Next Revision| R2
    R2 -->|Resubmit| S
```

---

## 4. End-to-End Data Flow Sequences

### 4.1 Invite-Code Onboarding & Auth Flow
```mermaid
sequenceDiagram
    actor Admin as Project/Org Admin (Web)
    actor User as Field Engineer / Inspector (Mobile)
    participant API as Next.js Server
    participant DB as Supabase Auth & Postgres

    Admin->>API: Generate Invite Code (Project, Org, Role)
    API->>DB: Insert into invite_codes
    Admin-->>User: Share Invite Code

    User->>API: Sign Up (Invite Code, Name, Org, Email, Password)
    API->>DB: Validate invite_codes (unused & not expired)
    alt Valid Code
        API->>DB: Create Supabase Auth user + company_people + project_members
        API->>DB: Mark invite_code as used
        API-->>User: Authenticated JWT + Scoped Project Access
    else Invalid / Expired
        API-->>User: Reject Sign Up with error
    end
```

### 4.2 Offline Draft → Online Sync → Submit → QC Decision
```mermaid
sequenceDiagram
    actor CE as Contractor Engineer (Mobile)
    participant IDB as IndexedDB (Offline)
    participant API as Next.js Server Actions
    participant DB as Supabase Postgres & Storage
    actor QCL as QC Lead (Web/Mobile)
    actor QCI as QC Inspector (Web/Mobile)

    Note over CE,IDB: Site has no connectivity
    CE->>IDB: Create Draft, pick WBS Location, fill Checklist, capture Photos
    IDB-->>CE: Saved offline · 09:14 (device_time)

    Note over CE,DB: Connectivity returns
    IDB->>DB: Auto-sync Draft & upload Photo Blobs to Storage
    CE->>API: Click "Submit RFI"
    API->>API: Validate required fields, checklist, photos, 24h notice period
    API->>DB: Lock Revision R1, set status = Submitted, log server_time
    API-->>QCL: Notify: New RFI in Discipline Queue (Assignment SLA starts)

    QCL->>API: Assign RFI to Inspector (or Self-assign)
    API->>DB: Set status = Assigned, log Assigned event (Review SLA starts)
    API-->>QCI: Notify: RFI Assigned

    QCI->>API: Open RFI Detail
    API->>DB: Set status = In Review, log Review Started (Withdraw now disabled)
    QCI->>API: Record Decision (Approved / With comments / Returned / Rejected) + Remarks
    API->>DB: Stop Review SLA, update status, append Audit Event
    API-->>CE: Notify Contractor of Decision (if Returned/Rejected -> open R2 Draft)
```

---

## 5. Contractor Isolation & Row-Level Security (RLS) Flow

Every query to `rfis`, `rfi_revisions`, `rfi_attachments`, and `rfi_audit_events` is filtered at the PostgreSQL RLS layer using the authenticated user's `project_members` record:

- **Contractor Users (Engineer, Contractor PM, Contractor Admin):**  
  `WHERE project_id = user.project_id AND contractor_org_id = user.org_id`  
  *(Strict isolation: `Apex Infra` cannot read or query `VoltMech MEP` RFIs or contractor module records; `PMC only` documents remain hidden.)*
- **QC Team Users (QC Lead, QC Inspector, QC-Side PM):**  
  `WHERE project_id = user.project_id`  
  *(Can view all project RFIs and Modules 1–14 records; write actions are gated by role: Lead assigns/decides team queue, Inspector decides assigned RFIs, QC-PM revokes approvals and verifies reports.)*
- **Client Users (`client` role / `client` org type):**  
  `WHERE project_id = user.project_id` with `access_permission != 'PMC only'`  
  *(Can view non-confidential Documents, perform Client Approval on certified IPC bills, and inspect executive Client View Dashboards.)*

---

## 6. 14-Module Hybrid Schema & Domain Architecture (`v2.2`)

### 6.1 Hybrid Typed + `jsonb` Storage (`supabase/migrations/003_14_modules_suite.sql`)
- **Common Key Points (`199` fields):** Stored in strongly typed SQL columns across `rfi_revisions`, `site_photos`, `project_documents`, `safety_records`, `contracts_boq`, `quality_checks`, `ipc_bills`, `dpr_entries`, `mpr_reports`, `hindrances`, `manpower_logs`, `schedule_activities`, `mom_meetings`, and `project_items`.
- **Project-Type Specific Key Points (`336` sector fields = `63–69` per `ProjectType`):** Registered in `src/lib/modules/fieldCatalog.ts`, dynamically rendered by `DynamicModuleFields` (`src/components/DynamicModuleFields.tsx`), and persisted inside `extra_data jsonb` on each module table.
- **Resilient Sync Fallback:** `syncRfiRecordToSupabase` (`src/lib/supabase/repository.ts`) catches extended column upsert errors on pre-migration databases and falls back to `baseRow` so existing RFI deployments remain uninterrupted prior to running `003_14_modules_suite.sql`.

### 6.2 Master Catalogs & Auto-Calculation Engine
- `src/lib/modules/itemsCatalog.ts`: Holds **386** clean-formatted master Items & Sub-Items across `industrial` (67), `water` (52), `metro` (57), `infrastructure` (167), and `commercial` (43), browseable at `/engine/items` and convertible to `WbsNode[]` via `buildWbsNodesFromCatalog`.
- `src/lib/modules/calculations.ts`: Pure deterministic computation helpers for `computeManDays`, `computeBoqAmount`, `computeIpcMetrics`, `computeScheduleStats`, `compileMonthlyMprFromProjectData`, and `computeExecutiveDashboardMetrics` (powering Modules 5, 7, 9, 11, 12, and 14).
- `src/app/m/field/page.tsx`: Mobile-first quick-capture tabbed interface (`photos` with browser GPS, `dpr`, `safety`, `hindrances`, `manpower`) sharing `WbsCascadingSelector` and `DynamicModuleFields`.


---

## 7. V4 Enterprise Lifecycle Extension (`006_cde_change_logistics_closeout.sql`)

### 7.1 Layer A — Composite Workflows (`00`–`10`) & ISO 19650 CDE Overlay
- **Directory Engine:** `src/lib/global/workflowDirectory.ts` maps 11 construction lifecycle folders (`00_GOVERNANCE_AND_CDE` through `10_REPORTING_AND_ALERTS`) and 39 sub-workflows to live module routes/tabs with single-module (`["rfi"]`) isolation enforced in `WebShell.tsx`.
- **Explorer UI:** `/projects/[id]/workflows` (`src/app/projects/[id]/workflows/page.tsx`) provides the Folder Tree (`00`–`10`), unified ISO 19650 CDE container matrix (`01_WIP` -> `02_SHARED` -> `03_PUBLISHED` -> `04_ARCHIVED` with Suitability Codes `S0`–`A4`), and `RIBA Stage Gate (01_01)` approvals (`project_stage_gates`).
- **Formal Correspondence (`03_04`):** Integrated inside `/projects/[id]/documents?tab=mail` (`project_mail`), tracking SLA response deadlines and transmittals across contractor and PMC organizations.

### 7.2 Layer B — Commercial, Last Planner (LPS), EHS & 2D Blueprint Pin Viewer
- **Industry-Grade 2D Pin Viewer:** `src/components/DrawingPinViewer.tsx` renders multi-page PDFs locally via `pdfjs-dist` (`public/pdf.worker.min.mjs`) and HiDPI image/SVG blueprints (`/sample-drawing-l04.svg`), featuring pan/zoom (`25%`–`400%`), calibrated 2-point distance measurement, slip-sheet revision comparison overlays, and normalized `(xPct, yPct, pageNo)` coordinate pin placement across RFIs (Module 1), Safety (Module 4), and Punch/Snag Lists (Module 18).
- **Commercial Change Pipeline (`08_02`):** `change_events` (`PCO`, `ASI`, `CCD`, `FIDIC Variation`) escalate directly from quantity/cost-impact RFIs or hindrances and automatically update `contracts_boq_items.revised_qty` (or insert a new Extra/Variation BOQ line) upon `Executed`. `ipc_bills` enforces `Lien Waiver` & `Retention Release Stage` gates before payment release.
- **FIDIC 28-Day Time-Bar & LPS Constraints:** `computeFidicTimeBarStatus` emits countdown and breach alerts (`Day X / 28`) across `hindrances` and `notifications.ts`. `computeLpsConstraints` cross-checks open RFIs, pending MARs, and pending Permits against `schedule_activities` by WBS code alongside `PPC %`.
- **EHS 5-Tab Taxonomy:** `/projects/[id]/safety` structures logs into `Inspections & Audits`, `JHA / SWMS & TBT`, `PTW & LOTO`, `Incidents & Near-Miss`, and `SWPPP & Waste ESG` with optional 2D hazard pins.

### 7.3 Layer C — Modules 17 (`logistics`) & 18 (`closeout`) + Mobile Parity
- **Module 17 (`/projects/[id]/logistics`):** `project_gate_passes` (`Requested -> Storekeeper Verified -> PM Approved -> Security Cleared`) and `site_inventory_ledger` (`Opening + GRN + Returns - Issues` net balance + TPI plant calibration logs).
- **Module 18 (`/projects/[id]/closeout`):** `project_assets` (`Installed -> Pre-Functional -> FPT Ready -> FPT Witnessed -> Commissioned`), 2D drawing-pinned `punch_list_items` with before/after photo capture, and `project_handover_records` tracking TOC (AIA G704), 365-day DNP warranty countdowns, and O&M handover packs.
- **Mobile Field Parity (`/m/field`):** Added compressed photo quick-capture tabs for Gate Passes (Module 17) and Snag/Punch Tickets (Module 18).
