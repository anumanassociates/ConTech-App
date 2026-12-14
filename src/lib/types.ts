export type OrgType = "contractor" | "qc_team";

export type UserRole =
  | "contractor_engineer"
  | "employee"
  | "qc_lead"
  | "qc_inspector"
  | "pm_qc"
  | "pm_contractor"
  | "admin";

export type GroupPermissionAction = "create" | "view" | "edit" | "delete" | "admin";

export type ProjectModuleKey = "projectSetup" | "rfi" | "cube" | "qcQueue";

export interface ProjectGroupPermissions {
  create: boolean;
  view: boolean;
  edit: boolean;
  delete: boolean;
  admin: boolean;
}

export interface ProjectGroupModules {
  projectSetup: boolean;
  rfi: boolean;
  cube: boolean;
  qcQueue: boolean;
}

export type PermissionNodeKey =
  | "projectSetup.wbs"
  | "projectSetup.people"
  | "projectSetup.qualitySla"
  | "quality.rfi"
  | "quality.cube"
  | "quality.qcQueue"
  | "dashboard.analytics";

export type ProjectGroupMatrix = Partial<
  Record<PermissionNodeKey, ProjectGroupPermissions>
>;

export interface ProjectGroup {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  permissions: ProjectGroupPermissions;
  modules: ProjectGroupModules;
  matrix?: ProjectGroupMatrix;
  createdAt?: string;
}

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

export interface Tenant {
  id: string;
  name: string;
  logoUrl?: string;
  logoPath?: string;
  address?: string;
  contact?: string;
  createdAt?: string;
}

export interface Organization {
  id: string;
  tenantId?: string;
  name: string;
  type: OrgType;
  logoUrl?: string;
  logoPath?: string;
  address?: string;
  contact?: string;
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
  tenantId?: string;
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
  tenantId?: string;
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

export type ScheduleTemplateType =
  | "Blank WBS"
  | "Standard Residential"
  | "Asymmetric Infrastructure";

export interface Project {
  id: string;
  tenantId?: string;
  code: string;
  name: string;
  clientName: string;
  location: string;
  currency: "INR" | "USD";
  scheduleType: ScheduleTemplateType;
  wbsMode: WbsMode;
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
  groupId?: string;
  groupIds?: string[];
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
  storagePath?: string;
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
    | "Revoked"
    | "Comment";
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

export interface RfiComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  text: string;
  createdAt: string;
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
  comments?: RfiComment[];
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

// ============================================================================
// CUBE TESTING MODULE TYPES (PRD: Cube Testing v0.1)
// ============================================================================

export type CubeSampleStatus =
  | "Curing"
  | "Due"
  | "Overdue"
  | "Provisional"
  | "Passed"
  | "Failed / Invalid"
  | "Core test"
  | "Final review";

export type CubeAgeDays = 7 | 14 | 28;

export type CubeFinalDecision = "Keep" | "Strengthen" | "Demolish";

export interface CubeSettings {
  id: string;
  projectId: string;
  cubeSizeMm: 100 | 150;
  target7dPct: number; // default 65% of fck
  target14dPct: number; // default 85% of fck
  groupingMode: string;
  ruleVersion: string;
  labs: string[];
  sigmaOverrides: Record<string, number>;
}

export interface CubeSpecimen {
  cubeNo: 1 | 2 | 3;
  loadKn?: number;
  sizeMm: number;
  weightKg?: number;
  strengthMpa: number;
}

export interface CubeResult {
  id: string;
  sampleId: string;
  ageDays: CubeAgeDays;
  testDate: string;
  averageMpa: number;
  isValid: boolean;
  isLate: boolean;
  labType: string;
  attachments: RfiAttachment[];
  enteredByPersonId?: string;
  enteredByName: string;
  isLocked: boolean;
  specimens: CubeSpecimen[];
}

export interface CubeEvaluation {
  id: string;
  sampleId: string;
  evalScope: "7d" | "14d" | "28d_individual" | "28d_group" | "28d_small_pour" | "core";
  groupSampleIds: string[];
  ruleVersion: string;
  requiredLimitMpa: number;
  actualMeanMpa: number;
  outcome: string;
  notes?: string;
  evaluatedAt: string;
}

export interface CubeInvestigation {
  id: string;
  sampleId: string;
  investigationType: "Core test" | "Non-destructive / Other";
  orderedByPersonId?: string;
  orderedByName: string;
  orderReason: string;
  orderedAt: string;
  coreValues: number[];
  coreMeanMpa?: number;
  corePassed?: boolean;
  coreReport?: RfiAttachment;
  finalDecision?: CubeFinalDecision;
  finalReason?: string;
  consultantAdvice?: RfiAttachment;
  decidedByName?: string;
  decidedAt?: string;
  isLocked: boolean;
}

export interface CubeAuditEvent {
  id: string;
  sampleId: string;
  eventType: string;
  actorId?: string;
  actorName: string;
  actorRole: UserRole;
  serverTime: string;
  reason?: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  details?: string;
}

export interface CubeSample {
  id: string;
  cubeId: string; // e.g. CUBE-0001
  projectId: string;
  contractorOrgId: string;
  contractorOrgName: string;
  rfiId?: string;
  rfiNumber?: string;
  noRfiFlag: boolean;
  wbsNodeId?: string;
  wbsPath: string;
  element: string;
  subLocation: string;
  grade: string; // M15, M20, M25, M30, M35, M40, M45, M50, M60
  fck: number;
  pourVolumeM3: number;
  mixSource: "RMC Supplier" | "Site Mix";
  supplierName: string;
  challanNo: string;
  cementType: string;
  castingAt: string;
  slumpMm?: number;
  labType: string;
  cubeLabels?: string[]; // Optional labels for Cube 1, 2, 3 (e.g. ["PL78", "PL 79", "PL 80"])
  castingPhoto?: RfiAttachment;
  status: CubeSampleStatus;
  tags: string[]; // e.g. ["Strength not yet achieved"]
  due7d: string;
  due14d: string;
  due28d: string;
  createdByPersonId?: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  results: CubeResult[];
  evaluations: CubeEvaluation[];
  investigations: CubeInvestigation[];
  auditLog: CubeAuditEvent[];
}
