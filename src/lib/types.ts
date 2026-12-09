import {
  CdeState,
  ClassificationStandardKey,
  DrawingPinCoords,
  ModuleKey,
  ProjectType,
  SuitabilityCode,
} from "./modules/types";

export type OrgType = "contractor" | "qc_team" | "client";

export type UserRole =
  | "contractor_engineer"
  | "qc_lead"
  | "qc_inspector"
  | "pm_qc"
  | "pm_contractor"
  | "client"
  | "admin";

export type RfiCategory = "Request for Inspection" | "Request for Information";

export type RfiType =
  | "Inspection"
  | "Material approval"
  | "Technical query"
  | "Drawing clarification"
  | "Change";

export type RfiStatus =
  | "Draft"
  | "Submitted"
  | "Assigned"
  | "In Review"
  | "Approved"
  | "Approved with comments"
  | "Returned"
  | "Rejected"
  | "Withdrawn"
  | "Revoked";

export type DecisionOutcome =
  | "Approved"
  | "Approved with comments"
  | "Returned"
  | "Rejected";

export type PointType = "Hold" | "Witness";

export type ChecklistResult = "Pass" | "Fail" | "N/A";

export interface Organization {
  id: string;
  name: string;
  type: OrgType;
}

export type Department =
  | "Architect"
  | "Structural"
  | "MEP"
  | "QC"
  | "Safety"
  | "Contractor"
  | "Management"
  | "CXO"
  | "PM"
  | "Other";

export interface CompanyPerson {
  id: string;
  orgId: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  designation: string; // e.g., PM, Engineer, Quality Head
  department: Department;
  role: UserRole;
  discipline?: string;
  status: "Active" | "In-Active";
  dismissedAlertIds?: string[];
}

export interface InviteCode {
  id: string;
  code: string;
  projectId: string;
  orgId: string;
  role: UserRole;
  discipline?: string;
  createdAt: string;
  expiresAt: string;
  usedByEmail?: string;
}

export interface SlaConfig {
  assignmentHours: number; // default 4
  reviewHours: number; // default 24
  nearBreachHours: number; // default 2
  noticePeriodHours: number; // default 24
}

export type WbsMode = "synchronous" | "asynchronous" | "hybrid";

export type WbsExecutionMode = "parallel" | "sequential";

export type RegionProfile = "usa" | "europe" | "gcc" | "india" | "south_asia";

export type ClassificationStandard =
  | "csi_masterformat"
  | "uniclass"
  | "caws_nrm"
  | "cpwd_is"
  | "custom";

export type CommercialMode = "boq_sor" | "spec_aia";

export type CurrencyCode =
  | "INR"
  | "AED"
  | "SAR"
  | "QAR"
  | "USD"
  | "EUR"
  | "GBP"
  | "BDT";

export type TaxType = "GST" | "VAT" | "US_SALES_TAX" | "NONE";

export type TaxSplitMode =
  | "cgst_sgst"
  | "igst"
  | "standard"
  | "reverse_charge"
  | "material_labor";

export interface TaxConfig {
  taxType: TaxType;
  ratePct: number;
  splitMode: TaxSplitMode;
  tdsPct?: number;
  laborTaxExemptPct?: number;
}

export type ScheduleTemplateType =
  | "Blank WBS"
  | "Standard Residential"
  | "Asymmetric Infrastructure";

export interface Project {
  id: string;
  code: string;
  name: string;
  clientName: string;
  location: string;
  currency: CurrencyCode;
  projectType: ProjectType;
  regionProfile?: RegionProfile;
  classificationStandard?: ClassificationStandard;
  commercialMode?: CommercialMode;
  taxConfig?: TaxConfig;
  authorityHoldGating?: boolean;
  marStrictGate?: boolean;
  scheduleType: ScheduleTemplateType;
  wbsMode: WbsMode;
  startDate: string;
  endDate: string;
  pmName: string;
  modules: ("Design" | "Execution" | "Daily Log" | "Quality" | "Safety")[];
  enabledModules: ModuleKey[];
  slaConfig: SlaConfig;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  personId: string;
  role: UserRole;
  discipline?: string;
  active: boolean;
}

export interface WbsNode {
  id: string;
  projectId: string;
  parentId: string | null;
  levelType: string; // e.g. Workstream, Phase, Tower, Floor, Zone, Package, Element
  name: string;
  code: string; // e.g. "1", "1.1", "1.1.2"
  depth: number; // 1..6
  executionMode: WbsExecutionMode; // "parallel" (synchronous) | "sequential"
  streamGroup?: string;
  allowRfi?: boolean; // Optional: allow RFIs even when node has child branches
  sortOrder: number;
  sourceExternalId?: string;
  rolledUpActivityCount?: number;
  plannedQty?: number;
  qtyUnit?: string;
}

export interface ChecklistTemplateItem {
  id: string;
  text: string;
  mandatoryPhoto: boolean;
  dataType?: "check" | "number" | "text" | "select" | "boolean";
  unit?: string;
  standardRef?: string;
  acceptanceCriteria?: string;
  required?: boolean;
  options?: string[];
}

export interface ChecklistTemplate {
  id: string;
  discipline: string; // Structure, Masonry, Finishing, Electrical, Plumbing, External, MEP, Civil
  activityName: string;
  pointType: PointType;
  mandatoryAttachments: string[];
  items: ChecklistTemplateItem[];
}

export interface ChecklistAnswer {
  itemId: string;
  text: string;
  result: ChecklistResult | "";
  remarks: string;
  photoAttached: boolean;
  photoName?: string;
  measuredValue?: string;
}

export interface RfiAttachment {
  id: string;
  name: string;
  type: string;
  fileType?: "image" | "video" | "pdf";
  stage?: "Before" | "During" | "After";
  category?: "Quality" | "Testing" | "Material" | "Progress" | "Safety";
  gpsLatLng?: string;
  caption?: string;
  dataUrl?: string;
  storagePath?: string;
  sizeBytes?: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface RfiAuditEvent {
  id: string;
  rfiId: string;
  revisionNo: number;
  eventType:
    | "Draft created"
    | "Submitted"
    | "Assigned"
    | "Reassigned"
    | "Review started"
    | "Decision"
    | "Authority Cleared"
    | "Withdrawn"
    | "Revoked";
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  actorCompany: string;
  onBehalfOfName?: string;
  serverTime: string;
  deviceTime?: string;
  reason?: string;
  details?: string;
}

export interface RfiRevision {
  revisionNo: number;
  status: RfiStatus;
  rfiCategory?: RfiCategory;
  rfiType?: RfiType;
  costOrTimeImpact?: boolean;
  affectsQuantity?: boolean;
  boqItemId?: string;
  qtyDelta?: number;
  qtyUnit?: string;
  costImpactEstimate?: number;
  linkedHindranceId?: string;
  linkedReference?: string;
  linkedItemId?: string;
  linkedMarId?: string;
  authorityHoldStatus?:
    | "Not Required"
    | "Pending Authority Witness"
    | "Authority Cleared";
  authoritySignedByName?: string;
  authoritySignedAt?: string;
  authorityClearanceRef?: string;
  cdeState?: CdeState;
  suitabilityCode?: SuitabilityCode;
  pinCoords?: DrawingPinCoords;
  extraData?: Record<string, string | number | boolean>;
  wbsNodeId?: string;
  wbsPath?: string;
  tower: string;
  floor: string;
  subLocation: string;
  element: string;
  discipline: string;
  templateId: string;
  activityName: string;
  pointType: PointType;
  workDescription: string;
  drawingNumber: string;
  requestedInspectionAt: string;
  siteContactName: string;
  siteContactPhone: string;
  meetingPoint?: string;
  selfCheckedBy: string;
  declarationAccepted: boolean;
  prerequisiteRfiNumber?: string;
  checklistAnswers: ChecklistAnswer[];
  attachments: RfiAttachment[];
  qcAttachments?: RfiAttachment[];
  resubmissionResponse?: string;
  summaryOfChanges?: string;
  submittedAt?: string;
  assignedAt?: string;
  reviewStartedAt?: string;
  decidedAt?: string;
  decidedBy?: string;
  decision?: DecisionOutcome;
  officialRemarks?: string;
  withdrawalReason?: string;
  revokeReason?: string;
  isLocked: boolean;
}

export interface RfiRecord {
  id: string;
  projectId: string;
  rfiNumber: string; // e.g. RFI-0412
  contractorOrgId: string;
  contractorOrgName: string;
  createdByPersonId: string;
  createdByName: string;
  assignedToPersonId?: string;
  assignedToName?: string;
  currentRevision: number;
  status: RfiStatus;
  revisions: RfiRevision[];
  auditLog: RfiAuditEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface Delegation {
  id: string;
  projectId: string;
  fromPersonId: string;
  toPersonId: string;
  startDate: string;
  endDate: string;
}
