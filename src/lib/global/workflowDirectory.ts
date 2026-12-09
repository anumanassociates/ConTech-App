import { CdeState, ModuleKey, SuitabilityCode } from "../modules/types";

export interface CompositeSubWorkflow {
  folderCode: string;
  title: string;
  standardsRef: string;
  description: string;
  routeSegment: string;
  queryTab?: string;
  requiredModuleKey?: ModuleKey;
  countKey?:
    | "wbs"
    | "stageGates"
    | "permits"
    | "documents"
    | "submittals"
    | "mail"
    | "rfis"
    | "photos"
    | "schedule"
    | "lpsConstraints"
    | "dpr"
    | "manpower"
    | "hindrances"
    | "quality"
    | "safety"
    | "logistics"
    | "contracts"
    | "changeEvents"
    | "ipc"
    | "closeout"
    | "mpr"
    | "mom"
    | "dashboards";
}

export interface CompositeWorkflowFolder {
  folderNo: string;
  code: string;
  title: string;
  lifecyclePhase: string;
  standardsSummary: string;
  accentColor: string;
  subWorkflows: CompositeSubWorkflow[];
}

export const CDE_STATE_META: Record<
  CdeState,
  { code: string; label: string; badgeClass: string; description: string }
> = {
  WIP: {
    code: "01_WIP",
    label: "Work in Progress (WIP)",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    description: "Drafting / originator-internal preparation prior to multi-discipline sharing",
  },
  Shared: {
    code: "02_SHARED",
    label: "Shared (S1–S4)",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-300",
    description: "Issued for coordination, comments, MAR review, or tender information",
  },
  Published: {
    code: "03_PUBLISHED",
    label: "Published (A1–A4 Construction Ready)",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-300",
    description: "Authorized, immutable construction / handover documentation (IFC / As-Built)",
  },
  Archived: {
    code: "04_ARCHIVED",
    label: "Archived / Superseded",
    badgeClass: "bg-zinc-100 text-zinc-600 border-zinc-300",
    description: "Audit trail record after revision supersession or contract closeout",
  },
};

export const SUITABILITY_CODE_LABELS: Record<SuitabilityCode, string> = {
  S0: "S0 · Initial WIP Draft",
  S1: "S1 · Suitable for Coordination",
  S2: "S2 · Suitable for Information",
  S3: "S3 · Suitable for Review & Comment",
  S4: "S4 · Suitable for Stage Approval",
  A1: "A1 · Authorized & Approved for Construction",
  A2: "A2 · Authorized for Procurement",
  A3: "A3 · Authorized for Handover",
  A4: "A4 · Record / As-Built Verified",
};

export const COMPOSITE_WORKFLOW_FOLDERS: CompositeWorkflowFolder[] = [
  {
    folderNo: "00",
    code: "00_GOVERNANCE_AND_CDE",
    title: "Governance, ISO 19650 CDE & Project Setup",
    lifecyclePhase: "Foundation & Access Control",
    standardsSummary: "ISO 19650 · Role RBAC · BEP / EIR",
    accentColor: "slate",
    subWorkflows: [
      {
        folderCode: "00_01",
        title: "BEP, Project Profile, Regions & Classification",
        standardsRef: "ISO 19650-2 · OmniClass / Uniclass / CPWD",
        description: "Configure project type, currency/tax profile, synchronous/asymmetric WBS, and module entitlements.",
        routeSegment: "setup",
        countKey: "wbs",
      },
      {
        folderCode: "00_02",
        title: "CDE Container States (WIP / Shared / Published / Archived)",
        standardsRef: "ISO 19650-1 · Suitability S0–A4",
        description: "Cross-project CDE status monitor for drawings, MARs, and locked RFI inspection packets.",
        routeSegment: "workflows",
        queryTab: "cde",
        countKey: "documents",
      },
      {
        folderCode: "00_03",
        title: "Team Roster, Contractor Scopes & SLA Rules",
        standardsRef: "RBAC Org Isolation",
        description: "Manage contractor scopes, QC delegates, and SLA breach / near-breach thresholds.",
        routeSegment: "setup",
        queryTab: "team",
      },
    ],
  },
  {
    folderNo: "01",
    code: "01_STAGE_GATES_AND_RISK",
    title: "RIBA Stage Gates & Feasibility Sign-Offs",
    lifecyclePhase: "Pre-Construction & Phase Gates",
    standardsSummary: "RIBA Stages 0–7 · ISO 31000",
    accentColor: "indigo",
    subWorkflows: [
      {
        folderCode: "01_01",
        title: "RIBA Stage Gate Reviews (Stages 0–7)",
        standardsRef: "RIBA Plan of Work · Stage Approval (S4)",
        description: "Formal PMC / Client sign-off milestones gating transition from design into site mobilization and handover.",
        routeSegment: "workflows",
        queryTab: "gates",
        countKey: "stageGates",
      },
      {
        folderCode: "01_02",
        title: "Enterprise BOQ / WBS Baseline Seed",
        standardsRef: "PMI WBS · CSI / NRM2",
        description: "Hierarchical WBS tree (L1–L5) mapped cleanly from MSP/P6 baselines and BOQ cost centers.",
        routeSegment: "setup",
        queryTab: "wbs",
        countKey: "wbs",
      },
      {
        folderCode: "01_03",
        title: "Regulatory Risk & Constraint Forecast",
        standardsRef: "ISO 31000 · Early Warning",
        description: "Monitor critical-path delays and statutory dependencies before work packages open.",
        routeSegment: "hindrances",
        requiredModuleKey: "hindrances",
        countKey: "hindrances",
      },
    ],
  },
  {
    folderNo: "02",
    code: "02_PERMITS_AND_REGULATORY",
    title: "Permits, Utility NOCs & Statutory Clearances",
    lifecyclePhase: "Statutory Compliance",
    standardsSummary: "Authority NOC · Civil Defense · EPA / RERA",
    accentColor: "rose",
    subWorkflows: [
      {
        folderCode: "02_01",
        title: "Authority NOCs, Municipal & Utility Permits",
        standardsRef: "IBC / Civil Defense / OSHA / Municipal",
        description: "Track critical-path statutory clearances, expiry dates, and authority witness hold links.",
        routeSegment: "permits",
        requiredModuleKey: "permits",
        countKey: "permits",
      },
      {
        folderCode: "02_02",
        title: "Hold-Point Authority Clearance Register",
        standardsRef: "Witness & Hold Point Protocol",
        description: "RFIs flagged Pending Authority Witness requiring statutory inspector sign-off.",
        routeSegment: "quality/rfi",
        requiredModuleKey: "rfi",
        countKey: "rfis",
      },
      {
        folderCode: "02_03",
        title: "Environmental (SWPPP) & Waste Compliance",
        standardsRef: "ISO 14001 · EPA SWPPP",
        description: "Stormwater pollution prevention, silt fences, noise/dust monitoring, and debris manifests.",
        routeSegment: "safety",
        queryTab: "swppp_esg",
        requiredModuleKey: "safety",
        countKey: "safety",
      },
    ],
  },
  {
    folderNo: "03",
    code: "03_DESIGN_CDE_AND_SUBMITTALS",
    title: "Design CDE, Drawings, MAR Submittals & Mail",
    lifecyclePhase: "Technical Coordination",
    standardsSummary: "ISO 19650 CDE · AIA Submittals · Formal Mail",
    accentColor: "sky",
    subWorkflows: [
      {
        folderCode: "03_01",
        title: "Controlled Drawing & Specification Register (2D PDF/Image)",
        standardsRef: "ISO 19650 · Review Codes A–D",
        description: "Upload vector PDFs and CAD sheets for CDE promotion and 2D pin-drop placement.",
        routeSegment: "documents",
        requiredModuleKey: "documents",
        countKey: "documents",
      },
      {
        folderCode: "03_02",
        title: "Material Approvals (MAR) & Shop Drawings",
        standardsRef: "BS / ASTM / CE / BIS · Cert Expiry",
        description: "Track MARs, mix designs, shop drawings, manufacturer certs, and approval codes.",
        routeSegment: "submittals",
        requiredModuleKey: "submittals",
        countKey: "submittals",
      },
      {
        folderCode: "03_03",
        title: "Information Requests & Design Clarifications (RFI)",
        standardsRef: "AIA G716 · Quantity-Impact Flag",
        description: "Quantity-sensitive Request for Information workflows with escalation to Change Events.",
        routeSegment: "quality/rfi",
        requiredModuleKey: "rfi",
        countKey: "rfis",
      },
      {
        folderCode: "03_04",
        title: "Formal Project Mail, Notices & Transmittals",
        standardsRef: "Auditable Contractual Correspondence",
        description: "SLA-tracked formal letters, instructions, transmittals, and FIDIC notices.",
        routeSegment: "documents",
        queryTab: "mail",
        requiredModuleKey: "documents",
        countKey: "mail",
      },
    ],
  },
  {
    folderNo: "04",
    code: "04_PLANNING_AND_LPS",
    title: "Master Schedule, Baseline & Last Planner (LPS)",
    lifecyclePhase: "Time & Lookahead Control",
    standardsSummary: "CPM / P6 / MSP · Lean Last Planner (PPC)",
    accentColor: "violet",
    subWorkflows: [
      {
        folderCode: "04_01",
        title: "Baseline & Revised CPM Schedule (MSP / P6 Import)",
        standardsRef: "CPM Critical Path · Float Analysis",
        description: "Manage WBS activities, predecessors, critical path flags, and MSP/P6 XML/CSV imports.",
        routeSegment: "schedule",
        requiredModuleKey: "schedule",
        countKey: "schedule",
      },
      {
        folderCode: "04_02",
        title: "3–6 Week Lookahead & Constraint Removal Log",
        standardsRef: "Lean Construction Institute LPS",
        description: "Cross-check planned work against open IR/RFIs, unapproved MARs, and pending Permits.",
        routeSegment: "schedule",
        queryTab: "lps",
        requiredModuleKey: "schedule",
        countKey: "lpsConstraints",
      },
      {
        folderCode: "04_03",
        title: "Weekly Work Plan Commitments & PPC %",
        standardsRef: "Percent Plan Complete (PPC)",
        description: "Track sound weekly commitments vs. completed tasks across trades and WBS zones.",
        routeSegment: "schedule",
        queryTab: "lps",
        requiredModuleKey: "schedule",
        countKey: "schedule",
      },
    ],
  },
  {
    folderNo: "05",
    code: "05_FIELD_PRODUCTION_AND_LOGISTICS",
    title: "Daily Production (DPR), Gate Pass & Site Store",
    lifecyclePhase: "Field Execution & Supply Chain",
    standardsSummary: "DPR · Manpower · 3-Step Gate Pass · Store GRN",
    accentColor: "emerald",
    subWorkflows: [
      {
        folderCode: "05_01",
        title: "Daily Progress Report (DPR) & Approved Quantities",
        standardsRef: "WBS Daily Production Roll-Up",
        description: "Track daily executed quantities linked cleanly to QC-approved RFIs.",
        routeSegment: "dpr",
        requiredModuleKey: "dpr",
        countKey: "dpr",
      },
      {
        folderCode: "05_02",
        title: "Manpower Headcount, Trades & Induction",
        standardsRef: "Labour Compliance & Productivity",
        description: "Record skilled/unskilled headcount, man-days, overtime, and induction status.",
        routeSegment: "manpower",
        requiredModuleKey: "manpower",
        countKey: "manpower",
      },
      {
        folderCode: "05_03",
        title: "Material Gate Passes (Inward / Outward / Returnable)",
        standardsRef: "Requested -> Storekeeper -> PM -> Security",
        description: "Multi-stage vehicle/material security clearance at site gates with photo evidence.",
        routeSegment: "logistics",
        queryTab: "gate_passes",
        requiredModuleKey: "logistics",
        countKey: "logistics",
      },
      {
        folderCode: "05_04",
        title: "Site Store Inventory (Indent / GRN / Issue) & Calibration",
        standardsRef: "Stock Ledger · Plant TPI / Calibration",
        description: "Track Opening + GRN - Store Issues balance and heavy equipment calibration expiry.",
        routeSegment: "logistics",
        queryTab: "inventory",
        requiredModuleKey: "logistics",
        countKey: "logistics",
      },
      {
        folderCode: "05_05",
        title: "Hindrances & FIDIC 28-Day Notice Time-Bar",
        standardsRef: "FIDIC Sub-Clause 20.1 / 20.2 Time-Bar",
        description: "Monitor site obstructions, critical-path lost days, and mandatory 28-day claim notice clocks.",
        routeSegment: "hindrances",
        requiredModuleKey: "hindrances",
        countKey: "hindrances",
      },
    ],
  },
  {
    folderNo: "06",
    code: "06_QUALITY_ITP_AND_INSPECTIONS",
    title: "QA/QC, ITP Checklists, RFIs & Lab NCRs",
    lifecyclePhase: "Quality Assurance",
    standardsSummary: "ISO 9001 · Hold/Witness · 2D Drawing Pins",
    accentColor: "blue",
    subWorkflows: [
      {
        folderCode: "06_01",
        title: "Request for Inspection (IR) & Hold/Witness Queue",
        standardsRef: "SLA Clock · 2D Blueprint Pinning",
        description: "Execute field inspections with SLA tracking, checklist verification, and pin coordinates.",
        routeSegment: "quality/rfi",
        requiredModuleKey: "rfi",
        countKey: "rfis",
      },
      {
        folderCode: "06_02",
        title: "Lab/Field Testing & Non-Conformance (NCR)",
        standardsRef: "IS / ASTM / BS · Corrective Action",
        description: "Concrete cubes, soil compaction, slump, NDT welds, and closed-loop NCR tracking.",
        routeSegment: "quality/checks",
        requiredModuleKey: "quality",
        countKey: "quality",
      },
      {
        folderCode: "06_03",
        title: "Geotagged Progress & QA Site Photographs",
        standardsRef: "WBS & Chainage Photo Audit",
        description: "Before/during/after compressed site photography linked to WBS deliverables.",
        routeSegment: "photos",
        requiredModuleKey: "photos",
        countKey: "photos",
      },
    ],
  },
  {
    folderNo: "07",
    code: "07_EHS_SAFETY_AND_ESG",
    title: "EHS Safety, JHA/SWMS, PTW/LOTO & ESG",
    lifecyclePhase: "Zero-Harm Site HSE",
    standardsSummary: "ISO 45001 · OSHA 1926 · CDM 2015 · LOTO",
    accentColor: "amber",
    subWorkflows: [
      {
        folderCode: "07_01",
        title: "Daily Safety Inspections, Audits & 2D Hazard Pins",
        standardsRef: "ISO 45001 · CAPA Assignment",
        description: "Pin safety hazards directly onto floor/site drawings with target closure dates.",
        routeSegment: "safety",
        queryTab: "inspection",
        requiredModuleKey: "safety",
        countKey: "safety",
      },
      {
        folderCode: "07_02",
        title: "JHA / SWMS & Toolbox Talks (TBT)",
        standardsRef: "Job Hazard Analysis · High-Risk Work",
        description: "Pre-task hazard assessments, crew briefings, and daily induction compliance.",
        routeSegment: "safety",
        queryTab: "jha_swms",
        requiredModuleKey: "safety",
        countKey: "safety",
      },
      {
        folderCode: "07_03",
        title: "Permit-to-Work (Hot Work / Confined Space) & LOTO",
        standardsRef: "OSHA Lockout/Tagout · Energy Isolation",
        description: "Active hazardous work permits tied to isolation lock numbers and expiry.",
        routeSegment: "safety",
        queryTab: "ptw_loto",
        requiredModuleKey: "safety",
        countKey: "safety",
      },
      {
        folderCode: "07_04",
        title: "Incidents, Near-Misses & LTI Statistics",
        standardsRef: "TRIR / LTIFR Safety Metrics",
        description: "Track LTI-free man-hours, root-cause investigations, and first-aid logs.",
        routeSegment: "safety",
        queryTab: "incident_nearmiss",
        requiredModuleKey: "safety",
        countKey: "safety",
      },
    ],
  },
  {
    folderNo: "08",
    code: "08_COMMERCIAL_COST_AND_CHANGE",
    title: "BOQ / SOV, Change Events, IPC Billing & COI",
    lifecyclePhase: "Cost & Contract Control",
    standardsSummary: "AIA G701/G702/G703 · FIDIC Cl. 13 · Lien Waivers",
    accentColor: "teal",
    subWorkflows: [
      {
        folderCode: "08_01",
        title: "Contract BOQ / Schedule of Values (SOV)",
        standardsRef: "Multi-Currency BOQ & Contract Master",
        description: "Baseline vs. revised BOQ quantities, escalation clauses, and retention rules.",
        routeSegment: "contracts",
        queryTab: "boq",
        requiredModuleKey: "contracts",
        countKey: "contracts",
      },
      {
        folderCode: "08_02",
        title: "Change Events (PCO / ASI / CCD / FIDIC Variation)",
        standardsRef: "AIA G701 · Auto-BOQ Revised Qty Sync",
        description: "Escalate RFIs/Hindrances into PCOs & VOs; executing updates BOQ quantities automatically.",
        routeSegment: "contracts",
        queryTab: "changes",
        requiredModuleKey: "contracts",
        countKey: "changeEvents",
      },
      {
        folderCode: "08_03",
        title: "Subcontractor Insurance (COI) & Performance Bonds",
        standardsRef: "Expiry Compliance Gate",
        description: "Track subcontractor COI and Performance Guarantee expiration dates prior to payment.",
        routeSegment: "contracts",
        queryTab: "coi",
        requiredModuleKey: "contracts",
        countKey: "contracts",
      },
      {
        folderCode: "08_04",
        title: "IPC Payment Applications, Lien Waivers & Retention",
        standardsRef: "AIA G702/G703 · VAT/GST/Retainage",
        description: "Certify RA bills with mandatory Lien Waiver checks and TOC/DNP retention release tracking.",
        routeSegment: "ipc",
        requiredModuleKey: "ipc",
        countKey: "ipc",
      },
    ],
  },
  {
    folderNo: "09",
    code: "09_COMMISSIONING_AND_HANDOVER",
    title: "Asset Cx, 2D Snag/Punch List, TOC & 365d DNP",
    lifecyclePhase: "Testing, Completion & Warranty",
    standardsSummary: "ASHRAE Guideline 0 · AIA G704 · FIDIC TOC & DNP",
    accentColor: "purple",
    subWorkflows: [
      {
        folderCode: "09_01",
        title: "MEP Asset Registry & Commissioning (Pre-Func / FPT)",
        standardsRef: "ISO 19650 Asset Info Model (AIM)",
        description: "Progress equipment through Installed -> Pre-Functional -> FPT Witnessed -> Commissioned.",
        routeSegment: "closeout",
        queryTab: "assets",
        requiredModuleKey: "closeout",
        countKey: "closeout",
      },
      {
        folderCode: "09_02",
        title: "2D Drawing-Pinned Snag & Punch List",
        standardsRef: "Open -> Rectified -> QC Verified",
        description: "Pin snags onto PDF/Image drawings with before & after closure photography.",
        routeSegment: "closeout",
        queryTab: "punch",
        requiredModuleKey: "closeout",
        countKey: "closeout",
      },
      {
        folderCode: "09_03",
        title: "Substantial Completion (TOC / G704) & 365-Day DNP",
        standardsRef: "FIDIC Cl. 10 & 11 · Performance Cert",
        description: "Track Taking-Over Certificates, DNP warranty countdowns, and Final Account sign-off.",
        routeSegment: "closeout",
        queryTab: "handover",
        requiredModuleKey: "closeout",
        countKey: "closeout",
      },
      {
        folderCode: "09_04",
        title: "O&M Handover Pack & Published As-Built Ledger",
        standardsRef: "CDE Published (A3/A4) Binder",
        description: "Verify O&M manuals, spares, training, and Published (A3/A4) As-Built completeness.",
        routeSegment: "closeout",
        queryTab: "om",
        requiredModuleKey: "closeout",
        countKey: "closeout",
      },
    ],
  },
  {
    folderNo: "10",
    code: "10_REPORTING_AND_ALERTS",
    title: "Executive Dashboards, MPR, MOM & Alerts",
    lifecyclePhase: "Board Reporting & Audit",
    standardsSummary: "EVM (CPI / SPI) · Action Carry-Over · SLA Engine",
    accentColor: "cyan",
    subWorkflows: [
      {
        folderCode: "10_01",
        title: "Executive EVM Dashboard & Composite Lifecycle Health",
        standardsRef: "SPI / CPI / CDE % / Snag Closure %",
        description: "Real-time S-curve, cashflow, commercial exposure, and cross-module health metrics.",
        routeSegment: "dashboard",
        requiredModuleKey: "dashboards",
        countKey: "dashboards",
      },
      {
        folderCode: "10_02",
        title: "Monthly Progress Report (MPR) Generator",
        standardsRef: "Client Board Monthly Package",
        description: "Auto-compile physical, financial, safety, and 3-month lookahead narratives.",
        routeSegment: "mpr",
        requiredModuleKey: "mpr",
        countKey: "mpr",
      },
      {
        folderCode: "10_03",
        title: "Minutes of Meeting (MOM) & Action Carry-Over",
        standardsRef: "Cross-Org Accountability",
        description: "Track weekly OAC meeting decisions and carry over unclosed action items.",
        routeSegment: "mom",
        requiredModuleKey: "mom",
        countKey: "mom",
      },
    ],
  },
];

export function filterCompositeFoldersByModules(
  enabledModules?: ModuleKey[]
): CompositeWorkflowFolder[] {
  if (!enabledModules || enabledModules.length === 0) {
    return COMPOSITE_WORKFLOW_FOLDERS;
  }
  const set = new Set<ModuleKey>(enabledModules);
  return COMPOSITE_WORKFLOW_FOLDERS.map((folder) => ({
    ...folder,
    subWorkflows: folder.subWorkflows.filter(
      (sw) => !sw.requiredModuleKey || set.has(sw.requiredModuleKey)
    ),
  })).filter((folder) => folder.subWorkflows.length > 0);
}
