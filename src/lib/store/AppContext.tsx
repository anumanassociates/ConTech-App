"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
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
  RfiStatus,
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
import {
  buildWbsNodesFromCatalog,
  getCatalogItemsByProjectType,
} from "../modules/itemsCatalog";
import {
  compileMonthlyMprFromProjectData,
  computeBoqAmount,
  computeIpcMetrics,
  computeManDays,
} from "../modules/calculations";
import {
  buildTemplateWbsNodes,
  computeNextWbsMetadata,
  getWbsChildren,
  getWbsDescendantIds,
  MAX_WBS_DEPTH,
} from "../wbs";
import {
  createAuditEvent,
  validateRevisionForSubmit,
} from "../workflow";
import { getSupabaseClient, isSupabaseConfigured } from "../supabase/client";
import {
  deleteWbsNodesFromSupabase,
  fetchAllAppDataFromSupabase,
  insertAuditEventToSupabase,
  syncRfiRecordToSupabase,
  uploadAttachmentToStorage,
  upsertWbsNodesToSupabase,
} from "../supabase/repository";
import { upsertSuiteRow } from "../supabase/modulesRepository";
import {
  SEED_CONTRACTS_BOQ,
  SEED_DPR_ENTRIES,
  SEED_HINDRANCES,
  SEED_IPC_BILLS,
  SEED_MANPOWER_LOGS,
  SEED_MOMS,
  SEED_MPR_REPORTS,
  SEED_PROJECT_DOCUMENTS,
  SEED_PROJECT_ITEMS,
  SEED_QUALITY_CHECKS,
  SEED_SAFETY_RECORDS,
  SEED_SCHEDULE_ACTIVITIES,
  SEED_SITE_PHOTOS,
} from "./seedModules";
import {
  SEED_DELEGATIONS,
  SEED_INVITE_CODES,
  SEED_ORGS,
  SEED_PEOPLE,
  SEED_PROJECTS,
  SEED_PROJECT_MEMBERS,
  SEED_RFIS,
  SEED_TEMPLATES,
  SEED_WBS,
} from "./seed";

interface AppState {
  orgs: Organization[];
  people: CompanyPerson[];
  projects: Project[];
  projectMembers: ProjectMember[];
  wbsNodes: WbsNode[];
  templates: ChecklistTemplate[];
  inviteCodes: InviteCode[];
  rfis: RfiRecord[];
  delegations: Delegation[];
  projectItems: ProjectItemRecord[];
  sitePhotos: SitePhotoRecord[];
  projectDocuments: ProjectDocumentRecord[];
  safetyRecords: SafetyRecord[];
  contractsBoq: ContractBoqItem[];
  qualityChecks: QualityCheckRecord[];
  ipcBills: IpcBillRecord[];
  dprEntries: DprEntryRecord[];
  mprReports: MprReportRecord[];
  hindrances: HindranceRecord[];
  manpowerLogs: ManpowerLogRecord[];
  scheduleActivities: ScheduleActivityRecord[];
  momMeetings: MomMeetingRecord[];
  currentUserId: string | null;
}

interface AppContextValue extends AppState {
  isCloudConnected: boolean;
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
  addPerson: (
    p: Omit<CompanyPerson, "id">,
    initialPassword?: string
  ) => Promise<{ ok: boolean; message?: string }>;
  togglePersonStatus: (personId: string) => void;
  toggleProjectMember: (projectId: string, personId: string) => void;
  addWbsNode: (node: {
    projectId: string;
    parentId: string | null;
    levelType: string;
    name: string;
    executionMode?: WbsExecutionMode;
    streamGroup?: string;
    allowRfi?: boolean;
  }) => WbsNode | null;
  updateWbsNode: (
    nodeId: string,
    patch: Partial<Pick<WbsNode, "name" | "levelType" | "executionMode" | "streamGroup" | "allowRfi">>
  ) => void;
  deleteWbsNode: (nodeId: string) => void;
  cloneWbsSubtreeToSiblings: (sourceNodeId: string, targetParentIds: string[]) => number;
  updateProjectWbsMode: (projectId: string, wbsMode: WbsMode) => void;
  createInviteCode: (params: {
    projectId: string;
    orgId: string;
    role: UserRole;
    discipline?: string;
  }) => InviteCode;
  addTemplate: (t: Omit<ChecklistTemplate, "id">) => void;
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
  addDelegation: (d: Omit<Delegation, "id">) => void;
  updateProjectSla: (projectId: string, slaConfig: Project["slaConfig"]) => void;
  addSitePhoto: (photo: Omit<SitePhotoRecord, "id">) => SitePhotoRecord;
  addProjectDocument: (doc: Omit<ProjectDocumentRecord, "id">) => ProjectDocumentRecord;
  reviewProjectDocument: (docId: string, reviewCode: "A" | "B" | "C" | "D", status: ProjectDocumentRecord["status"]) => void;
  addSafetyRecord: (rec: Omit<SafetyRecord, "id">) => SafetyRecord;
  updateSafetyStatus: (id: string, status: SafetyRecord["status"]) => void;
  addContractBoqItem: (item: Omit<ContractBoqItem, "id" | "amount">) => ContractBoqItem;
  addQualityCheck: (qc: Omit<QualityCheckRecord, "id">) => QualityCheckRecord;
  closeQualityNcr: (id: string, closureDate: string, correctiveAction?: string) => void;
  addIpcBill: (ipc: Omit<IpcBillRecord, "id" | "cumulativeQty" | "amount" | "netPayableAmount" | "cumulativeBilledPct">) => IpcBillRecord;
  advanceIpcStatus: (id: string, status: IpcBillRecord["status"], utrNumber?: string) => void;
  addDprEntry: (dpr: Omit<DprEntryRecord, "id">) => DprEntryRecord;
  verifyDprEntry: (id: string) => void;
  compileMonthlyMpr: (projectId: string, reportingMonth: string) => MprReportRecord;
  updateMprReport: (id: string, patch: Partial<MprReportRecord>) => void;
  addHindrance: (h: Omit<HindranceRecord, "id">) => HindranceRecord;
  updateHindranceStatus: (id: string, status: HindranceRecord["status"], resolutionDate?: string) => void;
  addManpowerLog: (mp: Omit<ManpowerLogRecord, "id" | "manDays">) => ManpowerLogRecord;
  addScheduleActivity: (act: Omit<ScheduleActivityRecord, "id">) => ScheduleActivityRecord;
  updateScheduleProgress: (id: string, actualPct: number) => void;
  addMomMeeting: (mom: Omit<MomMeetingRecord, "id">) => MomMeetingRecord;
  toggleMomActionStatus: (momId: string, actionId: string) => void;
  seedProjectWbsFromCatalog: (projectId: string) => number;
  resetDemoData: () => void;
}

const DEFAULT_ENABLED_MODULES: ModuleKey[] = [
  "rfi",
  "photos",
  "documents",
  "safety",
  "contracts",
  "quality",
  "ipc",
  "dpr",
  "mpr",
  "hindrances",
  "manpower",
  "schedule",
  "mom",
  "dashboards",
];

function normalizeAppState(raw: AppState): AppState {
  const projects = (raw.projects ?? []).map((p) => ({
    ...p,
    projectType: p.projectType ?? "commercial",
    wbsMode: p.wbsMode ?? "hybrid",
    enabledModules: p.enabledModules ?? [...DEFAULT_ENABLED_MODULES],
  }));
  const rawNodes = raw.wbsNodes ?? [];
  const byId = new Map(rawNodes.map((n) => [n.id, n]));
  const wbsNodes: WbsNode[] = rawNodes.map((n, idx) => {
    let depth = n.depth;
    if (!depth) {
      depth = 1;
      let cur = n.parentId ? byId.get(n.parentId) : undefined;
      const seen = new Set<string>([n.id]);
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        depth += 1;
        cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      }
    }
    return {
      ...n,
      code: n.code ?? String(idx + 1),
      depth: Math.min(MAX_WBS_DEPTH, depth),
      executionMode: n.executionMode ?? "parallel",
      allowRfi: Boolean(n.allowRfi),
      sortOrder: typeof n.sortOrder === "number" ? n.sortOrder : idx + 1,
    };
  });
  return {
    ...raw,
    projects,
    wbsNodes,
    projectItems: raw.projectItems ?? SEED_PROJECT_ITEMS,
    sitePhotos: raw.sitePhotos ?? SEED_SITE_PHOTOS,
    projectDocuments: raw.projectDocuments ?? SEED_PROJECT_DOCUMENTS,
    safetyRecords: raw.safetyRecords ?? SEED_SAFETY_RECORDS,
    contractsBoq: raw.contractsBoq ?? SEED_CONTRACTS_BOQ,
    qualityChecks: raw.qualityChecks ?? SEED_QUALITY_CHECKS,
    ipcBills: raw.ipcBills ?? SEED_IPC_BILLS,
    dprEntries: raw.dprEntries ?? SEED_DPR_ENTRIES,
    mprReports: raw.mprReports ?? SEED_MPR_REPORTS,
    hindrances: raw.hindrances ?? SEED_HINDRANCES,
    manpowerLogs: raw.manpowerLogs ?? SEED_MANPOWER_LOGS,
    scheduleActivities: raw.scheduleActivities ?? SEED_SCHEDULE_ACTIVITIES,
    momMeetings: raw.momMeetings ?? SEED_MOMS,
  };
}

const STORAGE_KEY = "anuman_sitecheck_state_v1";

function newUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const cloudMode = isSupabaseConfigured();

const initialState: AppState = {
  orgs: cloudMode ? [] : SEED_ORGS,
  people: cloudMode ? [] : SEED_PEOPLE,
  projects: cloudMode ? [] : SEED_PROJECTS,
  projectMembers: cloudMode ? [] : SEED_PROJECT_MEMBERS,
  wbsNodes: cloudMode ? [] : SEED_WBS,
  templates: cloudMode ? [] : SEED_TEMPLATES,
  inviteCodes: cloudMode ? [] : SEED_INVITE_CODES,
  rfis: cloudMode ? [] : SEED_RFIS,
  delegations: cloudMode ? [] : SEED_DELEGATIONS,
  projectItems: cloudMode ? [] : SEED_PROJECT_ITEMS,
  sitePhotos: cloudMode ? [] : SEED_SITE_PHOTOS,
  projectDocuments: cloudMode ? [] : SEED_PROJECT_DOCUMENTS,
  safetyRecords: cloudMode ? [] : SEED_SAFETY_RECORDS,
  contractsBoq: cloudMode ? [] : SEED_CONTRACTS_BOQ,
  qualityChecks: cloudMode ? [] : SEED_QUALITY_CHECKS,
  ipcBills: cloudMode ? [] : SEED_IPC_BILLS,
  dprEntries: cloudMode ? [] : SEED_DPR_ENTRIES,
  mprReports: cloudMode ? [] : SEED_MPR_REPORTS,
  hindrances: cloudMode ? [] : SEED_HINDRANCES,
  manpowerLogs: cloudMode ? [] : SEED_MANPOWER_LOGS,
  scheduleActivities: cloudMode ? [] : SEED_SCHEDULE_ACTIVITIES,
  momMeetings: cloudMode ? [] : SEED_MOMS,
  currentUserId: cloudMode ? null : "usr-sarah",
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const [isCloudConnected, setIsCloudConnected] = useState(() => isSupabaseConfigured());

  useEffect(() => {
    let active = true;
    async function init() {
      const sb = getSupabaseClient();
      if (isSupabaseConfigured() && sb) {
        setIsCloudConnected(true);
        const sessionRes = await sb.auth.getSession();
        const authUser = sessionRes.data.session?.user;
        if (!authUser) {
          if (active) {
            setState((prev) => ({ ...prev, currentUserId: null }));
            setHydrated(true);
          }
          return;
        }
        const cloudData = await fetchAllAppDataFromSupabase();
        if (active && cloudData) {
          const matched = cloudData.people.find(
            (p) =>
              p.status === "Active" &&
              p.email.toLowerCase() === (authUser.email ?? "").toLowerCase()
          );
          setState((prev) => ({
            ...prev,
            ...(cloudData.orgs.length > 0 ? cloudData : {}),
            currentUserId: matched?.id ?? null,
          }));
        }
        if (active) setHydrated(true);
        return;
      }
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw && active) {
          const parsed = JSON.parse(raw) as AppState;
          setState(normalizeAppState(parsed));
        }
      } catch {
        // ignore storage errors
      }
      if (active) setHydrated(true);
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state, hydrated]);

  const currentUser =
    state.people.find((p) => p.id === state.currentUserId) ?? null;
  const currentOrg = currentUser
    ? state.orgs.find((o) => o.id === currentUser.orgId) ?? null
    : null;

  const signIn: AppContextValue["signIn"] = async (email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    const sb = getSupabaseClient();

    if (isSupabaseConfigured() && sb) {
      const { data, error } = await sb.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error || !data.user) {
        return {
          ok: false,
          error: error?.message ?? "Invalid email or password.",
        };
      }
      // Refresh latest people & project_members from Supabase
      const fresh = await fetchAllAppDataFromSupabase();
      const peopleList = fresh?.people ?? state.people;
      const membersList = fresh?.projectMembers ?? state.projectMembers;

      const found = peopleList.find(
        (p) => p.email.toLowerCase() === cleanEmail
      );
      if (!found) {
        await sb.auth.signOut();
        return {
          ok: false,
          error: "Your email is not registered in Company People. Contact your Admin.",
        };
      }
      if (found.status !== "Active") {
        await sb.auth.signOut();
        return {
          ok: false,
          error: "Your account is In-Active. Contact your organization Admin.",
        };
      }
      const hasProject =
        found.role === "admin" ||
        membersList.some((m) => m.personId === found.id && m.active);
      if (!hasProject) {
        await sb.auth.signOut();
        return {
          ok: false,
          error: "You are not assigned to any active project yet. Contact your Project Admin.",
        };
      }

      // Link auth_user_id if not yet linked
      void sb
        .from("company_people")
        .update({ auth_user_id: data.user.id })
        .eq("id", found.id);

      setState((s) => ({
        ...s,
        ...(fresh ?? {}),
        currentUserId: found.id,
      }));
      return { ok: true };
    }

    // Local demo mode fallback
    const found = state.people.find(
      (p) => p.email.toLowerCase() === cleanEmail && p.status === "Active"
    );
    if (!found) {
      return { ok: false, error: "No active account found for this email." };
    }
    const hasProject =
      found.role === "admin" ||
      state.projectMembers.some((m) => m.personId === found.id && m.active);
    if (!hasProject) {
      return {
        ok: false,
        error: "You are not assigned to any active project yet.",
      };
    }
    setState((s) => ({ ...s, currentUserId: found.id }));
    return { ok: true };
  };

  const signInAsPerson = (personId: string) => {
    setState((s) => ({ ...s, currentUserId: personId }));
  };

  const signUpWithInvite: AppContextValue["signUpWithInvite"] = async ({
    inviteCode,
    firstName,
    lastName,
    email,
    phone,
    password,
  }) => {
    const cleanEmail = email.trim().toLowerCase();
    const sb = getSupabaseClient();
    let codeObj = state.inviteCodes.find(
      (c) =>
        c.code.toUpperCase() === inviteCode.trim().toUpperCase() &&
        !c.usedByEmail &&
        new Date(c.expiresAt).getTime() > Date.now()
    );

    if (isSupabaseConfigured() && sb) {
      const { data: dbCode } = await sb
        .from("invite_codes")
        .select("*")
        .ilike("code", inviteCode.trim())
        .maybeSingle();
      if (
        dbCode &&
        !dbCode.used_by_email &&
        new Date(dbCode.expires_at).getTime() > Date.now()
      ) {
        codeObj = {
          id: dbCode.id,
          code: dbCode.code,
          projectId: dbCode.project_id,
          orgId: dbCode.org_id,
          role: dbCode.role,
          discipline: dbCode.discipline ?? undefined,
          createdAt: dbCode.created_at,
          expiresAt: dbCode.expires_at,
          usedByEmail: dbCode.used_by_email ?? undefined,
        };
      } else {
        codeObj = undefined;
      }
    }

    if (!codeObj) {
      return { ok: false, error: "Invalid, expired, or already-used invite code." };
    }

    let authUserId: string | undefined;
    let needsVerification = false;

    if (isSupabaseConfigured() && sb) {
      const { data, error } = await sb.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
          },
        },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      authUserId = data.user?.id;
      needsVerification = !data.session;
    }

    const newId = newUuid();
    const newPerson: CompanyPerson = {
      id: newId,
      orgId: codeObj.orgId,
      employeeId: `EXT-${String(state.people.length + 1).padStart(2, "0")}`,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: cleanEmail,
      phone: phone.trim(),
      designation: codeObj.role === "contractor_engineer" ? "Engineer" : "QC Inspector",
      department: codeObj.role === "contractor_engineer" ? "Contractor" : "QC",
      role: codeObj.role,
      discipline: codeObj.discipline,
      status: "Active",
    };
    const newMember: ProjectMember = {
      id: newUuid(),
      projectId: codeObj.projectId,
      personId: newId,
      role: codeObj.role,
      discipline: codeObj.discipline,
      active: true,
    };

    if (sb) {
      await sb.from("company_people").insert({
        id: newPerson.id,
        auth_user_id: authUserId ?? null,
        org_id: newPerson.orgId,
        employee_id: newPerson.employeeId,
        first_name: newPerson.firstName,
        last_name: newPerson.lastName,
        phone: newPerson.phone,
        email: newPerson.email,
        designation: newPerson.designation,
        department: newPerson.department,
        role: newPerson.role,
        discipline: newPerson.discipline ?? null,
        status: newPerson.status,
      });
      await sb.from("project_members").insert({
        id: newMember.id,
        project_id: newMember.projectId,
        person_id: newMember.personId,
        role: newMember.role,
        discipline: newMember.discipline ?? null,
        active: true,
      });
      await sb
        .from("invite_codes")
        .update({ used_by_email: cleanEmail })
        .eq("id", codeObj.id);
    }

    setState((s) => ({
      ...s,
      people: [...s.people, newPerson],
      projectMembers: [...s.projectMembers, newMember],
      inviteCodes: s.inviteCodes.map((c) =>
        c.id === codeObj.id ? { ...c, usedByEmail: cleanEmail } : c
      ),
      currentUserId: needsVerification ? null : newId,
    }));
    return { ok: true, needsVerification };
  };

  const signOut: AppContextValue["signOut"] = async () => {
    const sb = getSupabaseClient();
    if (sb) await sb.auth.signOut();
    setState((s) => ({ ...s, currentUserId: null }));
  };

  const resetPassword: AppContextValue["resetPassword"] = async (email) => {
    const cleanEmail = email.trim().toLowerCase();
    const sb = getSupabaseClient();
    if (!isSupabaseConfigured() || !sb) {
      return { ok: false, error: "Password reset requires live Supabase Auth." };
    }
    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}/auth/set-password`
        : undefined;
    const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const createProject: AppContextValue["createProject"] = (p) => {
    const projId = newUuid();
    const projectType = p.projectType ?? "commercial";
    const proj: Project = {
      code: p.code,
      name: p.name,
      clientName: p.clientName,
      location: p.location,
      currency: p.currency,
      scheduleType: p.scheduleType,
      startDate: p.startDate,
      endDate: p.endDate,
      projectType,
      wbsMode: p.wbsMode ?? "hybrid",
      id: projId,
      pmName: currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : "Siddharth Deore",
      modules: ["Design", "Execution", "Daily Log", "Quality", "Safety"],
      enabledModules: p.enabledModules ?? [...DEFAULT_ENABLED_MODULES],
      slaConfig: {
        assignmentHours: 4,
        reviewHours: 24,
        nearBreachHours: 2,
        noticePeriodHours: 24,
      },
    };
    const templateNodes = p.seedWbsFromCatalog
      ? buildWbsNodesFromCatalog(proj.id, projectType, newUuid)
      : buildTemplateWbsNodes(proj.id, proj.scheduleType, newUuid);
    const catalogItems: ProjectItemRecord[] = getCatalogItemsByProjectType(projectType).map(
      (item) => ({
        id: newUuid(),
        projectId: proj.id,
        itemNo: item.itemNo,
        itemName: item.itemName,
        subItemNo: item.subItemNo,
        subItemName: item.subItemName,
        source: item.source,
      })
    );
    setState((s) => ({
      ...s,
      projects: [proj, ...s.projects],
      wbsNodes: [...s.wbsNodes, ...templateNodes],
      projectItems: [...s.projectItems, ...catalogItems],
    }));
    const sb = getSupabaseClient();
    if (sb) {
      void sb
        .from("projects")
        .insert({
          id: proj.id,
          code: proj.code,
          name: proj.name,
          client_name: proj.clientName,
          location: proj.location,
          currency: proj.currency,
          project_type: proj.projectType,
          schedule_type: proj.scheduleType,
          wbs_mode: proj.wbsMode,
          start_date: proj.startDate,
          end_date: proj.endDate,
          pm_name: proj.pmName,
          modules: proj.modules,
          enabled_modules: proj.enabledModules,
          sla_config: proj.slaConfig,
        })
        .then(({ error }) => {
          if (!error && templateNodes.length > 0) {
            void upsertWbsNodesToSupabase(templateNodes);
          }
          if (!error && catalogItems.length > 0) {
            void sb.from("project_items").insert(
              catalogItems.map((ci) => ({
                id: ci.id,
                project_id: ci.projectId,
                item_no: ci.itemNo,
                item_name: ci.itemName,
                sub_item_no: ci.subItemNo,
                sub_item_name: ci.subItemName,
                source: ci.source,
              }))
            );
          }
        });
    }
    return proj;
  };

  const deleteProject = (projectId: string) => {
    setState((s) => ({
      ...s,
      projects: s.projects.filter((p) => p.id !== projectId),
    }));
    const sb = getSupabaseClient();
    if (sb) void sb.from("projects").delete().eq("id", projectId);
  };

  const addPerson: AppContextValue["addPerson"] = async (p, initialPassword) => {
    const person: CompanyPerson = { ...p, id: newUuid() };
    const sb = getSupabaseClient();
    if (sb) {
      const { error: dbErr } = await sb.from("company_people").insert({
        id: person.id,
        org_id: person.orgId,
        employee_id: person.employeeId,
        first_name: person.firstName,
        last_name: person.lastName,
        phone: person.phone,
        email: person.email.trim().toLowerCase(),
        designation: person.designation,
        department: person.department,
        role: person.role,
        discipline: person.discipline ?? null,
        status: person.status,
      });

      if (dbErr) {
        console.error("company_people insert error:", dbErr.message);
        return { ok: false, message: `Database error: ${dbErr.message}` };
      }

      setState((s) => ({ ...s, people: [...s.people, person] }));

      // Create auth user immediately (if initialPassword given) or send email invite
      try {
        const redirectTo =
          typeof window !== "undefined"
            ? `${window.location.origin}/auth/set-password`
            : undefined;
        const resp = await fetch("/api/admin/invite-user", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: person.email.trim().toLowerCase(),
            firstName: person.firstName,
            lastName: person.lastName,
            password: initialPassword?.trim() || undefined,
            redirectTo,
          }),
        });
        const data = (await resp.json()) as {
          invited?: boolean;
          authUserId?: string;
          message?: string;
        };
        if (data.authUserId) {
          await sb
            .from("company_people")
            .update({ auth_user_id: data.authUserId })
            .eq("id", person.id);
        }
        return { ok: true, message: data.message };
      } catch {
        return { ok: true, message: "Person added to directory." };
      }
    }
    setState((s) => ({ ...s, people: [...s.people, person] }));
    return { ok: true, message: "Person added to directory." };
  };

  const togglePersonStatus: AppContextValue["togglePersonStatus"] = (personId) => {
    if (currentUser?.role !== "admin") return;
    const target = state.people.find((p) => p.id === personId);
    const nextStatus = target?.status === "Active" ? "In-Active" : "Active";
    setState((s) => ({
      ...s,
      people: s.people.map((p) =>
        p.id === personId
          ? { ...p, status: nextStatus }
          : p
      ),
    }));
    const sb = getSupabaseClient();
    if (sb) {
      void sb.from("company_people").update({ status: nextStatus }).eq("id", personId);
    }
  };

  const toggleProjectMember = (projectId: string, personId: string) => {
    const sb = getSupabaseClient();
    setState((s) => {
      const existing = s.projectMembers.find(
        (m) => m.projectId === projectId && m.personId === personId
      );
      if (existing) {
        const nextActive = !existing.active;
        if (sb) {
          void sb
            .from("project_members")
            .update({ active: nextActive })
            .eq("id", existing.id);
        }
        return {
          ...s,
          projectMembers: s.projectMembers.map((m) =>
            m.id === existing.id ? { ...m, active: nextActive } : m
          ),
        };
      }
      const person = s.people.find((p) => p.id === personId);
      const newM: ProjectMember = {
        id: newUuid(),
        projectId,
        personId,
        role: person?.role ?? "contractor_engineer",
        discipline: person?.discipline,
        active: true,
      };
      if (sb) {
        void sb.from("project_members").insert({
          id: newM.id,
          project_id: newM.projectId,
          person_id: newM.personId,
          role: newM.role,
          discipline: newM.discipline ?? null,
          active: true,
        });
      }
      return { ...s, projectMembers: [...s.projectMembers, newM] };
    });
  };

  const addWbsNode: AppContextValue["addWbsNode"] = (node) => {
    const meta = computeNextWbsMetadata(state.wbsNodes, node.projectId, node.parentId);
    const parent = node.parentId
      ? state.wbsNodes.find((n) => n.id === node.parentId)
      : undefined;
    if (parent && parent.depth >= MAX_WBS_DEPTH) {
      return null;
    }
    const newNode: WbsNode = {
      id: newUuid(),
      projectId: node.projectId,
      parentId: node.parentId,
      levelType: node.levelType,
      name: node.name,
      code: meta.code,
      depth: meta.depth,
      executionMode: node.executionMode ?? "parallel",
      streamGroup: node.streamGroup,
      allowRfi: Boolean(node.allowRfi),
      sortOrder: meta.sortOrder,
    };
    setState((s) => ({ ...s, wbsNodes: [...s.wbsNodes, newNode] }));
    if (isSupabaseConfigured()) {
      void upsertWbsNodesToSupabase([newNode]);
    }
    return newNode;
  };

  const updateWbsNode: AppContextValue["updateWbsNode"] = (nodeId, patch) => {
    let updatedNode: WbsNode | undefined;
    setState((s) => ({
      ...s,
      wbsNodes: s.wbsNodes.map((n) => {
        if (n.id !== nodeId) return n;
        updatedNode = { ...n, ...patch };
        return updatedNode;
      }),
    }));
    if (updatedNode && isSupabaseConfigured()) {
      void upsertWbsNodesToSupabase([updatedNode]);
    }
  };

  const deleteWbsNode: AppContextValue["deleteWbsNode"] = (nodeId) => {
    const idsToDelete = getWbsDescendantIds(state.wbsNodes, nodeId);
    const deleteSet = new Set(idsToDelete);
    setState((s) => ({
      ...s,
      wbsNodes: s.wbsNodes.filter((n) => !deleteSet.has(n.id)),
    }));
    if (isSupabaseConfigured()) {
      void deleteWbsNodesFromSupabase(idsToDelete);
    }
  };

  const cloneWbsSubtreeToSiblings: AppContextValue["cloneWbsSubtreeToSiblings"] = (
    sourceNodeId,
    targetParentIds
  ) => {
    const sourceNode = state.wbsNodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode) return 0;

    const created: WbsNode[] = [];
    const copyChildren = (
      srcParentId: string,
      destParent: WbsNode,
      workingNodes: WbsNode[]
    ) => {
      if (destParent.depth >= MAX_WBS_DEPTH) return;
      const srcChildren = getWbsChildren(state.wbsNodes, sourceNode.projectId, srcParentId);
      const existingDestChildren = getWbsChildren(
        workingNodes,
        sourceNode.projectId,
        destParent.id
      );
      const existingNames = new Set(
        existingDestChildren.map((c) => c.name.trim().toLowerCase())
      );

      srcChildren.forEach((child) => {
        if (existingNames.has(child.name.trim().toLowerCase())) {
          const matchedDest = existingDestChildren.find(
            (c) => c.name.trim().toLowerCase() === child.name.trim().toLowerCase()
          );
          if (matchedDest) {
            copyChildren(child.id, matchedDest, workingNodes);
          }
          return;
        }
        const meta = computeNextWbsMetadata(workingNodes, destParent.projectId, destParent.id);
        const cloned: WbsNode = {
          id: newUuid(),
          projectId: destParent.projectId,
          parentId: destParent.id,
          levelType: child.levelType,
          name: child.name,
          code: meta.code,
          depth: meta.depth,
          executionMode: child.executionMode,
          streamGroup: child.streamGroup,
          allowRfi: Boolean(child.allowRfi),
          sortOrder: meta.sortOrder,
        };
        created.push(cloned);
        workingNodes.push(cloned);
        copyChildren(child.id, cloned, workingNodes);
      });
    };

    const working = [...state.wbsNodes];
    targetParentIds.forEach((targetId) => {
      if (targetId === sourceNodeId) return;
      const destNode = working.find((n) => n.id === targetId);
      if (destNode) {
        copyChildren(sourceNodeId, destNode, working);
      }
    });

    if (created.length > 0) {
      setState((s) => ({ ...s, wbsNodes: [...s.wbsNodes, ...created] }));
      if (isSupabaseConfigured()) {
        void upsertWbsNodesToSupabase(created);
      }
    }
    return created.length;
  };

  const updateProjectWbsMode: AppContextValue["updateProjectWbsMode"] = (
    projectId,
    wbsMode
  ) => {
    setState((s) => ({
      ...s,
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, wbsMode } : p)),
    }));
    const sb = getSupabaseClient();
    if (sb) {
      void sb.from("projects").update({ wbs_mode: wbsMode }).eq("id", projectId);
    }
  };

  const createInviteCode: AppContextValue["createInviteCode"] = (params) => {
    const codeStr = `${params.role === "contractor_engineer" ? "CTR" : "QC"}-${Math.random()
      .toString(36)
      .substring(2, 7)
      .toUpperCase()}`;
    const inv: InviteCode = {
      id: newUuid(),
      code: codeStr,
      projectId: params.projectId,
      orgId: params.orgId,
      role: params.role,
      discipline: params.discipline,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
    };
    setState((s) => ({ ...s, inviteCodes: [inv, ...s.inviteCodes] }));
    const sb = getSupabaseClient();
    if (sb) {
      void sb
        .from("invite_codes")
        .insert({
          id: inv.id,
          code: inv.code,
          project_id: inv.projectId,
          org_id: inv.orgId,
          role: inv.role,
          discipline: inv.discipline ?? null,
          created_at: inv.createdAt,
          expires_at: inv.expiresAt,
        })
        .then(({ error }) => {
          if (error) console.error("invite_codes insert error:", error.message);
        });
    }
    return inv;
  };

  const addTemplate: AppContextValue["addTemplate"] = (t) => {
    const tpl: ChecklistTemplate = { ...t, id: newUuid() };
    setState((s) => ({
      ...s,
      templates: [...s.templates, tpl],
    }));
    const sb = getSupabaseClient();
    if (sb) {
      void sb.from("checklist_templates").insert({
        id: tpl.id,
        discipline: tpl.discipline,
        activity_name: tpl.activityName,
        point_type: tpl.pointType,
        mandatory_attachments: tpl.mandatoryAttachments,
        items: tpl.items,
      });
    }
  };

  const createOrUpdateDraftRfi: AppContextValue["createOrUpdateDraftRfi"] = ({
    projectId,
    rfiId,
    revision,
    submitNow,
  }) => {
    if (!currentUser || !currentOrg) {
      return { ok: false, errors: ["You must be signed in."] };
    }
    const project = state.projects.find((p) => p.id === projectId);
    if (!project) return { ok: false, errors: ["Project not found."] };

    const existing = rfiId ? state.rfis.find((r) => r.id === rfiId) : undefined;
    const revNo = existing ? existing.currentRevision : 1;

    const candidateRev: RfiRevision = {
      ...revision,
      revisionNo: revNo,
      status: submitNow ? "Submitted" : "Draft",
      submittedAt: submitNow ? new Date().toISOString() : undefined,
      isLocked: submitNow,
    };

    if (submitNow) {
      const projectWbs = state.wbsNodes.filter((n) => n.projectId === projectId);
      const errors = validateRevisionForSubmit(
        candidateRev,
        project.slaConfig,
        Date.now(),
        projectWbs
      );
      if (errors.length > 0) {
        return { ok: false, errors };
      }
    }

    const nowIso = new Date().toISOString();
    const targetId = existing ? existing.id : newUuid();
    const projSlug = project.code.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 6) || "PRJ";
    const discSlug = (candidateRev.discipline || "CIV").replace(/[^A-Z]/gi, "").toUpperCase().slice(0, 3) || "CIV";
    const rfiNumber = existing
      ? existing.rfiNumber
      : `${projSlug}-${discSlug}-RFI-${String(417 + state.rfis.length).padStart(4, "0")}`;

    const evt = createAuditEvent({
      rfiId: targetId,
      revisionNo: revNo,
      eventType: submitNow ? "Submitted" : "Draft created",
      actor: currentUser,
      actorRole: currentUser.role,
      actorCompany: currentOrg.name,
      details: submitNow
        ? `R${revNo} submitted to ${candidateRev.discipline} queue`
        : `R${revNo} draft saved`,
    });

    let savedRfi: RfiRecord;
    if (existing) {
      savedRfi = {
        ...existing,
        status: candidateRev.status,
        updatedAt: nowIso,
        revisions: existing.revisions.map((r) =>
          r.revisionNo === revNo ? candidateRev : r
        ),
        auditLog: [...existing.auditLog, evt],
      };
      setState((s) => ({
        ...s,
        rfis: s.rfis.map((r) => (r.id === existing.id ? savedRfi : r)),
      }));
    } else {
      savedRfi = {
        id: targetId,
        projectId,
        rfiNumber,
        contractorOrgId: currentOrg.id,
        contractorOrgName: currentOrg.name,
        createdByPersonId: currentUser.id,
        createdByName: `${currentUser.firstName} ${currentUser.lastName}`,
        currentRevision: 1,
        status: candidateRev.status,
        revisions: [candidateRev],
        auditLog: [evt],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setState((s) => ({ ...s, rfis: [savedRfi, ...s.rfis] }));
    }

    if (isSupabaseConfigured()) {
      void (async () => {
        const uploaded = await Promise.all(
          candidateRev.attachments.map((att) => uploadAttachmentToStorage(targetId, att))
        );
        const syncedRfi: RfiRecord = {
          ...savedRfi,
          revisions: savedRfi.revisions.map((r) =>
            r.revisionNo === revNo ? { ...r, attachments: uploaded } : r
          ),
        };
        await syncRfiRecordToSupabase(syncedRfi);
        await insertAuditEventToSupabase(evt);
      })();
    }

    return { ok: true, rfi: savedRfi };
  };

  const assignRfi: AppContextValue["assignRfi"] = (rfiId, inspectorId, reason) => {
    if (!currentUser || !currentOrg) return;
    const inspector = state.people.find((p) => p.id === inspectorId);
    if (!inspector) return;
    const inspectorName = `${inspector.firstName} ${inspector.lastName}`;
    const nowIso = new Date().toISOString();

    setState((s) => ({
      ...s,
      rfis: s.rfis.map((rfi) => {
        if (rfi.id !== rfiId) return rfi;
        const isReassign = Boolean(rfi.assignedToPersonId);
        const evt = createAuditEvent({
          rfiId,
          revisionNo: rfi.currentRevision,
          eventType: isReassign ? "Reassigned" : "Assigned",
          actor: currentUser,
          actorRole: currentUser.role,
          actorCompany: currentOrg.name,
          reason,
          details: `${isReassign ? "Reassigned" : "Assigned"} to ${inspectorName}`,
        });
        const updated: RfiRecord = {
          ...rfi,
          status: "Assigned",
          assignedToPersonId: inspector.id,
          assignedToName: inspectorName,
          updatedAt: nowIso,
          revisions: rfi.revisions.map((rev) =>
            rev.revisionNo === rfi.currentRevision
              ? {
                  ...rev,
                  status: "Assigned",
                  assignedAt: rev.assignedAt ?? nowIso,
                }
              : rev
          ),
          auditLog: [...rfi.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void syncRfiRecordToSupabase(updated);
          void insertAuditEventToSupabase(evt);
        }
        return updated;
      }),
    }));
  };

  const startReview: AppContextValue["startReview"] = (rfiId) => {
    if (!currentUser || !currentOrg) return;
    const nowIso = new Date().toISOString();
    setState((s) => ({
      ...s,
      rfis: s.rfis.map((rfi) => {
        if (rfi.id !== rfiId || rfi.status !== "Assigned") return rfi;
        const evt = createAuditEvent({
          rfiId,
          revisionNo: rfi.currentRevision,
          eventType: "Review started",
          actor: currentUser,
          actorRole: currentUser.role,
          actorCompany: currentOrg.name,
        });
        const updated: RfiRecord = {
          ...rfi,
          status: "In Review",
          updatedAt: nowIso,
          revisions: rfi.revisions.map((rev) =>
            rev.revisionNo === rfi.currentRevision
              ? { ...rev, status: "In Review", reviewStartedAt: nowIso }
              : rev
          ),
          auditLog: [...rfi.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void syncRfiRecordToSupabase(updated);
          void insertAuditEventToSupabase(evt);
        }
        return updated;
      }),
    }));
  };

  const recordDecision: AppContextValue["recordDecision"] = (
    rfiId,
    decision,
    officialRemarks,
    qcAttachments = []
  ) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    if (decision !== "Approved" && !officialRemarks.trim()) {
      return { ok: false, error: `Official remarks are required for "${decision}".` };
    }
    const nowIso = new Date().toISOString();
    const actorName = `${currentUser.firstName} ${currentUser.lastName}`;

    setState((s) => ({
      ...s,
      rfis: s.rfis.map((rfi) => {
        if (rfi.id !== rfiId) return rfi;
        const curRev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision);
        if (!curRev) return rfi;

        const evt = createAuditEvent({
          rfiId,
          revisionNo: rfi.currentRevision,
          eventType: "Decision",
          actor: currentUser,
          actorRole: currentUser.role,
          actorCompany: currentOrg.name,
          reason: decision,
          details: officialRemarks.trim() || "Work accepted",
        });

        const updatedCurRev: RfiRevision = {
          ...curRev,
          status: decision,
          decision,
          decidedAt: nowIso,
          decidedBy: actorName,
          officialRemarks: officialRemarks.trim(),
          qcAttachments,
          isLocked: true,
        };

        const revisions = rfi.revisions.map((r) =>
          r.revisionNo === rfi.currentRevision ? updatedCurRev : r
        );

        let nextStatus: RfiStatus = decision;
        let nextRevNo = rfi.currentRevision;

        // Only Returned opens R(n+1) Draft for resubmission; Rejected is final (must start a new RFI)
        if (decision === "Returned") {
          nextRevNo = rfi.currentRevision + 1;
          nextStatus = "Draft";
          revisions.push({
            ...curRev,
            revisionNo: nextRevNo,
            status: "Draft",
            submittedAt: undefined,
            assignedAt: undefined,
            reviewStartedAt: undefined,
            decidedAt: undefined,
            decidedBy: undefined,
            decision: undefined,
            officialRemarks: undefined,
            resubmissionResponse: "",
            summaryOfChanges: "",
            isLocked: false,
          });
        }

        const updated: RfiRecord = {
          ...rfi,
          status: nextStatus,
          currentRevision: nextRevNo,
          updatedAt: nowIso,
          revisions,
          auditLog: [...rfi.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void (async () => {
            const uploadedQc = await Promise.all(
              qcAttachments.map((att) => uploadAttachmentToStorage(rfi.id, att))
            );
            const finalRfi: RfiRecord = {
              ...updated,
              revisions: updated.revisions.map((rev) =>
                rev.revisionNo === rfi.currentRevision
                  ? { ...rev, qcAttachments: uploadedQc }
                  : rev
              ),
            };
            await syncRfiRecordToSupabase(finalRfi);
            await insertAuditEventToSupabase(evt);
          })();
        }
        return updated;
      }),
    }));
    return { ok: true };
  };

  const withdrawRfi: AppContextValue["withdrawRfi"] = (rfiId, reason) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    if (!reason.trim()) return { ok: false, error: "Withdrawal reason is required." };
    const nowIso = new Date().toISOString();
    setState((s) => ({
      ...s,
      rfis: s.rfis.map((rfi) => {
        if (rfi.id !== rfiId) return rfi;
        if (rfi.status !== "Submitted" && rfi.status !== "Assigned") return rfi;
        const evt = createAuditEvent({
          rfiId,
          revisionNo: rfi.currentRevision,
          eventType: "Withdrawn",
          actor: currentUser,
          actorRole: currentUser.role,
          actorCompany: currentOrg.name,
          reason: reason.trim(),
        });
        const updated: RfiRecord = {
          ...rfi,
          status: "Withdrawn",
          updatedAt: nowIso,
          revisions: rfi.revisions.map((r) =>
            r.revisionNo === rfi.currentRevision
              ? { ...r, status: "Withdrawn", withdrawalReason: reason.trim() }
              : r
          ),
          auditLog: [...rfi.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void syncRfiRecordToSupabase(updated);
          void insertAuditEventToSupabase(evt);
        }
        return updated;
      }),
    }));
    return { ok: true };
  };

  const revokeRfi: AppContextValue["revokeRfi"] = (rfiId, reason) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    if (currentUser.role !== "pm_qc") {
      return { ok: false, error: "Only QC-side PM can revoke an approval." };
    }
    if (!reason.trim()) return { ok: false, error: "Revocation reason is required." };
    const nowIso = new Date().toISOString();
    setState((s) => ({
      ...s,
      rfis: s.rfis.map((rfi) => {
        if (rfi.id !== rfiId) return rfi;
        const curRev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision);
        if (!curRev) return rfi;
        const evt = createAuditEvent({
          rfiId,
          revisionNo: rfi.currentRevision,
          eventType: "Revoked",
          actor: currentUser,
          actorRole: currentUser.role,
          actorCompany: currentOrg.name,
          reason: reason.trim(),
        });
        const nextRevNo = rfi.currentRevision + 1;
        const revisions = [
          ...rfi.revisions.map((r) =>
            r.revisionNo === rfi.currentRevision
              ? { ...r, status: "Revoked" as const, revokeReason: reason.trim() }
              : r
          ),
          {
            ...curRev,
            revisionNo: nextRevNo,
            status: "Draft" as const,
            submittedAt: undefined,
            assignedAt: undefined,
            reviewStartedAt: undefined,
            decidedAt: undefined,
            decidedBy: undefined,
            decision: undefined,
            officialRemarks: undefined,
            resubmissionResponse: "",
            isLocked: false,
          },
        ];
        const updated: RfiRecord = {
          ...rfi,
          status: "Draft",
          currentRevision: nextRevNo,
          updatedAt: nowIso,
          revisions,
          auditLog: [...rfi.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void syncRfiRecordToSupabase(updated);
          void insertAuditEventToSupabase(evt);
        }
        return updated;
      }),
    }));
    return { ok: true };
  };

  const addDelegation: AppContextValue["addDelegation"] = (d) => {
    const del: Delegation = { ...d, id: newUuid() };
    setState((s) => ({
      ...s,
      delegations: [...s.delegations, del],
    }));
    const sb = getSupabaseClient();
    if (sb) {
      void sb.from("delegations").insert({
        id: del.id,
        project_id: del.projectId,
        from_person_id: del.fromPersonId,
        to_person_id: del.toPersonId,
        start_date: del.startDate,
        end_date: del.endDate,
      });
    }
  };

  const updateProjectSla: AppContextValue["updateProjectSla"] = (projectId, slaConfig) => {
    setState((s) => ({
      ...s,
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, slaConfig } : p)),
    }));
    const sb = getSupabaseClient();
    if (sb) {
      void sb.from("projects").update({ sla_config: slaConfig }).eq("id", projectId);
    }
  };

  // --- Modules 2-13 State & Supabase Actions ---
  const addSitePhoto: AppContextValue["addSitePhoto"] = (photo) => {
    const rec: SitePhotoRecord = { ...photo, id: newUuid() };
    setState((s) => ({ ...s, sitePhotos: [rec, ...s.sitePhotos] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("site_photos", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        photo_code: rec.photoCode,
        captured_at: rec.capturedAt,
        gps_lat: rec.gpsLat ?? null,
        gps_lng: rec.gpsLng ?? null,
        location_text: rec.locationText,
        wbs_node_id: rec.wbsNodeId ?? null,
        wbs_path: rec.wbsPath,
        stage: rec.stage,
        category: rec.category,
        caption: rec.caption,
        taken_by: rec.takenBy,
        linked_record_type: rec.linkedRecordType ?? null,
        linked_record_ref: rec.linkedRecordRef ?? null,
        is_video: rec.isVideo,
        data_url: rec.dataUrl ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const addProjectDocument: AppContextValue["addProjectDocument"] = (doc) => {
    const rec: ProjectDocumentRecord = { ...doc, id: newUuid() };
    setState((s) => ({ ...s, projectDocuments: [rec, ...s.projectDocuments] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("project_documents", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        doc_no: rec.docNo,
        title: rec.title,
        category: rec.category,
        discipline: rec.discipline,
        revision_no: rec.revisionNo,
        revision_date: rec.revisionDate ?? null,
        status: rec.status,
        submitted_by: rec.submittedBy,
        submitted_at: rec.submittedAt ?? null,
        transmittal_no: rec.transmittalNo ?? null,
        review_due_date: rec.reviewDueDate ?? null,
        review_code: rec.reviewCode ?? null,
        reviewed_by: rec.reviewedBy ?? null,
        reviewed_at: rec.reviewedAt ?? null,
        validity_expiry_date: rec.validityExpiryDate ?? null,
        linked_wbs_path: rec.linkedWbsPath ?? null,
        linked_rfi_number: rec.linkedRfiNumber ?? null,
        access_permission: rec.accessPermission,
        file_name: rec.fileName ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const reviewProjectDocument: AppContextValue["reviewProjectDocument"] = (
    docId,
    reviewCode,
    status
  ) => {
    const reviewer = currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : "PMC";
    const today = new Date().toISOString().slice(0, 10);
    let updated: ProjectDocumentRecord | undefined;
    setState((s) => ({
      ...s,
      projectDocuments: s.projectDocuments.map((d) => {
        if (d.id !== docId) return d;
        updated = { ...d, reviewCode, status, reviewedBy: reviewer, reviewedAt: today };
        return updated;
      }),
    }));
    if (updated && isSupabaseConfigured()) {
      void upsertSuiteRow("project_documents", {
        id: updated.id,
        project_id: updated.projectId,
        doc_no: updated.docNo,
        title: updated.title,
        category: updated.category,
        review_code: reviewCode,
        status,
        reviewed_by: reviewer,
        reviewed_at: today,
      });
    }
  };

  const addSafetyRecord: AppContextValue["addSafetyRecord"] = (recInput) => {
    const rec: SafetyRecord = { ...recInput, id: newUuid() };
    setState((s) => ({ ...s, safetyRecords: [rec, ...s.safetyRecords] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("safety_records", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        checklist_id: rec.checklistId,
        record_date: rec.recordDate,
        inspector_name: rec.inspectorName,
        inspector_role: rec.inspectorRole,
        location_text: rec.locationText,
        wbs_path: rec.wbsPath ?? null,
        checklist_type: rec.checklistType,
        observation: rec.observation,
        severity: rec.severity,
        corrective_action: rec.correctiveAction,
        responsible_person: rec.responsiblePerson,
        target_close_date: rec.targetCloseDate ?? null,
        status: rec.status,
        ptw_no: rec.ptwNo ?? null,
        tbt_topic: rec.tbtTopic ?? null,
        tbt_attendees: rec.tbtAttendees ?? 0,
        incident_summary: rec.incidentSummary ?? null,
        man_hours: rec.manHours ?? 0,
        lti_count: rec.ltiCount ?? 0,
        first_aid_count: rec.firstAidCount ?? 0,
        induction_summary: rec.inductionSummary ?? null,
        equipment_fitness_summary: rec.equipmentFitnessSummary ?? null,
        emergency_drill_summary: rec.emergencyDrillSummary ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const updateSafetyStatus: AppContextValue["updateSafetyStatus"] = (id, status) => {
    let target: SafetyRecord | undefined;
    setState((s) => ({
      ...s,
      safetyRecords: s.safetyRecords.map((r) => {
        if (r.id !== id) return r;
        target = { ...r, status };
        return target;
      }),
    }));
    if (target && isSupabaseConfigured()) {
      void upsertSuiteRow("safety_records", {
        id: target.id,
        project_id: target.projectId,
        checklist_id: target.checklistId,
        status,
      });
    }
  };

  const addContractBoqItem: AppContextValue["addContractBoqItem"] = (itemInput) => {
    const amount = computeBoqAmount(itemInput.contractQty, itemInput.rate);
    const rec: ContractBoqItem = { ...itemInput, amount, id: newUuid() };
    setState((s) => ({ ...s, contractsBoq: [...s.contractsBoq, rec] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("contracts_boq_items", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        contract_no: rec.contractNo,
        contract_title: rec.contractTitle,
        agreement_date: rec.agreementDate ?? null,
        employer_name: rec.employerName,
        pmc_name: rec.pmcName,
        contractor_name: rec.contractorName,
        contract_type: rec.contractType,
        contract_value: rec.contractValue,
        start_date: rec.startDate ?? null,
        completion_date: rec.completionDate ?? null,
        dlp_months: rec.dlpMonths ?? 12,
        boq_item_no: rec.boqItemNo,
        description: rec.description,
        unit: rec.unit,
        contract_qty: rec.contractQty,
        rate: rec.rate,
        amount: rec.amount,
        revised_qty: rec.revisedQty ?? null,
        variation_order_no: rec.variationOrderNo ?? null,
        extra_item_summary: rec.extraItemSummary ?? null,
        escalation_clause: rec.escalationClause ?? null,
        advance_pct: rec.advancePct ?? 0,
        retention_pct: rec.retentionPct ?? 5,
        pbg_summary: rec.pbgSummary ?? null,
        ld_clause: rec.ldClause ?? null,
        subcontractor_summary: rec.subcontractorSummary ?? null,
        eot_summary: rec.eotSummary ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const addQualityCheck: AppContextValue["addQualityCheck"] = (qcInput) => {
    const rec: QualityCheckRecord = { ...qcInput, id: newUuid() };
    setState((s) => ({ ...s, qualityChecks: [rec, ...s.qualityChecks] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("quality_checks", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        test_id: rec.testId,
        check_date: rec.checkDate,
        activity_or_material: rec.activityOrMaterial,
        location_text: rec.locationText,
        wbs_path: rec.wbsPath ?? null,
        test_type: rec.testType,
        applicable_standard: rec.applicableStandard,
        sample_id: rec.sampleId,
        lab_type: rec.labType,
        result_value: rec.resultValue,
        acceptance_criteria: rec.acceptanceCriteria,
        result_status: rec.resultStatus,
        itp_stage: rec.itpStage,
        ncr_no: rec.ncrNo ?? null,
        ncr_root_cause: rec.ncrRootCause ?? null,
        ncr_corrective_action: rec.ncrCorrectiveAction ?? null,
        ncr_closure_date: rec.ncrClosureDate ?? null,
        material_approval_status: rec.materialApprovalStatus ?? null,
        calibration_validity: rec.calibrationValidity ?? null,
        verified_by: rec.verifiedBy ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const closeQualityNcr: AppContextValue["closeQualityNcr"] = (
    id,
    closureDate,
    correctiveAction
  ) => {
    let target: QualityCheckRecord | undefined;
    setState((s) => ({
      ...s,
      qualityChecks: s.qualityChecks.map((q) => {
        if (q.id !== id) return q;
        target = {
          ...q,
          resultStatus: "Pass",
          ncrClosureDate: closureDate,
          ncrCorrectiveAction: correctiveAction ?? q.ncrCorrectiveAction,
        };
        return target;
      }),
    }));
    if (target && isSupabaseConfigured()) {
      void upsertSuiteRow("quality_checks", {
        id: target.id,
        project_id: target.projectId,
        test_id: target.testId,
        activity_or_material: target.activityOrMaterial,
        test_type: target.testType,
        result_status: "Pass",
        ncr_closure_date: closureDate,
        ncr_corrective_action: target.ncrCorrectiveAction ?? null,
      });
    }
  };

  const addIpcBill: AppContextValue["addIpcBill"] = (ipcInput) => {
    const projectBoq = state.contractsBoq.filter((b) => b.projectId === ipcInput.projectId);
    const totalContractValue =
      projectBoq.find((b) => b.contractValue > 0)?.contractValue ||
      projectBoq.reduce((s, b) => s + b.amount, 0);
    const priorBilled = state.ipcBills
      .filter((b) => b.projectId === ipcInput.projectId)
      .reduce((s, b) => s + b.amount, 0);
    const calc = computeIpcMetrics({
      previousQty: ipcInput.previousQty,
      currentQty: ipcInput.currentQty,
      rate: ipcInput.rate,
      materialOnSiteAmount: ipcInput.materialOnSiteAmount,
      deductionsAmount: ipcInput.deductionsAmount,
      totalContractValue,
      priorBilledAmount: priorBilled,
    });
    const rec: IpcBillRecord = { ...ipcInput, ...calc, id: newUuid() };
    setState((s) => ({ ...s, ipcBills: [rec, ...s.ipcBills] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("ipc_bills", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        ipc_no: rec.ipcNo,
        bill_period_start: rec.billPeriodStart ?? null,
        bill_period_end: rec.billPeriodEnd ?? null,
        bill_type: rec.billType,
        boq_item_id: rec.boqItemId ?? null,
        boq_item_ref: rec.boqItemRef,
        previous_qty: rec.previousQty,
        current_qty: rec.currentQty,
        cumulative_qty: rec.cumulativeQty,
        rate: rec.rate,
        amount: rec.amount,
        mb_reference: rec.mbReference ?? null,
        material_on_site_amount: rec.materialOnSiteAmount,
        deductions_amount: rec.deductionsAmount,
        deductions_notes: rec.deductionsNotes ?? null,
        gst_invoice_no: rec.gstInvoiceNo ?? null,
        gstin: rec.gstin ?? null,
        net_payable_amount: rec.netPayableAmount,
        pmc_certified_at: rec.pmcCertifiedAt ?? null,
        client_approved_at: rec.clientApprovedAt ?? null,
        payment_received_at: rec.paymentReceivedAt ?? null,
        utr_number: rec.utrNumber ?? null,
        cumulative_billed_pct: rec.cumulativeBilledPct,
        status: rec.status,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const advanceIpcStatus: AppContextValue["advanceIpcStatus"] = (id, status, utrNumber) => {
    const today = new Date().toISOString().slice(0, 10);
    let target: IpcBillRecord | undefined;
    setState((s) => ({
      ...s,
      ipcBills: s.ipcBills.map((b) => {
        if (b.id !== id) return b;
        target = {
          ...b,
          status,
          pmcCertifiedAt: status === "Certified" ? today : b.pmcCertifiedAt,
          clientApprovedAt: status === "Client Approved" ? today : b.clientApprovedAt,
          paymentReceivedAt: status === "Paid" ? today : b.paymentReceivedAt,
          utrNumber: utrNumber ?? b.utrNumber,
        };
        return target;
      }),
    }));
    if (target && isSupabaseConfigured()) {
      void upsertSuiteRow("ipc_bills", {
        id: target.id,
        project_id: target.projectId,
        ipc_no: target.ipcNo,
        status,
        pmc_certified_at: target.pmcCertifiedAt ?? null,
        client_approved_at: target.clientApprovedAt ?? null,
        payment_received_at: target.paymentReceivedAt ?? null,
        utr_number: target.utrNumber ?? null,
      });
    }
  };

  const addDprEntry: AppContextValue["addDprEntry"] = (dprInput) => {
    const rec: DprEntryRecord = { ...dprInput, id: newUuid() };
    setState((s) => ({ ...s, dprEntries: [rec, ...s.dprEntries] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("dpr_entries", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        report_date: rec.reportDate,
        weather: rec.weather,
        work_hours_lost: rec.workHoursLost,
        wbs_node_id: rec.wbsNodeId ?? null,
        wbs_path: rec.wbsPath,
        location_text: rec.locationText,
        qty_today: rec.qtyToday,
        qty_cumulative: rec.qtyCumulative,
        unit: rec.unit,
        planned_qty_today: rec.plannedQtyToday,
        manpower_summary: rec.manpowerSummary,
        equipment_summary: rec.equipmentSummary,
        material_summary: rec.materialSummary,
        tests_rfis_summary: rec.testsRfisSummary,
        hindrances_summary: rec.hindrancesSummary ?? null,
        safety_summary: rec.safetySummary ?? null,
        visitor_instructions: rec.visitorInstructions ?? null,
        next_day_plan: rec.nextDayPlan ?? null,
        photos_count: rec.photosCount,
        prepared_by: rec.preparedBy,
        verified_by: rec.verifiedBy ?? null,
        status: rec.status,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const verifyDprEntry: AppContextValue["verifyDprEntry"] = (id) => {
    const verifier = currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : "PMC";
    let target: DprEntryRecord | undefined;
    setState((s) => ({
      ...s,
      dprEntries: s.dprEntries.map((d) => {
        if (d.id !== id) return d;
        target = { ...d, status: "Verified", verifiedBy: verifier };
        return target;
      }),
    }));
    if (target && isSupabaseConfigured()) {
      void upsertSuiteRow("dpr_entries", {
        id: target.id,
        project_id: target.projectId,
        status: "Verified",
        verified_by: verifier,
      });
    }
  };

  const compileMonthlyMpr: AppContextValue["compileMonthlyMpr"] = (
    projectId,
    reportingMonth
  ) => {
    const compiled = compileMonthlyMprFromProjectData({
      projectId,
      reportingMonth,
      contractorOrgId: currentOrg?.id,
      schedule: state.scheduleActivities.filter((a) => a.projectId === projectId),
      boqItems: state.contractsBoq.filter((b) => b.projectId === projectId),
      ipcs: state.ipcBills.filter((b) => b.projectId === projectId),
      qualityChecks: state.qualityChecks.filter((q) => q.projectId === projectId),
      safetyRecords: state.safetyRecords.filter((r) => r.projectId === projectId),
      manpowerLogs: state.manpowerLogs.filter((m) => m.projectId === projectId),
      rfis: state.rfis.filter((r) => r.projectId === projectId),
      hindrances: state.hindrances.filter((h) => h.projectId === projectId),
      dprs: state.dprEntries.filter((d) => d.projectId === projectId),
      photos: state.sitePhotos.filter((p) => p.projectId === projectId),
    });
    const rec: MprReportRecord = { ...compiled, id: newUuid() };
    setState((s) => ({ ...s, mprReports: [rec, ...s.mprReports] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("mpr_reports", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        reporting_month: rec.reportingMonth,
        executive_summary: rec.executiveSummary,
        planned_physical_pct: rec.plannedPhysicalPct,
        actual_physical_pct: rec.actualPhysicalPct,
        cumulative_physical_pct: rec.cumulativePhysicalPct,
        billed_amount: rec.billedAmount,
        certified_amount: rec.certifiedAmount,
        paid_amount: rec.paidAmount,
        milestones_summary: rec.milestonesSummary ?? null,
        schedule_variance_pct: rec.scheduleVariancePct,
        delay_reasons: rec.delayReasons ?? null,
        quality_summary: rec.qualitySummary ?? null,
        safety_summary: rec.safetySummary ?? null,
        manpower_equipment_summary: rec.manpowerEquipmentSummary ?? null,
        rfi_summary: rec.rfiSummary ?? null,
        hindrance_summary: rec.hindranceSummary ?? null,
        material_reconciliation: rec.materialReconciliation ?? null,
        cost_to_complete: rec.costToComplete,
        three_month_lookahead: rec.threeMonthLookahead ?? null,
        risk_highlights: rec.riskHighlights ?? null,
        issues_needing_client: rec.issuesNeedingClient ?? null,
        photos_count: rec.photosCount,
        status: rec.status,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const updateMprReport: AppContextValue["updateMprReport"] = (id, patch) => {
    let target: MprReportRecord | undefined;
    setState((s) => ({
      ...s,
      mprReports: s.mprReports.map((m) => {
        if (m.id !== id) return m;
        target = { ...m, ...patch };
        return target;
      }),
    }));
    if (target && isSupabaseConfigured()) {
      void upsertSuiteRow("mpr_reports", {
        id: target.id,
        project_id: target.projectId,
        reporting_month: target.reportingMonth,
        executive_summary: target.executiveSummary,
        status: target.status,
        risk_highlights: target.riskHighlights ?? null,
        issues_needing_client: target.issuesNeedingClient ?? null,
        three_month_lookahead: target.threeMonthLookahead ?? null,
        extra_data: target.extraData,
      });
    }
  };

  const addHindrance: AppContextValue["addHindrance"] = (hInput) => {
    const rec: HindranceRecord = { ...hInput, id: newUuid() };
    setState((s) => ({ ...s, hindrances: [rec, ...s.hindrances] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("hindrances", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        hindrance_no: rec.hindranceNo,
        raised_date: rec.raisedDate,
        category: rec.category,
        location_text: rec.locationText,
        wbs_path: rec.wbsPath ?? null,
        start_date: rec.startDate,
        resolution_date: rec.resolutionDate ?? null,
        days_lost: rec.daysLost,
        responsible_party: rec.responsibleParty,
        description: rec.description,
        critical_path_impact: rec.criticalPathImpact,
        eot_or_cost_claim: rec.eotOrCostClaim ?? null,
        action_taken: rec.actionTaken ?? null,
        next_followup_date: rec.nextFollowupDate ?? null,
        status: rec.status,
        linked_letter_ref: rec.linkedLetterRef ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const updateHindranceStatus: AppContextValue["updateHindranceStatus"] = (
    id,
    status,
    resolutionDate
  ) => {
    let target: HindranceRecord | undefined;
    setState((s) => ({
      ...s,
      hindrances: s.hindrances.map((h) => {
        if (h.id !== id) return h;
        target = { ...h, status, resolutionDate: resolutionDate ?? h.resolutionDate };
        return target;
      }),
    }));
    if (target && isSupabaseConfigured()) {
      void upsertSuiteRow("hindrances", {
        id: target.id,
        project_id: target.projectId,
        hindrance_no: target.hindranceNo,
        category: target.category,
        description: target.description,
        status,
        resolution_date: target.resolutionDate ?? null,
      });
    }
  };

  const addManpowerLog: AppContextValue["addManpowerLog"] = (mpInput) => {
    const manDays = computeManDays(
      mpInput.actualHeadcount,
      mpInput.workingHours,
      mpInput.overtimeHours
    );
    const rec: ManpowerLogRecord = { ...mpInput, manDays, id: newUuid() };
    setState((s) => ({ ...s, manpowerLogs: [rec, ...s.manpowerLogs] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("manpower_logs", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        log_date: rec.logDate,
        contractor_name: rec.contractorName,
        category: rec.category,
        trade: rec.trade,
        planned_headcount: rec.plannedHeadcount,
        actual_headcount: rec.actualHeadcount,
        location_text: rec.locationText,
        working_hours: rec.workingHours,
        overtime_hours: rec.overtimeHours,
        man_days: rec.manDays,
        key_personnel_present: rec.keyPersonnelPresent ?? null,
        compliance_expiry_summary: rec.complianceExpirySummary ?? null,
        skill_cert_summary: rec.skillCertSummary ?? null,
        induction_status: rec.inductionStatus,
        productivity_summary: rec.productivitySummary ?? null,
        verified_by: rec.verifiedBy ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const addScheduleActivity: AppContextValue["addScheduleActivity"] = (actInput) => {
    const rec: ScheduleActivityRecord = { ...actInput, id: newUuid() };
    setState((s) => ({ ...s, scheduleActivities: [...s.scheduleActivities, rec] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("schedule_activities", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        baseline_version: rec.baselineVersion,
        wbs_code: rec.wbsCode,
        activity_id: rec.activityId,
        activity_name: rec.activityName,
        duration_days: rec.durationDays,
        planned_start: rec.plannedStart,
        planned_finish: rec.plannedFinish,
        actual_start: rec.actualStart ?? null,
        actual_finish: rec.actualFinish ?? null,
        predecessor_ref: rec.predecessorRef ?? null,
        planned_pct: rec.plannedPct,
        actual_pct: rec.actualPct,
        weightage_pct: rec.weightagePct,
        is_milestone: rec.isMilestone,
        is_critical_path: rec.isCriticalPath,
        total_float_days: rec.totalFloatDays,
        resource_loading: rec.resourceLoading ?? null,
        revised_version: rec.revisedVersion ?? null,
        working_calendar: rec.workingCalendar ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const updateScheduleProgress: AppContextValue["updateScheduleProgress"] = (
    id,
    actualPct
  ) => {
    let target: ScheduleActivityRecord | undefined;
    setState((s) => ({
      ...s,
      scheduleActivities: s.scheduleActivities.map((a) => {
        if (a.id !== id) return a;
        target = {
          ...a,
          actualPct,
          actualFinish: actualPct >= 100 ? new Date().toISOString().slice(0, 10) : a.actualFinish,
        };
        return target;
      }),
    }));
    if (target && isSupabaseConfigured()) {
      void upsertSuiteRow("schedule_activities", {
        id: target.id,
        project_id: target.projectId,
        activity_id: target.activityId,
        activity_name: target.activityName,
        planned_start: target.plannedStart,
        planned_finish: target.plannedFinish,
        actual_pct: actualPct,
        actual_finish: target.actualFinish ?? null,
      });
    }
  };

  const addMomMeeting: AppContextValue["addMomMeeting"] = (momInput) => {
    const rec: MomMeetingRecord = { ...momInput, id: newUuid() };
    setState((s) => ({ ...s, momMeetings: [rec, ...s.momMeetings] }));
    if (isSupabaseConfigured()) {
      void upsertSuiteRow("mom_meetings", {
        id: rec.id,
        project_id: rec.projectId,
        contractor_org_id: rec.contractorOrgId ?? null,
        mom_no: rec.momNo,
        meeting_date: rec.meetingDate,
        meeting_time: rec.meetingTime,
        venue: rec.venue,
        meeting_type: rec.meetingType,
        attendees: rec.attendees,
        agenda: rec.agenda,
        discussion_points: rec.discussionPoints,
        decisions_taken: rec.decisionsTaken,
        action_items: rec.actionItems,
        carry_over_open_count: rec.carryOverOpenCount,
        next_meeting_date: rec.nextMeetingDate ?? null,
        distribution_list: rec.distributionList ?? null,
        linked_refs: rec.linkedRefs ?? null,
        verified_by: rec.verifiedBy ?? null,
        extra_data: rec.extraData,
      });
    }
    return rec;
  };

  const toggleMomActionStatus: AppContextValue["toggleMomActionStatus"] = (
    momId,
    actionId
  ) => {
    let target: MomMeetingRecord | undefined;
    setState((s) => ({
      ...s,
      momMeetings: s.momMeetings.map((m) => {
        if (m.id !== momId) return m;
        target = {
          ...m,
          actionItems: m.actionItems.map((a) =>
            a.id === actionId
              ? { ...a, status: a.status === "Open" ? "Closed" : "Open" }
              : a
          ),
        };
        return target;
      }),
    }));
    if (target && isSupabaseConfigured()) {
      void upsertSuiteRow("mom_meetings", {
        id: target.id,
        project_id: target.projectId,
        mom_no: target.momNo,
        action_items: target.actionItems,
      });
    }
  };

  const seedProjectWbsFromCatalog: AppContextValue["seedProjectWbsFromCatalog"] = (
    projectId
  ) => {
    const proj = state.projects.find((p) => p.id === projectId);
    if (!proj) return 0;
    const existingNames = new Set(
      state.wbsNodes
        .filter((n) => n.projectId === projectId && n.parentId === null)
        .map((n) => n.name.toLowerCase())
    );
    const catalogNodes = buildWbsNodesFromCatalog(projectId, proj.projectType ?? "commercial", newUuid);
    const addedRoots = catalogNodes.filter(
      (n) => n.parentId === null && !existingNames.has(n.name.toLowerCase())
    );
    const addedRootIds = new Set(addedRoots.map((r) => r.id));
    const finalNodes = catalogNodes.filter(
      (n) => addedRootIds.has(n.id) || (n.parentId && addedRootIds.has(n.parentId))
    );
    if (finalNodes.length > 0) {
      setState((s) => ({ ...s, wbsNodes: [...s.wbsNodes, ...finalNodes] }));
      if (isSupabaseConfigured()) {
        void upsertWbsNodesToSupabase(finalNodes);
      }
    }
    return finalNodes.length;
  };

  const resetDemoData = () => {
    setState(initialState);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        isCloudConnected,
        currentUser,
        currentOrg,
        signIn,
        signInAsPerson,
        signUpWithInvite,
        signOut,
        resetPassword,
        createProject,
        deleteProject,
        addPerson,
        togglePersonStatus,
        toggleProjectMember,
        addWbsNode,
        updateWbsNode,
        deleteWbsNode,
        cloneWbsSubtreeToSiblings,
        updateProjectWbsMode,
        createInviteCode,
        addTemplate,
        createOrUpdateDraftRfi,
        assignRfi,
        startReview,
        recordDecision,
        withdrawRfi,
        revokeRfi,
        addDelegation,
        updateProjectSla,
        addSitePhoto,
        addProjectDocument,
        reviewProjectDocument,
        addSafetyRecord,
        updateSafetyStatus,
        addContractBoqItem,
        addQualityCheck,
        closeQualityNcr,
        addIpcBill,
        advanceIpcStatus,
        addDprEntry,
        verifyDprEntry,
        compileMonthlyMpr,
        updateMprReport,
        addHindrance,
        updateHindranceStatus,
        addManpowerLog,
        addScheduleActivity,
        updateScheduleProgress,
        addMomMeeting,
        toggleMomActionStatus,
        seedProjectWbsFromCatalog,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
