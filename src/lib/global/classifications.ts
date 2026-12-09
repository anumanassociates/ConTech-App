import { ClassificationNode, ClassificationStandardKey } from "../modules/types";

export const SEED_CLASSIFICATION_NODES: ClassificationNode[] = [
  // CSI MasterFormat (USA / GCC / South Asia)
  { id: "cls-csi-03", standard: "csi_masterformat", code: "03 00 00", title: "Concrete", level: 1 },
  { id: "cls-csi-0330", standard: "csi_masterformat", code: "03 30 00", title: "Cast-in-Place Concrete", parentCode: "03 00 00", level: 2 },
  { id: "cls-csi-0320", standard: "csi_masterformat", code: "03 20 00", title: "Concrete Reinforcing", parentCode: "03 00 00", level: 2 },
  { id: "cls-csi-05", standard: "csi_masterformat", code: "05 00 00", title: "Metals & Structural Steel", level: 1 },
  { id: "cls-csi-0512", standard: "csi_masterformat", code: "05 12 00", title: "Structural Steel Framing", parentCode: "05 00 00", level: 2 },
  { id: "cls-csi-07", standard: "csi_masterformat", code: "07 00 00", title: "Thermal & Moisture Protection", level: 1 },
  { id: "cls-csi-0713", standard: "csi_masterformat", code: "07 13 00", title: "Sheet Waterproofing", parentCode: "07 00 00", level: 2 },
  { id: "cls-csi-08", standard: "csi_masterformat", code: "08 00 00", title: "Openings & Fire-Rated Assemblies", level: 1 },
  { id: "cls-csi-0811", standard: "csi_masterformat", code: "08 11 13", title: "Hollow Metal Fire Doors & Frames", parentCode: "08 00 00", level: 2 },
  { id: "cls-csi-21", standard: "csi_masterformat", code: "21 00 00", title: "Fire Suppression", level: 1 },
  { id: "cls-csi-2113", standard: "csi_masterformat", code: "21 13 13", title: "Wet-Pipe Sprinkler Systems", parentCode: "21 00 00", level: 2 },
  { id: "cls-csi-23", standard: "csi_masterformat", code: "23 05 00", title: "HVAC Common Work Results", level: 2 },
  { id: "cls-csi-26", standard: "csi_masterformat", code: "26 05 00", title: "Common Work Results for Electrical", level: 2 },
  { id: "cls-csi-31", standard: "csi_masterformat", code: "31 23 00", title: "Excavation, Earthwork & Shoring", level: 2 },
  { id: "cls-csi-32", standard: "csi_masterformat", code: "32 12 16", title: "Asphalt Paving & Highway Course", level: 2 },
  { id: "cls-csi-33", standard: "csi_masterformat", code: "33 11 00", title: "Water Utility Distribution Piping", level: 2 },

  // Uniclass 2015 (Europe / UK / International BIM ISO 12006-2)
  { id: "cls-uni-ss20", standard: "uniclass", code: "Ss_20_10", title: "Groundwork & Excavation Systems", level: 1 },
  { id: "cls-uni-ss25", standard: "uniclass", code: "Ss_25_12", title: "In-Situ Structural Concrete Systems", level: 1 },
  { id: "cls-uni-pr20", standard: "uniclass", code: "Pr_20_85_16", title: "Structural Steelwork & Frame Elements", parentCode: "Ss_25_12", level: 2 },
  { id: "cls-uni-ss30", standard: "uniclass", code: "Ss_30_12", title: "Roof & Waterproofing Membrane Systems", level: 1 },
  { id: "cls-uni-pr30", standard: "uniclass", code: "Pr_30_59_24", title: "Fire-Rated Doorsets & Hardware", level: 2 },
  { id: "cls-uni-ss70", standard: "uniclass", code: "Ss_70_30", title: "Fire Suppression & Sprinkler Systems", level: 1 },
  { id: "cls-uni-ac60", standard: "uniclass", code: "Ac_60_35", title: "MEP Commissioning & Hydrostatic Testing", level: 2 },

  // CAWS / NRM (UK)
  { id: "cls-caws-d20", standard: "caws_nrm", code: "D20", title: "Excavating and Filling", level: 1 },
  { id: "cls-caws-e10", standard: "caws_nrm", code: "E10", title: "Mixing / Casting / Curing In-Situ Concrete", level: 1 },
  { id: "cls-caws-e30", standard: "caws_nrm", code: "E30", title: "Reinforcement for In-Situ Concrete", level: 1 },
  { id: "cls-caws-g10", standard: "caws_nrm", code: "G10", title: "Structural Steel Framing", level: 1 },
  { id: "cls-caws-l10", standard: "caws_nrm", code: "L10", title: "Windows / Rooflights / Screens / Fire Doors", level: 1 },
  { id: "cls-caws-s10", standard: "caws_nrm", code: "S10", title: "Piped Supply & Water Utility Systems", level: 1 },

  // CPWD / IS Codes (India)
  { id: "cls-cpwd-2", standard: "cpwd_is", code: "CPWD-2", title: "Earth Work, Piling & Foundation", level: 1 },
  { id: "cls-cpwd-5", standard: "cpwd_is", code: "CPWD-5", title: "Reinforced Cement Concrete (RCC M25-M50)", level: 1 },
  { id: "cls-cpwd-10", standard: "cpwd_is", code: "CPWD-10", title: "Structural Steel & PEB Fabrication", level: 1 },
  { id: "cls-cpwd-12", standard: "cpwd_is", code: "CPWD-12", title: "Roofing & Waterproofing Systems", level: 1 },
  { id: "cls-cpwd-16", standard: "cpwd_is", code: "CPWD-16", title: "Road Work (GSB, WMM, DBM & BC)", level: 1 },
  { id: "cls-cpwd-18", standard: "cpwd_is", code: "CPWD-18", title: "Water Supply, STP & Pressure Pipelines", level: 1 },
  { id: "cls-cpwd-22", standard: "cpwd_is", code: "CPWD-22", title: "Fire Protection, HVAC & MEP Services", level: 1 },
];

export function listClassificationNodes(
  standard?: ClassificationStandardKey,
  extraNodes: ClassificationNode[] = []
): ClassificationNode[] {
  const merged = [...SEED_CLASSIFICATION_NODES, ...extraNodes];
  if (!standard || standard === "custom") return merged;
  return merged.filter((n) => n.standard === standard || n.standard === "custom");
}

export function getClassificationLabel(
  nodeId: string | undefined,
  allNodes: ClassificationNode[]
): string {
  if (!nodeId) return "";
  const match = allNodes.find((n) => n.id === nodeId);
  return match ? `${match.code} · ${match.title}` : "";
}
