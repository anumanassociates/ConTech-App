import {
  ChecklistTemplate,
  CompanyPerson,
  DecisionOutcome,
  Delegation,
  InviteCode,
  Organization,
  Project,
  ProjectMember,
  RfiAttachment,
  RfiRecord,
  RfiRevision,
  UserRole,
  WbsExecutionMode,
  WbsMode,
  WbsNode,
} from "../types";
import {
  ContractBoqItem,
  DprEntryRecord,
  HindranceRecord,
  IpcBillRecord,
  ManpowerLogRecord,
  ModuleKey,
  MomMeetingRecord,
  MprReportRecord,
  ProjectDocumentRecord,
  ProjectItemRecord,
  ProjectType,
  QualityCheckRecord,
  SafetyRecord,
  ScheduleActivityRecord,
  SitePhotoRecord,
} from "../modules/types";
import { SuiteModuleData } from "../supabase/modulesRepository";

export interface AuthSlice {
  orgs: Organization[];
  people: CompanyPerson[];
  inviteCodes: InviteCode[];
  currentUserId: string | null;
}

export interface ProjectSlice {
  projects: Project[];
  projectMembers: ProjectMember[];
  wbsNodes: WbsNode[];
  templates: ChecklistTemplate[];
  delegations: Delegation[];
}

export interface RfiSlice {
  rfis: RfiRecord[];
}

export interface AppState extends AuthSlice, ProjectSlice, RfiSlice, SuiteModuleData {}

export interface AuthContextValue extends AuthSlice {
  isCloudConnected: boolean;
  hydrated: boolean;
  currentUser: CompanyPerson | null;
  currentOrg: Organization | null;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signInAsPerson: (personId: string) => void;
  signUpWithInvite: (params: {
    inviteCode: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  addPerson: (
    p: Omit<CompanyPerson, "id">,
    initialPassword?: string
  ) => Promise<{ ok: boolean; message?: string }>;
  togglePersonStatus: (personId: string) => void;
  createInviteCode: (params: {
    projectId: string;
    orgId: string;
    role: UserRole;
    discipline?: string;
  }) => InviteCode;
  dismissAlert: (alertId: string) => void;
  resetDemoData: () => void;
}

export interface ProjectContextValue extends ProjectSlice {
  loadedProjectIds: string[];
  loadingProjectId: string | null;
  ensureProjectLoaded: (projectId: string, force?: boolean) => Promise<void>;
  createProject: (
    p: Omit<
      Project,
      "id" | "modules" | "slaConfig" | "pmName" | "wbsMode" | "projectType" | "enabledModules"
    > & {
      wbsMode?: WbsMode;
      projectType?: ProjectType;
      enabledModules?: ModuleKey[];
      seedWbsFromCatalog?: boolean;
    }
  ) => Project;
  deleteProject: (projectId: string) => void;
  toggleProjectMember: (projectId: string, personId: string) => void;
  addWbsNode: (node: {
    projectId: string;
    parentId: string | null;
    levelType: string;
    name: string;
    executionMode?: WbsExecutionMode;
    streamGroup?: string;
    allowRfi?: boolean;
    plannedQty?: number;
    qtyUnit?: string;
  }) => WbsNode | null;
  updateWbsNode: (
    nodeId: string,
    patch: Partial<
      Pick<
        WbsNode,
        "name" | "levelType" | "executionMode" | "streamGroup" | "allowRfi" | "plannedQty" | "qtyUnit"
      >
    >
  ) => void;
  deleteWbsNode: (nodeId: string) => void;
  cloneWbsSubtreeToSiblings: (sourceNodeId: string, targetParentIds: string[]) => number;
  importScheduleWbsBatch: (params: {
    projectId: string;
    nodes: WbsNode[];
    activities: Omit<ScheduleActivityRecord, "id">[];
    replaceExistingWbs?: boolean;
  }) => { addedNodes: number; addedActivities: number };
  updateProjectWbsMode: (projectId: string, wbsMode: WbsMode) => void;
  updateProjectEnabledModules: (projectId: string, enabledModules: ModuleKey[]) => void;
  updateProjectSla: (projectId: string, slaConfig: Project["slaConfig"]) => void;
  addTemplate: (t: Omit<ChecklistTemplate, "id">) => void;
  addDelegation: (d: Omit<Delegation, "id">) => void;
  seedProjectWbsFromCatalog: (projectId: string) => Promise<number>;
}

export interface RfiContextValue extends RfiSlice {
  createOrUpdateDraftRfi: (params: {
    projectId: string;
    rfiId?: string;
    revision: Omit<RfiRevision, "revisionNo" | "status" | "isLocked">;
    submitNow: boolean;
  }) => { ok: boolean; errors?: string[]; rfi?: RfiRecord };
  assignRfi: (rfiId: string, inspectorId: string, reason?: string) => void;
  startReview: (rfiId: string) => void;
  recordDecision: (
    rfiId: string,
    decision: DecisionOutcome,
    officialRemarks: string,
    qcAttachments?: RfiAttachment[]
  ) => { ok: boolean; error?: string };
  withdrawRfi: (rfiId: string, reason: string) => { ok: boolean; error?: string };
  revokeRfi: (rfiId: string, reason: string) => { ok: boolean; error?: string };
  loadRfiAttachments: (rfiId: string) => Promise<void>;
}

export interface SuiteModulesContextValue extends SuiteModuleData {
  addSitePhoto: (photo: Omit<SitePhotoRecord, "id">) => SitePhotoRecord;
  addProjectDocument: (doc: Omit<ProjectDocumentRecord, "id">) => ProjectDocumentRecord;
  reviewProjectDocument: (
    docId: string,
    reviewCode: "A" | "B" | "C" | "D",
    status: ProjectDocumentRecord["status"]
  ) => void;
  addSafetyRecord: (rec: Omit<SafetyRecord, "id">) => SafetyRecord;
  updateSafetyStatus: (id: string, status: SafetyRecord["status"]) => void;
  addContractBoqItem: (item: Omit<ContractBoqItem, "id" | "amount">) => ContractBoqItem;
  addQualityCheck: (qc: Omit<QualityCheckRecord, "id">) => QualityCheckRecord;
  closeQualityNcr: (id: string, closureDate: string, correctiveAction?: string) => void;
  addIpcBill: (
    ipc: Omit<
      IpcBillRecord,
      "id" | "cumulativeQty" | "amount" | "netPayableAmount" | "cumulativeBilledPct"
    >
  ) => IpcBillRecord;
  advanceIpcStatus: (id: string, status: IpcBillRecord["status"], utrNumber?: string) => void;
  addDprEntry: (dpr: Omit<DprEntryRecord, "id">) => DprEntryRecord;
  verifyDprEntry: (id: string) => void;
  compileMonthlyMpr: (projectId: string, reportingMonth: string) => MprReportRecord;
  updateMprReport: (id: string, patch: Partial<MprReportRecord>) => void;
  addHindrance: (h: Omit<HindranceRecord, "id">) => HindranceRecord;
  updateHindranceStatus: (
    id: string,
    status: HindranceRecord["status"],
    resolutionDate?: string
  ) => void;
  addManpowerLog: (mp: Omit<ManpowerLogRecord, "id" | "manDays">) => ManpowerLogRecord;
  addScheduleActivity: (act: Omit<ScheduleActivityRecord, "id">) => ScheduleActivityRecord;
  updateScheduleProgress: (id: string, actualPct: number) => void;
  addMomMeeting: (mom: Omit<MomMeetingRecord, "id">) => MomMeetingRecord;
  toggleMomActionStatus: (momId: string, actionId: string) => void;
}

export interface AppContextValue
  extends AuthContextValue,
    ProjectContextValue,
    RfiContextValue,
    SuiteModulesContextValue {}
