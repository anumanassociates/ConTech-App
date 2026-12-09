import {
  ClassificationStandard,
  CommercialMode,
  CurrencyCode,
  RegionProfile,
  TaxConfig,
} from "../types";

export interface RegionProfileMeta {
  key: RegionProfile;
  label: string;
  shortLabel: string;
  defaultClassification: ClassificationStandard;
  defaultCurrency: CurrencyCode;
  defaultCommercialMode: CommercialMode;
  defaultTaxConfig: TaxConfig;
  inspectionTerm: string;
  inspectionFullName: string;
  marTerm: string;
  ehsProfileKey: "OSHA_1926" | "CDM_2015" | "GCC_WBGT" | "BOCW_1996" | "IFI_ES";
  ehsFrameworkLabel: string;
  keyCodesSummary: string;
}

export const REGION_PROFILES: Record<RegionProfile, RegionProfileMeta> = {
  india: {
    key: "india",
    label: "India (CPWD / NBC / GST)",
    shortLabel: "India",
    defaultClassification: "cpwd_is",
    defaultCurrency: "INR",
    defaultCommercialMode: "boq_sor",
    defaultTaxConfig: { taxType: "GST", ratePct: 18, splitMode: "cgst_sgst", tdsPct: 2 },
    inspectionTerm: "IR",
    inspectionFullName: "Inspection Request",
    marTerm: "MAR",
    ehsProfileKey: "BOCW_1996",
    ehsFrameworkLabel: "BOCW Act 1996 & IS Codes",
    keyCodesSummary: "NBC 2016, BIS (IS Codes), IRC, MoRTH, CPWD",
  },
  gcc: {
    key: "gcc",
    label: "Gulf / GCC (WIR / MAR / VAT)",
    shortLabel: "GCC",
    defaultClassification: "csi_masterformat",
    defaultCurrency: "AED",
    defaultCommercialMode: "boq_sor",
    defaultTaxConfig: { taxType: "VAT", ratePct: 5, splitMode: "standard" },
    inspectionTerm: "WIR",
    inspectionFullName: "Work Inspection Request",
    marTerm: "MAR",
    ehsProfileKey: "GCC_WBGT",
    ehsFrameworkLabel: "Municipality / OSHAD WBGT & Heat-Stress",
    keyCodesSummary: "SBC, Dubai / Abu Dhabi Building Codes, Civil Defense",
  },
  usa: {
    key: "usa",
    label: "USA (CSI / AIA G702 / OSHA)",
    shortLabel: "USA",
    defaultClassification: "csi_masterformat",
    defaultCurrency: "USD",
    defaultCommercialMode: "spec_aia",
    defaultTaxConfig: {
      taxType: "US_SALES_TAX",
      ratePct: 8.25,
      splitMode: "material_labor",
      laborTaxExemptPct: 45,
    },
    inspectionTerm: "QA Inspection",
    inspectionFullName: "QA Field Inspection",
    marTerm: "Submittal",
    ehsProfileKey: "OSHA_1926",
    ehsFrameworkLabel: "OSHA 29 CFR 1926 Construction Safety",
    keyCodesSummary: "IBC 2024, ACI 318, NFPA 80, ASTM, ASHRAE",
  },
  europe: {
    key: "europe",
    label: "Europe / UK (Uniclass / Eurocodes / VAT)",
    shortLabel: "Europe / UK",
    defaultClassification: "uniclass",
    defaultCurrency: "EUR",
    defaultCommercialMode: "boq_sor",
    defaultTaxConfig: { taxType: "VAT", ratePct: 20, splitMode: "standard" },
    inspectionTerm: "QA Inspection",
    inspectionFullName: "QA / ITP Inspection",
    marTerm: "Submittal",
    ehsProfileKey: "CDM_2015",
    ehsFrameworkLabel: "CDM 2015 / EU Directives & RAMS",
    keyCodesSummary: "Eurocodes EN 1990-1999, EN 13670, ISO 19650, CE/DoP",
  },
  south_asia: {
    key: "south_asia",
    label: "South Asia (BNBC / IFI Safeguards)",
    shortLabel: "South Asia",
    defaultClassification: "csi_masterformat",
    defaultCurrency: "BDT",
    defaultCommercialMode: "boq_sor",
    defaultTaxConfig: { taxType: "VAT", ratePct: 15, splitMode: "standard", tdsPct: 5 },
    inspectionTerm: "IR",
    inspectionFullName: "Inspection Request",
    marTerm: "MAR",
    ehsProfileKey: "IFI_ES",
    ehsFrameworkLabel: "BNBC & Donor / World Bank E&S Safeguards",
    keyCodesSummary: "BNBC 2020, Nepal NBC, World Bank / ADB ESS",
  },
};

export function getRegionProfileMeta(region?: RegionProfile): RegionProfileMeta {
  return REGION_PROFILES[region ?? "india"] ?? REGION_PROFILES.india;
}

export function getInspectionTerm(region?: RegionProfile, full = false): string {
  const meta = getRegionProfileMeta(region);
  return full ? meta.inspectionFullName : meta.inspectionTerm;
}

export function getMarTerm(region?: RegionProfile): string {
  return getRegionProfileMeta(region).marTerm;
}

export const CLASSIFICATION_STANDARD_LABELS: Record<ClassificationStandard, string> = {
  cpwd_is: "CPWD / IS Codes",
  csi_masterformat: "CSI MasterFormat / Uniformat",
  uniclass: "Uniclass 2015 (ISO 12006-2)",
  caws_nrm: "CAWS / NRM (UK)",
  custom: "Custom Enterprise Taxonomy",
};

export interface RegionalEhsConfig {
  frameworkTitle: string;
  checklistTypes: string[];
  extraFields: Array<{
    key: string;
    label: string;
    placeholder: string;
    type?: "text" | "number" | "boolean";
  }>;
}

export const REGIONAL_EHS_CONFIGS: Record<
  RegionProfileMeta["ehsProfileKey"],
  RegionalEhsConfig
> = {
  BOCW_1996: {
    frameworkTitle: "India — BOCW Act 1996 & Statutory Forms",
    checklistTypes: [
      "Daily site",
      "Scaffolding Form-V",
      "Lifting gear test",
      "Electrical LOTO",
      "Excavation shoring",
      "Hot work PTW",
      "Labor welfare & PPE",
    ],
    extraFields: [
      { key: "bocwLicenseNo", label: "BOCW Labor License No.", placeholder: "e.g. MH-BOCW-2026-441" },
      { key: "formVCertExpiry", label: "Form-V Scaffolding / Lifting Cert Date", placeholder: "YYYY-MM-DD" },
      { key: "esicPfCompliant", label: "ESIC / PF Register Verified", placeholder: "Yes / No" },
    ],
  },
  GCC_WBGT: {
    frameworkTitle: "GCC — DM / OSHAD / Heat-Stress & Midday Ban",
    checklistTypes: [
      "WBGT Heat-Stress Audit",
      "Midday Work Ban Check (12:30-15:00)",
      "Labor Accommodation Audit",
      "Excavation & Confined Space PTW",
      "Tower Crane / Rigging Permit",
      "Civil Defense Fire Watch",
    ],
    extraFields: [
      { key: "wbgtIndexC", label: "WBGT Index (°C)", placeholder: "e.g. 34.5", type: "number" },
      { key: "middayBanVerified", label: "Midday Ban Compliance (12:30–15:00)", placeholder: "Compliant / N/A" },
      { key: "hydrationZonesCount", label: "Shaded Hydration Stations", placeholder: "e.g. 4", type: "number" },
    ],
  },
  OSHA_1926: {
    frameworkTitle: "USA — OSHA 29 CFR 1926 & Competent Person Logs",
    checklistTypes: [
      "OSHA Subpart M Fall Protection",
      "Subpart P Trench / Excavation Competent Person",
      "OSHA 300 / 300A Recordable Check",
      "Lockout / Tagout (LOTO)",
      "Crane & Rigging Daily Inspection",
      "Silica Exposure Control",
    ],
    extraFields: [
      { key: "competentPersonName", label: "Designated Competent Person", placeholder: "Name & OSHA 30 ID" },
      { key: "osha300Recordable", label: "OSHA 300 Recordable Incident", placeholder: "No / Yes (Log #)" },
      { key: "jhaReference", label: "Job Hazard Analysis (JHA) Ref", placeholder: "e.g. JHA-STR-014" },
    ],
  },
  CDM_2015: {
    frameworkTitle: "Europe / UK — CDM 2015, CPP & RAMS",
    checklistTypes: [
      "RAMS Pre-Start Verification",
      "Construction Phase Plan (CPP) Audit",
      "Working at Height Regs 2005",
      "PUWER / LOLER Lifting Check",
      "Embodied Carbon / Environmental Spill",
      "Dust & Noise Control",
    ],
    extraFields: [
      { key: "ramsReference", label: "Approved RAMS Reference", placeholder: "e.g. RAMS-09-REV2" },
      { key: "principalContractorSignoff", label: "Principal Contractor / PD Sign-Off", placeholder: "Reviewer Name" },
      { key: "f10NotificationNo", label: "HSE F10 Project Ref", placeholder: "Optional ref" },
    ],
  },
  IFI_ES: {
    frameworkTitle: "South Asia — BNBC & Donor E&S Safeguards",
    checklistTypes: [
      "Daily Site & PPE Audit",
      "Excavation & Shoring Check",
      "Donor E&S Grievance / Community Check",
      "Noise, Air & Effluent Safeguard",
      "Scaffolding & Formwork Check",
    ],
    extraFields: [
      { key: "esmpClauseRef", label: "ESMP / World Bank ESS Ref", placeholder: "e.g. ESS-4 Section 3.1" },
      { key: "grievanceLogStatus", label: "Community Grievance Status", placeholder: "0 Open Issues" },
      { key: "localAuthorityNoc", label: "Safety Clearance Ref", placeholder: "Municipal / Fire Ref" },
    ],
  },
};
