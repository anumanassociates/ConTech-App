export type ProjectType =
  | "industrial"
  | "water"
  | "metro"
  | "infrastructure"
  | "commercial";

export type ModuleNo = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export type ModuleKey =
  | "rfi"
  | "photos"
  | "documents"
  | "safety"
  | "contracts"
  | "quality"
  | "ipc"
  | "dpr"
  | "mpr"
  | "hindrances"
  | "manpower"
  | "schedule"
  | "mom"
  | "dashboards";

export type FieldScope = "common" | ProjectType;

export type FieldInputType =
  | "text"
  | "number"
  | "date"
  | "datetime"
  | "select"
  | "boolean"
  | "textarea";

export interface ModuleDefinition {
  moduleNo: ModuleNo;
  key: ModuleKey;
  name: string;
  routeSegment: string;
  group: "Quality & Field" | "Daily & Site Logs" | "Commercial & Schedule" | "Governance & Reporting";
  enteredBy: string;
  verifiedBy: string;
  description: string;
}

export interface ModuleFieldDefinition {
  id: string;
  sr: number;
  moduleNo: ModuleNo;
  moduleName: string;
  scope: FieldScope;
  key: string;
  label: string;
  exampleValue: string;
  enteredBy: string;
  verifiedBy: string;
  inputType: FieldInputType;
  options?: string[];
}

export interface MasterCatalogItem {
  projectType: ProjectType;
  itemNo: number;
  itemName: string;
  subItemNo: string;
  subItemName: string;
  source: string;
}

export interface ProjectItemRecord {
  id: string;
  projectId: string;
  itemNo: number;
  itemName: string;
  subItemNo: string;
  subItemName: string;
  source: string;
  remarks?: string;
}

export interface SitePhotoRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  photoCode: string;
  capturedAt: string;
  gpsLat?: number;
  gpsLng?: number;
  locationText: string;
  wbsNodeId?: string;
  wbsPath: string;
  stage: "Before" | "During" | "After";
  category: "Progress" | "Quality" | "Safety" | "Hindrance" | "Material" | "Testing";
  caption: string;
  takenBy: string;
  linkedRecordType?: string;
  linkedRecordRef?: string;
  isVideo: boolean;
  dataUrl?: string;
  storagePath?: string;
  extraData: Record<string, string | number | boolean>;
}

export interface ProjectDocumentRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  docNo: string;
  title: string;
  category: string;
  discipline: string;
  revisionNo: string;
  revisionDate?: string;
  status: "For approval" | "Approved for construction" | "As-built" | "Superseded";
  submittedBy: string;
  submittedAt?: string;
  transmittalNo?: string;
  reviewDueDate?: string;
  reviewCode?: "A" | "B" | "C" | "D";
  reviewedBy?: string;
  reviewedAt?: string;
  validityExpiryDate?: string;
  linkedWbsPath?: string;
  linkedRfiNumber?: string;
  accessPermission: "PMC only" | "Contractor" | "Client";
  fileName?: string;
  extraData: Record<string, string | number | boolean>;
}

export interface SafetyRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  checklistId: string;
  recordDate: string;
  inspectorName: string;
  inspectorRole: string;
  locationText: string;
  wbsPath?: string;
  checklistType: string;
  observation: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  correctiveAction: string;
  responsiblePerson: string;
  targetCloseDate?: string;
  status: "Open" | "In Progress" | "Closed";
  ptwNo?: string;
  tbtTopic?: string;
  tbtAttendees?: number;
  incidentSummary?: string;
  manHours?: number;
  ltiCount?: number;
  firstAidCount?: number;
  inductionSummary?: string;
  equipmentFitnessSummary?: string;
  emergencyDrillSummary?: string;
  extraData: Record<string, string | number | boolean>;
}

export interface ContractBoqItem {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  contractNo: string;
  contractTitle: string;
  agreementDate?: string;
  employerName: string;
  pmcName: string;
  contractorName: string;
  contractType: string;
  contractValue: number;
  startDate?: string;
  completionDate?: string;
  dlpMonths?: number;
  boqItemNo: string;
  description: string;
  unit: string;
  contractQty: number;
  rate: number;
  amount: number;
  revisedQty?: number;
  variationOrderNo?: string;
  extraItemSummary?: string;
  escalationClause?: string;
  advancePct?: number;
  retentionPct?: number;
  pbgSummary?: string;
  ldClause?: string;
  subcontractorSummary?: string;
  eotSummary?: string;
  extraData: Record<string, string | number | boolean>;
}

export interface QualityCheckRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  testId: string;
  checkDate: string;
  activityOrMaterial: string;
  locationText: string;
  wbsPath?: string;
  testType: string;
  applicableStandard: string;
  sampleId: string;
  labType: string;
  resultValue: string;
  acceptanceCriteria: string;
  resultStatus: "Pass" | "Fail" | "Retest";
  itpStage: "Hold point" | "Witness point" | "Review point";
  ncrNo?: string;
  ncrRootCause?: string;
  ncrCorrectiveAction?: string;
  ncrClosureDate?: string;
  materialApprovalStatus?: string;
  calibrationValidity?: string;
  verifiedBy?: string;
  extraData: Record<string, string | number | boolean>;
}

export interface IpcBillRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  ipcNo: string;
  billPeriodStart?: string;
  billPeriodEnd?: string;
  billType: "Running" | "Final" | "Advance" | "Escalation" | "Extra item";
  boqItemId?: string;
  boqItemRef: string;
  previousQty: number;
  currentQty: number;
  cumulativeQty: number;
  rate: number;
  amount: number;
  mbReference?: string;
  materialOnSiteAmount: number;
  deductionsAmount: number;
  deductionsNotes?: string;
  gstInvoiceNo?: string;
  gstin?: string;
  netPayableAmount: number;
  pmcCertifiedAt?: string;
  clientApprovedAt?: string;
  paymentReceivedAt?: string;
  utrNumber?: string;
  cumulativeBilledPct: number;
  status: "Draft" | "Submitted" | "Certified" | "Client Approved" | "Paid";
  extraData: Record<string, string | number | boolean>;
}

export interface DprEntryRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  reportDate: string;
  weather: string;
  workHoursLost: number;
  wbsNodeId?: string;
  wbsPath: string;
  locationText: string;
  qtyToday: number;
  qtyCumulative: number;
  unit: string;
  plannedQtyToday: number;
  manpowerSummary: string;
  equipmentSummary: string;
  materialSummary: string;
  testsRfisSummary: string;
  hindrancesSummary?: string;
  safetySummary?: string;
  visitorInstructions?: string;
  nextDayPlan?: string;
  photosCount: number;
  preparedBy: string;
  verifiedBy?: string;
  status: "Draft" | "Submitted" | "Verified";
  extraData: Record<string, string | number | boolean>;
}

export interface MprReportRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  reportingMonth: string; // e.g. "2026-11" or "November 2026"
  executiveSummary: string;
  plannedPhysicalPct: number;
  actualPhysicalPct: number;
  cumulativePhysicalPct: number;
  billedAmount: number;
  certifiedAmount: number;
  paidAmount: number;
  milestonesSummary?: string;
  scheduleVariancePct: number;
  delayReasons?: string;
  qualitySummary?: string;
  safetySummary?: string;
  manpowerEquipmentSummary?: string;
  rfiSummary?: string;
  hindranceSummary?: string;
  materialReconciliation?: string;
  costToComplete: number;
  threeMonthLookahead?: string;
  riskHighlights?: string;
  issuesNeedingClient?: string;
  photosCount: number;
  status: "Draft" | "Submitted" | "Verified";
  extraData: Record<string, string | number | boolean>;
}

export interface HindranceRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  hindranceNo: string;
  raisedDate: string;
  category: string;
  locationText: string;
  wbsPath?: string;
  startDate: string;
  resolutionDate?: string;
  daysLost: number;
  responsibleParty: "Client" | "PMC" | "Contractor" | "Third party";
  description: string;
  criticalPathImpact: boolean;
  eotOrCostClaim?: string;
  actionTaken?: string;
  nextFollowupDate?: string;
  status: "Open" | "Partly resolved" | "Resolved";
  linkedLetterRef?: string;
  extraData: Record<string, string | number | boolean>;
}

export interface ManpowerLogRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  logDate: string;
  contractorName: string;
  category: "Skilled" | "Semi-skilled" | "Unskilled" | "Staff";
  trade: string;
  plannedHeadcount: number;
  actualHeadcount: number;
  locationText: string;
  workingHours: number;
  overtimeHours: number;
  manDays: number;
  keyPersonnelPresent?: string;
  complianceExpirySummary?: string;
  skillCertSummary?: string;
  inductionStatus: "Done" | "Pending";
  productivitySummary?: string;
  verifiedBy?: string;
  extraData: Record<string, string | number | boolean>;
}

export interface ScheduleActivityRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  baselineVersion: string;
  wbsCode: string;
  activityId: string;
  activityName: string;
  durationDays: number;
  plannedStart: string;
  plannedFinish: string;
  actualStart?: string;
  actualFinish?: string;
  predecessorRef?: string;
  plannedPct: number;
  actualPct: number;
  weightagePct: number;
  isMilestone: boolean;
  isCriticalPath: boolean;
  totalFloatDays: number;
  resourceLoading?: string;
  revisedVersion?: string;
  workingCalendar?: string;
  extraData: Record<string, string | number | boolean>;
}

export interface MomActionItem {
  id: string;
  action: string;
  responsible: string;
  dueDate: string;
  status: "Open" | "Closed";
  carriedOver?: boolean;
}

export interface MomMeetingRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  momNo: string;
  meetingDate: string;
  meetingTime: string;
  venue: string;
  meetingType: string;
  attendees: string;
  agenda: string;
  discussionPoints: string;
  decisionsTaken: string;
  actionItems: MomActionItem[];
  carryOverOpenCount: number;
  nextMeetingDate?: string;
  distributionList?: string;
  linkedRefs?: string;
  verifiedBy?: string;
  extraData: Record<string, string | number | boolean>;
}

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  industrial: "Industrial Project",
  water: "Water Project",
  metro: "Metro Project",
  infrastructure: "Infrastructure Project",
  commercial: "Commercial Project",
};

export const PROJECT_TYPE_SUBTITLES: Record<ProjectType, string> = {
  industrial: "Plants, factories, PEB sheds & industrial utilities",
  water: "STP, WTP, pipelines, reservoirs & pump stations",
  metro: "Viaduct, elevated/underground stations, tunnelling & systems",
  infrastructure: "Roads, highways, bridges, flyovers & retaining walls",
  commercial: "Towers, malls, office complexes & MEP/facade fit-outs",
};

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  { moduleNo: 1, key: "rfi", name: "RFI's", routeSegment: "quality/rfi", group: "Quality & Field", enteredBy: "Contractor", verifiedBy: "PMC", description: "Requests for inspection, technical queries & drawing clarifications" },
  { moduleNo: 2, key: "photos", name: "Site Photographs", routeSegment: "photos", group: "Quality & Field", enteredBy: "Contractor", verifiedBy: "PMC", description: "Geotagged site progress, quality, safety & hindrance photographs" },
  { moduleNo: 3, key: "documents", name: "Document Management", routeSegment: "documents", group: "Quality & Field", enteredBy: "Contractor / PMC", verifiedBy: "PMC", description: "Drawings, specifications, ITPs, transmittals & review codes (A–D)" },
  { moduleNo: 4, key: "safety", name: "Safety Checks", routeSegment: "safety", group: "Quality & Field", enteredBy: "Contractor", verifiedBy: "PMC", description: "HSE checklists, PTW, toolbox talks, incidents, LTI & fitness certs" },
  { moduleNo: 5, key: "contracts", name: "Contracts (BOQ)", routeSegment: "contracts", group: "Commercial & Schedule", enteredBy: "PMC / Contractor", verifiedBy: "PMC", description: "Contract master, BOQ items, variations, escalation & EOT records" },
  { moduleNo: 6, key: "quality", name: "Quality Check", routeSegment: "quality/checks", group: "Quality & Field", enteredBy: "Contractor", verifiedBy: "PMC", description: "Lab/field tests, standards, acceptance criteria & NCR closure" },
  { moduleNo: 7, key: "ipc", name: "IPC (Bills and Invoices)", routeSegment: "ipc", group: "Commercial & Schedule", enteredBy: "Contractor", verifiedBy: "PMC", description: "Running & final RA bills, MB refs, deductions, GST & payment tracking" },
  { moduleNo: 8, key: "dpr", name: "DPR (Daily Progress Report)", routeSegment: "dpr", group: "Daily & Site Logs", enteredBy: "Contractor", verifiedBy: "PMC", description: "Daily quantities, manpower, equipment, material & site conditions" },
  { moduleNo: 9, key: "mpr", name: "MPR (Monthly Progress Report)", routeSegment: "mpr", group: "Governance & Reporting", enteredBy: "PMC / Contractor", verifiedBy: "PMC", description: "Monthly physical/financial roll-up, risks, 3-month look-ahead & photos" },
  { moduleNo: 10, key: "hindrances", name: "Hindrances", routeSegment: "hindrances", group: "Daily & Site Logs", enteredBy: "Contractor", verifiedBy: "PMC", description: "ROW, utility, drawing & statutory delays with days lost & EOT links" },
  { moduleNo: 11, key: "manpower", name: "Manpower Report", routeSegment: "manpower", group: "Daily & Site Logs", enteredBy: "Contractor", verifiedBy: "PMC", description: "Daily trade headcount, overtime, auto man-days & statutory compliance" },
  { moduleNo: 12, key: "schedule", name: "Schedule of projects", routeSegment: "schedule", group: "Commercial & Schedule", enteredBy: "Contractor", verifiedBy: "PMC", description: "Baseline/revised activities, predecessors, critical path & 3-week look-ahead" },
  { moduleNo: 13, key: "mom", name: "MOM", routeSegment: "mom", group: "Governance & Reporting", enteredBy: "PMC", verifiedBy: "PMC / Contractor", description: "Minutes of meeting, decisions & open action item carry-over" },
  { moduleNo: 14, key: "dashboards", name: "Dashboards", routeSegment: "dashboard", group: "Governance & Reporting", enteredBy: "System (auto)", verifiedBy: "PMC", description: "Live SPI/CPI, S-curve, quality, safety, billing & project-type analytics" },
];
