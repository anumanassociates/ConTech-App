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
    p: Omit<Project, "id" | "modules" | "slaConfig" | "pmName" | "wbsMode"> & {
      wbsMode?: WbsMode;
    }
  ) => Project;
  deleteProject: (projectId: string) => void;
  addPerson: (
    p: Omit<CompanyPerson, "id">,
    initialPassword?: string
  ) => Promise<{ ok: boolean; message?: string }>;
  updatePerson: (
    personId: string,
    patch: Partial<Omit<CompanyPerson, "id">>
  ) => Promise<{ ok: boolean; error?: string }>;
  updateCompanyDetails: (patch: {
    name: string;
    address?: string;
    contact?: string;
    logoUrl?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  togglePersonStatus: (personId: string) => void;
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
  }) => { ok: boolean; errors?: string[]; rfi?: RfiRecord };
  assignRfi: (rfiId: string, inspectorId: string, reason?: string) => void;
  startReview: (rfiId: string) => void;
  recordDecision: (
    rfiId: string,
    decision: DecisionOutcome,
    officialRemarks: string,
    qcAttachments?: RfiAttachment[]
  ) => { ok: boolean; error?: string };
  addRfiComment: (rfiId: string, text: string) => { ok: boolean; error?: string };
  deleteRfi: (rfiId: string) => Promise<{ ok: boolean; error?: string }>;
  withdrawRfi: (rfiId: string, reason: string) => { ok: boolean; error?: string };
  revokeRfi: (rfiId: string, reason: string) => { ok: boolean; error?: string };
  addDelegation: (d: Omit<Delegation, "id">) => void;
  updateProjectSla: (projectId: string, slaConfig: Project["slaConfig"]) => void;
  getProjectCubeSettings: (projectId: string) => CubeSettings;
  updateCubeSettings: (projectId: string, patch: Partial<CubeSettings>) => void;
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
  }) => { ok: boolean; error?: string; sample?: CubeSample };
  enterCubeTestResult: (params: {
    sampleId: string;
    ageDays: CubeAgeDays;
    testDate: string;
    labType: string;
    loadsKn?: [number, number, number];
    strengthsMpa?: [number, number, number];
    weightsKg?: [number | undefined, number | undefined, number | undefined];
    attachments: RfiAttachment[];
  }) => { ok: boolean; error?: string };
  approveCubeCorrection: (params: {
    sampleId: string;
    ageDays: CubeAgeDays;
    reason: string;
    loadsKn?: [number, number, number];
    strengthsMpa?: [number, number, number];
  }) => { ok: boolean; error?: string };
  orderCubeInvestigation: (
    sampleId: string,
    investigationType: "Core test" | "Non-destructive / Other",
    reason: string
  ) => { ok: boolean; error?: string };
  enterCoreResults: (
    sampleId: string,
    coreValues: number[],
    coreReport?: RfiAttachment
  ) => { ok: boolean; error?: string };
  recordCubeFinalDecision: (
    sampleId: string,
    decision: CubeFinalDecision,
    reason: string,
    consultantAdvice?: RfiAttachment
  ) => { ok: boolean; error?: string };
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
          setState((prev) => ({
            ...prev,
            ...(cloudData.orgs.length > 0 ? cloudData : {}),
            ...(cubeData ?? { cubeSettings: [], cubeSamples: [] }),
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
      const cleanCode = inviteCode.trim();
      const { data: dbCodes, error: dbCodeErr } = await sb
        .from("invite_codes")
        .select("*")
        .ilike("code", cleanCode)
        .limit(1);
      if (dbCodeErr) {
        return { ok: false, error: `Could not verify invite code: ${dbCodeErr.message}` };
      }
      const dbCode = dbCodes?.[0];
      if (!dbCode) {
        return { ok: false, error: "Invite code not found. Check the code with your Admin." };
      }
      if (dbCode.used_by_email) {
        return { ok: false, error: "This invite code has already been used." };
      }
      if (new Date(dbCode.expires_at).getTime() <= Date.now()) {
        return { ok: false, error: "This invite code has expired." };
      }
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
      const { error: personErr } = await sb.from("company_people").insert({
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
      if (personErr) {
        return { ok: false, error: `Failed to register profile: ${personErr.message}` };
      }
      const { error: memberErr } = await sb.from("project_members").insert({
        id: newMember.id,
        project_id: newMember.projectId,
        person_id: newMember.personId,
        role: newMember.role,
        discipline: newMember.discipline ?? null,
        active: true,
      });
      if (memberErr) {
        console.error("invite project_members insert error:", memberErr.message);
      }
      const { error: invErr } = await sb
        .from("invite_codes")
        .update({ used_by_email: cleanEmail })
        .eq("id", codeObj.id);
      if (invErr) {
        console.error("invite_codes mark used error:", invErr.message);
      }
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
    const proj: Project = {
      ...p,
      wbsMode: p.wbsMode ?? "hybrid",
      id: projId,
      pmName: currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : "Siddharth Deore",
      modules: ["Design", "Execution", "Daily Log", "Quality", "Safety"],
      slaConfig: {
        assignmentHours: 4,
        reviewHours: 24,
        nearBreachHours: 2,
        noticePeriodHours: 24,
      },
    };
    const templateNodes = buildTemplateWbsNodes(proj.id, proj.scheduleType, newUuid);
    setState((s) => ({
      ...s,
      projects: [proj, ...s.projects],
      wbsNodes: [...s.wbsNodes, ...templateNodes],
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
          schedule_type: proj.scheduleType,
          wbs_mode: proj.wbsMode,
          start_date: proj.startDate,
          end_date: proj.endDate,
          pm_name: proj.pmName,
          modules: proj.modules,
          sla_config: proj.slaConfig,
        })
        .then(({ error }) => {
          if (!error && templateNodes.length > 0) {
            void upsertWbsNodesToSupabase(templateNodes);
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

  const updatePerson: AppContextValue["updatePerson"] = async (personId, patch) => {
    if (currentUser?.role !== "admin") {
      return { ok: false, error: "Only Admin can edit company people." };
    }
    const cleanEmail = patch.email ? patch.email.trim().toLowerCase() : undefined;
    setState((s) => ({
      ...s,
      people: s.people.map((p) =>
        p.id === personId
          ? { ...p, ...patch, email: cleanEmail ?? p.email }
          : p
      ),
    }));
    const sb = getSupabaseClient();
    if (sb) {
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
    return { ok: true };
  };

  const updateCompanyDetails: AppContextValue["updateCompanyDetails"] = async (
    patch
  ) => {
    const targetOrg = state.orgs[0] ?? currentOrg;
    if (!targetOrg) {
      return { ok: false, error: "No organization record found." };
    }
    setState((s) => ({
      ...s,
      orgs: s.orgs.map((o) =>
        o.id === targetOrg.id
          ? {
              ...o,
              name: patch.name.trim() || o.name,
              address: patch.address?.trim() ?? o.address,
              contact: patch.contact?.trim() ?? o.contact,
              logoUrl: patch.logoUrl !== undefined ? patch.logoUrl : o.logoUrl,
            }
          : o
      ),
    }));
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
        .from("organizations")
        .update({
          name: patch.name.trim() || targetOrg.name,
          address: patch.address?.trim() ?? null,
          contact: patch.contact?.trim() ?? null,
          logo_url: patch.logoUrl ?? null,
        })
        .eq("id", targetOrg.id);
      if (error) {
        return { ok: false, error: error.message };
      }
    }
    return { ok: true };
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

  const hasProjectAccess: AppContextValue["hasProjectAccess"] = (
    projectId,
    module,
    action = "view"
  ) => {
    if (!currentUser) return false;
    if (currentUser.role === "admin") return true;
    const member = state.projectMembers.find(
      (m) => m.projectId === projectId && m.personId === currentUser.id && m.active
    );
    if (!member) return false;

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
          // Check granular matrix first if configured
          const m = grp.matrix as ProjectGroupMatrix | undefined;
          if (m && Object.keys(m).length > 0) {
            const keysForModule: (keyof ProjectGroupMatrix)[] =
              module === "projectSetup"
                ? ["projectSetup.wbs", "projectSetup.people", "projectSetup.qualitySla"]
                : module === "rfi"
                  ? ["quality.rfi"]
                  : module === "cube"
                    ? ["quality.cube"]
                    : ["quality.qcQueue"];
            return keysForModule.some((k) => {
              const p = m[k];
              if (!p) return false;
              return Boolean(p.admin || p[action]);
            });
          }
          if (!grp.modules[module]) return false;
          if (grp.permissions.admin) return true;
          return Boolean(grp.permissions[action]);
        });
      }
    }

    // Legacy role fallback when no group is assigned yet
    if (member.role === "pm_qc" || member.role === "qc_lead") return true;
    if (member.role === "qc_inspector") {
      return module !== "projectSetup" && action !== "delete" && action !== "admin";
    }
    if (member.role === "contractor_engineer" || member.role === "pm_contractor") {
      return (module === "rfi" || module === "cube") && action !== "delete" && action !== "admin";
    }
    return (module === "rfi" || module === "cube") && action === "view";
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
    const rfiNumber = existing
      ? existing.rfiNumber
      : `RFI-${String(417 + state.rfis.length).padStart(4, "0")}`;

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

  const addRfiComment: AppContextValue["addRfiComment"] = (rfiId, text) => {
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

    setState((s) => ({
      ...s,
      rfis: s.rfis.map((rfi) => {
        if (rfi.id !== rfiId) return rfi;
        const updated: RfiRecord = {
          ...rfi,
          updatedAt: nowIso,
          comments: [...(rfi.comments ?? []), comment],
          auditLog: [...rfi.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void (async () => {
            await syncRfiRecordToSupabase(updated);
            await insertAuditEventToSupabase(evt);
          })();
        }
        return updated;
      }),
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

  const updateCubeSettings: AppContextValue["updateCubeSettings"] = (projectId, patch) => {
    const base = getProjectCubeSettings(projectId);
    const updated: CubeSettings = { ...base, ...patch, projectId };
    setState((s) => ({
      ...s,
      cubeSettings: s.cubeSettings.some((x) => x.projectId === projectId)
        ? s.cubeSettings.map((x) => (x.projectId === projectId ? updated : x))
        : [...s.cubeSettings, updated],
    }));
    if (isSupabaseConfigured()) {
      void syncCubeSettingsToSupabase(updated);
    }
  };

  const registerCubeSample: AppContextValue["registerCubeSample"] = (params) => {
    if (!currentUser || !currentOrg) {
      return { ok: false, error: "You must be signed in." };
    }
    if (!params.grade) return { ok: false, error: "Concrete grade is required." };
    if (!params.pourVolumeM3 || params.pourVolumeM3 <= 0) {
      return { ok: false, error: "Pour volume (m³) must be greater than 0." };
    }
    if (!params.element.trim()) return { ok: false, error: "Element is required." };

    const { fck } = getGradeSpec(params.grade);
    const nowIso = new Date().toISOString();
    const id = newUuid();
    const projSamples = state.cubeSamples.filter((s) => s.projectId === params.projectId);
    const cubeId = `CUBE-${String(projSamples.length + 1).padStart(4, "0")}`;
    const linkedRfi = params.rfiId
      ? state.rfis.find((r) => r.id === params.rfiId)
      : undefined;
    const contractorOrg =
      state.orgs.find((o) => o.id === (params.contractorOrgId ?? linkedRfi?.contractorOrgId)) ??
      currentOrg;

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
      cubeId,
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
      castingPhoto: params.castingPhoto,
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

    setState((s) => ({ ...s, cubeSamples: [sample, ...s.cubeSamples] }));
    if (isSupabaseConfigured()) {
      void (async () => {
        const uploadedPhoto = sample.castingPhoto
          ? await uploadAttachmentToStorage(`cubes/${sample.id}`, sample.castingPhoto)
          : undefined;
        await syncCubeSampleToSupabase({ ...sample, castingPhoto: uploadedPhoto });
        await insertCubeAuditEventToSupabase(evt);
      })();
    }
    return { ok: true, sample };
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

  const enterCubeTestResult: AppContextValue["enterCubeTestResult"] = (params) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    const sample = state.cubeSamples.find((s) => s.id === params.sampleId);
    if (!sample) return { ok: false, error: "Sample not found." };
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
      attachments: params.attachments,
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

    const nextSamples = applyResultAndEvaluate(sample, result, evt, state.cubeSamples);
    setState((s) => ({ ...s, cubeSamples: nextSamples }));

    if (isSupabaseConfigured()) {
      const updatedTarget = nextSamples.find((s) => s.id === sample.id);
      if (updatedTarget) {
        void (async () => {
          const uploadedAtts = await Promise.all(
            result.attachments.map((a) => uploadAttachmentToStorage(`cubes/${sample.id}`, a))
          );
          const syncedSample: CubeSample = {
            ...updatedTarget,
            results: updatedTarget.results.map((r) =>
              r.id === result.id ? { ...r, attachments: uploadedAtts } : r
            ),
          };
          await syncCubeSampleToSupabase(syncedSample);
          await insertCubeAuditEventToSupabase(evt);
        })();
      }
    }
    return { ok: true };
  };

  const approveCubeCorrection: AppContextValue["approveCubeCorrection"] = (params) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    if (currentUser.role !== "pm_qc" && currentUser.role !== "admin") {
      return { ok: false, error: "Only QC Head (PM) or Admin can approve corrections." };
    }
    if (!params.reason.trim()) {
      return { ok: false, error: "Correction reason is mandatory." };
    }
    const sample = state.cubeSamples.find((s) => s.id === params.sampleId);
    const oldRes = sample?.results.find((r) => r.ageDays === params.ageDays);
    if (!sample || !oldRes) {
      return { ok: false, error: "Existing result not found." };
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

    const nextSamples = applyResultAndEvaluate(sample, newRes, evt, state.cubeSamples);
    setState((s) => ({ ...s, cubeSamples: nextSamples }));
    if (isSupabaseConfigured()) {
      const updated = nextSamples.find((s) => s.id === sample.id);
      if (updated) {
        void syncCubeSampleToSupabase(updated);
        void insertCubeAuditEventToSupabase(evt);
      }
    }
    return { ok: true };
  };

  const orderCubeInvestigation: AppContextValue["orderCubeInvestigation"] = (
    sampleId,
    investigationType,
    reason
  ) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    if (currentUser.role !== "pm_qc" && currentUser.role !== "admin") {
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

    setState((s) => ({
      ...s,
      cubeSamples: s.cubeSamples.map((sample) => {
        if (sample.id !== sampleId) return sample;
        const updated: CubeSample = {
          ...sample,
          status: nextStatus,
          updatedAt: nowIso,
          investigations: [...sample.investigations, inv],
          auditLog: [...sample.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void syncCubeSampleToSupabase(updated);
          void insertCubeAuditEventToSupabase(evt);
        }
        return updated;
      }),
    }));
    return { ok: true };
  };

  const enterCoreResults: AppContextValue["enterCoreResults"] = (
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

    setState((s) => ({
      ...s,
      cubeSamples: s.cubeSamples.map((sm) => {
        if (sm.id !== sampleId) return sm;
        const invs = [...sm.investigations];
        const lastIdx = invs.length - 1;
        if (lastIdx >= 0) {
          invs[lastIdx] = {
            ...invs[lastIdx],
            coreValues,
            coreMeanMpa: meanMpa,
            corePassed: passed,
            coreReport,
          };
        }
        const updated: CubeSample = {
          ...sm,
          status: passed ? "Passed" : "Final review",
          tags: passed
            ? sm.tags.filter((t) => t !== "Strength not yet achieved")
            : sm.tags,
          updatedAt: nowIso,
          investigations: invs,
          auditLog: [...sm.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void (async () => {
            const uploadedReport = await uploadAttachmentToStorage(
              `cubes/${sampleId}`,
              coreReport
            );
            const finalInvs = updated.investigations.map((iv, idx) =>
              idx === lastIdx ? { ...iv, coreReport: uploadedReport } : iv
            );
            await syncCubeSampleToSupabase({ ...updated, investigations: finalInvs });
            await insertCubeAuditEventToSupabase(evt);
          })();
        }
        return updated;
      }),
    }));
    return { ok: true };
  };

  const recordCubeFinalDecision: AppContextValue["recordCubeFinalDecision"] = (
    sampleId,
    decision,
    reason,
    consultantAdvice
  ) => {
    if (!currentUser) return { ok: false, error: "Not signed in." };
    if (currentUser.role !== "pm_qc" && currentUser.role !== "admin") {
      return { ok: false, error: "Only QC Head or Admin can record final decision." };
    }
    if (!reason.trim()) return { ok: false, error: "Decision reason is mandatory." };
    if (!consultantAdvice) {
      return { ok: false, error: "Consultant advice file is mandatory." };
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

    setState((s) => ({
      ...s,
      cubeSamples: s.cubeSamples.map((sm) => {
        if (sm.id !== sampleId) return sm;
        const invs = [...sm.investigations];
        const lastIdx = invs.length - 1;
        if (lastIdx >= 0) {
          invs[lastIdx] = {
            ...invs[lastIdx],
            finalDecision: decision,
            finalReason: reason.trim(),
            consultantAdvice,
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
            consultantAdvice,
            decidedByName: actorName,
            decidedAt: nowIso,
            isLocked: true,
          });
        }
        const updated: CubeSample = {
          ...sm,
          status: decision === "Keep" ? "Passed" : "Final review",
          tags:
            decision === "Keep"
              ? sm.tags.filter((t) => t !== "Strength not yet achieved")
              : sm.tags,
          updatedAt: nowIso,
          investigations: invs,
          auditLog: [...sm.auditLog, evt],
        };
        if (isSupabaseConfigured()) {
          void (async () => {
            const uploadedAdvice = await uploadAttachmentToStorage(
              `cubes/${sampleId}`,
              consultantAdvice
            );
            const finalInvs = updated.investigations.map((iv, idx) =>
              idx === invs.length - 1 ? { ...iv, consultantAdvice: uploadedAdvice } : iv
            );
            await syncCubeSampleToSupabase({ ...updated, investigations: finalInvs });
            await insertCubeAuditEventToSupabase(evt);
          })();
        }
        return updated;
      }),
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
        updatePerson,
        updateCompanyDetails,
        togglePersonStatus,
        toggleProjectMember,
        assignMemberGroup,
        toggleMemberGroup,
        createProjectGroup,
        updateProjectGroup,
        deleteProjectGroup,
        fetchTemplateGroups,
        hasProjectAccess,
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
