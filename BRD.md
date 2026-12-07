# Business Requirements Document (BRD): Anuman App — 14-Module Construction Suite & SiteCheck RFI

**Document ID:** BRD-ANUMAN-SUITE-002 · **Version:** 2.0 · **Date:** 7 Dec 2026  
**Project / Product:** Anuman App Construction Management Suite (14 Modules · 5 Project Types · PMC, Contractor & Client Roles)  
**Product Owner:** @Siddharth · **Contributors:** Prathmesh · **Status:** Approved / Aligned with v2.2 Build  
**Related Documents:** [PRD.md](file:///c:/00_Storage/Contech%20App/ConTech-App/PRD.md) · [ARCHITECTURE.md](file:///c:/00_Storage/Contech%20App/ConTech-App/ARCHITECTURE.md) · [schema.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/schema.sql) · [003_14_modules_suite.sql](file:///c:/00_Storage/Contech%20App/ConTech-App/supabase/migrations/003_14_modules_suite.sql)

---

## 1. Executive Summary

Construction site quality inspections—Requests for Inspection (RFIs)—are traditionally coordinated using paper forms, phone calls, and WhatsApp chats between contractors and Quality Control (QC) / Project Management Consultancy (PMC) teams. This fragmented process creates operational rework when work proceeds prior to recorded sign-off, delays caused by missing documentation rather than workmanship defects, zero visibility into inspection bottlenecks, and weak evidentiary trails during claims or disputes.

**SiteCheck RFI (Anuman App)** addresses these gaps by establishing a single, dual-platform system (**Desktop Web Workspace** + **Mobile Field PWA**) where every site inspection is structured against project Work Breakdown Structures (WBS), owned by an explicit party at every stage, governed by live SLA clocks, and recorded in an immutable, timestamped audit log.

---

## 2. Business Problem Statement & Value Proposition

### Current State Pain Points
1. **Unrecorded Approvals & Rework:** Contractors cover reinforcement, waterproofing, or MEP lines before QC sign-off is formally documented, resulting in costly rework or demolition.
2. **Conflation of Paperwork vs. Workmanship Failures:** Incomplete photos or missing test documents are treated identically to failed site work, masking true root causes of delay.
3. **Lack of Queue & SLA Accountability:** Neither contractors nor management can see how many RFIs are unassigned, which inspector owns an inspection, or how long a party has delayed action.
4. **Cross-Contractor Visibility Risk:** Multi-contractor sites require strict commercial isolation so competing contractors cannot view each other's inspection records or rework history.
5. **Rigid Location Hierarchies:** Traditional 2-level (`Tower` + `Floor`) location pickers fail on real construction sites that run **parallel synchronous workstreams** across towers/packages *and* **asymmetric (asynchronous) branches** where simple utilities stop at 2 levels while complex structures (e.g., viaduct pier caps or PT zones) require 4–6 levels.

### Business Value Proposition
- **Zero-Ambiguity Ownership:** Every RFI clearly sits in either the **Contractor's court** (`Draft`, `Returned`) or the **QC Team's court** (`Submitted`, `Assigned`, `In Review`).
- **Root-Cause Quality Separation:** Explicitly distinguishes `Returned` (paperwork/photo gaps, allowing `R(n+1)` resubmission) from `Rejected` (failed site workmanship, closing the record as final and requiring a new RFI after rectification).
- **Measurable SLA Governance:** Live **Assignment SLA** (default `4h`) and **Review SLA** (default `24h`) clocks expose queue bottlenecks without ever auto-approving inspections on breach.
- **Unified Synchronous & Asynchronous WBS Support:** Accommodates parallel project workstreams and variable-depth deliverable hierarchies (`L1`–`L6`) under one project structure.

---

## 3. Business Objectives & Success Metrics

| Business Objective | KPI / Metric | Definition | Business Purpose |
|---|---|---|---|
| **Improve first-pass inspection quality** | First-time approval rate | RFIs decided `Approved` or `Approved with comments` at `R1` ÷ RFIs decided at `R1` (excluding `Withdrawn`) | Measures right-first-time field execution |
| **Accelerate inspection turnaround** | Request-to-decision time | Elapsed time from `Submitted` to `Decision`, per revision | Tracks end-to-end inspection cycle speed |
| **Eliminate QC triage bottlenecks** | Assignment time & SLA breach rate | Elapsed time from `Submitted` to `Assigned` vs. configured Assignment SLA target | Ensures QC Leads triage incoming RFIs promptly |
| **Isolate paperwork vs. site defects** | `Returned` vs. `Rejected` share | Count and proportion of `Returned` vs. `Rejected` outcomes | Separates documentation readiness from construction quality |
| **Drive digital field adoption** | Pilot adoption rate | RFIs raised in SiteCheck ÷ total site RFIs (vs. manual baseline) | Validates replacement of WhatsApp/paper workflows |

---

## 4. Stakeholders, Organizations & Role Governance

Two distinct organization types participate on each project:
- **Contractor Organization (`contractor`)** — Civil, MEP, or specialty execution contractors (e.g., `Apex Infra`, `VoltMech MEP`).
- **QC Team / PMC / Consultant (`qc_team`)** — Client quality team or third-party PMC (e.g., `Anuman PMC / QC Team`).

### Stakeholder Role Matrix

| Role | Org Type | Primary Surface | Visibility Scope | Key Business Authority |
|---|---|---|---|---|
| **Contractor Engineer** | Contractor | Mobile & Web | Own contractor organization's RFIs only | Create/edit/discard `Draft` RFIs, upload mandatory site verification photos, submit, withdraw prior to `In Review`, resubmit `R(n+1)` after `Returned` |
| **PM (Contractor Side)** | Contractor | Web | Own contractor organization's RFIs only | Monitor project quality metrics, turnaround delays, and company bottlenecks; cannot assign or revoke |
| **QC Lead** | QC Team | Web Queue & Mobile Assign | All project RFIs | Triage submitted queue, assign/reassign inspectors (with reason), self-assign, record inspection decisions |
| **QC Inspector** | QC Team | Mobile & Web Review | All project RFIs (`Assigned` view scoped to own queue) | Open review (`In Review`), inspect contractor evidence, upload QC verification photos, record 1 of 4 formal decisions + remarks |
| **PM (QC Side / Client)** | QC Team | Web | All project RFIs | Monitor project-wide KPIs & SLA breaches, reassign, **revoke** a prior approval with mandatory reason |
| **Admin** | Either (scoped) | Web (`Engine` & `Project Setup`) | Organization & project setup | Provision users (email invite or initial password), manage `Active`/`In-Active` status, manage Projects, WBS, Forms, Invite Codes, and SLA defaults |

---

## 5. Business Scope

### 5.1 In-Scope (Current v1.1 Release)
1. **Authentication & Controlled Onboarding:**
   - Live Supabase Auth (Sign In, Forgot/Reset Password) across Web and Mobile.
   - Invite-Code self-signup binding new users to a specific Project, Organization, Role, and Discipline.
   - Admin user creation supporting both email invite links and immediate initial-password provisioning (avoiding email rate limits).
   - Automatic local fallback mode when cloud credentials are absent.
2. **Anuman Engine & Project Setup:**
   - Global `Company People` directory (Employee ID, Department, Designation, Role, Status) and `Forms` checklist templates.
   - Project creation with currency (`INR` / `USD`), WBS structure mode (`Hybrid`, `Synchronous`, `Asynchronous`), and WBS templates (`Blank WBS`, `Standard Residential`, `Asymmetric Infrastructure`).
   - Project Setup covering WBS management, Project People assignment, Invite Code generation, and per-project SLA & notice period configuration.
3. **Synchronous & Asynchronous (Asymmetric) WBS Management *(Requirement Entry from Prathmesh)*:**
   - **Synchronous WBS:** Supports parallel workstreams progressing simultaneously across uniform hierarchical levels, with a **Synchronous Matrix View** and one-click child structure cloning across parallel sibling branches.
   - **Asynchronous (Asymmetric) WBS:** Supports variable-depth decomposition (`L1` up to `L6`) so simple scopes stop at Level 2–3 while complex scopes break down to Level 4–6 without dummy levels.
   - **RFI Targeting Flexibility:** Any leaf node at any depth is RFI-ready, with an optional per-node `Allow RFI` flag enabling direct inspections on parent milestone nodes.
4. **End-to-End RFI Lifecycle & Revision Control:**
   - Full 10-status lifecycle (`Draft`, `Submitted`, `Assigned`, `In Review`, `Approved`, `Approved with comments`, `Returned`, `Rejected`, `Withdrawn`, `Revoked`).
   - Revision loop opening `R(n+1)` drafts on `Returned` or `Revoked`, while keeping `Rejected` final.
5. **Quality Dashboard & Audit Export:**
   - Live R1 first-time approval rate, aging distribution, activity-wise status, SLA health, and WBS Location-wise roll-up across `L1 Workstreams`, `L2 Sub-levels`, and `Full Asymmetric Leaf`.
   - Chronological append-only audit log and print-ready `Export PDF`.

### 5.2 Out-of-Scope (Phase 2 & Future Releases)
- Blocking construction schedule tasks automatically based on unapproved RFIs.
- Different workflow gating rules between `Hold` and `Witness` point types (captured as metadata/badge only in v1.0/v1.1).
- True offline mobile submission and IndexedDB background photo/draft queue synchronization.
- Automated push/email notification dispatch and scheduled background SLA escalation jobs.
- Server-side cryptographically stamped archival PDFs and digital e-signatures.
- Working-hours / holiday calendars for SLA calculation (plain clock hours apply).
- WhatsApp integration and Safety module implementation.

---

## 6. Business Requirements (Functional & Governance Rules)

| ID | Requirement Name | Business Rule & Expected Behavior |
|---|---|---|
| **BR-01** | **Strict Contractor Isolation** | On multi-contractor projects, contractor users (including Contractor Engineers and Contractor PMs) must only see RFIs belonging to their own `contractor_org_id`, enforced in both application logic and PostgreSQL RLS policies. |
| **BR-02** | **Immutable Official Record & Audit Trail** | Once an RFI revision is `Submitted`, contractor-submitted fields, photos, and metadata are locked (`isLocked = true`). All actions append an immutable audit event capturing actor, role, company, server timestamp, device timestamp, and reason/details. |
| **BR-03** | **Paperwork vs. Workmanship Separation** | `Returned` signifies incomplete paperwork/photos and automatically generates a prefilled `R(n+1)` `Draft` requiring a contractor **Resubmission response**. `Rejected` signifies failed physical workmanship and permanently closes the RFI record (contractor must raise a new RFI after rectification). |
| **BR-04** | **Submission Readiness Gate** | An RFI cannot be submitted unless: (a) a valid RFI-eligible WBS node (leaf or `allowRfi`-enabled parent) and `Sub Location / Grid` are specified, (b) `Activity` (or custom `Other` text), `Drawing & Rev`, and `Activity details` are provided, (c) `Requested inspection time` satisfies the project notice period (default `24h`), (d) the self-inspection declaration is accepted, (e) at least one verification image/photo is attached, and (f) a resubmission response is provided for `R2+`. |
| **BR-05** | **Withdrawal & Revocation Governance** | Contractors may `Withdrawn` an RFI (with reason) only while status is `Submitted` or `Assigned`; once a QC Inspector opens review (`In Review`), withdrawal is disabled. Only a QC-side PM (`pm_qc`) may `Revoke` an `Approved` or `Approved with comments` RFI with a mandatory reason, preserving prior history and opening `R(n+1)` Draft. |
| **BR-06** | **SLA Clock Continuity & Non-Auto-Approval** | Assignment SLA runs from `Submitted` → `Assigned` (default `4h`). Review SLA starts at `Assigned` and targets `max(Requested inspection time, Assigned) + Review SLA` (default `24h`). Reassigning an inspector requires a reason and **never resets** the Review SLA clock. SLA breaches escalate visually; the system **never** auto-approves on breach. |
| **BR-07** | **Synchronous WBS Support *(Prathmesh)*** | Projects must allow organizing parallel deliverables/workstreams (`executionMode = 'parallel'`) that advance simultaneously across matching hierarchical levels, viewable in a side-by-side **Synchronous Matrix** with sibling structure synchronization (`cloneWbsSubtreeToSiblings`). |
| **BR-08** | **Asynchronous (Asymmetric) WBS Support *(Prathmesh)*** | Projects must support variable-depth branch decomposition (`L1` through `L6`) without forcing uniform depth across all branches. Field engineers must be able to target leaf nodes at any depth (`L2` simple packages vs. `L5` complex elements), plus optional intermediate parent nodes marked `allowRfi`. |
| **BR-09** | **Controlled User Access** | Project inspection assignment is strictly scoped to active QC Team members assigned to the current project. Self-registration requires a valid, unused, non-expired Invite Code tied to a project and organization. |
| **BR-10** | **Decision Evidence & Remarks Policy** | `Approved` accepts optional remarks; `Approved with comments`, `Returned`, and `Rejected` require mandatory official remarks. QC Inspectors may attach QC verification photos to any decision. |

---

## 7. High-Level Business Process Flow

```mermaid
flowchart LR
    A["1. Project & WBS Setup\n(Admin / PM)\nSync Parallel & Async L1–L6"] --> B["2. Raise & Submit RFI\n(Contractor Engineer)\nWBS Picker + Photo + 24h Notice"]
    B --> C["3. QC Queue Triage\n(QC Lead · Assignment SLA 4h)\nAssign / Reassign Inspector"]
    C --> D["4. Site Review & Decision\n(QC Inspector · Review SLA 24h)\nInspect Evidence & Decide"]
    D -->|Approved / With Comments| E["Approved\n(Final · Work May Proceed)"]
    D -->|Returned: Paperwork| F["R(n+1) Draft Opened\n(Contractor Resubmits)"]
    F --> B
    D -->|Rejected: Workmanship| G["Rejected (Final)\n(Rectify & Raise New RFI)"]
    E -->|QC-Side PM Revoke + Reason| F
    B -->|Withdraw before In Review| H["Withdrawn\n(Audit History Retained)"]
    C -->|Withdraw before In Review| H
```

---

## 8. Assumptions, Constraints & Dependencies

1. **SLA Calculation Basis:** All SLA targets (`assignmentHours`, `reviewHours`, `nearBreachHours`) and the inspection `noticePeriodHours` operate on plain 24/7 clock hours in v1.0/v1.1; site holiday/shift calendars are deferred to Phase 2.
2. **Connectivity Dependency:** While draft records can be prepared and saved locally/in-session, active network connectivity is required to synchronize with Supabase, upload attachments, submit RFIs (using authoritative server timestamps), assign inspectors, and record decisions.
3. **Database & Security Dependency:** Production multi-contractor isolation, Client role visibility, and invite-code provisioning depend on Supabase PostgreSQL with Row-Level Security (`supabase/schema.sql` + `supabase/migrations/002_sync_async_wbs.sql` + `supabase/migrations/003_14_modules_suite.sql`) and `SUPABASE_SERVICE_ROLE_KEY` for server-side admin user provisioning (`/api/admin/invite-user`).
4. **Backward Compatibility:** Existing projects and RFIs created under the legacy 2-level (`Tower` / `Floor`) model must continue functioning seamlessly alongside `wbsNodeId` and `wbsPath` via `Hybrid` mode defaults, and Module 1 RFIs work seamlessly before and after applying `003_14_modules_suite.sql`.

---

## 9. Enterprise Expansion Requirements (14 Modules & 5 Project Types)

### 9.1 Supported Sectors & Sector-Specific Schemas
To serve civil PMC teams, Contractors, and Clients across asset classes without duplicating codebase logic, projects select one of 5 `ProjectType` templates (`industrial`, `water`, `metro`, `infrastructure`, `commercial`), driving:
- **535 Schema-Driven Key Points:** `199` Common typed fields shared across all projects plus `63` (Industrial), `68` (Water), `69` (Metro), `68` (Infrastructure), and `68` (Commercial) sector fields rendered dynamically via `DynamicModuleFields` (`extra_data jsonb`).
- **386 Clean Master Catalog Items & Sub-Items:** Clean-formatted domain work breakdown templates (`67` Industrial, `52` Water, `57` Metro, `167` Infrastructure, `43` Commercial) browseable at `/engine/items` and auto-seedable into project WBS trees.

### 9.2 Role-Based Value & Automation Outcomes
| Stakeholder | Core Modules & Capabilities |
|---|---|
| **Contractor Team** (`contractor_engineer`, `pm_contractor`) | Raises RFIs (Mod 1), uploads geotagged Site Photos (Mod 2), submits Drawings/ITPs (Mod 3), logs Safety/TBT (Mod 4), records Quality tests (Mod 6), submits IPC Bills (Mod 7), files DPRs (Mod 8), reports Hindrances (Mod 10) & Manpower (Mod 11) — strictly isolated to own `contractorOrgId`. |
| **PMC Team** (`admin`, `pm_qc`, `qc_lead`, `qc_inspector`) | Oversees all 14 modules across contractors: certifies RFIs, assigns Document Review Codes (`A–D`), manages Contracts & BOQ (Mod 5), certifies IPCs (Mod 7), verifies DPRs, compiles 1-click Monthly Progress Reports (Mod 9), governs Schedule (Mod 12) & MOMs (Mod 13), and monitors portfolio SPI/CPI Dashboards (Mod 14). |
| **Client / Employer** (`client`) | Read-scoped access to non-confidential Documents (`Contractor` / `Client`), IPC final `Client Approved` sign-off (Mod 7), and executive Client View Dashboards (S-Curve, SPI/CPI, Cash Flow, Safety & Milestone Look-Ahead) without seeing `PMC only` internal notes. |
| **System Automation** | Automatically derives `Manpower manDays`, `BOQ amounts`, `IPC cumulative qty & billed %`, `Schedule weighted SPI & CPI`, one-click `MPR` compilation, and real-time `Dashboard` KPIs. |
