export type OrgType = "contractor" | "qc_team";

export type UserRole =
  | "contractor_engineer"
  | "qc_lead"
  | "qc_inspector"
  | "pm_qc"
  | "pm_contractor"
  | "admin";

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

export interface Project {
  id: string;
  code: string;
  name: string;
  clientName: string;
  location: string;
  currency: "INR" | "USD";
  scheduleType: "Blank WBS" | "Standard Residential";
  startDate: string;
  endDate: string;
  pmName: string;
  modules: ("Design" | "Execution" | "Daily Log" | "Quality" | "Safety")[];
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
  levelType: "Tower" | "Floor" | "Zone";
  name: string;
}

export interface ChecklistTemplateItem {
  id: string;
  text: string;
  mandatoryPhoto: boolean;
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
}

export interface RfiAttachment {
  id: string;
  name: string;
  type: string;
  dataUrl?: string;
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
