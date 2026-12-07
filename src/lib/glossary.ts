export interface GlossaryEntry {
  term: string;
  fullName: string;
  category: "Quality" | "WBS & Planning" | "Commercial" | "Safety" | "Reporting";
  definition: string;
}

export const GLOSSARY_TERMS: GlossaryEntry[] = [
  {
    term: "IR",
    fullName: "Inspection Request (Request for Inspection)",
    category: "Quality",
    definition:
      "Site request raised by a contractor before pouring concrete, closing formwork, or covering MEP work (PRJ-DISC-IR-XXXX). Strictly quantity-free and requires Hold/Witness sign-off plus evidence photos.",
  },
  {
    term: "RFI",
    fullName: "Request for Information",
    category: "Quality",
    definition:
      "Formal engineering or commercial clarification (PRJ-DISC-RFI-XXXX) for design details, technical queries, or scope changes. Supports conditional BOQ quantity & cost impact verification.",
  },
  {
    term: "WBS",
    fullName: "Work Breakdown Structure",
    category: "WBS & Planning",
    definition:
      "Hierarchical decomposition of project scope (Levels L1–L6). Supports both Synchronous parallel streams (same depth across towers) and Asymmetric branches (varying depth by complexity).",
  },
  {
    term: "SLA",
    fullName: "Service Level Agreement",
    category: "Quality",
    definition:
      "Contractual review timer tracking QC Lead Assignment SLA (default 4h) and Inspector Decision Review SLA (default 24h) plus advance Notice Period.",
  },
  {
    term: "Hold Point",
    fullName: "Mandatory QC Stop Point",
    category: "Quality",
    definition:
      "Critical inspection gate beyond which site work must not proceed until QC Inspector inspects and records written approval.",
  },
  {
    term: "Witness Point",
    fullName: "QC Observation Point",
    category: "Quality",
    definition:
      "Activity step where QC team is notified in advance to witness execution/testing, though work may proceed after notice expires unless stopped.",
  },
  {
    term: "ITP",
    fullName: "Inspection & Test Plan",
    category: "Quality",
    definition:
      "Master quality schedule specifying required checks, test standards (e.g. IS 456 / IRC), acceptance tolerances, and Hold/Witness/Review points.",
  },
  {
    term: "NCR",
    fullName: "Non-Conformance Report",
    category: "Quality",
    definition:
      "Formal quality defect log issued when material tests or workmanship fail specification, requiring root-cause analysis and closure verification.",
  },
  {
    term: "BOQ",
    fullName: "Bill of Quantities",
    category: "Commercial",
    definition:
      "Itemized schedule of contract quantities, units, and unit rates used for valuation, variation orders, and running IPC measurements.",
  },
  {
    term: "IPC",
    fullName: "Interim Payment Certificate",
    category: "Commercial",
    definition:
      "Periodic running bill claimed by contractor against measured BOQ quantities, certified by PMC, approved by Client, and settled after retention/TDS.",
  },
  {
    term: "EOT",
    fullName: "Extension of Time",
    category: "Commercial",
    definition:
      "Contractual time extension granted for verified non-contractor critical-path delays documented in the Hindrance Log.",
  },
  {
    term: "DLP",
    fullName: "Defects Liability Period",
    category: "Commercial",
    definition:
      "Post-handover warranty period (commonly 12–24 months) during which retention money or PBG secures defect rectification.",
  },
  {
    term: "PBG",
    fullName: "Performance Bank Guarantee",
    category: "Commercial",
    definition:
      "Financial security guarantee submitted by contractor to employer guaranteeing contract completion obligations.",
  },
  {
    term: "LD",
    fullName: "Liquidated Damages",
    category: "Commercial",
    definition:
      "Pre-agreed contractual recovery rate applied if milestones or completion dates slip due to contractor-attributable delay.",
  },
  {
    term: "SPI",
    fullName: "Schedule Performance Index",
    category: "Reporting",
    definition:
      "Earned Progress % divided by Planned Progress % (SPI = Actual / Plan). SPI >= 1.0 indicates on or ahead of baseline schedule.",
  },
  {
    term: "CPI",
    fullName: "Cost Performance Index",
    category: "Reporting",
    definition:
      "Earned Contract Value divided by Cumulative Billed Cost. CPI >= 1.0 indicates physical output keeps pace with expenditure.",
  },
  {
    term: "DPR",
    fullName: "Daily Progress Report",
    category: "Reporting",
    definition:
      "Daily site log capturing weather, work hours lost, executed vs planned quantities, manpower/equipment deployed, and PMC verification.",
  },
  {
    term: "MPR",
    fullName: "Monthly Progress Report",
    category: "Reporting",
    definition:
      "Executive monthly dossier compiling physical S-curve progress, IPC cash flow, QA/QC pass rates, safety stats, hindrances, and 3-month look-ahead.",
  },
  {
    term: "MOM",
    fullName: "Minutes of Meeting",
    category: "Reporting",
    definition:
      "Structured record of weekly client/design/site review meetings tracking decisions taken and open action items by owner and due date.",
  },
  {
    term: "PTW",
    fullName: "Permit to Work",
    category: "Safety",
    definition:
      "Written HSE authorization required before high-risk work such as hot work, confined space entry, excavation, or working at heights.",
  },
  {
    term: "TBT",
    fullName: "Toolbox Talk",
    category: "Safety",
    definition:
      "Brief daily pre-shift safety briefing conducted with site crew covering task-specific hazards and PPE controls.",
  },
  {
    term: "LTI",
    fullName: "Lost Time Injury",
    category: "Safety",
    definition:
      "Work-related injury resulting in an employee or worker missing at least one full scheduled shift or workday.",
  },
  {
    term: "ROW",
    fullName: "Right of Way",
    category: "WBS & Planning",
    definition:
      "Corridor/land clearance boundary required to open civil work fronts on highway, pipeline, and metro alignments.",
  },
];

const GLOSSARY_MAP = new Map<string, GlossaryEntry>(
  GLOSSARY_TERMS.map((g) => [g.term.toUpperCase(), g])
);

export function lookupGlossaryTerm(term: string): GlossaryEntry | undefined {
  return GLOSSARY_MAP.get(term.trim().toUpperCase());
}
