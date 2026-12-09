import {
  ClassificationCrosswalkRule,
  ClassificationNode,
  JurisdictionalCodeClause,
  WbsClassificationMap,
} from "../modules/types";
import { RegionProfile } from "../types";

export const SEED_CODE_CLAUSES: JurisdictionalCodeClause[] = [
  // India
  {
    id: "clause-in-is456",
    regionProfile: "india",
    jurisdictionCode: "IN-NAT",
    codeFamily: "IS 456:2000",
    clauseNumber: "Cl. 13.3",
    clauseTitle: "Concrete Formwork, Rebar Cover & Slump Verification",
    testingStandard: "IS 516 / IS 1199",
    acceptanceSummary: "Minimum cover per exposure class (+/- 5 mm); cube strength >= fck + 3 MPa.",
  },
  {
    id: "clause-in-is800",
    regionProfile: "india",
    jurisdictionCode: "IN-NAT",
    codeFamily: "IS 800:2007",
    clauseNumber: "Sec. 10.4",
    clauseTitle: "HSFG Bolt Torquing, Weld NDT & Structural Plumbness",
    testingStandard: "IS 3600 / AWS D1.1",
    acceptanceSummary: "Column plumbness within H/1000 or 25 mm max; zero ultrasonic weld cracks.",
  },
  {
    id: "clause-in-morth",
    regionProfile: "india",
    jurisdictionCode: "IN-MORTH",
    codeFamily: "MoRTH Rev-5",
    clauseNumber: "Sec. 400 / 500",
    clauseTitle: "WMM / DBM / BC Layer Compaction & Laying Temperature",
    testingStandard: "IS 2720 Part 28",
    acceptanceSummary: "Compaction >= 98% MDD; Bituminous laying temp >= 135 °C.",
  },
  {
    id: "clause-in-is3370",
    regionProfile: "india",
    jurisdictionCode: "IN-NAT",
    codeFamily: "IS 3370",
    clauseNumber: "Part 1 Cl. 10",
    clauseTitle: "Water Retaining Structure Hydrotest & Pipe Pressure Test",
    testingStandard: "IS 3370 / CPHEEO",
    acceptanceSummary: "Tank drop <= 10 mm / 7 days after saturation; pipe hydrotest zero leakage.",
  },
  {
    id: "clause-in-nbc-fire",
    regionProfile: "india",
    jurisdictionCode: "IN-NBC",
    codeFamily: "NBC 2016 Part IV",
    clauseNumber: "Cl. 3.4.5",
    clauseTitle: "Fire-Rated Compartmentation, Fire Doors & Sprinkler Hold",
    testingStandard: "IS 3614 / BIS CML",
    acceptanceSummary: "120-min fire rating cert & valid BIS/UL label required prior to installation.",
  },

  // GCC
  {
    id: "clause-gcc-dbc-conc",
    regionProfile: "gcc",
    jurisdictionCode: "AE-DU",
    codeFamily: "Dubai Building Code 2021",
    clauseNumber: "Sec. E.3.2",
    clauseTitle: "Pre-Pour Structural Inspection & Municipality Hold",
    testingStandard: "BS EN 12390 / ASTM C39",
    acceptanceSummary: "Municipality/Consultant Hold clearance + approved mix MAR before concrete pour.",
  },
  {
    id: "clause-gcc-dcd-fire",
    regionProfile: "gcc",
    jurisdictionCode: "AE-DCD",
    codeFamily: "UAE Fire & Life Safety Code",
    clauseNumber: "Ch. 3 Sec. 4",
    clauseTitle: "Civil Defense Listed Fire Doors & Sprinkler Assembly",
    testingStandard: "UL 10C / BS EN 1634-1",
    acceptanceSummary: "Valid Civil Defense CoC / MAR Grade A or B required; Authority Witness hold.",
  },
  {
    id: "clause-gcc-sbc-wp",
    regionProfile: "gcc",
    jurisdictionCode: "SA-SBC",
    codeFamily: "SBC 301",
    clauseNumber: "Sec. 1805",
    clauseTitle: "Sub-grade & Terrace Membrane Ponding Integrity",
    testingStandard: "ASTM D5957",
    acceptanceSummary: "72-hour continuous flood test with zero dampness or slab soffit leakage.",
  },

  // USA
  {
    id: "clause-us-aci318",
    regionProfile: "usa",
    jurisdictionCode: "US-IBC",
    codeFamily: "ACI 318-19 / IBC 2024",
    clauseNumber: "§26.5 / §1705.3",
    clauseTitle: "Special Inspection: Concrete Placement & Reinforcing Steel",
    testingStandard: "ASTM C39 / ASTM C172",
    acceptanceSummary: "Special Inspector Sign-Off & approved Mix Submittal prior to placement.",
  },
  {
    id: "clause-us-nfpa80",
    regionProfile: "usa",
    jurisdictionCode: "US-NFPA",
    codeFamily: "NFPA 80 / IBC §716",
    clauseNumber: "Cl. 5.2.3",
    clauseTitle: "Fire Door Assembly Labels, Gaps & NFPA 13 Sprinkler",
    testingStandard: "UL 10C / NFPA 13",
    acceptanceSummary: "UL/FM label verified, perimeter clearances <= 1/8 inch; Authority Having Jurisdiction hold.",
  },

  // Europe / UK
  {
    id: "clause-eu-en13670",
    regionProfile: "europe",
    jurisdictionCode: "EU-EN",
    codeFamily: "EN 13670 / EN 1992-1-1",
    clauseNumber: "Sec. 8.4",
    clauseTitle: "Execution of Concrete Structures (Execution Class 2/3)",
    testingStandard: "BS EN 12390 / CE DoP",
    acceptanceSummary: "CE Declaration of Performance (DoP) verified; tolerance Class 1 check complete.",
  },
  {
    id: "clause-eu-en1634",
    regionProfile: "europe",
    jurisdictionCode: "EU-EN",
    codeFamily: "BS EN 1634-1 / EN 13501-2",
    clauseNumber: "Sec. 7",
    clauseTitle: "Fire Resistance Doorsets & Compartment Integrity",
    testingStandard: "BS EN 1634-1",
    acceptanceSummary: "UKCA / CE certified EI60/EI120 doorset + approved ISO 19650 submittal.",
  },

  // South Asia
  {
    id: "clause-sa-bnbc",
    regionProfile: "south_asia",
    jurisdictionCode: "BD-BNBC",
    codeFamily: "BNBC 2020 Part 6",
    clauseNumber: "Ch. 6 Sec. 8",
    clauseTitle: "Seismic Confinement Rebar & Structural Concrete Check",
    testingStandard: "ASTM C39 / BS 1881",
    acceptanceSummary: "135-deg seismic hook detailing & lab cylinder compliance verified.",
  },
];

export const SEED_CROSSWALK_RULES: ClassificationCrosswalkRule[] = [
  // Concrete across CSI / Uniclass / CAWS / CPWD
  { id: "xw-1", classificationNodeId: "cls-cpwd-5", clauseId: "clause-in-is456", pointType: "Hold", requiresAuthoritySignoff: false, requiresMarApproval: true },
  { id: "xw-2", classificationNodeId: "cls-csi-0330", clauseId: "clause-gcc-dbc-conc", pointType: "Hold", requiresAuthoritySignoff: true, requiresMarApproval: true },
  { id: "xw-3", classificationNodeId: "cls-csi-0330", clauseId: "clause-us-aci318", pointType: "Hold", requiresAuthoritySignoff: true, requiresMarApproval: true },
  { id: "xw-4", classificationNodeId: "cls-uni-ss25", clauseId: "clause-eu-en13670", pointType: "Hold", requiresAuthoritySignoff: false, requiresMarApproval: true },
  { id: "xw-5", classificationNodeId: "cls-caws-e10", clauseId: "clause-eu-en13670", pointType: "Hold", requiresAuthoritySignoff: false, requiresMarApproval: true },
  { id: "xw-6", classificationNodeId: "cls-csi-0320", clauseId: "clause-sa-bnbc", pointType: "Hold", requiresAuthoritySignoff: false, requiresMarApproval: true },

  // Fire Doors / Fire Suppression (Authority Hold Examples)
  { id: "xw-7", classificationNodeId: "cls-csi-0811", clauseId: "clause-gcc-dcd-fire", pointType: "Hold", requiresAuthoritySignoff: true, requiresMarApproval: true },
  { id: "xw-8", classificationNodeId: "cls-csi-2113", clauseId: "clause-us-nfpa80", pointType: "Hold", requiresAuthoritySignoff: true, requiresMarApproval: true },
  { id: "xw-9", classificationNodeId: "cls-uni-pr30", clauseId: "clause-eu-en1634", pointType: "Hold", requiresAuthoritySignoff: true, requiresMarApproval: true },
  { id: "xw-10", classificationNodeId: "cls-cpwd-22", clauseId: "clause-in-nbc-fire", pointType: "Hold", requiresAuthoritySignoff: true, requiresMarApproval: true },

  // Steel / Waterproofing / Highways / Water Pipelines
  { id: "xw-11", classificationNodeId: "cls-cpwd-10", clauseId: "clause-in-is800", pointType: "Hold", requiresAuthoritySignoff: false, requiresMarApproval: true },
  { id: "xw-12", classificationNodeId: "cls-cpwd-16", clauseId: "clause-in-morth", pointType: "Hold", requiresAuthoritySignoff: false, requiresMarApproval: false },
  { id: "xw-13", classificationNodeId: "cls-cpwd-18", clauseId: "clause-in-is3370", pointType: "Hold", requiresAuthoritySignoff: false, requiresMarApproval: true },
  { id: "xw-14", classificationNodeId: "cls-csi-0713", clauseId: "clause-gcc-sbc-wp", pointType: "Witness", requiresAuthoritySignoff: false, requiresMarApproval: true },
];

export interface CrosswalkResolution {
  mappedClassifications: ClassificationNode[];
  matchedRules: ClassificationCrosswalkRule[];
  clauses: JurisdictionalCodeClause[];
  requiresAuthoritySignoff: boolean;
  requiresMarApproval: boolean;
  suggestedPointType?: "Hold" | "Witness";
}

export function resolveCrosswalkForWbs(params: {
  wbsNodeId?: string;
  regionProfile?: RegionProfile;
  wbsMaps: WbsClassificationMap[];
  classificationNodes: ClassificationNode[];
  crosswalkRules: ClassificationCrosswalkRule[];
  codeClauses: JurisdictionalCodeClause[];
}): CrosswalkResolution {
  const {
    wbsNodeId,
    regionProfile = "india",
    wbsMaps,
    classificationNodes,
    crosswalkRules,
    codeClauses,
  } = params;

  if (!wbsNodeId) {
    return {
      mappedClassifications: [],
      matchedRules: [],
      clauses: [],
      requiresAuthoritySignoff: false,
      requiresMarApproval: false,
    };
  }

  const clsIds = wbsMaps
    .filter((m) => m.wbsNodeId === wbsNodeId)
    .map((m) => m.classificationNodeId);

  const mappedClassifications = classificationNodes.filter((n) =>
    clsIds.includes(n.id)
  );

  const candidateRules = crosswalkRules.filter((r) =>
    clsIds.includes(r.classificationNodeId)
  );

  const matchedRules: ClassificationCrosswalkRule[] = [];
  const clauses: JurisdictionalCodeClause[] = [];

  for (const rule of candidateRules) {
    const clause = codeClauses.find((c) => c.id === rule.clauseId);
    if (!clause) continue;
    // Prefer clauses matching project region, or include rule if clause matches region
    if (clause.regionProfile === regionProfile) {
      matchedRules.push(rule);
      clauses.push(clause);
    }
  }

  // Fallback if rules matched classifications for another region (still show primary crosswalk)
  if (matchedRules.length === 0 && candidateRules.length > 0) {
    for (const rule of candidateRules) {
      const clause = codeClauses.find((c) => c.id === rule.clauseId);
      if (clause) {
        matchedRules.push(rule);
        clauses.push(clause);
      }
    }
  }

  return {
    mappedClassifications,
    matchedRules,
    clauses,
    requiresAuthoritySignoff: matchedRules.some((r) => r.requiresAuthoritySignoff),
    requiresMarApproval: matchedRules.some((r) => r.requiresMarApproval),
    suggestedPointType: matchedRules.some((r) => r.pointType === "Hold")
      ? "Hold"
      : matchedRules.some((r) => r.pointType === "Witness")
      ? "Witness"
      : undefined,
  };
}
