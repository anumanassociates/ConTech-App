export type ProjectType =
  | "industrial"
  | "water"
  | "metro"
  | "infrastructure"
  | "commercial";

export type ModuleNo =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18;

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
  | "dashboards"
  | "submittals"
  | "permits"
  | "logistics"
  | "closeout";

export type CdeState = "WIP" | "Shared" | "Published" | "Archived";

export type SuitabilityCode =
  | "S0"
  | "S1"
  | "S2"
  | "S3"
  | "S4"
  | "A1"
  | "A2"
  | "A3"
  | "A4";

export interface DrawingPinCoords {
  documentId: string;
  docNo?: string;
  pageNo: number;
  xPct: number;
  yPct: number;
}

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
  fileStoragePath?: string;
  fileMimeType?: string;
  fileUrl?: string;
  cdeState?: CdeState;
  suitabilityCode?: SuitabilityCode;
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
  safetyCategory?:
    | "inspection"
    | "jha_swms"
    | "ptw_loto"
    | "incident_nearmiss"
    | "swppp_esg";
  lotoTagNo?: string;
  swpppMetric?: string;
  pinCoords?: DrawingPinCoords;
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
  coiExpiryDate?: string;
  bondExpiryDate?: string;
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
  lienWaiverStatus?: "Not Required" | "Conditional Received" | "Unconditional Received";
  retentionReleaseStage?: "Held" | "TOC 50% Released" | "Final DNP Released";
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
  fidicNoticeDueAt?: string;
  fidicNoticeSubmitted?: boolean;
  fidicNoticeRef?: string;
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
  lpsStatus?: "Master" | "Lookahead" | "Constraint Blocked" | "Committed" | "Completed";
  ppcCompleted?: boolean;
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
  { moduleNo: 15, key: "submittals", name: "Submittals & MAR", routeSegment: "submittals", group: "Quality & Field", enteredBy: "Contractor", verifiedBy: "PMC / Authority", description: "Material approval requests (MAR), shop drawings, mix designs & compliance certs" },
  { moduleNo: 16, key: "permits", name: "Permits & NOC", routeSegment: "permits", group: "Governance & Reporting", enteredBy: "PMC / Contractor", verifiedBy: "Authority / PMC", description: "Critical-path statutory clearances, Civil Defense / utility NOCs & expiry alerts" },
  { moduleNo: 17, key: "logistics", name: "Logistics & Gate Pass", routeSegment: "logistics", group: "Daily & Site Logs", enteredBy: "Storekeeper / Contractor", verifiedBy: "PM / Security", description: "Material indents, Inward/Outward Gate Passes, GRN stock ledger & equipment calibration" },
  { moduleNo: 18, key: "closeout", name: "Commissioning & Handover", routeSegment: "closeout", group: "Governance & Reporting", enteredBy: "QC / Cx Lead", verifiedBy: "PMC / Client", description: "MEP asset Cx (Pre-Func/FPT), 2D pin snag/punch list, TOC (G704), 365d DNP & O&M pack" },
];

export type ClassificationStandardKey =
  | "csi_masterformat"
  | "uniclass"
  | "caws_nrm"
  | "cpwd_is"
  | "custom";

export interface ClassificationNode {
  id: string;
  standard: ClassificationStandardKey;
  code: string;
  title: string;
  parentCode?: string;
  level: number;
}

export interface WbsClassificationMap {
  wbsNodeId: string;
  classificationNodeId: string;
  isPrimary: boolean;
}

export interface JurisdictionalCodeClause {
  id: string;
  regionProfile: "usa" | "europe" | "gcc" | "india" | "south_asia";
  jurisdictionCode: string;
  codeFamily: string;
  clauseNumber: string;
  clauseTitle: string;
  testingStandard?: string;
  acceptanceSummary?: string;
}

export interface ClassificationCrosswalkRule {
  id: string;
  classificationNodeId: string;
  clauseId: string;
  pointType: "Hold" | "Witness" | "Review";
  requiresAuthoritySignoff: boolean;
  requiresMarApproval: boolean;
  checklistTemplateId?: string;
}

export type SubmittalCategory =
  | "MAR"
  | "Shop Drawing"
  | "Method Statement"
  | "Mix Design"
  | "Pre-Qualification"
  | "As-Built";

export type SubmittalStatus =
  | "Draft"
  | "Submitted"
  | "Under Review"
  | "Approved (A)"
  | "Approved with Comments (B)"
  | "Revise & Resubmit (C)"
  | "Rejected (D)";

export interface SubmittalMarRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  wbsNodeId?: string;
  wbsPath?: string;
  classificationNodeId?: string;
  submittalNumber: string;
  revision: number;
  category: SubmittalCategory;
  discipline: string;
  title: string;
  manufacturerName?: string;
  countryOfOrigin?: string;
  certificateType?: "Civil Defense" | "BIS/ISI" | "CE/DoP" | "UL/FM" | "Lab Test" | string;
  certificateNumber?: string;
  certificateExpiry?: string;
  status: SubmittalStatus;
  reviewDueDate?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
  attachments: Array<{ id: string; name: string; storagePath?: string; uploadedAt: string }>;
  createdBy: string;
  createdAt: string;
  cdeState?: CdeState;
  suitabilityCode?: SuitabilityCode;
  extraData: Record<string, string | number | boolean>;
}

export type PermitStatus =
  | "Not Started"
  | "Applied"
  | "Query Raised"
  | "Approved"
  | "Expired";

export interface PermitNocRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  wbsNodeId?: string;
  wbsPath?: string;
  permitCode: string;
  authorityName: string;
  permitTitle: string;
  applicationRef?: string;
  submittedDate?: string;
  targetApprovalDate?: string;
  approvedDate?: string;
  expiryDate?: string;
  isCriticalPath: boolean;
  status: PermitStatus;
  remarks?: string;
  attachments: Array<{ id: string; name: string; storagePath?: string; uploadedAt: string }>;
  createdAt: string;
  extraData: Record<string, string | number | boolean>;
}

export interface OrgByolDocument {
  id: string;
  organizationId: string;
  publisher: string;
  standardCode: string;
  editionYear: string;
  licenseReference: string;
  licensedSeats: number;
  storagePath: string;
  fileName?: string;
  dataUrl?: string;
  uploadedBy?: string;
  createdAt: string;
}

export interface ByolClauseAnchor {
  id: string;
  byolDocumentId: string;
  clauseId: string;
  pageNumber: number;
  sectionLabel?: string;
}

export type SuiteHookTargetModule =
  | "quality_check"
  | "dpr"
  | "hindrance"
  | "submittals"
  | "permits"
  | "change_event"
  | "schedule"
  | "logistics"
  | "closeout";

export interface RfiModuleLink {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  rfiId: string;
  rfiRevisionNo: number;
  rfiNumber: string;
  wbsNodeId?: string;
  discipline: string;
  targetModule: SuiteHookTargetModule;
  targetRecordId: string;
  targetRecordRef: string;
  linkReason: string;
  createdBy: string;
  createdAt: string;
}

export type StageGateStatus = "Not Started" | "In Review" | "Approved" | "Conditional";

export interface ProjectStageGateRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  stageNo: number;
  stageName: string;
  gateStatus: StageGateStatus;
  leadReviewer?: string;
  signedOffBy?: string;
  signedOffAt?: string;
  deliverablesSummary: string;
  riskNotes?: string;
  extraData: Record<string, string | number | boolean>;
}

export type ProjectMailType =
  | "Contractual Notice"
  | "Transmittal"
  | "Instruction"
  | "Query"
  | "General Letter";

export interface ProjectMailRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  mailNo: string;
  mailType: ProjectMailType;
  subject: string;
  senderOrg: string;
  recipientOrg: string;
  sentDate: string;
  responseDueDate?: string;
  respondedAt?: string;
  status: "Open" | "Responded" | "Closed";
  linkedWbsPath?: string;
  bodySummary: string;
  responseSummary?: string;
  cdeState?: CdeState;
  extraData: Record<string, string | number | boolean>;
}

export type ChangeEventType = "PCO" | "ASI" | "CCD" | "FIDIC Variation";
export type ChangeEventStatus =
  | "Potential"
  | "Quoted"
  | "PMC Recommended"
  | "Client Approved"
  | "Executed"
  | "Rejected";

export interface ChangeEventRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  changeNo: string;
  eventType: ChangeEventType;
  title: string;
  wbsPath?: string;
  linkedRfiId?: string;
  linkedHindranceId?: string;
  boqItemId?: string;
  boqItemRef?: string;
  qtyDelta: number;
  unit: string;
  rate: number;
  costDelta: number;
  timeImpactDays: number;
  status: ChangeEventStatus;
  raisedBy: string;
  raisedDate: string;
  executedDate?: string;
  justification: string;
  cdeState?: CdeState;
  extraData: Record<string, string | number | boolean>;
}

export type GatePassStatus =
  | "Requested"
  | "Storekeeper Verified"
  | "PM Approved"
  | "Security Cleared"
  | "Rejected";

export interface GatePassRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  passNo: string;
  direction: "Inward" | "Outward" | "Returnable";
  passDate: string;
  vehicleNo: string;
  driverName: string;
  vendorOrParty: string;
  materialSummary: string;
  qtyDescription: string;
  wbsPath?: string;
  poOrChallanNo?: string;
  status: GatePassStatus;
  requestedBy: string;
  approvedBy?: string;
  securityGuardName?: string;
  clearedAt?: string;
  photoDataUrl?: string;
  extraData: Record<string, string | number | boolean>;
}

export type InventoryTxnType =
  | "Opening"
  | "Indent"
  | "GRN"
  | "Store Issue"
  | "Return"
  | "Plant Calibration";

export interface SiteInventoryRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  txnNo: string;
  txnType: InventoryTxnType;
  txnDate: string;
  itemCode: string;
  itemName: string;
  unit: string;
  quantity: number;
  wbsPath?: string;
  partyName?: string;
  equipmentId?: string;
  calibrationDueDate?: string;
  runningHours?: number;
  recordedBy: string;
  remarks?: string;
  extraData: Record<string, string | number | boolean>;
}

export type AssetCxStage =
  | "Installed"
  | "Pre-Functional"
  | "FPT Ready"
  | "FPT Witnessed"
  | "Commissioned";

export interface ProjectAssetRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  assetTag: string;
  assetName: string;
  discipline: string;
  wbsPath?: string;
  locationText: string;
  manufacturer?: string;
  serialNo?: string;
  cxStage: AssetCxStage;
  witnessBy?: string;
  commissionedDate?: string;
  omManualRef?: string;
  extraData: Record<string, string | number | boolean>;
}

export type PunchListStatus = "Open" | "Rectified" | "QC Verified" | "Closed";

export interface PunchListItemRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  snagNo: string;
  title: string;
  discipline: string;
  severity: "Minor" | "Major" | "Critical";
  wbsPath?: string;
  locationText: string;
  assignedTrade: string;
  dueDate?: string;
  status: PunchListStatus;
  raisedBy: string;
  rectifiedBy?: string;
  verifiedBy?: string;
  pinCoords?: DrawingPinCoords;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
  remarks?: string;
  extraData: Record<string, string | number | boolean>;
}

export type HandoverRecordStatus = "Preparing" | "Issued" | "In DNP" | "Final Signed Off";

export interface ProjectHandoverRecord {
  id: string;
  projectId: string;
  contractorOrgId?: string;
  certificateNo: string;
  certificateType:
    | "Sectional Completion"
    | "TOC / Substantial Completion"
    | "Performance Certificate"
    | "O&M Handover Pack";
  scopeArea: string;
  issuedDate?: string;
  dnpStartDate?: string;
  dnpEndDate?: string;
  omManualsComplete: boolean;
  asBuiltsComplete: boolean;
  sparesHandedOver: boolean;
  trainingCompleted: boolean;
  finalAccountSettled: boolean;
  status: HandoverRecordStatus;
  signedBy?: string;
  remarks?: string;
  extraData: Record<string, string | number | boolean>;
}
