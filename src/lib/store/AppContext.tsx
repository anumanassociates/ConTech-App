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
  WbsNode,
} from "../types";
import {
  createAuditEvent,
  validateRevisionForSubmit,
} from "../workflow";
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
  currentUser: CompanyPerson | null;
  currentOrg: Organization | null;
  signIn: (email: string) => { ok: boolean; error?: string };
  signInAsPerson: (personId: string) => void;
  signUpWithInvite: (params: {
    inviteCode: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  }) => { ok: boolean; error?: string };
  signOut: () => void;
  createProject: (p: Omit<Project, "id" | "modules" | "slaConfig" | "pmName">) => Project;
  deleteProject: (projectId: string) => void;
  addPerson: (p: Omit<CompanyPerson, "id">) => void;
  togglePersonStatus: (personId: string) => void;
  toggleProjectMember: (projectId: string, personId: string) => void;
  addWbsNode: (node: Omit<WbsNode, "id">) => void;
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

const STORAGE_KEY = "anuman_sitecheck_state_v1";

const initialState: AppState = {
  orgs: SEED_ORGS,
  people: SEED_PEOPLE,
  projects: SEED_PROJECTS,
  projectMembers: SEED_PROJECT_MEMBERS,
  wbsNodes: SEED_WBS,
  templates: SEED_TEMPLATES,
  inviteCodes: SEED_INVITE_CODES,
  rfis: SEED_RFIS,
  delegations: SEED_DELEGATIONS,
  currentUserId: "usr-sarah", // Default logged-in QC Lead for instant web preview; user can switch or sign out
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        setState(parsed);
      }
    } catch {
      // ignore storage errors
    }
    setHydrated(true);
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

  const signIn = (email: string) => {
    const found = state.people.find(
      (p) => p.email.toLowerCase() === email.trim().toLowerCase() && p.status === "Active"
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

  const signUpWithInvite: AppContextValue["signUpWithInvite"] = ({
    inviteCode,
    firstName,
    lastName,
    email,
    phone,
  }) => {
    const codeObj = state.inviteCodes.find(
      (c) =>
        c.code.toUpperCase() === inviteCode.trim().toUpperCase() &&
        !c.usedByEmail &&
        new Date(c.expiresAt).getTime() > Date.now()
    );
    if (!codeObj) {
      return { ok: false, error: "Invalid, expired, or already-used invite code." };
    }
    const newId = `usr-${Date.now()}`;
    const newPerson: CompanyPerson = {
      id: newId,
      orgId: codeObj.orgId,
      employeeId: `EXT-${String(state.people.length + 1).padStart(2, "0")}`,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      designation: codeObj.role === "contractor_engineer" ? "Engineer" : "QC Inspector",
      department: codeObj.role === "contractor_engineer" ? "Contractor" : "QC",
      role: codeObj.role,
      discipline: codeObj.discipline,
      status: "Active",
    };
    const newMember: ProjectMember = {
      id: `pm-${Date.now()}`,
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
        c.id === codeObj.id ? { ...c, usedByEmail: email.trim() } : c
      ),
      currentUserId: newId,
    }));
    return { ok: true };
  };

  const signOut = () => setState((s) => ({ ...s, currentUserId: null }));

  const createProject: AppContextValue["createProject"] = (p) => {
    const proj: Project = {
      ...p,
      id: `prj-${Date.now()}`,
      pmName: currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : "Siddharth Deore",
      modules: ["Design", "Execution", "Daily Log", "Quality", "Safety"],
      slaConfig: {
        assignmentHours: 4,
        reviewHours: 24,
        nearBreachHours: 2,
        noticePeriodHours: 24,
      },
    };
    setState((s) => ({ ...s, projects: [proj, ...s.projects] }));
    return proj;
  };

  const deleteProject = (projectId: string) => {
    setState((s) => ({
      ...s,
      projects: s.projects.filter((p) => p.id !== projectId),
    }));
  };

  const addPerson: AppContextValue["addPerson"] = (p) => {
    const person: CompanyPerson = { ...p, id: `usr-${Date.now()}` };
    setState((s) => ({ ...s, people: [...s.people, person] }));
  };

  const togglePersonStatus: AppContextValue["togglePersonStatus"] = (personId) => {
    if (currentUser?.role !== "admin") return;
    setState((s) => ({
      ...s,
      people: s.people.map((p) =>
        p.id === personId
          ? { ...p, status: p.status === "Active" ? "In-Active" : "Active" }
          : p
      ),
    }));
  };

  const toggleProjectMember = (projectId: string, personId: string) => {
    setState((s) => {
      const existing = s.projectMembers.find(
        (m) => m.projectId === projectId && m.personId === personId
      );
      if (existing) {
        return {
          ...s,
          projectMembers: s.projectMembers.map((m) =>
            m.id === existing.id ? { ...m, active: !m.active } : m
          ),
        };
      }
      const person = s.people.find((p) => p.id === personId);
      const newM: ProjectMember = {
        id: `pm-${Date.now()}`,
        projectId,
        personId,
        role: person?.role ?? "contractor_engineer",
        discipline: person?.discipline,
        active: true,
      };
      return { ...s, projectMembers: [...s.projectMembers, newM] };
    });
  };

  const addWbsNode: AppContextValue["addWbsNode"] = (node) => {
    const newNode: WbsNode = { ...node, id: `wbs-${Date.now()}` };
    setState((s) => ({ ...s, wbsNodes: [...s.wbsNodes, newNode] }));
  };

  const createInviteCode: AppContextValue["createInviteCode"] = (params) => {
    const codeStr = `${params.role === "contractor_engineer" ? "CTR" : "QC"}-${Math.random()
      .toString(36)
      .substring(2, 7)
      .toUpperCase()}`;
    const inv: InviteCode = {
      id: `inv-${Date.now()}`,
      code: codeStr,
      projectId: params.projectId,
      orgId: params.orgId,
      role: params.role,
      discipline: params.discipline,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
    };
    setState((s) => ({ ...s, inviteCodes: [inv, ...s.inviteCodes] }));
    return inv;
  };

  const addTemplate: AppContextValue["addTemplate"] = (t) => {
    setState((s) => ({
      ...s,
      templates: [...s.templates, { ...t, id: `tpl-${Date.now()}` }],
    }));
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
      const errors = validateRevisionForSubmit(candidateRev, project.slaConfig);
      if (errors.length > 0) {
        return { ok: false, errors };
      }
    }

    const nowIso = new Date().toISOString();
    const targetId = existing ? existing.id : `rfi-${Date.now()}`;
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
        return {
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
        return {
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

        return {
          ...rfi,
          status: nextStatus,
          currentRevision: nextRevNo,
          updatedAt: nowIso,
          revisions,
          auditLog: [...rfi.auditLog, evt],
        };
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
        return {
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
        return {
          ...rfi,
          status: "Draft",
          currentRevision: nextRevNo,
          updatedAt: nowIso,
          revisions,
          auditLog: [...rfi.auditLog, evt],
        };
      }),
    }));
    return { ok: true };
  };

  const addDelegation: AppContextValue["addDelegation"] = (d) => {
    setState((s) => ({
      ...s,
      delegations: [...s.delegations, { ...d, id: `del-${Date.now()}` }],
    }));
  };

  const updateProjectSla: AppContextValue["updateProjectSla"] = (projectId, slaConfig) => {
    setState((s) => ({
      ...s,
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, slaConfig } : p)),
    }));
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
        currentUser,
        currentOrg,
        signIn,
        signInAsPerson,
        signUpWithInvite,
        signOut,
        createProject,
        deleteProject,
        addPerson,
        togglePersonStatus,
        toggleProjectMember,
        addWbsNode,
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
