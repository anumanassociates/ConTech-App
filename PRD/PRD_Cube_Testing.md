# PRD: Cube Testing module (SiteCheck, Anuman App)

Draft v0.1 · 13 December 2026

## 1. Problem and goal

**Assumption (validate on the pilot):** Residential site teams miss cube test dates, cannot trace a cube to its pour, act late on low results and make reports by hand.

**Goal:** Every concrete sample links to a pour, has owned test dates and has a recorded decision. The module is an add-on to the RFI app and reuses login, WBS, roles, contractor isolation and audit log.

## 2. Scope

| Must (MVP) | Later (V2) | Not now |
| --- | --- | --- |
| Sample registration, auto cube ID | Sample count from pour volume | Direct link to testing machine |
| 7, 14 (optional), 28-day entry | QR or NFC tags | Third-party lab login |
| Automatic strength, average, acceptance | Offline sync | Automatic structural advice |
| Head review, core test, final decision | WhatsApp and push alerts | Mix design |
| Kanban, mobile tabs, daily email of due and overdue tests | Established σ from site data |  |
| Cube register export (PDF, CSV) | Core strength correction calculator |  |

## 3. Users

| User | Existing role | Does | Uses today (assumption) |
| --- | --- | --- | --- |
| QC engineer | `qc_inspector` | Registers samples, tests, enters results | Paper register, Excel |
| Head (QC-side PM) | `pm_qc` | Reviews failures, decides | Calls, WhatsApp |
| Contractor engineer and PM | `contractor_engineer`, `pm_contractor` | View own samples only | Ask the QC team |
| QC lead | `qc_lead` | Watches due and overdue tests | Excel |
| Admin | `admin` | Sets targets and grades, Admin has all access of QC engineer and Head (add, approve, assign all). |  |

## 4. Workflow

| Status | Meaning | Next |
| --- | --- | --- |
| Curing | Sample registered | 7-day due |
| Due / Overdue | Test date is today or has passed | Enter result |
| Low (tag) | 7 or 14-day result below project target | Continue curing |
| Provisional | 28-day individual check passed, group not complete | Group check |
| Passed | Acceptance met | Closed |
| Failed / Invalid | 28-day rule not met, or cubes vary too much | Head review |
| Core test | Head ordered cores | Passed on cores, or final review |
| Final review | Cores failed, or head selected another investigation | Keep, strengthen or demolish |

The optional 14-day test never blocks the workflow.

## 5. Business rules

| ID | Rule |
| --- | --- |
| R1 | One sample has 3 cubes for each test age. |
| R2 | Cube strength (MPa) = load (kN) × 1000 ÷ loaded area (mm²). Round to 0.5. |
| R3 | Sample result = average of 3 cubes. If any cube differs from the average by more than 15%, the sample is Invalid. |
| R4 | Due date = casting date + 7, 14 or 28 days. |
| R5 | 7 and 14-day targets are project settings. A low result adds the tag "Strength not yet achieved". |
| R6 | 28-day individual check: result ≥ fck − 3. A result below this is Failed immediately. |
| R7 | Group check: mean of 4 consecutive, non-overlapping results ≥ the higher of fck + 3 and fck + 0.825σ (rounded to 0.5). |
| R8 | Assumed σ: 3.5 (M10–M15), 4.0 (M20–M25), 5.0 (M30–M60). |
| R9 | Pour of 30 m³ or less with fewer than 4 samples: mean ≥ fck + 4 and each result ≥ fck − 2. This replaces R6 and R7. |
| R10 | Group by project, grade and supplier, in casting order. |
| R11 | If a group mean fails, all 4 samples go to head review. |
| R12 | Cores: at least 3. Average equivalent cube strength ≥ 85% of fck, each ≥ 75%. |
| R13 | Store the rule version with each evaluation. |

## 6. User stories and acceptance criteria

| ID | Story | Acceptance criteria |
| --- | --- | --- |
| US1 | As a QC engineer, I register a sample. | Location fills from the pour RFI. Pour volume and grade are mandatory. App creates a unique cube ID and due dates. A sample without an RFI is allowed and flagged "No RFI". |
| US2 | As a QC engineer, I see tests due. | Due tab opens first. Overdue samples are at the top. A daily email lists due and overdue tests. |
| US3 | As a QC engineer, I enter a test. | 3 loads and a machine photo for a site lab. 3 strengths and the report file for a third-party lab. App calculates the average; no user can edit it. Entry before the due date is blocked. Late entry is flagged. |
| US4 | As a QC engineer, I fix a wrong entry. | Submitted results are locked. A correction needs head approval and a reason. Old values stay in the audit log. |
| US5 | As a head, I review a failure. | Alert on Failed or Invalid. I see the location, all results and evidence. I select core test or another investigation, with a reason. |
| US6 | As a QC engineer, I enter core results. | At least 3 cores, with lab report. App applies R12. |
| US7 | As a head, I record the final decision. | Keep, strengthen or demolish. Reason and consultant advice file are mandatory. Record is then locked. |
| US8 | As a contractor, I view my samples. | I never see samples of other contractors. |
| US9 | As a QC lead, I export the register. | Filter by date, grade, location and status. PDF and CSV. |

## 7. Screens

| Screen | Web | Mobile |
| --- | --- | --- |
| Cube board | Kanban: 7 Days, 14 Days, 28 Days, Head Review, Core Test, Closed. Read-only movement. | Tabs with counts: Due, 7, 14, 28, Core |
| Register sample | Side panel | Single column form |
| Enter test | Form | 3 large number fields, camera button |
| Sample detail | Results, evidence, history | Same, stacked |
| Head review | Decision panel | Decision panel |
| Settings | Targets, cube size, σ, lab list | Not available |

Path: `Site Data > Quality > Cube Tests`.
