"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ChecklistTemplate,
  CompanyPerson,
  Delegation,
  InviteCode,
  ProjectMember,
  RfiRecord,
  RfiRevision,
  RfiStatus,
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
  QualityCheckRecord,
  SafetyRecord,
  ScheduleActivityRecord,
  SitePhotoRecord,
} from "../modules/types";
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
import { createAuditEvent, validateRevisionForSubmit } from "../workflow";
import { getSupabaseClient, isSupabaseConfigured } from "../supabase/client";
import {
  deleteWbsNodesFromSupabase,
  fetchBootstrapIdentityFromSupabase,
  fetchProjectWorkspaceFromSupabase,
  fetchRfiAttachmentsFromSupabase,
  insertAuditEventToSupabase,
  syncRfiRecordToSupabase,
  uploadAttachmentToStorage,
  upsertWbsNodesToSupabase,
} from "../supabase/repository";
import {
  EMPTY_SUITE_MODULE_DATA,
  SuiteModuleData,
  upsertSuiteRow,
  upsertSuiteRowsBatch,
} from "../supabase/modulesRepository";
import { sanitizeStateForLocalStorage } from "./offlineBlobStore";
import {
  AppContextValue,
  AppState,
  AuthContextValue,
  AuthSlice,
  ProjectContextValue,
  ProjectSlice,
  RfiContextValue,
  RfiSlice,
  SuiteModulesContextValue,
} from "./storeTypes";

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

const EMPTY_AUTH: AuthSlice = {
  orgs: [],
  people: [],
  inviteCodes: [],
  currentUserId: null,
};

const EMPTY_PROJECTS: ProjectSlice = {
  projects: [],
  projectMembers: [],
  wbsNodes: [],
  templates: [],
  delegations: [],
};

const EMPTY_RFIS: RfiSlice = {
  rfis: [],
};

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

function normalizeWbsNodes(rawNodes: WbsNode[]): WbsNode[] {
  const byId = new Map(rawNodes.map((n) => [n.id, n]));
  return rawNodes.map((n, idx) => {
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
}

async function loadDemoSeedBundle(): Promise<AppState> {
  const [coreSeed, modSeed] = await Promise.all([
    import("./seed"),
    import("./seedModules"),
  ]);
  return {
    orgs: coreSeed.SEED_ORGS,
    people: coreSeed.SEED_PEOPLE,
    projects: coreSeed.SEED_PROJECTS,
    projectMembers: coreSeed.SEED_PROJECT_MEMBERS,
    wbsNodes: normalizeWbsNodes(coreSeed.SEED_WBS),
    templates: coreSeed.SEED_TEMPLATES,
    inviteCodes: coreSeed.SEED_INVITE_CODES,
    rfis: coreSeed.SEED_RFIS,
    delegations: coreSeed.SEED_DELEGATIONS,
    projectItems: modSeed.SEED_PROJECT_ITEMS,
    sitePhotos: modSeed.SEED_SITE_PHOTOS,
    projectDocuments: modSeed.SEED_PROJECT_DOCUMENTS,
    safetyRecords: modSeed.SEED_SAFETY_RECORDS,
    contractsBoq: modSeed.SEED_CONTRACTS_BOQ,
    qualityChecks: modSeed.SEED_QUALITY_CHECKS,
    ipcBills: modSeed.SEED_IPC_BILLS,
    dprEntries: modSeed.SEED_DPR_ENTRIES,
    mprReports: modSeed.SEED_MPR_REPORTS,
    hindrances: modSeed.SEED_HINDRANCES,
    manpowerLogs: modSeed.SEED_MANPOWER_LOGS,
    scheduleActivities: modSeed.SEED_SCHEDULE_ACTIVITIES,
    momMeetings: modSeed.SEED_MOMS,
    currentUserId: "usr-sarah",
  };
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ProjectContext = createContext<ProjectContextValue | null>(null);
const RfiContext = createContext<RfiContextValue | null>(null);
const SuiteModulesContext = createContext<SuiteModulesContextValue | null>(null);
const LegacyAppContext = createContext<AppContextValue | null>(null);

function mergeByProject<T extends { projectId: string }>(
  existing: T[],
  projectId: string,
  incoming: T[]
): T[] {
  const others = existing.filter((row) => row.projectId !== projectId);
  return [...incoming, ...others];
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isCloudConnected, setIsCloudConnected] = useState(() =>
    isSupabaseConfigured()
  );
  const [hydrated, setHydrated] = useState(false);

  // 4 independent state slices so updates to RFIs or Suite Modules do NOT re-render unrelated consumers
  const [auth, setAuthRaw] = useState<AuthSlice>(EMPTY_AUTH);
  const [proj, setProjRaw] = useState<ProjectSlice>(EMPTY_PROJECTS);
  const [rfiSlice, setRfiRaw] = useState<RfiSlice>(EMPTY_RFIS);
  const [suite, setSuiteRaw] = useState<SuiteModuleData>(EMPTY_SUITE_MODULE_DATA);

  const [loadedProjectIds, setLoadedProjectIds] = useState<string[]>([]);
  const [loadingProjectId, setLoadingProjectId] = useState<string | null>(null);

  const authRef = useRef<AuthSlice>(auth);
  const projRef = useRef<ProjectSlice>(proj);
  const rfiRef = useRef<RfiSlice>(rfiSlice);
  const suiteRef = useRef<SuiteModuleData>(suite);
  const loadedProjectsRef = useRef<Set<string>>(new Set());
  const inflightProjectsRef = useRef<Map<string, Promise<void>>>(new Map());
  const inflightRfiMediaRef = useRef<Set<string>>(new Set());

  const setAuth = useCallback((updater: AuthSlice | ((p: AuthSlice) => AuthSlice)) => {
    setAuthRaw((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      authRef.current = next;
      return next;
    });
  }, []);

  const setProj = useCallback((updater: ProjectSlice | ((p: ProjectSlice) => ProjectSlice)) => {
    setProjRaw((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      projRef.current = next;
      return next;
    });
  }, []);

  const setRfiSlice = useCallback((updater: RfiSlice | ((p: RfiSlice) => RfiSlice)) => {
    setRfiRaw((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      rfiRef.current = next;
      return next;
    });
  }, []);

  const setSuite = useCallback(
    (updater: SuiteModuleData | ((p: SuiteModuleData) => SuiteModuleData)) => {
      setSuiteRaw((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        suiteRef.current = next;
        return next;
      });
    },
    []
  );

  // Fast Boot Initialization:
  // - Cloud Mode: runs lightweight 10-query bootstrap without `*`, base64 media, or per-project module tables.
  // - Demo Mode: dynamically imports seed modules only when not using Supabase.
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
            setAuth((prev) => ({ ...prev, currentUserId: null }));
            setHydrated(true);
          }
          return;
        }
        const bootData = await fetchBootstrapIdentityFromSupabase();
        if (active && bootData) {
          const matched = bootData.people.find(
            (p) =>
              p.status === "Active" &&
              p.email.toLowerCase() === (authUser.email ?? "").toLowerCase()
          );
          if (bootData.orgs.length > 0) {
            setAuth({
              orgs: bootData.orgs,
              people: bootData.people,
              inviteCodes: bootData.inviteCodes,
              currentUserId: matched?.id ?? null,
            });
            setProj({
              projects: bootData.projects,
              projectMembers: bootData.projectMembers,
              wbsNodes: [],
              templates: bootData.templates,
              delegations: bootData.delegations,
            });
            setRfiSlice({ rfis: bootData.rfis });
          } else {
            setAuth((prev) => ({ ...prev, currentUserId: matched?.id ?? null }));
          }
        }
        if (active) setHydrated(true);
        return;
      }

      // Demo / Offline Mode
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const fallbackDemo = await loadDemoSeedBundle();
        if (!active) return;
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<AppState>;
          const mergedProjects = (parsed.projects ?? fallbackDemo.projects).map((p) => ({
            ...p,
            projectType: p.projectType ?? "commercial",
            wbsMode: p.wbsMode ?? "hybrid",
            enabledModules: p.enabledModules ?? [...DEFAULT_ENABLED_MODULES],
          }));
          setAuth({
            orgs: parsed.orgs ?? fallbackDemo.orgs,
            people: parsed.people ?? fallbackDemo.people,
            inviteCodes: parsed.inviteCodes ?? fallbackDemo.inviteCodes,
            currentUserId:
              parsed.currentUserId !== undefined
                ? parsed.currentUserId
                : fallbackDemo.currentUserId,
          });
          setProj({
            projects: mergedProjects,
            projectMembers: parsed.projectMembers ?? fallbackDemo.projectMembers,
            wbsNodes: normalizeWbsNodes(parsed.wbsNodes ?? fallbackDemo.wbsNodes),
            templates: parsed.templates ?? fallbackDemo.templates,
            delegations: parsed.delegations ?? fallbackDemo.delegations,
          });
          setRfiSlice({ rfis: parsed.rfis ?? fallbackDemo.rfis });
          setSuite({
            projectItems: parsed.projectItems ?? fallbackDemo.projectItems,
            sitePhotos: parsed.sitePhotos ?? fallbackDemo.sitePhotos,
            projectDocuments: parsed.projectDocuments ?? fallbackDemo.projectDocuments,
            safetyRecords: parsed.safetyRecords ?? fallbackDemo.safetyRecords,
            contractsBoq: parsed.contractsBoq ?? fallbackDemo.contractsBoq,
            qualityChecks: parsed.qualityChecks ?? fallbackDemo.qualityChecks,
            ipcBills: parsed.ipcBills ?? fallbackDemo.ipcBills,
            dprEntries: parsed.dprEntries ?? fallbackDemo.dprEntries,
            mprReports: parsed.mprReports ?? fallbackDemo.mprReports,
            hindrances: parsed.hindrances ?? fallbackDemo.hindrances,
            manpowerLogs: parsed.manpowerLogs ?? fallbackDemo.manpowerLogs,
            scheduleActivities:
              parsed.scheduleActivities ?? fallbackDemo.scheduleActivities,
            momMeetings: parsed.momMeetings ?? fallbackDemo.momMeetings,
          });
        } else {
          setAuth({
            orgs: fallbackDemo.orgs,
            people: fallbackDemo.people,
            inviteCodes: fallbackDemo.inviteCodes,
            currentUserId: fallbackDemo.currentUserId,
          });
          setProj({
            projects: fallbackDemo.projects,
            projectMembers: fallbackDemo.projectMembers,
            wbsNodes: fallbackDemo.wbsNodes,
            templates: fallbackDemo.templates,
            delegations: fallbackDemo.delegations,
          });
          setRfiSlice({ rfis: fallbackDemo.rfis });
          setSuite({
            projectItems: fallbackDemo.projectItems,
            sitePhotos: fallbackDemo.sitePhotos,
            projectDocuments: fallbackDemo.projectDocuments,
            safetyRecords: fallbackDemo.safetyRecords,
            contractsBoq: fallbackDemo.contractsBoq,
            qualityChecks: fallbackDemo.qualityChecks,
            ipcBills: fallbackDemo.ipcBills,
            dprEntries: fallbackDemo.dprEntries,
            mprReports: fallbackDemo.mprReports,
            hindrances: fallbackDemo.hindrances,
            manpowerLogs: fallbackDemo.manpowerLogs,
            scheduleActivities: fallbackDemo.scheduleActivities,
            momMeetings: fallbackDemo.momMeetings,
          });
        }
      } catch {
        // fallback cleanly
      }
      if (active) setHydrated(true);
    }
    void init();
    return () => {
      active = false;
    };
  }, [setAuth, setProj, setRfiSlice, setSuite]);

  // Debounced base64-free localStorage persistence (ONLY when NOT in Supabase Cloud Mode)
  useEffect(() => {
    if (!hydrated || isCloudConnected) return;
    const timer = window.setTimeout(() => {
      try {
        const snapshot: AppState = {
          ...authRef.current,
          ...projRef.current,
          ...rfiRef.current,
          ...suiteRef.current,
        };
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(sanitizeStateForLocalStorage(snapshot))
        );
      } catch {
        // ignore storage quota errors
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [hydrated, isCloudConnected, auth, proj, rfiSlice, suite]);

  const currentUser = useMemo(
    () => auth.people.find((p) => p.id === auth.currentUserId) ?? null,
    [auth.people, auth.currentUserId]
  );

  const currentOrg = useMemo(
    () =>
      currentUser
        ? auth.orgs.find((o) => o.id === currentUser.orgId) ?? null
        : null,
    [auth.orgs, currentUser]
  );

  // Lazy Per-Project Loader: fetches WBS & enabled suite modules ONLY when a project is opened
  const ensureProjectLoaded: ProjectContextValue["ensureProjectLoaded"] = useCallback(
    async (projectId, force = false) => {
      if (!projectId || !isSupabaseConfigured()) return;
      if (!force && loadedProjectsRef.current.has(projectId)) return;

      const existingPromise = inflightProjectsRef.current.get(projectId);
      if (existingPromise) {
        await existingPromise;
        return;
      }

      const targetProject = projRef.current.projects.find((p) => p.id === projectId);
      setLoadingProjectId(projectId);

      const p = (async () => {
        try {
          const workspace = await fetchProjectWorkspaceFromSupabase(
            projectId,
            targetProject?.enabledModules
          );
          loadedProjectsRef.current.add(projectId);
          setLoadedProjectIds(Array.from(loadedProjectsRef.current));
          setProj((prev) => ({
            ...prev,
            wbsNodes: mergeByProject(prev.wbsNodes, projectId, workspace.wbsNodes),
          }));
          setSuite((prev) => ({
            projectItems: mergeByProject(
              prev.projectItems,
              projectId,
              workspace.suiteData.projectItems
            ),
            sitePhotos: mergeByProject(
              prev.sitePhotos,
              projectId,
              workspace.suiteData.sitePhotos
            ),
            projectDocuments: mergeByProject(
              prev.projectDocuments,
              projectId,
              workspace.suiteData.projectDocuments
            ),
            safetyRecords: mergeByProject(
              prev.safetyRecords,
              projectId,
              workspace.suiteData.safetyRecords
            ),
            contractsBoq: mergeByProject(
              prev.contractsBoq,
              projectId,
              workspace.suiteData.contractsBoq
            ),
            qualityChecks: mergeByProject(
              prev.qualityChecks,
              projectId,
              workspace.suiteData.qualityChecks
            ),
            ipcBills: mergeByProject(
              prev.ipcBills,
              projectId,
              workspace.suiteData.ipcBills
            ),
            dprEntries: mergeByProject(
              prev.dprEntries,
              projectId,
              workspace.suiteData.dprEntries
            ),
            mprReports: mergeByProject(
              prev.mprReports,
              projectId,
              workspace.suiteData.mprReports
            ),
            hindrances: mergeByProject(
              prev.hindrances,
              projectId,
              workspace.suiteData.hindrances
            ),
            manpowerLogs: mergeByProject(
              prev.manpowerLogs,
              projectId,
              workspace.suiteData.manpowerLogs
            ),
            scheduleActivities: mergeByProject(
              prev.scheduleActivities,
              projectId,
              workspace.suiteData.scheduleActivities
            ),
            momMeetings: mergeByProject(
              prev.momMeetings,
              projectId,
              workspace.suiteData.momMeetings
            ),
          }));
        } finally {
          inflightProjectsRef.current.delete(projectId);
          setLoadingProjectId((cur) => (cur === projectId ? null : cur));
        }
      })();

      inflightProjectsRef.current.set(projectId, p);
      await p;
    },
    [setProj, setSuite]
  );

  // --- Auth Actions ---
  const signIn: AuthContextValue["signIn"] = useCallback(
    async (email, password) => {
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
        const bootData = await fetchBootstrapIdentityFromSupabase();
        const peopleList = bootData?.people ?? authRef.current.people;
        const membersList = bootData?.projectMembers ?? projRef.current.projectMembers;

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
            error:
              "You are not assigned to any active project yet. Contact your Project Admin.",
          };
        }

        void sb
          .from("company_people")
          .update({ auth_user_id: data.user.id })
          .eq("id", found.id);

        if (bootData && bootData.orgs.length > 0) {
          setAuth({
            orgs: bootData.orgs,
            people: bootData.people,
            inviteCodes: bootData.inviteCodes,
            currentUserId: found.id,
          });
          setProj({
            projects: bootData.projects,
            projectMembers: bootData.projectMembers,
            wbsNodes: [],
            templates: bootData.templates,
            delegations: bootData.delegations,
          });
          setRfiSlice({ rfis: bootData.rfis });
          loadedProjectsRef.current.clear();
          setLoadedProjectIds([]);
        } else {
          setAuth((prev) => ({ ...prev, currentUserId: found.id }));
        }
        return { ok: true };
      }

      const found = authRef.current.people.find(
        (p) => p.email.toLowerCase() === cleanEmail && p.status === "Active"
      );
      if (!found) {
        return { ok: false, error: "No active account found for this email." };
      }
      const hasProject =
        found.role === "admin" ||
        projRef.current.projectMembers.some(
          (m) => m.personId === found.id && m.active
        );
      if (!hasProject) {
        return {
          ok: false,
          error: "You are not assigned to any active project yet.",
        };
      }
      setAuth((prev) => ({ ...prev, currentUserId: found.id }));
      return { ok: true };
    },
    [setAuth, setProj, setRfiSlice]
  );

  const signInAsPerson = useCallback(
    (personId: string) => {
      setAuth((prev) => ({ ...prev, currentUserId: personId }));
    },
    [setAuth]
  );

  const signUpWithInvite: AuthContextValue["signUpWithInvite"] = useCallback(
    async ({ inviteCode, firstName, lastName, email, phone, password }) => {
      const cleanEmail = email.trim().toLowerCase();
      const sb = getSupabaseClient();
      let codeObj = authRef.current.inviteCodes.find(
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
        if (error) return { ok: false, error: error.message };
        authUserId = data.user?.id;
        needsVerification = !data.session;
      }

      const newId = newUuid();
      const newPerson: CompanyPerson = {
        id: newId,
        orgId: codeObj.orgId,
        employeeId: `EXT-${String(authRef.current.people.length + 1).padStart(2, "0")}`,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        designation:
          codeObj.role === "contractor_engineer" ? "Engineer" : "QC Inspector",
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

      setAuth((prev) => ({
        ...prev,
        people: [...prev.people, newPerson],
        inviteCodes: prev.inviteCodes.map((c) =>
          c.id === codeObj.id ? { ...c, usedByEmail: cleanEmail } : c
        ),
        currentUserId: needsVerification ? null : newId,
      }));
      setProj((prev) => ({
        ...prev,
        projectMembers: [...prev.projectMembers, newMember],
      }));
      return { ok: true, needsVerification };
    },
    [setAuth, setProj]
  );

  const signOut: AuthContextValue["signOut"] = useCallback(async () => {
    const sb = getSupabaseClient();
    if (sb) await sb.auth.signOut();
    loadedProjectsRef.current.clear();
    setLoadedProjectIds([]);
    setAuth((prev) => ({ ...prev, currentUserId: null }));
  }, [setAuth]);

  const resetPassword: AuthContextValue["resetPassword"] = useCallback(async (email) => {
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
  }, []);

  const addPerson: AuthContextValue["addPerson"] = useCallback(
    async (p, initialPassword) => {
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
        setAuth((prev) => ({ ...prev, people: [...prev.people, person] }));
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
      setAuth((prev) => ({ ...prev, people: [...prev.people, person] }));
      return { ok: true, message: "Person added to directory." };
    },
    [setAuth]
  );

  const togglePersonStatus: AuthContextValue["togglePersonStatus"] = useCallback(
    (personId) => {
      const cur = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      if (cur?.role !== "admin") return;
      const target = authRef.current.people.find((p) => p.id === personId);
      const nextStatus = target?.status === "Active" ? "In-Active" : "Active";
      setAuth((prev) => ({
        ...prev,
        people: prev.people.map((p) =>
          p.id === personId ? { ...p, status: nextStatus } : p
        ),
      }));
      const sb = getSupabaseClient();
      if (sb) {
        void sb.from("company_people").update({ status: nextStatus }).eq("id", personId);
      }
    },
    [setAuth]
  );

  const createInviteCode: AuthContextValue["createInviteCode"] = useCallback(
    (params) => {
      const codeStr = `${
        params.role === "contractor_engineer" ? "CTR" : "QC"
      }-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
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
      setAuth((prev) => ({ ...prev, inviteCodes: [inv, ...prev.inviteCodes] }));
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
    },
    [setAuth]
  );

  const dismissAlert: AuthContextValue["dismissAlert"] = useCallback(
    (alertId) => {
      const uid = authRef.current.currentUserId;
      if (!uid) return;
      let nextIds: string[] = [];
      setAuth((prev) => ({
        ...prev,
        people: prev.people.map((p) => {
          if (p.id !== uid) return p;
          const cur = new Set(p.dismissedAlertIds ?? []);
          cur.add(alertId);
          nextIds = Array.from(cur);
          return { ...p, dismissedAlertIds: nextIds };
        }),
      }));
      const sb = getSupabaseClient();
      if (sb && nextIds.length > 0) {
        void sb
          .from("company_people")
          .update({ dismissed_alert_ids: nextIds })
          .eq("id", uid)
          .then(() => undefined);
      }
    },
    [setAuth]
  );

  const resetDemoData = useCallback(() => {
    void (async () => {
      const demo = await loadDemoSeedBundle();
      setAuth({
        orgs: demo.orgs,
        people: demo.people,
        inviteCodes: demo.inviteCodes,
        currentUserId: demo.currentUserId,
      });
      setProj({
        projects: demo.projects,
        projectMembers: demo.projectMembers,
        wbsNodes: demo.wbsNodes,
        templates: demo.templates,
        delegations: demo.delegations,
      });
      setRfiSlice({ rfis: demo.rfis });
      setSuite({
        projectItems: demo.projectItems,
        sitePhotos: demo.sitePhotos,
        projectDocuments: demo.projectDocuments,
        safetyRecords: demo.safetyRecords,
        contractsBoq: demo.contractsBoq,
        qualityChecks: demo.qualityChecks,
        ipcBills: demo.ipcBills,
        dprEntries: demo.dprEntries,
        mprReports: demo.mprReports,
        hindrances: demo.hindrances,
        manpowerLogs: demo.manpowerLogs,
        scheduleActivities: demo.scheduleActivities,
        momMeetings: demo.momMeetings,
      });
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
    })();
  }, [setAuth, setProj, setRfiSlice, setSuite]);

  // --- Project & WBS Actions ---
  const createProject: ProjectContextValue["createProject"] = useCallback(
    (p) => {
      const projId = newUuid();
      const projectType = p.projectType ?? "commercial";
      const curUser = authRef.current.people.find(
        (x) => x.id === authRef.current.currentUserId
      );
      const newProj = {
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
        pmName: curUser ? `${curUser.firstName} ${curUser.lastName}` : "Siddharth Deore",
        modules: ["Design", "Execution", "Daily Log", "Quality", "Safety"] as (
          | "Design"
          | "Execution"
          | "Daily Log"
          | "Quality"
          | "Safety"
        )[],
        enabledModules: p.enabledModules ?? [...DEFAULT_ENABLED_MODULES],
        slaConfig: {
          assignmentHours: 4,
          reviewHours: 24,
          nearBreachHours: 2,
          noticePeriodHours: 24,
        },
      };

      const templateNodes = p.seedWbsFromCatalog
        ? []
        : buildTemplateWbsNodes(newProj.id, newProj.scheduleType, newUuid);

      setProj((prev) => ({
        ...prev,
        projects: [newProj, ...prev.projects],
        wbsNodes:
          templateNodes.length > 0
            ? [...prev.wbsNodes, ...templateNodes]
            : prev.wbsNodes,
      }));

      // Lazy load sector items/WBS catalog dynamically so root JS stays tiny
      void (async () => {
        const { buildLazyWbsNodesFromCatalog, loadItemsCatalogForProjectType } =
          await import("../modules/catalogLoader");
        const sectorItems = await loadItemsCatalogForProjectType(projectType);
        const catalogItems: ProjectItemRecord[] = sectorItems.map((item) => ({
          id: newUuid(),
          projectId: newProj.id,
          itemNo: item.itemNo,
          itemName: item.itemName,
          subItemNo: item.subItemNo,
          subItemName: item.subItemName,
          source: item.source,
        }));
        const catalogWbs = p.seedWbsFromCatalog
          ? await buildLazyWbsNodesFromCatalog(newProj.id, projectType, newUuid)
          : [];

        if (catalogWbs.length > 0) {
          setProj((prev) => ({ ...prev, wbsNodes: [...prev.wbsNodes, ...catalogWbs] }));
        }
        if (catalogItems.length > 0) {
          setSuite((prev) => ({
            ...prev,
            projectItems: [...prev.projectItems, ...catalogItems],
          }));
        }

        const sb = getSupabaseClient();
        if (sb) {
          const { error } = await sb.from("projects").insert({
            id: newProj.id,
            code: newProj.code,
            name: newProj.name,
            client_name: newProj.clientName,
            location: newProj.location,
            currency: newProj.currency,
            project_type: newProj.projectType,
            schedule_type: newProj.scheduleType,
            wbs_mode: newProj.wbsMode,
            start_date: newProj.startDate,
            end_date: newProj.endDate,
            pm_name: newProj.pmName,
            modules: newProj.modules,
            enabled_modules: newProj.enabledModules,
            sla_config: newProj.slaConfig,
          });
          if (!error) {
            const nodesToSave = catalogWbs.length > 0 ? catalogWbs : templateNodes;
            if (nodesToSave.length > 0) await upsertWbsNodesToSupabase(nodesToSave);
            if (catalogItems.length > 0) {
              await upsertSuiteRowsBatch(
                "project_items",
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
          }
        }
      })();

      return newProj;
    },
    [setProj, setSuite]
  );

  const deleteProject: ProjectContextValue["deleteProject"] = useCallback(
    (projectId) => {
      setProj((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
      }));
      const sb = getSupabaseClient();
      if (sb) void sb.from("projects").delete().eq("id", projectId);
    },
    [setProj]
  );

  const toggleProjectMember: ProjectContextValue["toggleProjectMember"] = useCallback(
    (projectId, personId) => {
      const sb = getSupabaseClient();
      setProj((prev) => {
        const existing = prev.projectMembers.find(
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
            ...prev,
            projectMembers: prev.projectMembers.map((m) =>
              m.id === existing.id ? { ...m, active: nextActive } : m
            ),
          };
        }
        const person = authRef.current.people.find((p) => p.id === personId);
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
        return { ...prev, projectMembers: [...prev.projectMembers, newM] };
      });
    },
    [setProj]
  );

  const addWbsNode: ProjectContextValue["addWbsNode"] = useCallback(
    (node) => {
      const currentNodes = projRef.current.wbsNodes;
      const meta = computeNextWbsMetadata(currentNodes, node.projectId, node.parentId);
      const parent = node.parentId
        ? currentNodes.find((n) => n.id === node.parentId)
        : undefined;
      if (parent && parent.depth >= MAX_WBS_DEPTH) return null;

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
        plannedQty: node.plannedQty,
        qtyUnit: node.qtyUnit,
      };
      setProj((prev) => ({ ...prev, wbsNodes: [...prev.wbsNodes, newNode] }));
      if (isSupabaseConfigured()) void upsertWbsNodesToSupabase([newNode]);
      return newNode;
    },
    [setProj]
  );

  const updateWbsNode: ProjectContextValue["updateWbsNode"] = useCallback(
    (nodeId, patch) => {
      let updatedNode: WbsNode | undefined;
      setProj((prev) => ({
        ...prev,
        wbsNodes: prev.wbsNodes.map((n) => {
          if (n.id !== nodeId) return n;
          updatedNode = { ...n, ...patch };
          return updatedNode;
        }),
      }));
      if (updatedNode && isSupabaseConfigured()) {
        void upsertWbsNodesToSupabase([updatedNode]);
      }
    },
    [setProj]
  );

  const deleteWbsNode: ProjectContextValue["deleteWbsNode"] = useCallback(
    (nodeId) => {
      const idsToDelete = getWbsDescendantIds(projRef.current.wbsNodes, nodeId);
      const deleteSet = new Set(idsToDelete);
      setProj((prev) => ({
        ...prev,
        wbsNodes: prev.wbsNodes.filter((n) => !deleteSet.has(n.id)),
      }));
      if (isSupabaseConfigured()) void deleteWbsNodesFromSupabase(idsToDelete);
    },
    [setProj]
  );

  const cloneWbsSubtreeToSiblings: ProjectContextValue["cloneWbsSubtreeToSiblings"] =
    useCallback(
      (sourceNodeId, targetParentIds) => {
        const snapshot = projRef.current.wbsNodes;
        const sourceNode = snapshot.find((n) => n.id === sourceNodeId);
        if (!sourceNode) return 0;

        const created: WbsNode[] = [];
        const copyChildren = (
          srcParentId: string,
          destParent: WbsNode,
          workingNodes: WbsNode[]
        ) => {
          if (destParent.depth >= MAX_WBS_DEPTH) return;
          const srcChildren = getWbsChildren(snapshot, sourceNode.projectId, srcParentId);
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
              if (matchedDest) copyChildren(child.id, matchedDest, workingNodes);
              return;
            }
            const meta = computeNextWbsMetadata(
              workingNodes,
              destParent.projectId,
              destParent.id
            );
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

        const working = [...snapshot];
        targetParentIds.forEach((targetId) => {
          if (targetId === sourceNodeId) return;
          const destNode = working.find((n) => n.id === targetId);
          if (destNode) copyChildren(sourceNodeId, destNode, working);
        });

        if (created.length > 0) {
          setProj((prev) => ({ ...prev, wbsNodes: [...prev.wbsNodes, ...created] }));
          if (isSupabaseConfigured()) void upsertWbsNodesToSupabase(created);
        }
        return created.length;
      },
      [setProj]
    );

  const importScheduleWbsBatch: ProjectContextValue["importScheduleWbsBatch"] =
    useCallback(
      ({ projectId, nodes, activities, replaceExistingWbs }) => {
        const oldIds = replaceExistingWbs
          ? projRef.current.wbsNodes
              .filter((n) => n.projectId === projectId)
              .map((n) => n.id)
          : [];

        const createdActs: ScheduleActivityRecord[] = activities.map((a) => ({
          ...a,
          id: newUuid(),
        }));

        setProj((prev) => ({
          ...prev,
          wbsNodes: replaceExistingWbs
            ? [...prev.wbsNodes.filter((n) => n.projectId !== projectId), ...nodes]
            : [...prev.wbsNodes, ...nodes],
        }));

        if (createdActs.length > 0) {
          setSuite((prev) => ({
            ...prev,
            scheduleActivities: [...prev.scheduleActivities, ...createdActs],
          }));
        }

        if (isSupabaseConfigured()) {
          void (async () => {
            if (oldIds.length > 0) await deleteWbsNodesFromSupabase(oldIds);
            if (nodes.length > 0) await upsertWbsNodesToSupabase(nodes);
            if (createdActs.length > 0) {
              await upsertSuiteRowsBatch(
                "schedule_activities",
                createdActs.map((rec) => ({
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
                }))
              );
            }
          })();
        }

        return { addedNodes: nodes.length, addedActivities: createdActs.length };
      },
      [setProj, setSuite]
    );

  const updateProjectWbsMode: ProjectContextValue["updateProjectWbsMode"] = useCallback(
    (projectId, wbsMode) => {
      setProj((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId ? { ...p, wbsMode } : p
        ),
      }));
      const sb = getSupabaseClient();
      if (sb) {
        void sb.from("projects").update({ wbs_mode: wbsMode }).eq("id", projectId);
      }
    },
    [setProj]
  );

  const updateProjectEnabledModules: ProjectContextValue["updateProjectEnabledModules"] =
    useCallback(
      (projectId, enabledModules) => {
        const sanitized =
          enabledModules.length > 0 ? enabledModules : (["rfi"] as ModuleKey[]);
        setProj((prev) => ({
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === projectId ? { ...p, enabledModules: sanitized } : p
          ),
        }));
        const sb = getSupabaseClient();
        if (sb) {
          void sb
            .from("projects")
            .update({ enabled_modules: sanitized })
            .eq("id", projectId);
        }
      },
      [setProj]
    );

  const updateProjectSla: ProjectContextValue["updateProjectSla"] = useCallback(
    (projectId, slaConfig) => {
      setProj((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId ? { ...p, slaConfig } : p
        ),
      }));
      const sb = getSupabaseClient();
      if (sb) {
        void sb.from("projects").update({ sla_config: slaConfig }).eq("id", projectId);
      }
    },
    [setProj]
  );

  const addTemplate: ProjectContextValue["addTemplate"] = useCallback(
    (t) => {
      const tpl: ChecklistTemplate = { ...t, id: newUuid() };
      setProj((prev) => ({ ...prev, templates: [...prev.templates, tpl] }));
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
    },
    [setProj]
  );

  const addDelegation: ProjectContextValue["addDelegation"] = useCallback(
    (d) => {
      const del: Delegation = { ...d, id: newUuid() };
      setProj((prev) => ({ ...prev, delegations: [...prev.delegations, del] }));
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
    },
    [setProj]
  );

  const seedProjectWbsFromCatalog: ProjectContextValue["seedProjectWbsFromCatalog"] =
    useCallback(
      async (projectId) => {
        const projectObj = projRef.current.projects.find((p) => p.id === projectId);
        if (!projectObj) return 0;
        const { buildLazyWbsNodesFromCatalog } = await import(
          "../modules/catalogLoader"
        );
        const existingNames = new Set(
          projRef.current.wbsNodes
            .filter((n) => n.projectId === projectId && n.parentId === null)
            .map((n) => n.name.toLowerCase())
        );
        const catalogNodes = await buildLazyWbsNodesFromCatalog(
          projectId,
          projectObj.projectType ?? "commercial",
          newUuid
        );
        const addedRoots = catalogNodes.filter(
          (n) => n.parentId === null && !existingNames.has(n.name.toLowerCase())
        );
        const addedRootIds = new Set(addedRoots.map((r) => r.id));
        const finalNodes = catalogNodes.filter(
          (n) =>
            addedRootIds.has(n.id) || (n.parentId && addedRootIds.has(n.parentId))
        );
        if (finalNodes.length > 0) {
          setProj((prev) => ({ ...prev, wbsNodes: [...prev.wbsNodes, ...finalNodes] }));
          if (isSupabaseConfigured()) await upsertWbsNodesToSupabase(finalNodes);
        }
        return finalNodes.length;
      },
      [setProj]
    );

  // --- RFI Actions ---
  const createOrUpdateDraftRfi: RfiContextValue["createOrUpdateDraftRfi"] = useCallback(
    ({ projectId, rfiId, revision, submitNow }) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const curOrg = curUser
        ? authRef.current.orgs.find((o) => o.id === curUser.orgId)
        : undefined;
      if (!curUser || !curOrg) {
        return { ok: false, errors: ["You must be signed in."] };
      }
      const projectObj = projRef.current.projects.find((p) => p.id === projectId);
      if (!projectObj) return { ok: false, errors: ["Project not found."] };

      const existing = rfiId
        ? rfiRef.current.rfis.find((r) => r.id === rfiId)
        : undefined;
      const revNo = existing ? existing.currentRevision : 1;

      const candidateRev: RfiRevision = {
        ...revision,
        rfiCategory: revision.rfiCategory ?? "Request for Inspection",
        revisionNo: revNo,
        status: submitNow ? "Submitted" : "Draft",
        submittedAt: submitNow ? new Date().toISOString() : undefined,
        isLocked: submitNow,
      };

      if (submitNow) {
        const projectWbs = projRef.current.wbsNodes.filter(
          (n) => n.projectId === projectId
        );
        const errors = validateRevisionForSubmit(
          candidateRev,
          projectObj.slaConfig,
          Date.now(),
          projectWbs
        );
        if (errors.length > 0) return { ok: false, errors };
      }

      const nowIso = new Date().toISOString();
      const targetId = existing ? existing.id : newUuid();
      const projSlug =
        projectObj.code.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 6) || "PRJ";
      const discSlug =
        (candidateRev.discipline || "CIV")
          .replace(/[^A-Z]/gi, "")
          .toUpperCase()
          .slice(0, 3) || "CIV";
      const isInfoReq = candidateRev.rfiCategory === "Request for Information";
      const kindCode = isInfoReq ? "RFI" : "IR";
      const countOfKind = rfiRef.current.rfis.filter((r) => {
        if (r.projectId !== projectId) return false;
        const cur = r.revisions.find((x) => x.revisionNo === r.currentRevision);
        const cat = cur?.rfiCategory ?? "Request for Inspection";
        return cat === candidateRev.rfiCategory;
      }).length;
      const rfiNumber = existing
        ? existing.rfiNumber
        : `${projSlug}-${discSlug}-${kindCode}-${String(
            (isInfoReq ? 1 : 417) + countOfKind
          ).padStart(4, "0")}`;

      const evt = createAuditEvent({
        rfiId: targetId,
        revisionNo: revNo,
        eventType: submitNow ? "Submitted" : "Draft created",
        actor: curUser,
        actorRole: curUser.role,
        actorCompany: curOrg.name,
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
        setRfiSlice((prev) => ({
          ...prev,
          rfis: prev.rfis.map((r) => (r.id === existing.id ? savedRfi : r)),
        }));
      } else {
        savedRfi = {
          id: targetId,
          projectId,
          rfiNumber,
          contractorOrgId: curOrg.id,
          contractorOrgName: curOrg.name,
          createdByPersonId: curUser.id,
          createdByName: `${curUser.firstName} ${curUser.lastName}`,
          currentRevision: 1,
          status: candidateRev.status,
          revisions: [candidateRev],
          auditLog: [evt],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setRfiSlice((prev) => ({ ...prev, rfis: [savedRfi, ...prev.rfis] }));
      }

      if (isSupabaseConfigured()) {
        void (async () => {
          const uploaded = await Promise.all(
            candidateRev.attachments.map((att) =>
              att.storagePath ? att : uploadAttachmentToStorage(targetId, att)
            )
          );
          const syncedRfi: RfiRecord = {
            ...savedRfi,
            revisions: savedRfi.revisions.map((r) =>
              r.revisionNo === revNo ? { ...r, attachments: uploaded } : r
            ),
          };
          await syncRfiRecordToSupabase(syncedRfi, revNo);
          await insertAuditEventToSupabase(evt);
        })();
      }

      return { ok: true, rfi: savedRfi };
    },
    [setRfiSlice]
  );

  const assignRfi: RfiContextValue["assignRfi"] = useCallback(
    (rfiId, inspectorId, reason) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const curOrg = curUser
        ? authRef.current.orgs.find((o) => o.id === curUser.orgId)
        : undefined;
      if (!curUser || !curOrg) return;
      const inspector = authRef.current.people.find((p) => p.id === inspectorId);
      if (!inspector) return;
      const inspectorName = `${inspector.firstName} ${inspector.lastName}`;
      const nowIso = new Date().toISOString();

      setRfiSlice((prev) => ({
        ...prev,
        rfis: prev.rfis.map((rfi) => {
          if (rfi.id !== rfiId) return rfi;
          const isReassign = Boolean(rfi.assignedToPersonId);
          const evt = createAuditEvent({
            rfiId,
            revisionNo: rfi.currentRevision,
            eventType: isReassign ? "Reassigned" : "Assigned",
            actor: curUser,
            actorRole: curUser.role,
            actorCompany: curOrg.name,
            reason,
            details: `${isReassign ? "Reassigned" : "Assigned"} to ${inspectorName}`,
          });
          const updated: RfiRecord = {
            ...rfi,
            status: rfi.status === "In Review" ? "In Review" : "Assigned",
            assignedToPersonId: inspectorId,
            assignedToName: inspectorName,
            updatedAt: nowIso,
            revisions: rfi.revisions.map((rev) =>
              rev.revisionNo === rfi.currentRevision
                ? {
                    ...rev,
                    status: rfi.status === "In Review" ? "In Review" : "Assigned",
                    assignedAt: rev.assignedAt ?? nowIso,
                  }
                : rev
            ),
            auditLog: [...rfi.auditLog, evt],
          };
          if (isSupabaseConfigured()) {
            void syncRfiRecordToSupabase(updated, rfi.currentRevision);
            void insertAuditEventToSupabase(evt);
          }
          return updated;
        }),
      }));
    },
    [setRfiSlice]
  );

  const startReview: RfiContextValue["startReview"] = useCallback(
    (rfiId) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const curOrg = curUser
        ? authRef.current.orgs.find((o) => o.id === curUser.orgId)
        : undefined;
      if (!curUser || !curOrg) return;
      const nowIso = new Date().toISOString();

      setRfiSlice((prev) => ({
        ...prev,
        rfis: prev.rfis.map((rfi) => {
          if (rfi.id !== rfiId || rfi.status !== "Assigned") return rfi;
          const evt = createAuditEvent({
            rfiId,
            revisionNo: rfi.currentRevision,
            eventType: "Review started",
            actor: curUser,
            actorRole: curUser.role,
            actorCompany: curOrg.name,
            details: "Inspector opened RFI · Withdraw disabled",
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
            void syncRfiRecordToSupabase(updated, rfi.currentRevision);
            void insertAuditEventToSupabase(evt);
          }
          return updated;
        }),
      }));
    },
    [setRfiSlice]
  );

  const recordDecision: RfiContextValue["recordDecision"] = useCallback(
    (rfiId, decision, officialRemarks, qcAttachments = []) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const curOrg = curUser
        ? authRef.current.orgs.find((o) => o.id === curUser.orgId)
        : undefined;
      if (!curUser || !curOrg) return { ok: false, error: "Not signed in." };
      if (decision !== "Approved" && !officialRemarks.trim()) {
        return {
          ok: false,
          error: "Official remarks are mandatory for this decision.",
        };
      }

      const nowIso = new Date().toISOString();
      const deciderName = `${curUser.firstName} ${curUser.lastName}`;

      setRfiSlice((prev) => ({
        ...prev,
        rfis: prev.rfis.map((rfi) => {
          if (rfi.id !== rfiId) return rfi;
          const curRev = rfi.revisions.find(
            (r) => r.revisionNo === rfi.currentRevision
          );
          if (!curRev) return rfi;

          const evt = createAuditEvent({
            rfiId,
            revisionNo: rfi.currentRevision,
            eventType: "Decision",
            actor: curUser,
            actorRole: curUser.role,
            actorCompany: curOrg.name,
            reason: decision,
            details: officialRemarks.trim() || "Approved",
          });

          const updatedCurRev: RfiRevision = {
            ...curRev,
            status: decision,
            decidedAt: nowIso,
            decidedBy: deciderName,
            decision,
            officialRemarks: officialRemarks.trim() || undefined,
            qcAttachments,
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
            void (async () => {
              const uploadedQc = await Promise.all(
                qcAttachments.map((att) =>
                  att.storagePath ? att : uploadAttachmentToStorage(rfi.id, att)
                )
              );
              const finalRfi: RfiRecord = {
                ...updated,
                revisions: updated.revisions.map((rev) =>
                  rev.revisionNo === rfi.currentRevision
                    ? { ...rev, qcAttachments: uploadedQc }
                    : rev
                ),
              };
              await syncRfiRecordToSupabase(finalRfi, rfi.currentRevision);
              if (nextRevNo !== rfi.currentRevision) {
                await syncRfiRecordToSupabase(finalRfi, nextRevNo);
              }
              await insertAuditEventToSupabase(evt);
            })();
          }
          return updated;
        }),
      }));

      return { ok: true };
    },
    [setRfiSlice]
  );

  const withdrawRfi: RfiContextValue["withdrawRfi"] = useCallback(
    (rfiId, reason) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const curOrg = curUser
        ? authRef.current.orgs.find((o) => o.id === curUser.orgId)
        : undefined;
      if (!curUser || !curOrg) return { ok: false, error: "Not signed in." };
      if (!reason.trim()) return { ok: false, error: "Withdrawal reason is required." };
      const nowIso = new Date().toISOString();

      setRfiSlice((prev) => ({
        ...prev,
        rfis: prev.rfis.map((rfi) => {
          if (rfi.id !== rfiId) return rfi;
          if (rfi.status !== "Submitted" && rfi.status !== "Assigned") return rfi;
          const evt = createAuditEvent({
            rfiId,
            revisionNo: rfi.currentRevision,
            eventType: "Withdrawn",
            actor: curUser,
            actorRole: curUser.role,
            actorCompany: curOrg.name,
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
            void syncRfiRecordToSupabase(updated, rfi.currentRevision);
            void insertAuditEventToSupabase(evt);
          }
          return updated;
        }),
      }));
      return { ok: true };
    },
    [setRfiSlice]
  );

  const revokeRfi: RfiContextValue["revokeRfi"] = useCallback(
    (rfiId, reason) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const curOrg = curUser
        ? authRef.current.orgs.find((o) => o.id === curUser.orgId)
        : undefined;
      if (!curUser || !curOrg) return { ok: false, error: "Not signed in." };
      if (curUser.role !== "pm_qc") {
        return { ok: false, error: "Only QC-side PM can revoke an approval." };
      }
      if (!reason.trim()) return { ok: false, error: "Revocation reason is required." };
      const nowIso = new Date().toISOString();

      setRfiSlice((prev) => ({
        ...prev,
        rfis: prev.rfis.map((rfi) => {
          if (rfi.id !== rfiId) return rfi;
          const curRev = rfi.revisions.find(
            (r) => r.revisionNo === rfi.currentRevision
          );
          if (!curRev) return rfi;
          const evt = createAuditEvent({
            rfiId,
            revisionNo: rfi.currentRevision,
            eventType: "Revoked",
            actor: curUser,
            actorRole: curUser.role,
            actorCompany: curOrg.name,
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
            void (async () => {
              await syncRfiRecordToSupabase(updated, rfi.currentRevision);
              await syncRfiRecordToSupabase(updated, nextRevNo);
              await insertAuditEventToSupabase(evt);
            })();
          }
          return updated;
        }),
      }));
      return { ok: true };
    },
    [setRfiSlice]
  );

  const loadRfiAttachments: RfiContextValue["loadRfiAttachments"] = useCallback(
    async (rfiId) => {
      if (!isSupabaseConfigured() || inflightRfiMediaRef.current.has(rfiId)) return;
      inflightRfiMediaRef.current.add(rfiId);
      try {
        const mediaMap = await fetchRfiAttachmentsFromSupabase(rfiId);
        if (mediaMap.size === 0) return;
        setRfiSlice((prev) => ({
          ...prev,
          rfis: prev.rfis.map((r) => {
            if (r.id !== rfiId) return r;
            return {
              ...r,
              revisions: r.revisions.map((rev) => {
                const hit = mediaMap.get(rev.revisionNo);
                return hit
                  ? {
                      ...rev,
                      attachments: hit.attachments,
                      qcAttachments: hit.qcAttachments,
                    }
                  : rev;
              }),
            };
          }),
        }));
      } finally {
        inflightRfiMediaRef.current.delete(rfiId);
      }
    },
    [setRfiSlice]
  );

  // --- Modules 2-13 Suite Actions ---
  const addSitePhoto: SuiteModulesContextValue["addSitePhoto"] = useCallback(
    (photo) => {
      const rec: SitePhotoRecord = { ...photo, id: newUuid() };
      setSuite((prev) => ({ ...prev, sitePhotos: [rec, ...prev.sitePhotos] }));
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
          data_url: rec.storagePath ? null : rec.dataUrl ?? null,
          storage_path: rec.storagePath ?? null,
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const addProjectDocument: SuiteModulesContextValue["addProjectDocument"] = useCallback(
    (doc) => {
      const rec: ProjectDocumentRecord = { ...doc, id: newUuid() };
      setSuite((prev) => ({
        ...prev,
        projectDocuments: [rec, ...prev.projectDocuments],
      }));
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
    },
    [setSuite]
  );

  const reviewProjectDocument: SuiteModulesContextValue["reviewProjectDocument"] =
    useCallback(
      (docId, reviewCode, status) => {
        const curUser = authRef.current.people.find(
          (p) => p.id === authRef.current.currentUserId
        );
        const reviewer = curUser
          ? `${curUser.firstName} ${curUser.lastName}`
          : "PMC";
        const today = new Date().toISOString().slice(0, 10);
        let updated: ProjectDocumentRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          projectDocuments: prev.projectDocuments.map((d) => {
            if (d.id !== docId) return d;
            updated = {
              ...d,
              reviewCode,
              status,
              reviewedBy: reviewer,
              reviewedAt: today,
            };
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
      },
      [setSuite]
    );

  const addSafetyRecord: SuiteModulesContextValue["addSafetyRecord"] = useCallback(
    (recInput) => {
      const rec: SafetyRecord = { ...recInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, safetyRecords: [rec, ...prev.safetyRecords] }));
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
    },
    [setSuite]
  );

  const updateSafetyStatus: SuiteModulesContextValue["updateSafetyStatus"] = useCallback(
    (id, status) => {
      let target: SafetyRecord | undefined;
      setSuite((prev) => ({
        ...prev,
        safetyRecords: prev.safetyRecords.map((r) => {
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
    },
    [setSuite]
  );

  const addContractBoqItem: SuiteModulesContextValue["addContractBoqItem"] = useCallback(
    (itemInput) => {
      const amount = computeBoqAmount(itemInput.contractQty, itemInput.rate);
      const rec: ContractBoqItem = { ...itemInput, amount, id: newUuid() };
      setSuite((prev) => ({ ...prev, contractsBoq: [...prev.contractsBoq, rec] }));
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
    },
    [setSuite]
  );

  const addQualityCheck: SuiteModulesContextValue["addQualityCheck"] = useCallback(
    (qcInput) => {
      const rec: QualityCheckRecord = { ...qcInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, qualityChecks: [rec, ...prev.qualityChecks] }));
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
    },
    [setSuite]
  );

  const closeQualityNcr: SuiteModulesContextValue["closeQualityNcr"] = useCallback(
    (id, closureDate, correctiveAction) => {
      let target: QualityCheckRecord | undefined;
      setSuite((prev) => ({
        ...prev,
        qualityChecks: prev.qualityChecks.map((q) => {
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
    },
    [setSuite]
  );

  const addIpcBill: SuiteModulesContextValue["addIpcBill"] = useCallback(
    (ipcInput) => {
      const projectBoq = suiteRef.current.contractsBoq.filter(
        (b) => b.projectId === ipcInput.projectId
      );
      const totalContractValue =
        projectBoq.find((b) => b.contractValue > 0)?.contractValue ||
        projectBoq.reduce((s, b) => s + b.amount, 0);
      const priorBilled = suiteRef.current.ipcBills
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
      setSuite((prev) => ({ ...prev, ipcBills: [rec, ...prev.ipcBills] }));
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
    },
    [setSuite]
  );

  const advanceIpcStatus: SuiteModulesContextValue["advanceIpcStatus"] = useCallback(
    (id, status, utrNumber) => {
      const today = new Date().toISOString().slice(0, 10);
      let target: IpcBillRecord | undefined;
      setSuite((prev) => ({
        ...prev,
        ipcBills: prev.ipcBills.map((b) => {
          if (b.id !== id) return b;
          target = {
            ...b,
            status,
            pmcCertifiedAt: status === "Certified" ? today : b.pmcCertifiedAt,
            clientApprovedAt:
              status === "Client Approved" ? today : b.clientApprovedAt,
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
    },
    [setSuite]
  );

  const addDprEntry: SuiteModulesContextValue["addDprEntry"] = useCallback(
    (dprInput) => {
      const rec: DprEntryRecord = { ...dprInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, dprEntries: [rec, ...prev.dprEntries] }));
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
    },
    [setSuite]
  );

  const verifyDprEntry: SuiteModulesContextValue["verifyDprEntry"] = useCallback(
    (id) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const verifier = curUser ? `${curUser.firstName} ${curUser.lastName}` : "PMC";
      let target: DprEntryRecord | undefined;
      setSuite((prev) => ({
        ...prev,
        dprEntries: prev.dprEntries.map((d) => {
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
    },
    [setSuite]
  );

  const compileMonthlyMpr: SuiteModulesContextValue["compileMonthlyMpr"] = useCallback(
    (projectId, reportingMonth) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const curOrg = curUser
        ? authRef.current.orgs.find((o) => o.id === curUser.orgId)
        : undefined;
      const compiled = compileMonthlyMprFromProjectData({
        projectId,
        reportingMonth,
        contractorOrgId: curOrg?.id,
        schedule: suiteRef.current.scheduleActivities.filter(
          (a) => a.projectId === projectId
        ),
        boqItems: suiteRef.current.contractsBoq.filter((b) => b.projectId === projectId),
        ipcs: suiteRef.current.ipcBills.filter((b) => b.projectId === projectId),
        qualityChecks: suiteRef.current.qualityChecks.filter(
          (q) => q.projectId === projectId
        ),
        safetyRecords: suiteRef.current.safetyRecords.filter(
          (r) => r.projectId === projectId
        ),
        manpowerLogs: suiteRef.current.manpowerLogs.filter(
          (m) => m.projectId === projectId
        ),
        rfis: rfiRef.current.rfis.filter((r) => r.projectId === projectId),
        hindrances: suiteRef.current.hindrances.filter((h) => h.projectId === projectId),
        dprs: suiteRef.current.dprEntries.filter((d) => d.projectId === projectId),
        photos: suiteRef.current.sitePhotos.filter((p) => p.projectId === projectId),
      });
      const rec: MprReportRecord = { ...compiled, id: newUuid() };
      setSuite((prev) => ({ ...prev, mprReports: [rec, ...prev.mprReports] }));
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
    },
    [setSuite]
  );

  const updateMprReport: SuiteModulesContextValue["updateMprReport"] = useCallback(
    (id, patch) => {
      let target: MprReportRecord | undefined;
      setSuite((prev) => ({
        ...prev,
        mprReports: prev.mprReports.map((m) => {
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
    },
    [setSuite]
  );

  const addHindrance: SuiteModulesContextValue["addHindrance"] = useCallback(
    (hInput) => {
      const rec: HindranceRecord = { ...hInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, hindrances: [rec, ...prev.hindrances] }));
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
    },
    [setSuite]
  );

  const updateHindranceStatus: SuiteModulesContextValue["updateHindranceStatus"] =
    useCallback(
      (id, status, resolutionDate) => {
        let target: HindranceRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          hindrances: prev.hindrances.map((h) => {
            if (h.id !== id) return h;
            target = {
              ...h,
              status,
              resolutionDate: resolutionDate ?? h.resolutionDate,
            };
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
      },
      [setSuite]
    );

  const addManpowerLog: SuiteModulesContextValue["addManpowerLog"] = useCallback(
    (mpInput) => {
      const manDays = computeManDays(
        mpInput.actualHeadcount,
        mpInput.workingHours,
        mpInput.overtimeHours
      );
      const rec: ManpowerLogRecord = { ...mpInput, manDays, id: newUuid() };
      setSuite((prev) => ({ ...prev, manpowerLogs: [rec, ...prev.manpowerLogs] }));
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
    },
    [setSuite]
  );

  const addScheduleActivity: SuiteModulesContextValue["addScheduleActivity"] =
    useCallback(
      (actInput) => {
        const rec: ScheduleActivityRecord = { ...actInput, id: newUuid() };
        setSuite((prev) => ({
          ...prev,
          scheduleActivities: [...prev.scheduleActivities, rec],
        }));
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
      },
      [setSuite]
    );

  const updateScheduleProgress: SuiteModulesContextValue["updateScheduleProgress"] =
    useCallback(
      (id, actualPct) => {
        let target: ScheduleActivityRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          scheduleActivities: prev.scheduleActivities.map((a) => {
            if (a.id !== id) return a;
            target = {
              ...a,
              actualPct,
              actualFinish:
                actualPct >= 100
                  ? new Date().toISOString().slice(0, 10)
                  : a.actualFinish,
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
      },
      [setSuite]
    );

  const addMomMeeting: SuiteModulesContextValue["addMomMeeting"] = useCallback(
    (momInput) => {
      const rec: MomMeetingRecord = { ...momInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, momMeetings: [rec, ...prev.momMeetings] }));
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
    },
    [setSuite]
  );

  const toggleMomActionStatus: SuiteModulesContextValue["toggleMomActionStatus"] =
    useCallback(
      (momId, actionId) => {
        let target: MomMeetingRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          momMeetings: prev.momMeetings.map((m) => {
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
      },
      [setSuite]
    );

  // Memoized Context Values (isolates renders per slice!)
  const authValue = useMemo<AuthContextValue>(
    () => ({
      ...auth,
      isCloudConnected,
      hydrated,
      currentUser,
      currentOrg,
      signIn,
      signInAsPerson,
      signUpWithInvite,
      signOut,
      resetPassword,
      addPerson,
      togglePersonStatus,
      createInviteCode,
      dismissAlert,
      resetDemoData,
    }),
    [
      auth,
      isCloudConnected,
      hydrated,
      currentUser,
      currentOrg,
      signIn,
      signInAsPerson,
      signUpWithInvite,
      signOut,
      resetPassword,
      addPerson,
      togglePersonStatus,
      createInviteCode,
      dismissAlert,
      resetDemoData,
    ]
  );

  const projectValue = useMemo<ProjectContextValue>(
    () => ({
      ...proj,
      loadedProjectIds,
      loadingProjectId,
      ensureProjectLoaded,
      createProject,
      deleteProject,
      toggleProjectMember,
      addWbsNode,
      updateWbsNode,
      deleteWbsNode,
      cloneWbsSubtreeToSiblings,
      importScheduleWbsBatch,
      updateProjectWbsMode,
      updateProjectEnabledModules,
      updateProjectSla,
      addTemplate,
      addDelegation,
      seedProjectWbsFromCatalog,
    }),
    [
      proj,
      loadedProjectIds,
      loadingProjectId,
      ensureProjectLoaded,
      createProject,
      deleteProject,
      toggleProjectMember,
      addWbsNode,
      updateWbsNode,
      deleteWbsNode,
      cloneWbsSubtreeToSiblings,
      importScheduleWbsBatch,
      updateProjectWbsMode,
      updateProjectEnabledModules,
      updateProjectSla,
      addTemplate,
      addDelegation,
      seedProjectWbsFromCatalog,
    ]
  );

  const rfiValue = useMemo<RfiContextValue>(
    () => ({
      ...rfiSlice,
      createOrUpdateDraftRfi,
      assignRfi,
      startReview,
      recordDecision,
      withdrawRfi,
      revokeRfi,
      loadRfiAttachments,
    }),
    [
      rfiSlice,
      createOrUpdateDraftRfi,
      assignRfi,
      startReview,
      recordDecision,
      withdrawRfi,
      revokeRfi,
      loadRfiAttachments,
    ]
  );

  const suiteValue = useMemo<SuiteModulesContextValue>(
    () => ({
      ...suite,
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
    }),
    [
      suite,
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
    ]
  );

  const legacyValue = useMemo<AppContextValue>(
    () => ({
      ...authValue,
      ...projectValue,
      ...rfiValue,
      ...suiteValue,
    }),
    [authValue, projectValue, rfiValue, suiteValue]
  );

  return (
    <AuthContext.Provider value={authValue}>
      <ProjectContext.Provider value={projectValue}>
        <RfiContext.Provider value={rfiValue}>
          <SuiteModulesContext.Provider value={suiteValue}>
            <LegacyAppContext.Provider value={legacyValue}>
              {children}
            </LegacyAppContext.Provider>
          </SuiteModulesContext.Provider>
        </RfiContext.Provider>
      </ProjectContext.Provider>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AppProvider");
  return ctx;
}

export function useProjectStore(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProjectStore must be used inside AppProvider");
  return ctx;
}

export function useRfiStore(): RfiContextValue {
  const ctx = useContext(RfiContext);
  if (!ctx) throw new Error("useRfiStore must be used inside AppProvider");
  return ctx;
}

export function useSuiteModules(): SuiteModulesContextValue {
  const ctx = useContext(SuiteModulesContext);
  if (!ctx) throw new Error("useSuiteModules must be used inside AppProvider");
  return ctx;
}

export function useApp(): AppContextValue {
  const ctx = useContext(LegacyAppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
