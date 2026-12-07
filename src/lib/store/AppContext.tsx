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
  return { ...raw, projects, wbsNodes };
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
