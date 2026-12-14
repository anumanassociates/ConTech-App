"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  ChecklistTemplate,
  CompanyPerson,
  CubeAgeDays,
  CubeAuditEvent,
  CubeEvaluation,
  CubeFinalDecision,
  CubeInvestigation,
  CubeResult,
  CubeSample,
  CubeSettings,
  CubeSpecimen,
  DecisionOutcome,
  Delegation,
  GroupPermissionAction,
  InviteCode,
  Organization,
  PermissionNodeKey,
  Project,
  ProjectGroup,
  ProjectGroupMatrix,
  ProjectMember,
  ProjectModuleKey,
  RfiAttachment,
  RfiComment,
  RfiRecord,
  RfiRevision,
  RfiStatus,
  Tenant,
  UserRole,
  WbsExecutionMode,
  WbsMode,
  WbsNode,
} from "../types";
import {
  buildTemplateWbsNodes,
  computeNextWbsMetadata,
  getWbsChildren,
  getWbsDescendantIds,
  MAX_WBS_DEPTH,
} from "../wbs";
import {
  createAuditEvent,
  getActiveDelegator,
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
import {
  computeCubeStrengthMpa,
  computeDueDateIso,
  CUBE_RULE_VERSION,
  evaluateAgeResult,
  evaluateCoreStrengths,
  evaluateGroupOrSmallPour,
  evaluateThreeCubeSpecimens,
  getGradeSpec,
  isLateTestEntry,
  isSameOrAfterCalendarDay,
} from "../cubeRules";
import {
  fetchCubeDataFromSupabase,
  insertCubeAuditEventToSupabase,
  syncCubeSamplesBatchToSupabase,
  syncCubeSampleToSupabase,
  syncCubeSettingsToSupabase,
} from "../supabase/cubeRepository";
import {
  SEED_CUBE_SAMPLES,
  SEED_CUBE_SETTINGS,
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
  tenant: Tenant | null;
  orgs: Organization[];
  people: CompanyPerson[];
  projects: Project[];
  projectMembers: ProjectMember[];
  projectGroups: ProjectGroup[];
  wbsNodes: WbsNode[];
  templates: ChecklistTemplate[];
  inviteCodes: InviteCode[];
  rfis: RfiRecord[];
  delegations: Delegation[];
  cubeSettings: CubeSettings[];
  cubeSamples: CubeSample[];
  currentUserId: string | null;
}

interface AppContextValue extends AppState {
  isCloudConnected: boolean;
  isHydrated: boolean;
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
  changePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  createProject: (
    p: Omit<Project, "id" | "modules" | "slaConfig" | "pmName" | "wbsMode"> & {
      wbsMode?: WbsMode;
    }
  ) => Promise<{ ok: boolean; project?: Project; error?: string }>;
  deleteProject: (projectId: string) => Promise<{ ok: boolean; error?: string }>;
  addPerson: (
    p: Omit<CompanyPerson, "id">,
    initialPassword?: string
  ) => Promise<{ ok: boolean; message?: string }>;
  updatePerson: (
    personId: string,
    patch: Partial<Omit<CompanyPerson, "id">>,
    newPassword?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  updateCompanyDetails: (patch: {
    name: string;
    address?: string;
    contact?: string;
    logoUrl?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  togglePersonStatus: (personId: string) => Promise<{ ok: boolean; error?: string }>;
  deletePerson: (personId: string) => Promise<{ ok: boolean; error?: string }>;
  toggleProjectMember: (
    projectId: string,
    personId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  assignMemberGroup: (
    projectId: string,
    personId: string,
    groupId: string | null
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleMemberGroup: (
    projectId: string,
    personId: string,
    groupId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  createProjectGroup: (
    group: Omit<ProjectGroup, "id" | "createdAt">
  ) => Promise<{ ok: boolean; group?: ProjectGroup; error?: string }>;
  updateProjectGroup: (
    groupId: string,
    patch: Partial<
      Pick<ProjectGroup, "name" | "description" | "permissions" | "modules" | "matrix">
    >
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteProjectGroup: (groupId: string) => Promise<{ ok: boolean; error?: string }>;
  fetchTemplateGroups: (projectId: string) => Promise<number>;
  hasProjectAccess: (
    projectId: string,
    module: ProjectModuleKey,
    action?: GroupPermissionAction
  ) => boolean;
  hasProjectNodeAccess: (
    projectId: string,
    nodeKey: PermissionNodeKey,
    action?: GroupPermissionAction
  ) => boolean;
  isProjectContractorMember: (projectId: string) => boolean;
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
  }) => Promise<{ ok: boolean; invite?: InviteCode; error?: string }>;
  addTemplate: (t: Omit<ChecklistTemplate, "id">) => void;
  createOrUpdateDraftRfi: (params: {
    projectId: string;
    rfiId?: string;
    revision: Omit<RfiRevision, "revisionNo" | "status" | "isLocked">;
    submitNow: boolean;
  }) => Promise<{ ok: boolean; errors?: string[]; rfi?: RfiRecord }>;
  assignRfi: (
    rfiId: string,
    inspectorId: string,
    reason?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  startReview: (rfiId: string) => Promise<{ ok: boolean; error?: string }>;
  recordDecision: (
    rfiId: string,
    decision: DecisionOutcome,
    officialRemarks: string,
    qcAttachments?: RfiAttachment[]
  ) => Promise<{ ok: boolean; error?: string }>;
  addRfiComment: (rfiId: string, text: string) => Promise<{ ok: boolean; error?: string }>;
  deleteRfi: (rfiId: string) => Promise<{ ok: boolean; error?: string }>;
  withdrawRfi: (rfiId: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
  revokeRfi: (rfiId: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
  addDelegation: (d: Omit<Delegation, "id">) => Promise<{ ok: boolean; error?: string }>;
  updateProjectSla: (projectId: string, slaConfig: Project["slaConfig"]) => Promise<{ ok: boolean; error?: string }>;
  getProjectCubeSettings: (projectId: string) => CubeSettings;
  updateCubeSettings: (projectId: string, patch: Partial<CubeSettings>) => Promise<{ ok: boolean; error?: string }>;
  registerCubeSample: (params: {
    projectId: string;
    contractorOrgId?: string;
    rfiId?: string;
    wbsNodeId?: string;
    wbsPath: string;
    element: string;
    subLocation: string;
    grade: string;
    pourVolumeM3: number;
    mixSource: "RMC Supplier" | "Site Mix";
    supplierName: string;
    challanNo: string;
    cementType: string;
    castingAt: string;
    slumpMm?: number;
    labType: string;
    cubeLabels?: string[];
    castingPhoto?: RfiAttachment;
  }) => Promise<{ ok: boolean; error?: string; sample?: CubeSample }>;
  enterCubeTestResult: (params: {
    sampleId: string;
    ageDays: CubeAgeDays;
    testDate: string;
    labType: string;
    loadsKn?: [number, number, number];
    strengthsMpa?: [number, number, number];
    weightsKg?: [number | undefined, number | undefined, number | undefined];
    attachments: RfiAttachment[];
  }) => Promise<{ ok: boolean; error?: string }>;
  approveCubeCorrection: (params: {
    sampleId: string;
    ageDays: CubeAgeDays;
    reason: string;
    loadsKn?: [number, number, number];
    strengthsMpa?: [number, number, number];
  }) => Promise<{ ok: boolean; error?: string }>;
  orderCubeInvestigation: (
    sampleId: string,
    investigationType: "Core test" | "Non-destructive / Other",
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
  enterCoreResults: (
    sampleId: string,
    coreValues: number[],
    coreReport?: RfiAttachment
  ) => Promise<{ ok: boolean; error?: string }>;
  recordCubeFinalDecision: (
    sampleId: string,
    decision: CubeFinalDecision,
    reason: string,
    consultantAdvice?: RfiAttachment
  ) => Promise<{ ok: boolean; error?: string }>;
  resetDemoData: () => void;
}

function normalizeAppState(raw: AppState): AppState {
  const projects = (raw.projects ?? []).map((p) => ({
    ...p,
    wbsMode: p.wbsMode ?? "hybrid",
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
    projectGroups: raw.projectGroups ?? [],
    wbsNodes,
    cubeSettings: raw.cubeSettings ?? [],
    cubeSamples: raw.cubeSamples ?? [],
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
  tenant: cloudMode
    ? null
    : {
        id: "demo-tenant",
        name: SEED_ORGS[0]?.name ?? "Anuman Associates",
      },
  orgs: cloudMode ? [] : SEED_ORGS,
  people: cloudMode ? [] : SEED_PEOPLE,
  projects: cloudMode ? [] : SEED_PROJECTS,
  projectMembers: cloudMode ? [] : SEED_PROJECT_MEMBERS,
  projectGroups: [],
  wbsNodes: cloudMode ? [] : SEED_WBS,
  templates: cloudMode ? [] : SEED_TEMPLATES,
  inviteCodes: cloudMode ? [] : SEED_INVITE_CODES,
  rfis: cloudMode ? [] : SEED_RFIS,
  delegations: cloudMode ? [] : SEED_DELEGATIONS,
  cubeSettings: cloudMode ? [] : SEED_CUBE_SETTINGS,
  cubeSamples: cloudMode ? [] : SEED_CUBE_SAMPLES,
  currentUserId: cloudMode ? null : "usr-sarah",
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const [isCloudConnected, setIsCloudConnected] = useState(() => isSupabaseConfigured());

  useEffect(() => {
    let active = true;
    async function hydrateCloud() {
      const sb = getSupabaseClient();
      if (!isSupabaseConfigured() || !sb) return;
      setIsCloudConnected(true);
      const userRes = await sb.auth.getUser();
      const authUser = userRes.data.user;
      if (!authUser) {
        if (active) {
          setState({ ...initialState, currentUserId: null });
          setHydrated(true);
        }
        return;
      }
      const [cloudData, cubeData] = await Promise.all([
        fetchAllAppDataFromSupabase(),
        fetchCubeDataFromSupabase(),
      ]);
      if (active && cloudData) {
        const matched = cloudData.people.find(
          (p) =>
            p.status === "Active" &&
            p.email.toLowerCase() === (authUser.email ?? "").toLowerCase()
        );
        if (!matched) {
          await sb.auth.signOut();
          setState({ ...initialState, currentUserId: null });
          setHydrated(true);
          return;
        }
        setState((prev) => ({
          ...prev,
          ...cloudData,
          ...(cubeData ?? { cubeSettings: [], cubeSamples: [] }),
          currentUserId: matched.id,
        }));
      }
      if (active) setHydrated(true);
    }

    async function init() {
      const sb = getSupabaseClient();
      if (isSupabaseConfigured() && sb) {
        // Ensure legacy full-state cloud dump is wiped from localStorage
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
        await hydrateCloud();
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
    void init();

    const sb = getSupabaseClient();
    const authSub =
      isSupabaseConfigured() && sb
        ? sb.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT") {
              setState({ ...initialState, currentUserId: null });
            } else if (event === "TOKEN_REFRESHED") {
              void hydrateCloud();
            }
          }).data.subscription
        : null;

    let lastSyncAt = Date.now();
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastSyncAt < 10_000) return;
      lastSyncAt = now;
      if (isSupabaseConfigured()) {
        void hydrateCloud();
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityOrFocus);
      document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    }

    return () => {
      active = false;
      authSub?.unsubscribe();
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityOrFocus);
        document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      }
    };
  }, []);

  useEffect(() => {
    if (!hydrated || isSupabaseConfigured()) return;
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
      // Bind auth_user_id atomically via SECURITY DEFINER RPC, then fetch fresh cloud state
      await sb.rpc("link_my_auth_person").then(
        () => undefined,
        () => undefined
      );
      const [fresh, cubeFresh] = await Promise.all([
        fetchAllAppDataFromSupabase(),
        fetchCubeDataFromSupabase(),
      ]);

      if (!fresh) {
        const { data: directPerson, error: directErr } = await sb
          .from("company_people")
          .select("*")
          .ilike("email", cleanEmail)
          .maybeSingle();
        await sb.auth.signOut();
        return {
          ok: false,
          error: directErr
            ? `Database access error: ${directErr.message}`
            : directPerson
              ? "Signed in to Auth, but failed to load project workspace data. Please retry or check Supabase migrations."
              : "Your email is not registered in Company People. Contact your Admin.",
        };
      }

      const found = fresh.people.find(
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

      setState((s) => ({
        ...s,
        ...(fresh ?? {}),
        ...(cubeFresh ?? {}),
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

    if (isSupabaseConfigured() && sb) {
      const resp = await fetch("/api/auth/redeem-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteCode: inviteCode.trim(),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          password,
        }),
      });
      const result = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        needsVerification?: boolean;
      };
      if (!result.ok) {
        return { ok: false, error: result.error ?? "Invite sign up failed." };
      }
      if (!result.needsVerification) {
        await signIn(cleanEmail, password);
      }
      return { ok: true, needsVerification: Boolean(result.needsVerification) };
    }

    // Local demo mode fallback
    const codeObj = state.inviteCodes.find(
      (c) =>
        c.code.toUpperCase() === inviteCode.trim().toUpperCase() &&
        !c.usedByEmail &&
        new Date(c.expiresAt).getTime() > Date.now()
    );
    if (!codeObj) {
      return { ok: false, error: "Invalid, expired, or already-used invite code." };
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
      designation: codeObj.role === "contractor_engineer" ? "Engineer" : "Staff",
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
    setState((s) => ({
      ...s,
      people: [...s.people, newPerson],
      projectMembers: [...s.projectMembers, newMember],
      inviteCodes: s.inviteCodes.map((c) =>
        c.id === codeObj.id ? { ...c, usedByEmail: cleanEmail } : c
      ),
      currentUserId: newId,
    }));
    return { ok: true, needsVerification: false };
  };

  const signOut: AppContextValue["signOut"] = async () => {
    const sb = getSupabaseClient();
    if (sb) await sb.auth.signOut();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    if (isSupabaseConfigured()) {
      setState({ ...initialState, currentUserId: null });
    } else {
      setState((s) => ({ ...s, currentUserId: null }));
    }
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

  const changePassword: AppContextValue["changePassword"] = async (newPassword) => {
    const clean = newPassword.trim();
    if (clean.length < 6) {
      return { ok: false, error: "Password must be at least 6 characters." };
    }
    const sb = getSupabaseClient();
    if (!isSupabaseConfigured() || !sb) {
      return { ok: false, error: "Changing password requires live Supabase Auth." };
    }
    const { error } = await sb.auth.updateUser({ password: clean });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const createProject: AppContextValue["createProject"] = async (p) => {
    if (currentUser?.role !== "admin") {
      return { ok: false, error: "Only Admin can create projects." };
    }
    if (p.endDate < p.startDate) {
      return { ok: false, error: "Project end date must be on or after start date." };
    }
    const projId = newUuid();
    const tenantId = currentUser.tenantId ?? state.tenant?.id;
    const proj: Project = {
      ...p,
      tenantId,
      wbsMode: p.wbsMode ?? "hybrid",
      id: projId,
      pmName: currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : "Admin",
      modules: ["Design", "Execution", "Daily Log", "Quality", "Safety"],
      slaConfig: {
        assignmentHours: 4,
        reviewHours: 24,
        nearBreachHours: 2,
        noticePeriodHours: 24,
      },
    };
    const templateNodes = buildTemplateWbsNodes(proj.id, proj.scheduleType, newUuid);
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.from("projects").insert({
        id: proj.id,
        tenant_id: tenantId,
        code: proj.code,
        name: proj.name,
        client_name: proj.clientName,
        location: proj.location,
        currency: proj.currency,
        schedule_type: proj.scheduleType,
        wbs_mode: proj.wbsMode,
        start_date: proj.startDate,
        end_date: proj.endDate,
        pm_name: proj.pmName,
        modules: proj.modules,
        sla_config: proj.slaConfig,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      if (templateNodes.length > 0) {
        const wbsRes = await upsertWbsNodesToSupabase(templateNodes);
        if (!wbsRes.ok) {
          return { ok: false, error: wbsRes.error };
        }
      }
    }
    setState((s) => ({
      ...s,
      projects: [proj, ...s.projects],
      wbsNodes: [...s.wbsNodes, ...templateNodes],
    }));
    return { ok: true, project: proj };
  };

  const deleteProject: AppContextValue["deleteProject"] = async (projectId) => {
    if (currentUser?.role !== "admin") {
      return { ok: false, error: "Only Admin can delete projects." };
    }
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.from("projects").delete().eq("id", projectId);
      if (error) return { ok: false, error: error.message };
    }
    setState((s) => ({
      ...s,
      projects: s.projects.filter((p) => p.id !== projectId),
    }));
    return { ok: true };
  };

  const addPerson: AppContextValue["addPerson"] = async (p, initialPassword) => {
    if (currentUser?.role !== "admin") {
      return { ok: false, message: "Only Admin can add company people." };
    }
    const tenantId = currentUser.tenantId ?? state.tenant?.id;
    const person: CompanyPerson = { ...p, tenantId, id: newUuid() };
    const sb = getSupabaseClient();
    if (sb) {
      const { error: dbErr } = await sb.from("company_people").insert({
        id: person.id,
        tenant_id: tenantId,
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

      try {
        const sessionRes = await sb.auth.getSession();
        const accessToken = sessionRes.data.session?.access_token;
        const redirectTo =
          typeof window !== "undefined"
            ? `${window.location.origin}/auth/set-password`
            : undefined;
        const resp = await fetch("/api/admin/invite-user", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({
            email: person.email.trim().toLowerCase(),
            firstName: person.firstName,
            lastName: person.lastName,
            password: initialPassword?.trim() || undefined,
            redirectTo,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          invited?: boolean;
          authUserId?: string;
          message?: string;
          error?: string;
        };
        if (!resp.ok || !data.invited) {
          // Roll back directory insert so broken login-less rows aren't left behind
          await sb.from("company_people").delete().eq("id", person.id);
          setState((s) => ({
            ...s,
            people: s.people.filter((existing) => existing.id !== person.id),
          }));
          return {
            ok: false,
            message:
              data.message ??
              data.error ??
              "Could not create authentication login for this person.",
          };
        }
        if (data.authUserId) {
          await sb
            .from("company_people")
            .update({ auth_user_id: data.authUserId })
            .eq("id", person.id);
        }
        return { ok: true, message: data.message };
      } catch (err) {
        await sb.from("company_people").delete().eq("id", person.id);
        setState((s) => ({
          ...s,
          people: s.people.filter((existing) => existing.id !== person.id),
        }));
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : "Network error while creating authentication account.",
        };
      }
    }
    setState((s) => ({ ...s, people: [...s.people, person] }));
    return { ok: true, message: "Person added to directory." };
  };

  const updatePerson: AppContextValue["updatePerson"] = async (
    personId,
    patch,
    newPassword
  ) => {
    if (currentUser?.role !== "admin") {
      return { ok: false, error: "Only Admin can edit company people." };
    }
    const cleanEmail = patch.email ? patch.email.trim().toLowerCase() : undefined;
    const cleanPassword = newPassword?.trim() ? newPassword.trim() : undefined;
    const sb = getSupabaseClient();
    if (sb) {
      if (cleanEmail || cleanPassword) {
        const sessionRes = await sb.auth.getSession();
        const accessToken = sessionRes.data.session?.access_token;
        const apiRes = await fetch("/api/admin/users", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({
            personId,
            ...(cleanEmail ? { email: cleanEmail } : {}),
            ...(cleanPassword ? { newPassword: cleanPassword } : {}),
          }),
        });
        if (!apiRes.ok) {
          const apiBody = (await apiRes.json().catch(() => ({}))) as { error?: string };
          if (cleanPassword) {
            return {
              ok: false,
              error: apiBody.error ?? "Failed to update user password.",
            };
          }
        }
      }
      const dbPatch: Record<string, unknown> = {};
      if (patch.orgId !== undefined) dbPatch.org_id = patch.orgId;
      if (patch.employeeId !== undefined) dbPatch.employee_id = patch.employeeId;
      if (patch.firstName !== undefined) dbPatch.first_name = patch.firstName;
      if (patch.lastName !== undefined) dbPatch.last_name = patch.lastName;
      if (patch.phone !== undefined) dbPatch.phone = patch.phone;
      if (cleanEmail !== undefined) dbPatch.email = cleanEmail;
      if (patch.designation !== undefined) dbPatch.designation = patch.designation;
      if (patch.department !== undefined) dbPatch.department = patch.department;
      if (patch.role !== undefined) dbPatch.role = patch.role;
      if (patch.status !== undefined) dbPatch.status = patch.status;
      const { error } = await sb
        .from("company_people")
        .update(dbPatch)
        .eq("id", personId);
      if (error) {
        return { ok: false, error: error.message };
      }
    }
    setState((s) => ({
      ...s,
      people: s.people.map((p) =>
        p.id === personId
          ? { ...p, ...patch, email: cleanEmail ?? p.email }
          : p
      ),
    }));
    return { ok: true };
  };

  const updateCompanyDetails: AppContextValue["updateCompanyDetails"] = async (
    patch
  ) => {
    if (currentUser?.role !== "admin") {
      return { ok: false, error: "Only Admin can update company details." };
    }
    const sb = getSupabaseClient();
    const targetTenantId = state.tenant?.id ?? currentUser.tenantId;
    let logoPath = state.tenant?.logoPath;
    let displayLogoUrl = patch.logoUrl;

    if (sb && targetTenantId) {
      if (patch.logoUrl === undefined) {
        logoPath = undefined;
      } else if (patch.logoUrl.startsWith("data:")) {
        try {
          const uploaded = await uploadAttachmentToStorage(
            `${targetTenantId}/company`,
            {
              id: "company-logo",
              name: "company-logo.png",
              type: "image/png",
              dataUrl: patch.logoUrl,
              uploadedAt: new Date().toISOString(),
              uploadedBy: `${currentUser.firstName} ${currentUser.lastName}`,
            }
          );
          logoPath = uploaded.storagePath;
          displayLogoUrl = uploaded.dataUrl;
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : "Logo upload failed.",
          };
        }
      }

      const { error } = await sb
        .from("tenants")
        .update({
          name: patch.name.trim() || state.tenant?.name || "Company",
          address: patch.address?.trim() ?? null,
          contact: patch.contact?.trim() ?? null,
          logo_path: logoPath ?? null,
          logo_url: logoPath ? null : (patch.logoUrl ?? null),
        })
        .eq("id", targetTenantId);
      if (error) {
        return { ok: false, error: error.message };
      }
    }

    setState((s) => ({
      ...s,
      tenant: s.tenant
        ? {
            ...s.tenant,
            name: patch.name.trim() || s.tenant.name,
            address: patch.address?.trim() ?? s.tenant.address,
            contact: patch.contact?.trim() ?? s.tenant.contact,
            logoUrl: displayLogoUrl,
            logoPath,
          }
        : {
            id: targetTenantId ?? "demo-tenant",
            name: patch.name.trim() || "Company",
            address: patch.address?.trim(),
            contact: patch.contact?.trim(),
            logoUrl: displayLogoUrl,
            logoPath,
          },
    }));
    return { ok: true };
  };

  const togglePersonStatus: AppContextValue["togglePersonStatus"] = async (personId) => {
    if (currentUser?.role !== "admin") {
      return { ok: false, error: "Only Admin can change user status." };
    }
    const target = state.people.find((p) => p.id === personId);
    const nextStatus = target?.status === "Active" ? "In-Active" : "Active";
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
        .from("company_people")
        .update({ status: nextStatus })
        .eq("id", personId);
      if (error) return { ok: false, error: error.message };
      if (nextStatus === "In-Active") {
        const sessionRes = await sb.auth.getSession();
        const accessToken = sessionRes.data.session?.access_token;
        await fetch("/api/admin/users", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({ personId, status: nextStatus }),
        });
      }
    }
    setState((s) => ({
      ...s,
      people: s.people.map((p) =>
        p.id === personId ? { ...p, status: nextStatus } : p
      ),
    }));
    return { ok: true };
  };

  const deletePerson: AppContextValue["deletePerson"] = async (personId) => {
    if (currentUser?.role !== "admin") {
      return { ok: false, error: "Only Admin can delete company people." };
    }
    if (personId === currentUser.id) {
      return { ok: false, error: "You cannot delete your own Admin account." };
    }
    const sb = getSupabaseClient();
    if (sb) {
      const sessionRes = await sb.auth.getSession();
      const accessToken = sessionRes.data.session?.access_token;
      const resp = await fetch(`/api/admin/users?personId=${encodeURIComponent(personId)}`, {
        method: "DELETE",
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      });
      if (!resp.ok) {
        const body = (await resp.json().catch(() => ({}))) as { error?: string };
        return { ok: false, error: body.error ?? "Failed to delete person." };
      }
    }
    setState((s) => ({
      ...s,
      people: s.people.filter((p) => p.id !== personId),
      projectMembers: s.projectMembers.filter((m) => m.personId !== personId),
    }));
    return { ok: true };
  };

  const toggleProjectMember: AppContextValue["toggleProjectMember"] = async (
    projectId,
    personId
  ) => {
    const sb = getSupabaseClient();
    const existing = state.projectMembers.find(
      (m) => m.projectId === projectId && m.personId === personId
    );
    const person = state.people.find((p) => p.id === personId);
    const nextMember: ProjectMember = existing
      ? { ...existing, active: !existing.active }
      : {
          id: newUuid(),
          projectId,
          personId,
          role: person?.role ?? "employee",
          discipline: person?.discipline,
          active: true,
        };

    setState((s) => ({
      ...s,
      projectMembers: existing
        ? s.projectMembers.map((m) => (m.id === existing.id ? nextMember : m))
        : [...s.projectMembers, nextMember],
    }));

    if (sb) {
      if (existing) {
        const { error } = await sb
          .from("project_members")
          .update({ active: nextMember.active })
          .eq("id", existing.id);
        if (error) {
          console.error("project_members update error:", error.message);
          return { ok: false, error: error.message };
        }
      } else {
        const baseInsert: Record<string, unknown> = {
          id: nextMember.id,
          project_id: nextMember.projectId,
          person_id: nextMember.personId,
          role: nextMember.role,
          discipline: nextMember.discipline ?? null,
          active: true,
        };
        const { error } = await sb.from("project_members").insert(baseInsert);
        if (error) {
          console.error("project_members insert error:", error.message);
          return { ok: false, error: error.message };
        }
      }
    }
    return { ok: true };
  };

  const assignMemberGroup: AppContextValue["assignMemberGroup"] = async (
    projectId,
    personId,
    groupId
  ) => {
    const sb = getSupabaseClient();
    const existing = state.projectMembers.find(
      (m) => m.projectId === projectId && m.personId === personId
    );
    const person = state.people.find((p) => p.id === personId);
    const nextMember: ProjectMember = existing
      ? { ...existing, groupId: groupId ?? undefined, active: true }
      : {
          id: newUuid(),
          projectId,
          personId,
          role: person?.role ?? "employee",
          groupId: groupId ?? undefined,
          discipline: person?.discipline,
          active: true,
        };

    setState((s) => ({
      ...s,
      projectMembers: existing
        ? s.projectMembers.map((m) => (m.id === existing.id ? nextMember : m))
        : [...s.projectMembers, nextMember],
    }));

    if (sb) {
      if (existing) {
        const { error } = await sb
          .from("project_members")
          .update({ group_id: groupId, active: true })
          .eq("id", existing.id);
        if (error) {
          console.error("assignMemberGroup update error:", error.message);
          return { ok: false, error: error.message };
        }
      } else {
        const { error } = await sb.from("project_members").insert({
          id: nextMember.id,
          project_id: nextMember.projectId,
          person_id: nextMember.personId,
          role: nextMember.role,
          group_id: groupId,
          discipline: nextMember.discipline ?? null,
          active: true,
        });
        if (error) {
          console.error("assignMemberGroup insert error:", error.message);
          return { ok: false, error: error.message };
        }
      }
    }
    return { ok: true };
  };

  const toggleMemberGroup: AppContextValue["toggleMemberGroup"] = async (
    projectId,
    personId,
    groupId
  ) => {
    const sb = getSupabaseClient();
    const existing = state.projectMembers.find(
      (m) => m.projectId === projectId && m.personId === personId
    );
    const person = state.people.find((p) => p.id === personId);
    const currentGroupIds =
      existing?.groupIds && existing.groupIds.length > 0
        ? existing.groupIds
        : existing?.groupId
          ? [existing.groupId]
          : [];
    const hasGroup = currentGroupIds.includes(groupId);
    const nextGroupIds = hasGroup
      ? currentGroupIds.filter((id) => id !== groupId)
      : [...currentGroupIds, groupId];
    const primaryGroupId = nextGroupIds[0] ?? undefined;

    const nextMember: ProjectMember = existing
      ? {
          ...existing,
          groupIds: nextGroupIds,
          groupId: primaryGroupId,
          active: true,
        }
      : {
          id: newUuid(),
          projectId,
          personId,
          role: person?.role ?? "employee",
          groupIds: nextGroupIds,
          groupId: primaryGroupId,
          discipline: person?.discipline,
          active: true,
        };

    setState((s) => ({
      ...s,
      projectMembers: existing
        ? s.projectMembers.map((m) => (m.id === existing.id ? nextMember : m))
        : [...s.projectMembers, nextMember],
    }));

    if (sb) {
      if (existing) {
        const { error } = await sb
          .from("project_members")
          .update({
            group_ids: nextGroupIds,
            group_id: primaryGroupId ?? null,
            active: true,
          })
          .eq("id", existing.id);
        if (error) {
          console.error("toggleMemberGroup update error:", error.message);
          return { ok: false, error: error.message };
        }
      } else {
        const { error } = await sb.from("project_members").insert({
          id: nextMember.id,
          project_id: nextMember.projectId,
          person_id: nextMember.personId,
          role: nextMember.role,
          group_ids: nextGroupIds,
          group_id: primaryGroupId ?? null,
          discipline: nextMember.discipline ?? null,
          active: true,
        });
        if (error) {
          console.error("toggleMemberGroup insert error:", error.message);
          return { ok: false, error: error.message };
        }
      }
    }
    return { ok: true };
  };

  const createProjectGroup: AppContextValue["createProjectGroup"] = async (group) => {
    const newGroup: ProjectGroup = {
      ...group,
      id: newUuid(),
      createdAt: new Date().toISOString(),
    };
    setState((s) => ({
      ...s,
      projectGroups: [...s.projectGroups, newGroup],
    }));
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.from("project_groups").insert({
        id: newGroup.id,
        project_id: newGroup.projectId,
        name: newGroup.name,
        description: newGroup.description ?? null,
        permissions: newGroup.permissions,
        modules: newGroup.modules,
        matrix: newGroup.matrix ?? {},
      });
      if (error) {
        console.error("project_groups insert error:", error.message);
        return { ok: false, group: newGroup, error: error.message };
      }
    }
    return { ok: true, group: newGroup };
  };

  const updateProjectGroup: AppContextValue["updateProjectGroup"] = async (
    groupId,
    patch
  ) => {
    setState((s) => ({
      ...s,
      projectGroups: s.projectGroups.map((g) =>
        g.id === groupId ? { ...g, ...patch } : g
      ),
    }));
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
        .from("project_groups")
        .update(patch)
        .eq("id", groupId);
      if (error) {
        console.error("project_groups update error:", error.message);
        return { ok: false, error: error.message };
      }
    }
    return { ok: true };
  };

  const deleteProjectGroup: AppContextValue["deleteProjectGroup"] = async (groupId) => {
    setState((s) => ({
      ...s,
      projectGroups: s.projectGroups.filter((g) => g.id !== groupId),
      projectMembers: s.projectMembers.map((m) => ({
        ...m,
        groupId: m.groupId === groupId ? undefined : m.groupId,
        groupIds: (m.groupIds ?? []).filter((id) => id !== groupId),
      })),
    }));
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.from("project_groups").delete().eq("id", groupId);
      if (error) {
        console.error("project_groups delete error:", error.message);
        return { ok: false, error: error.message };
      }
    }
    return { ok: true };
  };

  const fetchTemplateGroups: AppContextValue["fetchTemplateGroups"] = async (
    projectId
  ) => {
    const existingNames = new Set(
      state.projectGroups
        .filter((g) => g.projectId === projectId)
        .map((g) => g.name.toLowerCase())
    );
    const templates: Omit<ProjectGroup, "id" | "createdAt">[] = [
      {
        projectId,
        name: "QC PM",
        description: "QC Project Manager — assign tasks, review RFIs, manage setup",
        permissions: { create: true, view: true, edit: true, delete: true, admin: true },
        modules: { projectSetup: true, rfi: true, cube: true, qcQueue: true },
      },
      {
        projectId,
        name: "QC Engineer",
        description: "Site QC Inspector — inspect RFIs, log Cube tests, view queue",
        permissions: { create: true, view: true, edit: true, delete: false, admin: false },
        modules: { projectSetup: false, rfi: true, cube: true, qcQueue: true },
      },
      {
        projectId,
        name: "Contractor",
        description: "Site Contractor — raise & resubmit RFIs, view Cube status",
        permissions: { create: true, view: true, edit: true, delete: false, admin: false },
        modules: { projectSetup: false, rfi: true, cube: true, qcQueue: false },
      },
      {
        projectId,
        name: "Management / Viewer",
        description: "Read-only access to RFI and Cube dashboards",
        permissions: { create: false, view: true, edit: false, delete: false, admin: false },
        modules: { projectSetup: false, rfi: true, cube: true, qcQueue: false },
      },
    ];
    let added = 0;
    for (const tpl of templates) {
      if (!existingNames.has(tpl.name.toLowerCase())) {
        await createProjectGroup(tpl);
        added += 1;
      }
    }
    return added;
  };

  const checkMemberGroupsForNode = (
    projectId: string,
    member: ProjectMember,
    nodeKey: PermissionNodeKey,
    action: GroupPermissionAction
  ): boolean => {
    const groupIds =
      member.groupIds && member.groupIds.length > 0
        ? member.groupIds
        : member.groupId
          ? [member.groupId]
          : [];

    if (groupIds.length > 0) {
      const memberGroups = state.projectGroups.filter((g) =>
        groupIds.includes(g.id)
      );
      if (memberGroups.length > 0) {
        return memberGroups.some((grp) => {
          const m = grp.matrix as ProjectGroupMatrix | undefined;
          if (m && Object.keys(m).length > 0) {
            const p = m[nodeKey];
            if (!p) return false;
            return Boolean(p.admin || p[action]);
          }
          const legacyMod: ProjectModuleKey = nodeKey.startsWith("projectSetup")
            ? "projectSetup"
            : nodeKey === "quality.rfi"
              ? "rfi"
              : nodeKey === "quality.cube"
                ? "cube"
                : "qcQueue";
          if (!grp.modules[legacyMod]) return false;
          if (grp.permissions.admin) return true;
          return Boolean(grp.permissions[action]);
        });
      }
    }

    if (member.role === "pm_qc" || member.role === "qc_lead") return true;
    if (member.role === "qc_inspector") {
      return !nodeKey.startsWith("projectSetup") && action !== "delete" && action !== "admin";
    }
    if (member.role === "contractor_engineer" || member.role === "pm_contractor") {
      return (
        (nodeKey === "quality.rfi" ||
          nodeKey === "quality.cube" ||
          nodeKey === "dashboard.analytics") &&
        action !== "delete" &&
        action !== "admin"
      );
    }
    return (
      (nodeKey === "quality.rfi" ||
        nodeKey === "quality.cube" ||
        nodeKey === "dashboard.analytics") &&
      action === "view"
    );
  };

  const hasProjectNodeAccess: AppContextValue["hasProjectNodeAccess"] = (
    projectId,
    nodeKey,
    action = "view"
  ) => {
    if (!currentUser || currentUser.status !== "Active") return false;
    if (currentUser.role === "admin") return true;

    const directMember = state.projectMembers.find(
      (m) => m.projectId === projectId && m.personId === currentUser.id && m.active
    );
    if (directMember && checkMemberGroupsForNode(projectId, directMember, nodeKey, action)) {
      return true;
    }

    // Check active QC delegation
    const delegator = getActiveDelegator(
      projectId,
      currentUser.id,
      state.delegations,
      state.people
    );
    if (delegator) {
      const delegatorMember = state.projectMembers.find(
        (m) => m.projectId === projectId && m.personId === delegator.id && m.active
      );
      if (
        delegatorMember &&
        checkMemberGroupsForNode(projectId, delegatorMember, nodeKey, action)
      ) {
        return true;
      }
    }
    return false;
  };

  const hasProjectAccess: AppContextValue["hasProjectAccess"] = (
    projectId,
    module,
    action = "view"
  ) => {
    if (module === "projectSetup") {
      return (
        hasProjectNodeAccess(projectId, "projectSetup.wbs", action) ||
        hasProjectNodeAccess(projectId, "projectSetup.people", action) ||
        hasProjectNodeAccess(projectId, "projectSetup.qualitySla", action)
      );
    }
    const key: PermissionNodeKey =
      module === "rfi"
        ? "quality.rfi"
        : module === "cube"
          ? "quality.cube"
          : "quality.qcQueue";
    return hasProjectNodeAccess(projectId, key, action);
  };

  const isProjectContractorMember: AppContextValue["isProjectContractorMember"] = (
    projectId
  ) => {
    if (!currentUser) return false;
    if (currentUser.role === "admin") return false;
    if (
      currentUser.role === "contractor_engineer" ||
      currentUser.role === "pm_contractor"
    ) {
      return true;
    }
    const member = state.projectMembers.find(
      (m) => m.projectId === projectId && m.personId === currentUser.id && m.active
    );
    if (!member) return false;
    const gIds =
      member.groupIds && member.groupIds.length > 0
        ? member.groupIds
        : member.groupId
          ? [member.groupId]
          : [];
    const groups = state.projectGroups.filter((g) => gIds.includes(g.id));
    if (groups.length === 0) return false;
    // Isolated as contractor if assigned strictly to contractor group(s) and no QC/queue group
    const hasContractorGrp = groups.some((g) => /contractor/i.test(g.name));
    const hasQcGrp = groups.some(
      (g) =>
        /qc|pm|admin|management|viewer/i.test(g.name) ||
        Boolean(g.matrix?.["quality.qcQueue"]?.view || g.modules?.qcQueue)
    );
    return hasContractorGrp && !hasQcGrp;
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

  const createInviteCode: AppContextValue["createInviteCode"] = async (params) => {
    if (!params.projectId || !params.orgId) {
      return { ok: false, error: "Select both an organization and a project first." };
    }
    const prefix =
      params.role === "admin"
        ? "ADM"
        : params.role === "contractor_engineer"
          ? "CTR"
          : "EMP";
    const codeStr = `${prefix}-${Math.random()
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
      const { error } = await sb.from("invite_codes").insert({
        id: inv.id,
        tenant_id: currentUser?.tenantId ?? state.tenant?.id,
        code: inv.code,
        project_id: inv.projectId,
        org_id: inv.orgId,
        role: inv.role,
        discipline: inv.discipline ?? null,
        created_at: inv.createdAt,
        expires_at: inv.expiresAt,
      });
      if (error) {
        console.error("invite_codes insert error:", error.message);
        return { ok: false, invite: inv, error: error.message };
      }
    }
    return { ok: true, invite: inv };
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

  const createOrUpdateDraftRfi: AppContextValue["createOrUpdateDraftRfi"] = async ({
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

    if (!existing && !hasProjectNodeAccess(projectId, "quality.rfi", "create")) {
      return { ok: false, errors: ["You do not have permission to create RFIs."] };
    }
    if (existing && !hasProjectNodeAccess(projectId, "quality.rfi", "edit")) {
      return { ok: false, errors: ["You do not have permission to edit RFIs."] };
    }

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
    const isCloud = isSupabaseConfigured();
    const localNumber = `RFI-${String(417 + state.rfis.length).padStart(4, "0")}`;
    let finalRfiNumber = existing ? existing.rfiNumber : isCloud ? "AUTO" : localNumber;

    let finalAttachments = candidateRev.attachments;
    if (isCloud) {
      try {
        const tenantPrefix = currentUser.tenantId ?? state.tenant?.id ?? "default";
        finalAttachments = await Promise.all(
          candidateRev.attachments.map((att) =>
            uploadAttachmentToStorage(`${tenantPrefix}/${projectId}/rfis/${targetId}`, att)
          )
        );
      } catch (err) {
        return {
          ok: false,
          errors: [err instanceof Error ? err.message : "Failed to upload attachment."],
        };
      }
    }

    const syncedRev: RfiRevision = { ...candidateRev, attachments: finalAttachments };
    const evt = createAuditEvent({
      rfiId: targetId,
      revisionNo: revNo,
      eventType: submitNow ? "Submitted" : "Draft created",
      actor: currentUser,
      actorRole: currentUser.role,
      actorCompany: currentOrg.name,
      details: submitNow
        ? `R${revNo} submitted to ${syncedRev.discipline} queue`
        : `R${revNo} draft saved`,
    });

    const baseRfi: RfiRecord = existing
      ? {
          ...existing,
          status: syncedRev.status,
          updatedAt: nowIso,
          revisions: existing.revisions.map((r) =>
            r.revisionNo === revNo ? syncedRev : r
          ),
          auditLog: [...existing.auditLog, evt],
        }
      : {
          id: targetId,
          projectId,
          rfiNumber: finalRfiNumber,
          contractorOrgId: currentOrg.id,
          contractorOrgName: currentOrg.name,
          createdByPersonId: currentUser.id,
          createdByName: `${currentUser.firstName} ${currentUser.lastName}`,
          currentRevision: 1,
          status: syncedRev.status,
          revisions: [syncedRev],
          auditLog: [evt],
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    if (isCloud) {
      const syncRes = await syncRfiRecordToSupabase(baseRfi);
      if (!syncRes.ok) {
        return { ok: false, errors: [syncRes.error ?? "Failed to save RFI to database."] };
      }
      if (syncRes.rfiNumber) finalRfiNumber = syncRes.rfiNumber;
      const auditRes = await insertAuditEventToSupabase(evt);
      if (!auditRes.ok) {
        console.error("Audit log insert warning:", auditRes.error);
      }
    }

    const savedRfi: RfiRecord = { ...baseRfi, rfiNumber: finalRfiNumber };
    setState((s) => ({
      ...s,
      rfis: existing
        ? s.rfis.map((r) => (r.id === existing.id ? savedRfi : r))
        : [savedRfi, ...s.rfis],
    }));

    return { ok: true, rfi: savedRfi };
  };

  const assignRfi: AppContextValue["assignRfi"] = async (rfiId, inspectorId, reason) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    const rfi = state.rfis.find((r) => r.id === rfiId);
    if (!rfi) return { ok: false, error: "RFI not found." };
    if (!hasProjectNodeAccess(rfi.projectId, "quality.qcQueue", "edit")) {
      return { ok: false, error: "Permission denied for QC assignment." };
    }
    const inspector = state.people.find((p) => p.id === inspectorId);
    if (!inspector) return { ok: false, error: "Inspector not found." };
    const inspectorName = `${inspector.firstName} ${inspector.lastName}`;
    const nowIso = new Date().toISOString();
    const delegator = getActiveDelegator(
      rfi.projectId,
      currentUser.id,
      state.delegations,
      state.people
    );
    const isReassign = Boolean(rfi.assignedToPersonId);
    const evt = createAuditEvent({
      rfiId,
      revisionNo: rfi.currentRevision,
      eventType: isReassign ? "Reassigned" : "Assigned",
      actor: currentUser,
      actorRole: currentUser.role,
      actorCompany: currentOrg.name,
      onBehalfOfName: delegator ? `${delegator.firstName} ${delegator.lastName}` : undefined,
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
      const syncRes = await syncRfiRecordToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertAuditEventToSupabase(evt);
    }
    setState((s) => ({
      ...s,
      rfis: s.rfis.map((item) => (item.id === rfiId ? updated : item)),
    }));
    return { ok: true };
  };

  const startReview: AppContextValue["startReview"] = async (rfiId) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    const rfi = state.rfis.find((r) => r.id === rfiId);
    if (!rfi || rfi.status !== "Assigned") return { ok: true };
    const nowIso = new Date().toISOString();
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
      const syncRes = await syncRfiRecordToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertAuditEventToSupabase(evt);
    }
    setState((s) => ({
      ...s,
      rfis: s.rfis.map((item) => (item.id === rfiId ? updated : item)),
    }));
    return { ok: true };
  };

  const recordDecision: AppContextValue["recordDecision"] = async (
    rfiId,
    decision,
    officialRemarks,
    qcAttachments = []
  ) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    if (decision !== "Approved" && !officialRemarks.trim()) {
      return { ok: false, error: `Official remarks are required for "${decision}".` };
    }
    const rfi = state.rfis.find((r) => r.id === rfiId);
    if (!rfi) return { ok: false, error: "RFI not found." };
    const curRev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision);
    if (!curRev) return { ok: false, error: "Active revision not found." };

    let uploadedQc = qcAttachments;
    if (isSupabaseConfigured() && qcAttachments.length > 0) {
      try {
        const tenantPrefix = currentUser.tenantId ?? state.tenant?.id ?? "default";
        uploadedQc = await Promise.all(
          qcAttachments.map((att) =>
            uploadAttachmentToStorage(`${tenantPrefix}/${rfi.projectId}/rfis/${rfi.id}`, att)
          )
        );
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to upload QC photos.",
        };
      }
    }

    const nowIso = new Date().toISOString();
    const actorName = `${currentUser.firstName} ${currentUser.lastName}`;
    const delegator = getActiveDelegator(
      rfi.projectId,
      currentUser.id,
      state.delegations,
      state.people
    );
    const evt = createAuditEvent({
      rfiId,
      revisionNo: rfi.currentRevision,
      eventType: "Decision",
      actor: currentUser,
      actorRole: currentUser.role,
      actorCompany: currentOrg.name,
      onBehalfOfName: delegator ? `${delegator.firstName} ${delegator.lastName}` : undefined,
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
      qcAttachments: uploadedQc,
      isLocked: true,
    };

    const revisions = rfi.revisions.map((r) =>
      r.revisionNo === rfi.currentRevision ? updatedCurRev : r
    );

    let nextStatus: RfiStatus = decision;
    let nextRevNo = rfi.currentRevision;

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
      const syncRes = await syncRfiRecordToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertAuditEventToSupabase(evt);
    }

    setState((s) => ({
      ...s,
      rfis: s.rfis.map((item) => (item.id === rfiId ? updated : item)),
    }));
    return { ok: true };
  };

  const addRfiComment: AppContextValue["addRfiComment"] = async (rfiId, text) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    const cleanText = text.trim();
    if (!cleanText) return { ok: false, error: "Comment cannot be empty." };
    const target = state.rfis.find((r) => r.id === rfiId);
    if (!target) return { ok: false, error: "RFI not found." };

    const nowIso = new Date().toISOString();
    const comment: RfiComment = {
      id: newUuid(),
      authorId: currentUser.id,
      authorName: `${currentUser.firstName} ${currentUser.lastName}`,
      authorRole: currentUser.role,
      text: cleanText,
      createdAt: nowIso,
    };
    const evt = createAuditEvent({
      rfiId,
      revisionNo: target.currentRevision,
      eventType: "Comment",
      actor: currentUser,
      actorRole: currentUser.role,
      actorCompany: currentOrg.name,
      reason: cleanText,
    });
    const updated: RfiRecord = {
      ...target,
      updatedAt: nowIso,
      comments: [...(target.comments ?? []), comment],
      auditLog: [...target.auditLog, evt],
    };

    if (isSupabaseConfigured()) {
      const syncRes = await syncRfiRecordToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertAuditEventToSupabase(evt);
    }

    setState((s) => ({
      ...s,
      rfis: s.rfis.map((rfi) => (rfi.id === rfiId ? updated : rfi)),
    }));
    return { ok: true };
  };

  const deleteRfi: AppContextValue["deleteRfi"] = async (rfiId) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    const target = state.rfis.find((r) => r.id === rfiId);
    if (!target) return { ok: false, error: "RFI not found." };
    const canDelete =
      currentUser.role === "admin" ||
      hasProjectAccess(target.projectId, "rfi", "delete");
    if (!canDelete) {
      return { ok: false, error: "You do not have permission to delete RFIs." };
    }
    setState((s) => ({
      ...s,
      rfis: s.rfis.filter((r) => r.id !== rfiId),
    }));
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.from("rfis").delete().eq("id", rfiId);
      if (error) return { ok: false, error: error.message };
    }
    return { ok: true };
  };

  const withdrawRfi: AppContextValue["withdrawRfi"] = async (rfiId, reason) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    if (!reason.trim()) return { ok: false, error: "Withdrawal reason is required." };
    const rfi = state.rfis.find((r) => r.id === rfiId);
    if (!rfi) return { ok: false, error: "RFI not found." };
    if (rfi.status !== "Submitted" && rfi.status !== "Assigned") {
      return { ok: false, error: "Only Submitted or Assigned RFIs can be withdrawn." };
    }
    const nowIso = new Date().toISOString();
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
      const syncRes = await syncRfiRecordToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertAuditEventToSupabase(evt);
    }
    setState((s) => ({
      ...s,
      rfis: s.rfis.map((item) => (item.id === rfiId ? updated : item)),
    }));
    return { ok: true };
  };

  const revokeRfi: AppContextValue["revokeRfi"] = async (rfiId, reason) => {
    if (!currentUser || !currentOrg) return { ok: false, error: "Not signed in." };
    const rfi = state.rfis.find((r) => r.id === rfiId);
    if (!rfi) return { ok: false, error: "RFI not found." };
    const canRevoke =
      currentUser.role === "admin" ||
      currentUser.role === "pm_qc" ||
      hasProjectNodeAccess(rfi.projectId, "quality.qcQueue", "admin");
    if (!canRevoke) {
      return { ok: false, error: "Only QC Head / Admin can revoke an approval." };
    }
    if (!reason.trim()) return { ok: false, error: "Revocation reason is required." };
    const curRev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision);
    if (!curRev) return { ok: false, error: "Revision not found." };
    const nowIso = new Date().toISOString();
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
      const syncRes = await syncRfiRecordToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertAuditEventToSupabase(evt);
    }
    setState((s) => ({
      ...s,
      rfis: s.rfis.map((item) => (item.id === rfiId ? updated : item)),
    }));
    return { ok: true };
  };

  const addDelegation: AppContextValue["addDelegation"] = async (d) => {
    const del: Delegation = { ...d, id: newUuid() };
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.from("delegations").insert({
        id: del.id,
        project_id: del.projectId,
        from_person_id: del.fromPersonId,
        to_person_id: del.toPersonId,
        start_date: del.startDate,
        end_date: del.endDate,
      });
      if (error) return { ok: false, error: error.message };
    }
    setState((s) => ({
      ...s,
      delegations: [...s.delegations, del],
    }));
    return { ok: true };
  };

  const updateProjectSla: AppContextValue["updateProjectSla"] = async (projectId, slaConfig) => {
    if (
      slaConfig.assignmentHours < 0 ||
      slaConfig.reviewHours < 0 ||
      slaConfig.nearBreachHours < 0 ||
      slaConfig.noticePeriodHours < 0
    ) {
      return { ok: false, error: "SLA hours cannot be negative." };
    }
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
        .from("projects")
        .update({ sla_config: slaConfig })
        .eq("id", projectId);
      if (error) return { ok: false, error: error.message };
    }
    setState((s) => ({
      ...s,
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, slaConfig } : p)),
    }));
    return { ok: true };
  };

  const getProjectCubeSettings = (projectId: string): CubeSettings => {
    const existing = state.cubeSettings.find((s) => s.projectId === projectId);
    if (existing) return existing;
    return {
      id: newUuid(),
      projectId,
      cubeSizeMm: 150,
      target7dPct: 65,
      target14dPct: 85,
      groupingMode: "project_grade_supplier",
      ruleVersion: CUBE_RULE_VERSION,
      labs: ["Site Lab", "NABL Third-Party Lab"],
      sigmaOverrides: {},
    };
  };

  const updateCubeSettings: AppContextValue["updateCubeSettings"] = async (projectId, patch) => {
    const base = getProjectCubeSettings(projectId);
    const updated: CubeSettings = { ...base, ...patch, projectId };
    if (
      updated.target7dPct <= 0 ||
      updated.target7dPct > 150 ||
      updated.target14dPct <= 0 ||
      updated.target14dPct > 150
    ) {
      return { ok: false, error: "Strength target percentages must be between 1 and 150." };
    }
    if (isSupabaseConfigured()) {
      const res = await syncCubeSettingsToSupabase(updated);
      if (!res.ok) return res;
    }
    setState((s) => ({
      ...s,
      cubeSettings: s.cubeSettings.some((x) => x.projectId === projectId)
        ? s.cubeSettings.map((x) => (x.projectId === projectId ? updated : x))
        : [...s.cubeSettings, updated],
    }));
    return { ok: true };
  };

  const registerCubeSample: AppContextValue["registerCubeSample"] = async (params) => {
    if (!currentUser || !currentOrg) {
      return { ok: false, error: "You must be signed in." };
    }
    if (!hasProjectNodeAccess(params.projectId, "quality.cube", "create")) {
      return { ok: false, error: "You do not have permission to register cube samples." };
    }
    if (!params.grade) return { ok: false, error: "Concrete grade is required." };
    if (!params.pourVolumeM3 || params.pourVolumeM3 <= 0) {
      return { ok: false, error: "Pour volume (m³) must be greater than 0." };
    }
    if (!params.element.trim()) return { ok: false, error: "Element is required." };

    const { fck } = getGradeSpec(params.grade);
    const nowIso = new Date().toISOString();
    const id = newUuid();
    const isCloud = isSupabaseConfigured();
    const projSamples = state.cubeSamples.filter((s) => s.projectId === params.projectId);
    const localCubeId = `CUBE-${String(projSamples.length + 1).padStart(4, "0")}`;
    let finalCubeId = isCloud ? "AUTO" : localCubeId;

    const linkedRfi = params.rfiId
      ? state.rfis.find((r) => r.id === params.rfiId)
      : undefined;
    const contractorOrg =
      state.orgs.find((o) => o.id === (params.contractorOrgId ?? linkedRfi?.contractorOrgId)) ??
      currentOrg;

    let uploadedPhoto = params.castingPhoto;
    if (isCloud && params.castingPhoto) {
      try {
        const tenantPrefix = currentUser.tenantId ?? state.tenant?.id ?? "default";
        uploadedPhoto = await uploadAttachmentToStorage(
          `${tenantPrefix}/${params.projectId}/cubes/${id}`,
          params.castingPhoto
        );
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to upload casting photo.",
        };
      }
    }

    const castingIso = new Date(params.castingAt).toISOString();
    const evt: CubeAuditEvent = {
      id: newUuid(),
      sampleId: id,
      eventType: "Sample registered",
      actorId: currentUser.id,
      actorName: `${currentUser.firstName} ${currentUser.lastName}`,
      actorRole: currentUser.role,
      serverTime: nowIso,
      details: linkedRfi
        ? `Linked to ${linkedRfi.rfiNumber} · ${params.grade} · ${params.pourVolumeM3} m³`
        : `No RFI linked · ${params.grade} · ${params.pourVolumeM3} m³`,
    };

    const sample: CubeSample = {
      id,
      cubeId: finalCubeId,
      projectId: params.projectId,
      contractorOrgId: contractorOrg.id,
      contractorOrgName: contractorOrg.name,
      rfiId: linkedRfi?.id,
      rfiNumber: linkedRfi?.rfiNumber,
      noRfiFlag: !linkedRfi,
      wbsNodeId: params.wbsNodeId,
      wbsPath: params.wbsPath,
      element: params.element.trim(),
      subLocation: params.subLocation.trim(),
      grade: params.grade,
      fck,
      pourVolumeM3: params.pourVolumeM3,
      mixSource: params.mixSource,
      supplierName: params.supplierName.trim() || "Site Mix",
      challanNo: params.challanNo.trim(),
      cementType: params.cementType.trim() || "OPC 53",
      castingAt: castingIso,
      slumpMm: params.slumpMm,
      labType: params.labType,
      cubeLabels: params.cubeLabels?.map((l) => l.trim()) ?? [],
      castingPhoto: uploadedPhoto,
      status: "Curing",
      tags: [],
      due7d: computeDueDateIso(castingIso, 7),
      due14d: computeDueDateIso(castingIso, 14),
      due28d: computeDueDateIso(castingIso, 28),
      createdByPersonId: currentUser.id,
      createdByName: `${currentUser.firstName} ${currentUser.lastName}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      results: [],
      evaluations: [],
      investigations: [],
      auditLog: [evt],
    };

    if (isCloud) {
      const syncRes = await syncCubeSampleToSupabase(sample);
      if (!syncRes.ok) {
        return { ok: false, error: syncRes.error ?? "Failed to save cube sample." };
      }
      if (syncRes.cubeId) finalCubeId = syncRes.cubeId;
      await insertCubeAuditEventToSupabase(evt);
    }

    const finalSample = { ...sample, cubeId: finalCubeId };
    setState((s) => ({ ...s, cubeSamples: [finalSample, ...s.cubeSamples] }));
    return { ok: true, sample: finalSample };
  };

  const applyResultAndEvaluate = (
    sample: CubeSample,
    newResult: CubeResult,
    evt: CubeAuditEvent,
    allSamples: CubeSample[]
  ): CubeSample[] => {
    const settings = getProjectCubeSettings(sample.projectId);
    const updatedResults = [
      ...sample.results.filter((r) => r.ageDays !== newResult.ageDays),
      newResult,
    ];
    const updatedSample: CubeSample = {
      ...sample,
      results: updatedResults,
      updatedAt: new Date().toISOString(),
      auditLog: [...sample.auditLog, evt],
    };

    const { outcome, evaluation, addLowTag } = evaluateAgeResult({
      sample: updatedSample,
      result: newResult,
      settings,
    });

    const evalRecord: CubeEvaluation = { id: newUuid(), ...evaluation };
    updatedSample.evaluations = [...updatedSample.evaluations, evalRecord];

    if (addLowTag && !updatedSample.tags.includes("Strength not yet achieved")) {
      updatedSample.tags = [...updatedSample.tags, "Strength not yet achieved"];
    }

    if (outcome === "Invalid" || outcome === "Failed") {
      updatedSample.status = "Failed / Invalid";
    } else if (newResult.ageDays === 28 && outcome === "Provisional") {
      updatedSample.status = "Provisional";
    }

    let nextAll = allSamples.map((s) => (s.id === sample.id ? updatedSample : s));

    // If 28-day result passed individual check, run R7/R8/R9 group check
    if (newResult.ageDays === 28 && outcome === "Provisional") {
      const projSamples = nextAll.filter((s) => s.projectId === sample.projectId);
      const groupEval = evaluateGroupOrSmallPour({
        samplesInProject: projSamples,
        grade: sample.grade,
        supplierName: sample.supplierName,
        settings,
      });

      nextAll = nextAll.map((s) => {
        if (groupEval.passedSampleIds.includes(s.id)) {
          const evs = groupEval.evaluations
            .filter((e) => e.sampleId === s.id)
            .map((e) => ({ id: newUuid(), ...e }));
          return {
            ...s,
            status: "Passed",
            tags: s.tags.filter((t) => t !== "Strength not yet achieved"),
            evaluations: [...s.evaluations, ...evs],
          };
        }
        if (groupEval.failedSampleIds.includes(s.id)) {
          const evs = groupEval.evaluations
            .filter((e) => e.sampleId === s.id)
            .map((e) => ({ id: newUuid(), ...e }));
          return {
            ...s,
            status: "Failed / Invalid",
            evaluations: [...s.evaluations, ...evs],
          };
        }
        return s;
      });
    }

    return nextAll;
  };

  const enterCubeTestResult: AppContextValue["enterCubeTestResult"] = async (params) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    const sample = state.cubeSamples.find((s) => s.id === params.sampleId);
    if (!sample) return { ok: false, error: "Sample not found." };
    if (!hasProjectNodeAccess(sample.projectId, "quality.cube", "edit")) {
      return { ok: false, error: "You do not have permission to enter cube test results." };
    }
    if (sample.results.some((r) => r.ageDays === params.ageDays)) {
      return { ok: false, error: `${params.ageDays}-day result already submitted & locked.` };
    }

    const dueIso =
      params.ageDays === 7
        ? sample.due7d
        : params.ageDays === 14
        ? sample.due14d
        : sample.due28d;

    if (!isSameOrAfterCalendarDay(params.testDate, dueIso)) {
      return {
        ok: false,
        error: `Entry blocked: ${params.ageDays}-day test is not due until ${dueIso.slice(0, 10)}.`,
      };
    }

    const settings = getProjectCubeSettings(sample.projectId);
    const sizeMm = settings.cubeSizeMm;
    const isSiteLab = params.labType === "Site Lab";

    let specimens: CubeSpecimen[] = [];
    if (isSiteLab) {
      if (!params.loadsKn || params.loadsKn.some((l) => !l || l <= 0)) {
        return { ok: false, error: "Enter all 3 cube loads (kN)." };
      }
      if (params.attachments.length === 0) {
        return { ok: false, error: "Machine photo is mandatory for Site Lab entry." };
      }
      specimens = ([0, 1, 2] as const).map((i) => ({
        cubeNo: (i + 1) as 1 | 2 | 3,
        loadKn: params.loadsKn![i],
        sizeMm,
        weightKg: params.weightsKg?.[i],
        strengthMpa: computeCubeStrengthMpa(params.loadsKn![i], sizeMm),
      }));
    } else {
      if (!params.strengthsMpa || params.strengthsMpa.some((v) => !v || v <= 0)) {
        return { ok: false, error: "Enter all 3 cube strengths (MPa)." };
      }
      if (params.attachments.length === 0) {
        return { ok: false, error: "Lab report file is mandatory for third-party lab." };
      }
      specimens = ([0, 1, 2] as const).map((i) => ({
        cubeNo: (i + 1) as 1 | 2 | 3,
        sizeMm,
        weightKg: params.weightsKg?.[i],
        strengthMpa: params.strengthsMpa![i],
      }));
    }

    let uploadedAtts = params.attachments;
    if (isSupabaseConfigured()) {
      try {
        const tenantPrefix = currentUser.tenantId ?? state.tenant?.id ?? "default";
        uploadedAtts = await Promise.all(
          params.attachments.map((a) =>
            uploadAttachmentToStorage(`${tenantPrefix}/${sample.projectId}/cubes/${sample.id}`, a)
          )
        );
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to upload evidence.",
        };
      }
    }

    const { averageMpa, isValid } = evaluateThreeCubeSpecimens(specimens);
    const result: CubeResult = {
      id: newUuid(),
      sampleId: sample.id,
      ageDays: params.ageDays,
      testDate: new Date(params.testDate).toISOString(),
      averageMpa,
      isValid,
      isLate: isLateTestEntry(params.testDate, dueIso),
      labType: params.labType,
      attachments: uploadedAtts,
      enteredByPersonId: currentUser.id,
      enteredByName: `${currentUser.firstName} ${currentUser.lastName}`,
      isLocked: true,
      specimens,
    };

    const evt: CubeAuditEvent = {
      id: newUuid(),
      sampleId: sample.id,
      eventType: `${params.ageDays}-day result entered`,
      actorId: currentUser.id,
      actorName: `${currentUser.firstName} ${currentUser.lastName}`,
      actorRole: currentUser.role,
      serverTime: new Date().toISOString(),
      newValues: { averageMpa, isValid, specimens },
      details: `${params.ageDays}-day avg ${averageMpa} MPa (${isValid ? "Valid" : "Invalid >15%"})`,
    };

    const prevById = new Map(state.cubeSamples.map((s) => [s.id, s]));
    const nextSamples = applyResultAndEvaluate(sample, result, evt, state.cubeSamples);

    if (isSupabaseConfigured()) {
      // Sync EVERY sample whose status, evaluations, results, or tags changed (e.g. all 4 samples in group!)
      const modifiedSamples = nextSamples.filter((s) => s !== prevById.get(s.id));
      const syncRes = await syncCubeSamplesBatchToSupabase(modifiedSamples);
      if (!syncRes.ok) {
        return { ok: false, error: syncRes.error ?? "Failed to save test results to Supabase." };
      }
      await insertCubeAuditEventToSupabase(evt);
    }

    setState((s) => ({ ...s, cubeSamples: nextSamples }));
    return { ok: true };
  };

  const approveCubeCorrection: AppContextValue["approveCubeCorrection"] = async (params) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    const sample = state.cubeSamples.find((s) => s.id === params.sampleId);
    const oldRes = sample?.results.find((r) => r.ageDays === params.ageDays);
    if (!sample || !oldRes) {
      return { ok: false, error: "Existing result not found." };
    }
    const canCorrect =
      currentUser.role === "admin" ||
      currentUser.role === "pm_qc" ||
      hasProjectNodeAccess(sample.projectId, "quality.cube", "admin");
    if (!canCorrect) {
      return { ok: false, error: "Only QC Head (PM) or Admin can approve corrections." };
    }
    if (!params.reason.trim()) {
      return { ok: false, error: "Correction reason is mandatory." };
    }

    const settings = getProjectCubeSettings(sample.projectId);
    const sizeMm = settings.cubeSizeMm;
    const specimens: CubeSpecimen[] = params.loadsKn
      ? ([0, 1, 2] as const).map((i) => ({
          cubeNo: (i + 1) as 1 | 2 | 3,
          loadKn: params.loadsKn![i],
          sizeMm,
          strengthMpa: computeCubeStrengthMpa(params.loadsKn![i], sizeMm),
        }))
      : ([0, 1, 2] as const).map((i) => ({
          cubeNo: (i + 1) as 1 | 2 | 3,
          sizeMm,
          strengthMpa: params.strengthsMpa![i],
        }));

    const { averageMpa, isValid } = evaluateThreeCubeSpecimens(specimens);
    const newRes: CubeResult = {
      ...oldRes,
      averageMpa,
      isValid,
      specimens,
      enteredByName: `${currentUser.firstName} ${currentUser.lastName} (Corrected)`,
    };

    const evt: CubeAuditEvent = {
      id: newUuid(),
      sampleId: sample.id,
      eventType: `${params.ageDays}-day result corrected`,
      actorId: currentUser.id,
      actorName: `${currentUser.firstName} ${currentUser.lastName}`,
      actorRole: currentUser.role,
      serverTime: new Date().toISOString(),
      reason: params.reason.trim(),
      oldValues: { averageMpa: oldRes.averageMpa, specimens: oldRes.specimens },
      newValues: { averageMpa, specimens },
      details: `Corrected from ${oldRes.averageMpa} MPa to ${averageMpa} MPa`,
    };

    const prevById = new Map(state.cubeSamples.map((s) => [s.id, s]));
    const nextSamples = applyResultAndEvaluate(sample, newRes, evt, state.cubeSamples);
    if (isSupabaseConfigured()) {
      const modifiedSamples = nextSamples.filter((s) => s !== prevById.get(s.id));
      const syncRes = await syncCubeSamplesBatchToSupabase(modifiedSamples);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertCubeAuditEventToSupabase(evt);
    }
    setState((s) => ({ ...s, cubeSamples: nextSamples }));
    return { ok: true };
  };

  const orderCubeInvestigation: AppContextValue["orderCubeInvestigation"] = async (
    sampleId,
    investigationType,
    reason
  ) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    const target = state.cubeSamples.find((s) => s.id === sampleId);
    if (!target) return { ok: false, error: "Sample not found." };
    const canOrder =
      currentUser.role === "admin" ||
      currentUser.role === "pm_qc" ||
      hasProjectNodeAccess(target.projectId, "quality.cube", "admin") ||
      hasProjectNodeAccess(target.projectId, "quality.qcQueue", "admin");
    if (!canOrder) {
      return { ok: false, error: "Only QC Head or Admin can order investigations." };
    }
    if (!reason.trim()) return { ok: false, error: "Reason is mandatory." };

    const nowIso = new Date().toISOString();
    const inv: CubeInvestigation = {
      id: newUuid(),
      sampleId,
      investigationType,
      orderedByPersonId: currentUser.id,
      orderedByName: `${currentUser.firstName} ${currentUser.lastName}`,
      orderReason: reason.trim(),
      orderedAt: nowIso,
      coreValues: [],
      isLocked: false,
    };
    const nextStatus: CubeSample["status"] =
      investigationType === "Core test" ? "Core test" : "Final review";
    const evt: CubeAuditEvent = {
      id: newUuid(),
      sampleId,
      eventType: `Head ordered: ${investigationType}`,
      actorId: currentUser.id,
      actorName: `${currentUser.firstName} ${currentUser.lastName}`,
      actorRole: currentUser.role,
      serverTime: nowIso,
      reason: reason.trim(),
    };
    const updated: CubeSample = {
      ...target,
      status: nextStatus,
      updatedAt: nowIso,
      investigations: [...target.investigations, inv],
      auditLog: [...target.auditLog, evt],
    };

    if (isSupabaseConfigured()) {
      const syncRes = await syncCubeSampleToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertCubeAuditEventToSupabase(evt);
    }

    setState((s) => ({
      ...s,
      cubeSamples: s.cubeSamples.map((sample) => (sample.id === sampleId ? updated : sample)),
    }));
    return { ok: true };
  };

  const enterCoreResults: AppContextValue["enterCoreResults"] = async (
    sampleId,
    coreValues,
    coreReport
  ) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    if (coreValues.length < 3 || coreValues.some((v) => !v || v <= 0)) {
      return { ok: false, error: "At least 3 valid core strength values (MPa) are required." };
    }
    if (!coreReport) {
      return { ok: false, error: "Core lab report file is mandatory." };
    }

    const sample = state.cubeSamples.find((s) => s.id === sampleId);
    if (!sample) return { ok: false, error: "Sample not found." };
    const { passed, meanMpa } = evaluateCoreStrengths(coreValues, sample.fck);
    const nowIso = new Date().toISOString();

    let uploadedReport = coreReport;
    if (isSupabaseConfigured()) {
      try {
        const tenantPrefix = currentUser.tenantId ?? state.tenant?.id ?? "default";
        uploadedReport = await uploadAttachmentToStorage(
          `${tenantPrefix}/${sample.projectId}/cubes/${sampleId}`,
          coreReport
        );
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to upload core report.",
        };
      }
    }

    const evt: CubeAuditEvent = {
      id: newUuid(),
      sampleId,
      eventType: "Core test results entered",
      actorId: currentUser.id,
      actorName: `${currentUser.firstName} ${currentUser.lastName}`,
      actorRole: currentUser.role,
      serverTime: nowIso,
      newValues: { coreValues, meanMpa, passed },
      details: `Core mean ${meanMpa} MPa — ${passed ? "Passed (R12)" : "Failed (R12) -> Final review"}`,
    };

    const invs = [...sample.investigations];
    const lastIdx = invs.length - 1;
    if (lastIdx >= 0) {
      invs[lastIdx] = {
        ...invs[lastIdx],
        coreValues,
        coreMeanMpa: meanMpa,
        corePassed: passed,
        coreReport: uploadedReport,
      };
    }
    const updated: CubeSample = {
      ...sample,
      status: passed ? "Passed" : "Final review",
      tags: passed
        ? sample.tags.filter((t) => t !== "Strength not yet achieved")
        : sample.tags,
      updatedAt: nowIso,
      investigations: invs,
      auditLog: [...sample.auditLog, evt],
    };

    if (isSupabaseConfigured()) {
      const syncRes = await syncCubeSampleToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertCubeAuditEventToSupabase(evt);
    }

    setState((s) => ({
      ...s,
      cubeSamples: s.cubeSamples.map((sm) => (sm.id === sampleId ? updated : sm)),
    }));
    return { ok: true };
  };

  const recordCubeFinalDecision: AppContextValue["recordCubeFinalDecision"] = async (
    sampleId,
    decision,
    reason,
    consultantAdvice
  ) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    const sample = state.cubeSamples.find((s) => s.id === sampleId);
    if (!sample) return { ok: false, error: "Sample not found." };
    const canDecide =
      currentUser.role === "admin" ||
      currentUser.role === "pm_qc" ||
      hasProjectNodeAccess(sample.projectId, "quality.cube", "admin") ||
      hasProjectNodeAccess(sample.projectId, "quality.qcQueue", "admin");
    if (!canDecide) {
      return { ok: false, error: "Only QC Head or Admin can record final decision." };
    }
    if (!reason.trim()) return { ok: false, error: "Decision reason is mandatory." };
    if (!consultantAdvice) {
      return { ok: false, error: "Consultant advice file is mandatory." };
    }

    let uploadedAdvice = consultantAdvice;
    if (isSupabaseConfigured()) {
      try {
        const tenantPrefix = currentUser.tenantId ?? state.tenant?.id ?? "default";
        uploadedAdvice = await uploadAttachmentToStorage(
          `${tenantPrefix}/${sample.projectId}/cubes/${sampleId}`,
          consultantAdvice
        );
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to upload consultant advice.",
        };
      }
    }

    const nowIso = new Date().toISOString();
    const actorName = `${currentUser.firstName} ${currentUser.lastName}`;
    const evt: CubeAuditEvent = {
      id: newUuid(),
      sampleId,
      eventType: `Final decision: ${decision}`,
      actorId: currentUser.id,
      actorName,
      actorRole: currentUser.role,
      serverTime: nowIso,
      reason: reason.trim(),
    };

    const invs = [...sample.investigations];
    const lastIdx = invs.length - 1;
    if (lastIdx >= 0) {
      invs[lastIdx] = {
        ...invs[lastIdx],
        finalDecision: decision,
        finalReason: reason.trim(),
        consultantAdvice: uploadedAdvice,
        decidedByName: actorName,
        decidedAt: nowIso,
        isLocked: true,
      };
    } else {
      invs.push({
        id: newUuid(),
        sampleId,
        investigationType: "Non-destructive / Other",
        orderedByName: actorName,
        orderReason: reason.trim(),
        orderedAt: nowIso,
        coreValues: [],
        finalDecision: decision,
        finalReason: reason.trim(),
        consultantAdvice: uploadedAdvice,
        decidedByName: actorName,
        decidedAt: nowIso,
        isLocked: true,
      });
    }
    const updated: CubeSample = {
      ...sample,
      status: decision === "Keep" ? "Passed" : "Final review",
      tags:
        decision === "Keep"
          ? sample.tags.filter((t) => t !== "Strength not yet achieved")
          : sample.tags,
      updatedAt: nowIso,
      investigations: invs,
      auditLog: [...sample.auditLog, evt],
    };

    if (isSupabaseConfigured()) {
      const syncRes = await syncCubeSampleToSupabase(updated);
      if (!syncRes.ok) return { ok: false, error: syncRes.error };
      await insertCubeAuditEventToSupabase(evt);
    }

    setState((s) => ({
      ...s,
      cubeSamples: s.cubeSamples.map((sm) => (sm.id === sampleId ? updated : sm)),
    }));
    return { ok: true };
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
        isHydrated: hydrated,
        currentUser,
        currentOrg,
        signIn,
        signInAsPerson,
        signUpWithInvite,
        signOut,
        resetPassword,
        changePassword,
        createProject,
        deleteProject,
        addPerson,
        updatePerson,
        updateCompanyDetails,
        togglePersonStatus,
        deletePerson,
        toggleProjectMember,
        assignMemberGroup,
        toggleMemberGroup,
        createProjectGroup,
        updateProjectGroup,
        deleteProjectGroup,
        fetchTemplateGroups,
        hasProjectAccess,
        hasProjectNodeAccess,
        isProjectContractorMember,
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
        addRfiComment,
        deleteRfi,
        withdrawRfi,
        revokeRfi,
        addDelegation,
        updateProjectSla,
        getProjectCubeSettings,
        updateCubeSettings,
        registerCubeSample,
        enterCubeTestResult,
        approveCubeCorrection,
        orderCubeInvestigation,
        enterCoreResults,
        recordCubeFinalDecision,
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
