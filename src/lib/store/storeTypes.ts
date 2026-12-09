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
  AssetCxStage,
  ByolClauseAnchor,
  CdeState,
  ChangeEventRecord,
  ChangeEventStatus,
  ClassificationCrosswalkRule,
  ClassificationNode,
  ContractBoqItem,
  DprEntryRecord,
  DrawingPinCoords,
  GatePassRecord,
  GatePassStatus,
  HindranceRecord,
  IpcBillRecord,
  JurisdictionalCodeClause,
  ManpowerLogRecord,
  ModuleKey,
  MomMeetingRecord,
  MprReportRecord,
  OrgByolDocument,
  PermitNocRecord,
  ProjectAssetRecord,
  ProjectDocumentRecord,
  ProjectHandoverRecord,
  ProjectItemRecord,
  ProjectMailRecord,
  ProjectStageGateRecord,
  ProjectType,
  PunchListItemRecord,
  PunchListStatus,
  QualityCheckRecord,
  RfiModuleLink,
  SafetyRecord,
  ScheduleActivityRecord,
  SiteInventoryRecord,
  SitePhotoRecord,
  StageGateStatus,
  SubmittalMarRecord,
  SuitabilityCode,
  WbsClassificationMap,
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
  deleteWbsNode: (nodeId: string) => { ok: boolean; error?: string };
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
  updateProjectRegionalConfig: (
    projectId: string,
    patch: Partial<
      Pick<
        Project,
        | "regionProfile"
        | "classificationStandard"
        | "commercialMode"
        | "currency"
        | "taxConfig"
        | "authorityHoldGating"
        | "marStrictGate"
      >
    >
  ) => void;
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
  recordAuthorityClearance: (
    rfiId: string,
    clearanceRef?: string,
    remarks?: string
  ) => { ok: boolean; error?: string };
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
  advanceIpcStatus: (
    id: string,
    status: IpcBillRecord["status"],
    utrNumber?: string,
    lienWaiverStatus?: IpcBillRecord["lienWaiverStatus"],
    retentionReleaseStage?: IpcBillRecord["retentionReleaseStage"]
  ) => void;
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
  // V3.1 Global Engine, Modules 15/16, BYOL Vault & Cross-Module Hooks
  addClassificationNode: (node: Omit<ClassificationNode, "id">) => ClassificationNode;
  mapWbsToClassification: (map: WbsClassificationMap) => void;
  unmapWbsClassification: (wbsNodeId: string, classificationNodeId: string) => void;
  addCrosswalkRule: (rule: Omit<ClassificationCrosswalkRule, "id">) => ClassificationCrosswalkRule;
  addCodeClause: (clause: Omit<JurisdictionalCodeClause, "id">) => JurisdictionalCodeClause;
  addSubmittalMar: (
    sub: Omit<SubmittalMarRecord, "id" | "createdAt" | "submittalNumber"> & {
      submittalNumber?: string;
    }
  ) => { ok: boolean; error?: string; record?: SubmittalMarRecord };
  reviewSubmittalMar: (
    id: string,
    status: SubmittalMarRecord["status"],
    remarks?: string
  ) => void;
  addPermitNoc: (permit: Omit<PermitNocRecord, "id" | "createdAt">) => PermitNocRecord;
  updatePermitNocStatus: (
    id: string,
    status: PermitNocRecord["status"],
    approvedDate?: string
  ) => void;
  addByolDocument: (
    doc: Omit<OrgByolDocument, "id" | "createdAt" | "storagePath"> & {
      file?: File;
      storagePath?: string;
    }
  ) => Promise<OrgByolDocument>;
  addByolClauseAnchor: (anchor: Omit<ByolClauseAnchor, "id">) => ByolClauseAnchor;
  registerRfiModuleLink: (link: Omit<RfiModuleLink, "id" | "createdAt">) => RfiModuleLink;
  raiseLinkedNcrFromRfi: (params: {
    rfiId: string;
    testType?: string;
    applicableStandard?: string;
    resultValue: string;
    acceptanceCriteria: string;
    ncrRootCause: string;
    ncrCorrectiveAction: string;
  }) => QualityCheckRecord | null;
  promoteCdeState: (
    entityType: "document" | "submittal" | "rfi",
    id: string,
    cdeState: CdeState,
    suitabilityCode?: SuitabilityCode
  ) => void;
  addStageGate: (gate: Omit<ProjectStageGateRecord, "id">) => ProjectStageGateRecord;
  updateStageGateStatus: (id: string, gateStatus: StageGateStatus, notes?: string) => void;
  addProjectMail: (mail: Omit<ProjectMailRecord, "id">) => ProjectMailRecord;
  respondProjectMail: (id: string, responseSummary: string, status?: "Responded" | "Closed") => void;
  addChangeEvent: (ev: Omit<ChangeEventRecord, "id">) => ChangeEventRecord;
  advanceChangeEventStatus: (
    id: string,
    status: ChangeEventStatus,
    createVariationBoqIfUnlinked?: boolean
  ) => void;
  markHindranceFidicNotice: (id: string, noticeRef: string) => void;
  updateScheduleLpsStatus: (
    id: string,
    lpsStatus: NonNullable<ScheduleActivityRecord["lpsStatus"]>,
    ppcCompleted?: boolean
  ) => void;
  addGatePass: (gp: Omit<GatePassRecord, "id">) => GatePassRecord;
  advanceGatePassStatus: (id: string, status: GatePassStatus) => void;
  addInventoryTxn: (txn: Omit<SiteInventoryRecord, "id">) => SiteInventoryRecord;
  addProjectAsset: (asset: Omit<ProjectAssetRecord, "id">) => ProjectAssetRecord;
  updateAssetCxStatus: (id: string, cxStage: AssetCxStage) => void;
  addPunchListItem: (snag: Omit<PunchListItemRecord, "id">) => PunchListItemRecord;
  advancePunchStatus: (id: string, status: PunchListStatus, afterPhotoUrl?: string) => void;
  upsertHandoverRecord: (
    rec: Omit<ProjectHandoverRecord, "id"> & { id?: string }
  ) => ProjectHandoverRecord;
  updateRfiPinCoords: (rfiId: string, pinCoords: DrawingPinCoords | undefined) => void;
}

export interface AppContextValue
  extends AuthContextValue,
    ProjectContextValue,
    RfiContextValue,
    SuiteModulesContextValue {}
