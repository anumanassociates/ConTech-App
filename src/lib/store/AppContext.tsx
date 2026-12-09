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
  AssetCxStage,
  ByolClauseAnchor,
  CdeState,
  ChangeEventRecord,
  ClassificationCrosswalkRule,
  ClassificationNode,
  ContractBoqItem,
  DprEntryRecord,
  DrawingPinCoords,
  GatePassRecord,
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
  PunchListItemRecord,
  QualityCheckRecord,
  RfiModuleLink,
  SafetyRecord,
  ScheduleActivityRecord,
  SiteInventoryRecord,
  SitePhotoRecord,
  SubmittalMarRecord,
  SuitabilityCode,
  WbsClassificationMap,
} from "../modules/types";
import {
  compileMonthlyMprFromProjectData,
  computeBoqAmount,
  computeIpcMetrics,
  computeManDays,
} from "../modules/calculations";
import { getRegionProfileMeta } from "../global/regions";
import { resolveCrosswalkForWbs } from "../global/codesCatalog";
import {
  buildTemplateWbsNodes,
  computeNextWbsMetadata,
  getWbsChildren,
  getWbsDescendantIds,
  MAX_WBS_DEPTH,
} from "../wbs";
import {
  createAuditEvent,
  evaluateMarGateForWbs,
  resolveDelegatedAuthority,
  validateRevisionForSubmit,
} from "../workflow";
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
  uploadByolPdfToStorage,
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
  "submittals",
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
  "permits",
  "dashboards",
  "logistics",
  "closeout",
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
    classificationNodes: modSeed.SEED_CLASSIFICATIONS,
    wbsClassificationMaps: modSeed.SEED_WBS_CLASSIFICATION_MAPS,
    codeClauses: modSeed.SEED_CLAUSES,
    crosswalkRules: modSeed.SEED_CROSSWALK,
    submittals: modSeed.SEED_SUBMITTALS,
    permitsNoc: modSeed.SEED_PERMITS_NOC,
    byolDocuments: modSeed.SEED_BYOL_DOCUMENTS,
    byolClauseAnchors: modSeed.SEED_BYOL_ANCHORS,
    rfiModuleLinks: modSeed.SEED_RFI_MODULE_LINKS,
    stageGates: modSeed.SEED_STAGE_GATES,
    projectMail: modSeed.SEED_PROJECT_MAIL,
    changeEvents: modSeed.SEED_CHANGE_EVENTS,
    gatePasses: modSeed.SEED_GATE_PASSES,
    inventoryLedger: modSeed.SEED_INVENTORY_LEDGER,
    projectAssets: modSeed.SEED_PROJECT_ASSETS,
    punchListItems: modSeed.SEED_PUNCH_LIST_ITEMS,
    handoverRecords: modSeed.SEED_HANDOVER_RECORDS,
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
          const mergedProjects = (parsed.projects ?? fallbackDemo.projects).map((p) => {
            const existingMods = p.enabledModules ?? [...DEFAULT_ENABLED_MODULES];
            const upgradedMods =
              existingMods.length >= 12
                ? Array.from(
                    new Set<ModuleKey>([
                      ...existingMods,
                      "submittals",
                      "permits",
                      "logistics",
                      "closeout",
                    ])
                  )
                : existingMods;
            return {
              ...p,
              projectType: p.projectType ?? "commercial",
              regionProfile: p.regionProfile ?? "india",
              classificationStandard: p.classificationStandard ?? "cpwd_is",
              commercialMode: p.commercialMode ?? "boq_sor",
              taxConfig: p.taxConfig ?? {
                taxType: "GST",
                ratePct: 18,
                splitMode: "cgst_sgst",
                tdsPct: 2,
              },
              wbsMode: p.wbsMode ?? "hybrid",
              enabledModules: upgradedMods,
            };
          });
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
            classificationNodes:
              parsed.classificationNodes ?? fallbackDemo.classificationNodes,
            wbsClassificationMaps:
              parsed.wbsClassificationMaps ?? fallbackDemo.wbsClassificationMaps,
            codeClauses: parsed.codeClauses ?? fallbackDemo.codeClauses,
            crosswalkRules: parsed.crosswalkRules ?? fallbackDemo.crosswalkRules,
            submittals: parsed.submittals ?? fallbackDemo.submittals,
            permitsNoc: parsed.permitsNoc ?? fallbackDemo.permitsNoc,
            byolDocuments: parsed.byolDocuments ?? fallbackDemo.byolDocuments,
            byolClauseAnchors:
              parsed.byolClauseAnchors ?? fallbackDemo.byolClauseAnchors,
            rfiModuleLinks: parsed.rfiModuleLinks ?? fallbackDemo.rfiModuleLinks,
            stageGates: parsed.stageGates ?? fallbackDemo.stageGates,
            projectMail: parsed.projectMail ?? fallbackDemo.projectMail,
            changeEvents: parsed.changeEvents ?? fallbackDemo.changeEvents,
            gatePasses: parsed.gatePasses ?? fallbackDemo.gatePasses,
            inventoryLedger: parsed.inventoryLedger ?? fallbackDemo.inventoryLedger,
            projectAssets: parsed.projectAssets ?? fallbackDemo.projectAssets,
            punchListItems: parsed.punchListItems ?? fallbackDemo.punchListItems,
            handoverRecords: parsed.handoverRecords ?? fallbackDemo.handoverRecords,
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
            classificationNodes: fallbackDemo.classificationNodes,
            wbsClassificationMaps: fallbackDemo.wbsClassificationMaps,
            codeClauses: fallbackDemo.codeClauses,
            crosswalkRules: fallbackDemo.crosswalkRules,
            submittals: fallbackDemo.submittals,
            permitsNoc: fallbackDemo.permitsNoc,
            byolDocuments: fallbackDemo.byolDocuments,
            byolClauseAnchors: fallbackDemo.byolClauseAnchors,
            rfiModuleLinks: fallbackDemo.rfiModuleLinks,
            stageGates: fallbackDemo.stageGates,
            projectMail: fallbackDemo.projectMail,
            changeEvents: fallbackDemo.changeEvents,
            gatePasses: fallbackDemo.gatePasses,
            inventoryLedger: fallbackDemo.inventoryLedger,
            projectAssets: fallbackDemo.projectAssets,
            punchListItems: fallbackDemo.punchListItems,
            handoverRecords: fallbackDemo.handoverRecords,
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
            classificationNodes:
              workspace.suiteData.classificationNodes.length > 0
                ? workspace.suiteData.classificationNodes
                : prev.classificationNodes,
            wbsClassificationMaps:
              workspace.suiteData.wbsClassificationMaps.length > 0
                ? workspace.suiteData.wbsClassificationMaps
                : prev.wbsClassificationMaps,
            codeClauses:
              workspace.suiteData.codeClauses.length > 0
                ? workspace.suiteData.codeClauses
                : prev.codeClauses,
            crosswalkRules:
              workspace.suiteData.crosswalkRules.length > 0
                ? workspace.suiteData.crosswalkRules
                : prev.crosswalkRules,
            submittals: mergeByProject(
              prev.submittals,
              projectId,
              workspace.suiteData.submittals
            ),
            permitsNoc: mergeByProject(
              prev.permitsNoc,
              projectId,
              workspace.suiteData.permitsNoc
            ),
            byolDocuments:
              workspace.suiteData.byolDocuments.length > 0
                ? workspace.suiteData.byolDocuments
                : prev.byolDocuments,
            byolClauseAnchors:
              workspace.suiteData.byolClauseAnchors.length > 0
                ? workspace.suiteData.byolClauseAnchors
                : prev.byolClauseAnchors,
            rfiModuleLinks: mergeByProject(
              prev.rfiModuleLinks,
              projectId,
              workspace.suiteData.rfiModuleLinks
            ),
            stageGates: mergeByProject(
              prev.stageGates,
              projectId,
              workspace.suiteData.stageGates
            ),
            projectMail: mergeByProject(
              prev.projectMail,
              projectId,
              workspace.suiteData.projectMail
            ),
            changeEvents: mergeByProject(
              prev.changeEvents,
              projectId,
              workspace.suiteData.changeEvents
            ),
            gatePasses: mergeByProject(
              prev.gatePasses,
              projectId,
              workspace.suiteData.gatePasses
            ),
            inventoryLedger: mergeByProject(
              prev.inventoryLedger,
              projectId,
              workspace.suiteData.inventoryLedger
            ),
            projectAssets: mergeByProject(
              prev.projectAssets,
              projectId,
              workspace.suiteData.projectAssets
            ),
            punchListItems: mergeByProject(
              prev.punchListItems,
              projectId,
              workspace.suiteData.punchListItems
            ),
            handoverRecords: mergeByProject(
              prev.handoverRecords,
              projectId,
              workspace.suiteData.handoverRecords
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
        classificationNodes: demo.classificationNodes,
        wbsClassificationMaps: demo.wbsClassificationMaps,
        codeClauses: demo.codeClauses,
        crosswalkRules: demo.crosswalkRules,
        submittals: demo.submittals,
        permitsNoc: demo.permitsNoc,
        byolDocuments: demo.byolDocuments,
        byolClauseAnchors: demo.byolClauseAnchors,
        rfiModuleLinks: demo.rfiModuleLinks,
        stageGates: demo.stageGates,
        projectMail: demo.projectMail,
        changeEvents: demo.changeEvents,
        gatePasses: demo.gatePasses,
        inventoryLedger: demo.inventoryLedger,
        projectAssets: demo.projectAssets,
        punchListItems: demo.punchListItems,
        handoverRecords: demo.handoverRecords,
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
      const regionMeta = getRegionProfileMeta(p.regionProfile);
      const curUser = authRef.current.people.find(
        (x) => x.id === authRef.current.currentUserId
      );
      const newProj = {
        code: p.code,
        name: p.name,
        clientName: p.clientName,
        location: p.location,
        currency: p.currency ?? regionMeta.defaultCurrency,
        scheduleType: p.scheduleType,
        startDate: p.startDate,
        endDate: p.endDate,
        projectType,
        regionProfile: p.regionProfile ?? regionMeta.key,
        classificationStandard:
          p.classificationStandard ?? regionMeta.defaultClassification,
        commercialMode: p.commercialMode ?? regionMeta.defaultCommercialMode,
        taxConfig: p.taxConfig ?? regionMeta.defaultTaxConfig,
        authorityHoldGating: Boolean(p.authorityHoldGating),
        marStrictGate: Boolean(p.marStrictGate),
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
          const baseInsert = {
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
          };
          const { error: err005 } = await sb.from("projects").insert({
            ...baseInsert,
            region_profile: newProj.regionProfile,
            classification_standard: newProj.classificationStandard,
            commercial_mode: newProj.commercialMode,
            tax_config: newProj.taxConfig,
            authority_hold_gating: newProj.authorityHoldGating,
            mar_strict_gate: newProj.marStrictGate,
          });
          let insertOk = !err005;
          if (err005) {
            const { error: fallbackErr } = await sb.from("projects").insert({
              ...baseInsert,
              currency: newProj.currency === "USD" ? "USD" : "INR",
            });
            insertOk = !fallbackErr;
          }
          if (insertOk) {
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

      // Enforce ON DELETE RESTRICT when referenced by RFIs/IRs or MAR Submittals
      const linkedRfiCount = rfiRef.current.rfis.filter((r) =>
        r.revisions.some((rev) => rev.wbsNodeId && deleteSet.has(rev.wbsNodeId))
      ).length;
      const linkedMarCount = suiteRef.current.submittals.filter(
        (s) => s.wbsNodeId && deleteSet.has(s.wbsNodeId)
      ).length;

      if (linkedRfiCount > 0 || linkedMarCount > 0) {
        return {
          ok: false,
          error: `Blocked (ON DELETE RESTRICT): ${linkedRfiCount} RFI/IR(s) and ${linkedMarCount} MAR/Submittal(s) reference this WBS branch. Disable Allow RFI instead of deleting.`,
        };
      }

      setProj((prev) => ({
        ...prev,
        wbsNodes: prev.wbsNodes.filter((n) => !deleteSet.has(n.id)),
      }));
      if (isSupabaseConfigured()) void deleteWbsNodesFromSupabase(idsToDelete);
      return { ok: true };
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

  const updateProjectRegionalConfig: ProjectContextValue["updateProjectRegionalConfig"] =
    useCallback(
      (projectId, patch) => {
        setProj((prev) => ({
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === projectId ? { ...p, ...patch } : p
          ),
        }));
        const sb = getSupabaseClient();
        if (sb) {
          const sqlPatch: Record<string, unknown> = {};
          if (patch.regionProfile !== undefined) sqlPatch.region_profile = patch.regionProfile;
          if (patch.classificationStandard !== undefined)
            sqlPatch.classification_standard = patch.classificationStandard;
          if (patch.commercialMode !== undefined) sqlPatch.commercial_mode = patch.commercialMode;
          if (patch.currency !== undefined) sqlPatch.currency = patch.currency;
          if (patch.taxConfig !== undefined) sqlPatch.tax_config = patch.taxConfig;
          if (patch.authorityHoldGating !== undefined)
            sqlPatch.authority_hold_gating = patch.authorityHoldGating;
          if (patch.marStrictGate !== undefined) sqlPatch.mar_strict_gate = patch.marStrictGate;
          if (Object.keys(sqlPatch).length > 0) {
            void sb.from("projects").update(sqlPatch).eq("id", projectId);
          }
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
        const tpl = projRef.current.templates.find(
          (t) => t.id === candidateRev.templateId
        );
        const errors = validateRevisionForSubmit(
          candidateRev,
          projectObj.slaConfig,
          Date.now(),
          projectWbs,
          tpl
        );

        // V3.1 MAR Pre-Approval Gate on Inspection Requests (WIR/IR)
        if (candidateRev.rfiCategory !== "Request for Information" && candidateRev.wbsNodeId) {
          const marGate = evaluateMarGateForWbs({
            project: projectObj,
            wbsNodeId: candidateRev.wbsNodeId,
            wbsMaps: suiteRef.current.wbsClassificationMaps,
            crosswalkRules: suiteRef.current.crosswalkRules,
            submittals: suiteRef.current.submittals,
          });
          if (marGate.blocking && !marGate.satisfied && marGate.message) {
            errors.push(marGate.message);
          } else if (marGate.approvedMar && !candidateRev.linkedMarId) {
            candidateRev.linkedMarId = marGate.approvedMar.id;
          }
        }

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
      const region = projectObj.regionProfile ?? "india";
      const kindCode = isInfoReq
        ? "RFI"
        : region === "gcc"
        ? "WIR"
        : region === "usa" || region === "europe"
        ? "QAI"
        : "IR";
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

      // Consolidated PRD Hook: Auto-Draft Hindrance when costOrTimeImpact = true on Submit
      let draftedHindrance: HindranceRecord | undefined;
      let draftedHinLink: RfiModuleLink | undefined;
      if (submitNow && candidateRev.costOrTimeImpact) {
        if (!candidateRev.linkedHindranceId) {
          const hinNo = `HIN-${String(suiteRef.current.hindrances.length + 5).padStart(3, "0")}`;
          const today = nowIso.slice(0, 10);
          draftedHindrance = {
            id: newUuid(),
            projectId,
            contractorOrgId: curOrg.type === "contractor" ? curOrg.id : undefined,
            hindranceNo: hinNo,
            raisedDate: today,
            category: "Client decision",
            locationText: candidateRev.subLocation || candidateRev.tower,
            wbsPath: candidateRev.wbsPath,
            startDate: today,
            daysLost: 1,
            responsibleParty: "Client",
            description: `Auto-drafted from ${rfiNumber}: ${candidateRev.workDescription.slice(0, 160)}`,
            criticalPathImpact: true,
            status: "Open",
            linkedLetterRef: rfiNumber,
            extraData: { linkedRfiNumber: rfiNumber, linkedRfiId: targetId },
          };
          candidateRev.linkedHindranceId = draftedHindrance.id;
          candidateRev.linkedReference = hinNo;
          draftedHinLink = {
            id: newUuid(),
            projectId,
            contractorOrgId: curOrg.type === "contractor" ? curOrg.id : undefined,
            rfiId: targetId,
            rfiRevisionNo: revNo,
            rfiNumber,
            wbsNodeId: candidateRev.wbsNodeId,
            discipline: candidateRev.discipline,
            targetModule: "hindrance",
            targetRecordId: draftedHindrance.id,
            targetRecordRef: hinNo,
            linkReason: "Auto-drafted on submit via Cost / Time Impact Flag",
            createdBy: `${curUser.firstName} ${curUser.lastName}`,
            createdAt: nowIso,
          };
        }
      }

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

      if (draftedHindrance) {
        setSuite((prev) => ({
          ...prev,
          hindrances: [draftedHindrance!, ...prev.hindrances],
          rfiModuleLinks: draftedHinLink
            ? [draftedHinLink, ...prev.rfiModuleLinks]
            : prev.rfiModuleLinks,
        }));
        if (isSupabaseConfigured()) {
          void upsertSuiteRow("hindrances", {
            id: draftedHindrance.id,
            project_id: draftedHindrance.projectId,
            contractor_org_id: draftedHindrance.contractorOrgId ?? null,
            hindrance_no: draftedHindrance.hindranceNo,
            raised_date: draftedHindrance.raisedDate,
            category: draftedHindrance.category,
            location_text: draftedHindrance.locationText,
            wbs_path: draftedHindrance.wbsPath ?? null,
            start_date: draftedHindrance.startDate,
            days_lost: draftedHindrance.daysLost,
            responsible_party: draftedHindrance.responsibleParty,
            description: draftedHindrance.description,
            critical_path_impact: draftedHindrance.criticalPathImpact,
            status: draftedHindrance.status,
            linked_letter_ref: draftedHindrance.linkedLetterRef ?? null,
            extra_data: draftedHindrance.extraData,
          });
          if (draftedHinLink) {
            void upsertSuiteRow("rfi_module_links", {
              id: draftedHinLink.id,
              project_id: draftedHinLink.projectId,
              contractor_org_id: draftedHinLink.contractorOrgId ?? null,
              rfi_id: draftedHinLink.rfiId,
              rfi_revision_no: draftedHinLink.rfiRevisionNo,
              rfi_number: draftedHinLink.rfiNumber,
              wbs_node_id: draftedHinLink.wbsNodeId ?? null,
              discipline: draftedHinLink.discipline,
              target_module: draftedHinLink.targetModule,
              target_record_id: draftedHinLink.targetRecordId,
              target_record_ref: draftedHinLink.targetRecordRef,
              link_reason: draftedHinLink.linkReason,
              created_by: draftedHinLink.createdBy,
            });
          }
        }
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
          const delegated = resolveDelegatedAuthority({
            delegations: projRef.current.delegations,
            people: authRef.current.people,
            currentUser: curUser,
            projectId: rfi.projectId,
          });
          const isReassign = Boolean(rfi.assignedToPersonId);
          const evt = createAuditEvent({
            rfiId,
            revisionNo: rfi.currentRevision,
            eventType: isReassign ? "Reassigned" : "Assigned",
            actor: curUser,
            actorRole: curUser.role,
            actorCompany: curOrg.name,
            onBehalfOfName: delegated.onBehalfOfName,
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

          const projectObj = projRef.current.projects.find((p) => p.id === rfi.projectId);
          const delegated = resolveDelegatedAuthority({
            delegations: projRef.current.delegations,
            people: authRef.current.people,
            currentUser: curUser,
            projectId: rfi.projectId,
          });
          const crosswalk = resolveCrosswalkForWbs({
            wbsNodeId: curRev.wbsNodeId,
            regionProfile: projectObj?.regionProfile,
            wbsMaps: suiteRef.current.wbsClassificationMaps,
            classificationNodes: suiteRef.current.classificationNodes,
            crosswalkRules: suiteRef.current.crosswalkRules,
            codeClauses: suiteRef.current.codeClauses,
          });
          const needsAuthorityWitness =
            Boolean(projectObj?.authorityHoldGating) &&
            crosswalk.requiresAuthoritySignoff &&
            (decision === "Approved" || decision === "Approved with comments");

          const evt = createAuditEvent({
            rfiId,
            revisionNo: rfi.currentRevision,
            eventType: "Decision",
            actor: curUser,
            actorRole: curUser.role,
            actorCompany: curOrg.name,
            onBehalfOfName: delegated.onBehalfOfName,
            reason: decision,
            details: needsAuthorityWitness
              ? `${officialRemarks.trim() || decision} · Awaiting Authority Witness Hold Sign-Off`
              : officialRemarks.trim() || "Approved",
          });

          const updatedCurRev: RfiRevision = {
            ...curRev,
            status: decision,
            decidedAt: nowIso,
            decidedBy: deciderName,
            decision,
            officialRemarks: officialRemarks.trim() || undefined,
            qcAttachments,
            authorityHoldStatus: needsAuthorityWitness
              ? "Pending Authority Witness"
              : "Not Required",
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
      const targetRfi = rfiRef.current.rfis.find((r) => r.id === rfiId);
      const delegated = targetRfi
        ? resolveDelegatedAuthority({
            delegations: projRef.current.delegations,
            people: authRef.current.people,
            currentUser: curUser,
            projectId: targetRfi.projectId,
          })
        : { actingRoles: [curUser.role], onBehalfOfName: undefined };
      if (!delegated.actingRoles.includes("pm_qc")) {
        return { ok: false, error: "Only QC-side PM (or active delegate) can revoke an approval." };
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
            onBehalfOfName: delegated.onBehalfOfName,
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

  const recordAuthorityClearance: RfiContextValue["recordAuthorityClearance"] =
    useCallback(
      (rfiId, clearanceRef, remarks) => {
        const curUser = authRef.current.people.find(
          (p) => p.id === authRef.current.currentUserId
        );
        const curOrg = curUser
          ? authRef.current.orgs.find((o) => o.id === curUser.orgId)
          : undefined;
        if (!curUser || !curOrg) return { ok: false, error: "Not signed in." };
        const target = rfiRef.current.rfis.find((r) => r.id === rfiId);
        if (!target) return { ok: false, error: "RFI not found." };
        const delegated = resolveDelegatedAuthority({
          delegations: projRef.current.delegations,
          people: authRef.current.people,
          currentUser: curUser,
          projectId: target.projectId,
        });
        const canClear =
          delegated.actingRoles.includes("pm_qc") ||
          curUser.role === "client" ||
          curUser.role === "admin";
        if (!canClear) {
          return {
            ok: false,
            error: "Only Client / Authority Witness, QC PM, or Admin can clear an Authority Hold.",
          };
        }
        const nowIso = new Date().toISOString();
        const actorDisplay = `${curUser.firstName} ${curUser.lastName}`;
        setRfiSlice((prev) => ({
          ...prev,
          rfis: prev.rfis.map((rfi) => {
            if (rfi.id !== rfiId) return rfi;
            const evt = createAuditEvent({
              rfiId,
              revisionNo: rfi.currentRevision,
              eventType: "Authority Cleared",
              actor: curUser,
              actorRole: curUser.role,
              actorCompany: curOrg.name,
              onBehalfOfName: delegated.onBehalfOfName,
              reason: clearanceRef?.trim() || "Authority Witness Signed Off",
              details: remarks?.trim() || "Authority Hold Point cleared for work progression",
            });
            const updated: RfiRecord = {
              ...rfi,
              updatedAt: nowIso,
              revisions: rfi.revisions.map((rev) =>
                rev.revisionNo === rfi.currentRevision
                  ? {
                      ...rev,
                      authorityHoldStatus: "Authority Cleared",
                      authoritySignedByName: actorDisplay,
                      authoritySignedAt: nowIso,
                      authorityClearanceRef: clearanceRef?.trim() || undefined,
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
          file_storage_path: rec.fileStoragePath ?? null,
          file_mime_type: rec.fileMimeType ?? null,
          file_url: rec.fileStoragePath ? null : rec.fileUrl ?? null,
          cde_state: rec.cdeState ?? "WIP",
          suitability_code: rec.suitabilityCode ?? "S0",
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
          safety_category: rec.safetyCategory ?? "inspection",
          loto_tag_no: rec.lotoTagNo ?? null,
          swppp_metric: rec.swpppMetric ?? null,
          pin_coords: rec.pinCoords ?? null,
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
          coi_expiry_date: rec.coiExpiryDate ?? null,
          bond_expiry_date: rec.bondExpiryDate ?? null,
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
          lien_waiver_status: rec.lienWaiverStatus ?? "Not Required",
          retention_release_stage: rec.retentionReleaseStage ?? "Held",
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const advanceIpcStatus: SuiteModulesContextValue["advanceIpcStatus"] = useCallback(
    (id, status, utrNumber, lienWaiverStatus, retentionReleaseStage) => {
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
            lienWaiverStatus: lienWaiverStatus ?? b.lienWaiverStatus,
            retentionReleaseStage: retentionReleaseStage ?? b.retentionReleaseStage,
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
          lien_waiver_status: target.lienWaiverStatus ?? "Not Required",
          retention_release_stage: target.retentionReleaseStage ?? "Held",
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
          fidic_notice_due_at: rec.fidicNoticeDueAt ?? null,
          fidic_notice_submitted: Boolean(rec.fidicNoticeSubmitted),
          fidic_notice_ref: rec.fidicNoticeRef ?? null,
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
            lps_status: rec.lpsStatus ?? "Lookahead",
            ppc_completed: rec.ppcCompleted ?? null,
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

  // --- V3.1 Global Engine, MAR, Permits, BYOL Vault & Cross-Module Hooks ---
  const addClassificationNode: SuiteModulesContextValue["addClassificationNode"] =
    useCallback(
      (node) => {
        const created: ClassificationNode = { ...node, id: newUuid() };
        setSuite((prev) => ({
          ...prev,
          classificationNodes: [...prev.classificationNodes, created],
        }));
        if (isSupabaseConfigured()) {
          void upsertSuiteRow("classification_nodes", {
            id: created.id,
            standard: created.standard,
            code: created.code,
            title: created.title,
            parent_code: created.parentCode ?? null,
            level: created.level,
          });
        }
        return created;
      },
      [setSuite]
    );

  const mapWbsToClassification: SuiteModulesContextValue["mapWbsToClassification"] =
    useCallback(
      (mapItem) => {
        setSuite((prev) => {
          const filtered = prev.wbsClassificationMaps.filter(
            (m) =>
              !(
                m.wbsNodeId === mapItem.wbsNodeId &&
                m.classificationNodeId === mapItem.classificationNodeId
              )
          );
          return {
            ...prev,
            wbsClassificationMaps: [...filtered, mapItem],
          };
        });
        const sb = getSupabaseClient();
        if (sb) {
          void sb.from("wbs_classification_map").upsert({
            wbs_node_id: mapItem.wbsNodeId,
            classification_node_id: mapItem.classificationNodeId,
            is_primary: mapItem.isPrimary,
          });
        }
      },
      [setSuite]
    );

  const unmapWbsClassification: SuiteModulesContextValue["unmapWbsClassification"] =
    useCallback(
      (wbsNodeId, classificationNodeId) => {
        setSuite((prev) => ({
          ...prev,
          wbsClassificationMaps: prev.wbsClassificationMaps.filter(
            (m) =>
              !(
                m.wbsNodeId === wbsNodeId &&
                m.classificationNodeId === classificationNodeId
              )
          ),
        }));
        const sb = getSupabaseClient();
        if (sb) {
          void sb
            .from("wbs_classification_map")
            .delete()
            .eq("wbs_node_id", wbsNodeId)
            .eq("classification_node_id", classificationNodeId);
        }
      },
      [setSuite]
    );

  const addCodeClause: SuiteModulesContextValue["addCodeClause"] = useCallback(
    (clause) => {
      const created: JurisdictionalCodeClause = { ...clause, id: newUuid() };
      setSuite((prev) => ({
        ...prev,
        codeClauses: [...prev.codeClauses, created],
      }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("jurisdictional_code_clauses", {
          id: created.id,
          region_profile: created.regionProfile,
          jurisdiction_code: created.jurisdictionCode,
          code_family: created.codeFamily,
          clause_number: created.clauseNumber,
          clause_title: created.clauseTitle,
          testing_standard: created.testingStandard ?? null,
          acceptance_summary: created.acceptanceSummary ?? null,
        });
      }
      return created;
    },
    [setSuite]
  );

  const addCrosswalkRule: SuiteModulesContextValue["addCrosswalkRule"] = useCallback(
    (rule) => {
      const created: ClassificationCrosswalkRule = { ...rule, id: newUuid() };
      setSuite((prev) => ({
        ...prev,
        crosswalkRules: [...prev.crosswalkRules, created],
      }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("classification_code_crosswalk", {
          id: created.id,
          classification_node_id: created.classificationNodeId,
          clause_id: created.clauseId,
          point_type: created.pointType,
          requires_authority_signoff: created.requiresAuthoritySignoff,
          requires_mar_approval: created.requiresMarApproval,
          checklist_template_id: created.checklistTemplateId ?? null,
        });
      }
      return created;
    },
    [setSuite]
  );

  const addSubmittalMar: SuiteModulesContextValue["addSubmittalMar"] = useCallback(
    (subInput) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      if (
        subInput.status !== "Draft" &&
        subInput.certificateExpiry &&
        subInput.certificateExpiry < todayIso
      ) {
        return {
          ok: false,
          error: `Compliance certificate (${subInput.certificateType ?? "Cert"}) expired on ${subInput.certificateExpiry}. Upload a renewed certificate before submitting.`,
        };
      }
      const projectObj = projRef.current.projects.find(
        (p) => p.id === subInput.projectId
      );
      const regionMeta = getRegionProfileMeta(projectObj?.regionProfile);
      const projSlug =
        (projectObj?.code ?? "PRJ").replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 6) || "PRJ";
      const discSlug =
        (subInput.discipline || "CIV").replace(/[^A-Z]/gi, "").toUpperCase().slice(0, 3) || "CIV";
      const count =
        suiteRef.current.submittals.filter((s) => s.projectId === subInput.projectId).length + 1;
      const autoNo =
        subInput.submittalNumber?.trim() ||
        `${projSlug}-${discSlug}-${regionMeta.marTerm === "MAR" ? "MAR" : "SUB"}-${String(count).padStart(4, "0")}`;

      const record: SubmittalMarRecord = {
        ...subInput,
        id: newUuid(),
        submittalNumber: autoNo,
        createdAt: new Date().toISOString(),
      };
      setSuite((prev) => ({ ...prev, submittals: [record, ...prev.submittals] }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("project_submittals", {
          id: record.id,
          project_id: record.projectId,
          contractor_org_id: record.contractorOrgId ?? null,
          wbs_node_id: record.wbsNodeId ?? null,
          wbs_path: record.wbsPath ?? null,
          classification_node_id: record.classificationNodeId ?? null,
          submittal_number: record.submittalNumber,
          revision: record.revision,
          category: record.category,
          discipline: record.discipline,
          title: record.title,
          manufacturer_name: record.manufacturerName ?? null,
          country_of_origin: record.countryOfOrigin ?? null,
          certificate_type: record.certificateType ?? null,
          certificate_number: record.certificateNumber ?? null,
          certificate_expiry: record.certificateExpiry ?? null,
          status: record.status,
          review_due_date: record.reviewDueDate ?? null,
          attachments: record.attachments,
          created_by: record.createdBy,
          extra_data: record.extraData,
        });
      }
      return { ok: true, record };
    },
    [setSuite]
  );

  const reviewSubmittalMar: SuiteModulesContextValue["reviewSubmittalMar"] = useCallback(
    (id, status, remarks) => {
      const curUser = authRef.current.people.find(
        (p) => p.id === authRef.current.currentUserId
      );
      const reviewer = curUser ? `${curUser.firstName} ${curUser.lastName}` : "PMC";
      const today = new Date().toISOString().slice(0, 10);
      let target: SubmittalMarRecord | undefined;
      setSuite((prev) => ({
        ...prev,
        submittals: prev.submittals.map((s) => {
          if (s.id !== id) return s;
          target = {
            ...s,
            status,
            reviewedBy: reviewer,
            reviewedAt: today,
            reviewRemarks: remarks ?? s.reviewRemarks,
          };
          return target;
        }),
      }));
      if (target && isSupabaseConfigured()) {
        void upsertSuiteRow("project_submittals", {
          id: target.id,
          project_id: target.projectId,
          submittal_number: target.submittalNumber,
          revision: target.revision,
          category: target.category,
          discipline: target.discipline,
          title: target.title,
          status,
          reviewed_by: reviewer,
          reviewed_at: today,
          review_remarks: remarks ?? null,
        });
      }
    },
    [setSuite]
  );

  const addPermitNoc: SuiteModulesContextValue["addPermitNoc"] = useCallback(
    (permitInput) => {
      const rec: PermitNocRecord = {
        ...permitInput,
        id: newUuid(),
        createdAt: new Date().toISOString(),
      };
      setSuite((prev) => ({ ...prev, permitsNoc: [rec, ...prev.permitsNoc] }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("project_permits_noc", {
          id: rec.id,
          project_id: rec.projectId,
          contractor_org_id: rec.contractorOrgId ?? null,
          wbs_node_id: rec.wbsNodeId ?? null,
          wbs_path: rec.wbsPath ?? null,
          permit_code: rec.permitCode,
          authority_name: rec.authorityName,
          permit_title: rec.permitTitle,
          application_ref: rec.applicationRef ?? null,
          submitted_date: rec.submittedDate ?? null,
          target_approval_date: rec.targetApprovalDate ?? null,
          approved_date: rec.approvedDate ?? null,
          expiry_date: rec.expiryDate ?? null,
          is_critical_path: rec.isCriticalPath,
          status: rec.status,
          remarks: rec.remarks ?? null,
          attachments: rec.attachments,
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const updatePermitNocStatus: SuiteModulesContextValue["updatePermitNocStatus"] =
    useCallback(
      (id, status, approvedDate) => {
        const today = new Date().toISOString().slice(0, 10);
        let target: PermitNocRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          permitsNoc: prev.permitsNoc.map((p) => {
            if (p.id !== id) return p;
            target = {
              ...p,
              status,
              approvedDate:
                status === "Approved" ? approvedDate ?? today : p.approvedDate,
            };
            return target;
          }),
        }));
        if (target && isSupabaseConfigured()) {
          void upsertSuiteRow("project_permits_noc", {
            id: target.id,
            project_id: target.projectId,
            permit_code: target.permitCode,
            authority_name: target.authorityName,
            permit_title: target.permitTitle,
            status,
            approved_date: target.approvedDate ?? null,
          });
        }
      },
      [setSuite]
    );

  const addByolDocument: SuiteModulesContextValue["addByolDocument"] = useCallback(
    async ({ file, storagePath, ...rest }) => {
      let resolvedPath =
        storagePath ?? `${rest.organizationId}/${Date.now()}-${rest.standardCode.replace(/\s+/g, "_")}.pdf`;
      let dataUrl: string | undefined = rest.dataUrl;
      if (file) {
        if (isSupabaseConfigured()) {
          const uploaded = await uploadByolPdfToStorage(rest.organizationId, file);
          if (uploaded) {
            resolvedPath = uploaded.storagePath;
            dataUrl = uploaded.signedUrl;
          }
        } else {
          dataUrl = await new Promise<string | undefined>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : undefined);
            reader.onerror = () => resolve(undefined);
            reader.readAsDataURL(file);
          });
        }
      }
      const rec: OrgByolDocument = {
        ...rest,
        id: newUuid(),
        storagePath: resolvedPath,
        fileName: rest.fileName ?? file?.name,
        dataUrl,
        createdAt: new Date().toISOString(),
      };
      setSuite((prev) => ({ ...prev, byolDocuments: [rec, ...prev.byolDocuments] }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("org_byol_documents", {
          id: rec.id,
          organization_id: rec.organizationId,
          publisher: rec.publisher,
          standard_code: rec.standardCode,
          edition_year: rec.editionYear,
          license_reference: rec.licenseReference,
          licensed_seats: rec.licensedSeats,
          storage_path: rec.storagePath,
          file_name: rec.fileName ?? null,
          uploaded_by: rec.uploadedBy ?? null,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const addByolClauseAnchor: SuiteModulesContextValue["addByolClauseAnchor"] =
    useCallback(
      (anchorInput) => {
        const rec: ByolClauseAnchor = { ...anchorInput, id: newUuid() };
        setSuite((prev) => ({
          ...prev,
          byolClauseAnchors: [rec, ...prev.byolClauseAnchors],
        }));
        if (isSupabaseConfigured()) {
          void upsertSuiteRow("byol_clause_anchors", {
            id: rec.id,
            byol_document_id: rec.byolDocumentId,
            clause_id: rec.clauseId,
            page_number: rec.pageNumber,
            section_label: rec.sectionLabel ?? null,
          });
        }
        return rec;
      },
      [setSuite]
    );

  const registerRfiModuleLink: SuiteModulesContextValue["registerRfiModuleLink"] =
    useCallback(
      (linkInput) => {
        const rec: RfiModuleLink = {
          ...linkInput,
          id: newUuid(),
          createdAt: new Date().toISOString(),
        };
        setSuite((prev) => ({
          ...prev,
          rfiModuleLinks: [rec, ...prev.rfiModuleLinks],
        }));
        if (isSupabaseConfigured()) {
          void upsertSuiteRow("rfi_module_links", {
            id: rec.id,
            project_id: rec.projectId,
            contractor_org_id: rec.contractorOrgId ?? null,
            rfi_id: rec.rfiId,
            rfi_revision_no: rec.rfiRevisionNo,
            rfi_number: rec.rfiNumber,
            wbs_node_id: rec.wbsNodeId ?? null,
            discipline: rec.discipline,
            target_module: rec.targetModule,
            target_record_id: rec.targetRecordId,
            target_record_ref: rec.targetRecordRef,
            link_reason: rec.linkReason,
            created_by: rec.createdBy,
          });
        }
        return rec;
      },
      [setSuite]
    );

  const raiseLinkedNcrFromRfi: SuiteModulesContextValue["raiseLinkedNcrFromRfi"] =
    useCallback(
      ({
        rfiId,
        testType = "Workmanship / Field Inspection Failure",
        applicableStandard = "Project ITP / Code Clause",
        resultValue,
        acceptanceCriteria,
        ncrRootCause,
        ncrCorrectiveAction,
      }) => {
        const rfi = rfiRef.current.rfis.find((r) => r.id === rfiId);
        const curUser = authRef.current.people.find(
          (p) => p.id === authRef.current.currentUserId
        );
        if (!rfi || !curUser) return null;
        const curRev =
          rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision) ??
          rfi.revisions[0];
        if (!curRev) return null;

        const ncrNo = `NCR-${String(suiteRef.current.qualityChecks.length + 10).padStart(3, "0")}`;
        const qc = addQualityCheck({
          projectId: rfi.projectId,
          contractorOrgId: rfi.contractorOrgId,
          testId: `QC-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(
            suiteRef.current.qualityChecks.length + 1
          ).padStart(3, "0")}`,
          checkDate: new Date().toISOString().slice(0, 10),
          activityOrMaterial: `${rfi.rfiNumber} · ${curRev.activityName}`,
          locationText: curRev.subLocation || curRev.tower,
          wbsPath: curRev.wbsPath,
          testType,
          applicableStandard,
          sampleId: rfi.rfiNumber,
          labType: "Field Inspection",
          resultValue,
          acceptanceCriteria,
          resultStatus: "Fail",
          itpStage: curRev.pointType === "Hold" ? "Hold point" : "Witness point",
          ncrNo,
          ncrRootCause,
          ncrCorrectiveAction,
          verifiedBy: `${curUser.firstName} ${curUser.lastName}`,
          extraData: {
            linkedRfiNumber: rfi.rfiNumber,
            linkedRfiId: rfi.id,
            wbsNodeId: curRev.wbsNodeId ?? "",
          },
        });

        registerRfiModuleLink({
          projectId: rfi.projectId,
          contractorOrgId: rfi.contractorOrgId,
          rfiId: rfi.id,
          rfiRevisionNo: curRev.revisionNo,
          rfiNumber: rfi.rfiNumber,
          wbsNodeId: curRev.wbsNodeId,
          discipline: curRev.discipline,
          targetModule: "quality_check",
          targetRecordId: qc.id,
          targetRecordRef: ncrNo,
          linkReason: `NCR raised from ${rfi.status} inspection (${rfi.rfiNumber})`,
          createdBy: `${curUser.firstName} ${curUser.lastName}`,
        });

        return qc;
      },
      [addQualityCheck, registerRfiModuleLink]
    );

  // --- V4 Actions: CDE State, Stage Gates, Mail, Change Events, FIDIC Notice, LPS, Modules 17 & 18 ---
  const promoteCdeState: SuiteModulesContextValue["promoteCdeState"] = useCallback(
    (entityType, id, cdeState, suitabilityCode) => {
      const defaultSuit: SuitabilityCode =
        cdeState === "Published"
          ? "A1"
          : cdeState === "Shared"
            ? "S2"
            : cdeState === "Archived"
              ? "A4"
              : "S0";
      const nextSuit = suitabilityCode ?? defaultSuit;

      if (entityType === "document") {
        let updatedDoc: ProjectDocumentRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          projectDocuments: prev.projectDocuments.map((d) => {
            if (d.id !== id) return d;
            updatedDoc = {
              ...d,
              cdeState,
              suitabilityCode: nextSuit,
              status:
                cdeState === "Published"
                  ? d.status === "As-built"
                    ? "As-built"
                    : "Approved for construction"
                  : cdeState === "Archived"
                    ? "Superseded"
                    : d.status,
            };
            return updatedDoc;
          }),
        }));
        if (updatedDoc && isSupabaseConfigured()) {
          void upsertSuiteRow("project_documents", {
            id: updatedDoc.id,
            project_id: updatedDoc.projectId,
            doc_no: updatedDoc.docNo,
            title: updatedDoc.title,
            category: updatedDoc.category,
            cde_state: cdeState,
            suitability_code: nextSuit,
            status: updatedDoc.status,
          });
        }
      } else if (entityType === "submittal") {
        let updatedSub: SubmittalMarRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          submittals: prev.submittals.map((s) => {
            if (s.id !== id) return s;
            updatedSub = { ...s, cdeState, suitabilityCode: nextSuit };
            return updatedSub;
          }),
        }));
        if (updatedSub && isSupabaseConfigured()) {
          void upsertSuiteRow("project_submittals", {
            id: updatedSub.id,
            project_id: updatedSub.projectId,
            submittal_number: updatedSub.submittalNumber,
            revision: updatedSub.revision,
            category: updatedSub.category,
            discipline: updatedSub.discipline,
            title: updatedSub.title,
            cde_state: cdeState,
            suitability_code: nextSuit,
          });
        }
      } else if (entityType === "rfi") {
        let updatedRfi: RfiRecord | undefined;
        setRfiSlice((prev) => ({
          ...prev,
          rfis: prev.rfis.map((r) => {
            if (r.id !== id) return r;
            updatedRfi = {
              ...r,
              updatedAt: new Date().toISOString(),
              revisions: r.revisions.map((rev) =>
                rev.revisionNo === r.currentRevision
                  ? { ...rev, cdeState, suitabilityCode: nextSuit }
                  : rev
              ),
            };
            return updatedRfi;
          }),
        }));
        if (updatedRfi && isSupabaseConfigured()) {
          void syncRfiRecordToSupabase(updatedRfi);
        }
      }
    },
    [setSuite, setRfiSlice]
  );

  const addStageGate: SuiteModulesContextValue["addStageGate"] = useCallback(
    (gateInput) => {
      const rec: ProjectStageGateRecord = { ...gateInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, stageGates: [...prev.stageGates, rec] }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("project_stage_gates", {
          id: rec.id,
          project_id: rec.projectId,
          contractor_org_id: rec.contractorOrgId ?? null,
          stage_no: rec.stageNo,
          stage_name: rec.stageName,
          gate_status: rec.gateStatus,
          lead_reviewer: rec.leadReviewer ?? null,
          signed_off_by: rec.signedOffBy ?? null,
          signed_off_at: rec.signedOffAt ?? null,
          deliverables_summary: rec.deliverablesSummary,
          risk_notes: rec.riskNotes ?? null,
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const updateStageGateStatus: SuiteModulesContextValue["updateStageGateStatus"] =
    useCallback(
      (id, gateStatus, notes) => {
        const curUser = authRef.current.people.find(
          (p) => p.id === authRef.current.currentUserId
        );
        const actor = curUser ? `${curUser.firstName} ${curUser.lastName}` : "PMC";
        const today = new Date().toISOString().slice(0, 10);
        let target: ProjectStageGateRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          stageGates: prev.stageGates.map((g) => {
            if (g.id !== id) return g;
            target = {
              ...g,
              gateStatus,
              signedOffBy: gateStatus === "Approved" || gateStatus === "Conditional" ? actor : g.signedOffBy,
              signedOffAt: gateStatus === "Approved" || gateStatus === "Conditional" ? today : g.signedOffAt,
              riskNotes: notes ?? g.riskNotes,
            };
            return target;
          }),
        }));
        if (target && isSupabaseConfigured()) {
          void upsertSuiteRow("project_stage_gates", {
            id: target.id,
            project_id: target.projectId,
            stage_no: target.stageNo,
            stage_name: target.stageName,
            gate_status: gateStatus,
            signed_off_by: target.signedOffBy ?? null,
            signed_off_at: target.signedOffAt ?? null,
            risk_notes: target.riskNotes ?? null,
          });
        }
      },
      [setSuite]
    );

  const addProjectMail: SuiteModulesContextValue["addProjectMail"] = useCallback(
    (mailInput) => {
      const rec: ProjectMailRecord = { ...mailInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, projectMail: [rec, ...prev.projectMail] }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("project_mail", {
          id: rec.id,
          project_id: rec.projectId,
          contractor_org_id: rec.contractorOrgId ?? null,
          mail_no: rec.mailNo,
          mail_type: rec.mailType,
          subject: rec.subject,
          sender_org: rec.senderOrg,
          recipient_org: rec.recipientOrg,
          sent_date: rec.sentDate,
          response_due_date: rec.responseDueDate ?? null,
          responded_at: rec.respondedAt ?? null,
          status: rec.status,
          linked_wbs_path: rec.linkedWbsPath ?? null,
          body_summary: rec.bodySummary,
          response_summary: rec.responseSummary ?? null,
          cde_state: rec.cdeState ?? "Shared",
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const respondProjectMail: SuiteModulesContextValue["respondProjectMail"] =
    useCallback(
      (id, responseSummary, status = "Responded") => {
        const today = new Date().toISOString().slice(0, 10);
        let target: ProjectMailRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          projectMail: prev.projectMail.map((m) => {
            if (m.id !== id) return m;
            target = {
              ...m,
              responseSummary,
              respondedAt: today,
              status,
              cdeState: status === "Closed" ? "Published" : m.cdeState,
            };
            return target;
          }),
        }));
        if (target && isSupabaseConfigured()) {
          void upsertSuiteRow("project_mail", {
            id: target.id,
            project_id: target.projectId,
            mail_no: target.mailNo,
            subject: target.subject,
            sent_date: target.sentDate,
            response_summary: responseSummary,
            responded_at: today,
            status,
            cde_state: target.cdeState ?? "Shared",
          });
        }
      },
      [setSuite]
    );

  const addChangeEvent: SuiteModulesContextValue["addChangeEvent"] = useCallback(
    (evInput) => {
      const rec: ChangeEventRecord = { ...evInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, changeEvents: [rec, ...prev.changeEvents] }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("change_events", {
          id: rec.id,
          project_id: rec.projectId,
          contractor_org_id: rec.contractorOrgId ?? null,
          change_no: rec.changeNo,
          event_type: rec.eventType,
          title: rec.title,
          wbs_path: rec.wbsPath ?? null,
          linked_rfi_id: rec.linkedRfiId ?? null,
          linked_hindrance_id: rec.linkedHindranceId ?? null,
          boq_item_id: rec.boqItemId ?? null,
          boq_item_ref: rec.boqItemRef ?? null,
          qty_delta: rec.qtyDelta,
          unit: rec.unit,
          rate: rec.rate,
          cost_delta: rec.costDelta,
          time_impact_days: rec.timeImpactDays,
          status: rec.status,
          raised_by: rec.raisedBy,
          raised_date: rec.raisedDate,
          executed_date: rec.executedDate ?? null,
          justification: rec.justification,
          cde_state: rec.cdeState ?? "WIP",
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const advanceChangeEventStatus: SuiteModulesContextValue["advanceChangeEventStatus"] =
    useCallback(
      (id, status, createVariationBoqIfUnlinked = true) => {
        const today = new Date().toISOString().slice(0, 10);
        const existing = suiteRef.current.changeEvents.find((c) => c.id === id);
        if (!existing) return;

        const isNewlyExecuted = status === "Executed" && existing.status !== "Executed";
        let updatedBoq: ContractBoqItem | undefined;
        let createdVariationBoq: ContractBoqItem | undefined;

        if (isNewlyExecuted) {
          if (existing.boqItemId) {
            setSuite((prev) => ({
              ...prev,
              contractsBoq: prev.contractsBoq.map((b) => {
                if (b.id !== existing.boqItemId) return b;
                const nextRevQty = (b.revisedQty ?? b.contractQty) + (existing.qtyDelta || 0);
                updatedBoq = {
                  ...b,
                  revisedQty: nextRevQty,
                  variationOrderNo: existing.changeNo,
                };
                return updatedBoq;
              }),
            }));
          } else if (createVariationBoqIfUnlinked) {
            const firstBoq = suiteRef.current.contractsBoq.find(
              (b) => b.projectId === existing.projectId
            );
            const qty = existing.qtyDelta > 0 ? existing.qtyDelta : 1;
            const rate = existing.rate > 0 ? existing.rate : existing.costDelta / qty;
            createdVariationBoq = addContractBoqItem({
              projectId: existing.projectId,
              contractorOrgId: existing.contractorOrgId ?? firstBoq?.contractorOrgId,
              contractNo: firstBoq?.contractNo ?? "C-VAR",
              contractTitle: firstBoq?.contractTitle ?? "Executed Variation Order",
              employerName: firstBoq?.employerName ?? "Employer",
              pmcName: firstBoq?.pmcName ?? "PMC",
              contractorName: firstBoq?.contractorName ?? "Contractor",
              contractType: firstBoq?.contractType ?? "Variation",
              contractValue: firstBoq?.contractValue ?? existing.costDelta,
              boqItemNo: `VO-${existing.changeNo}`,
              description: `${existing.title} (${existing.eventType})`,
              unit: existing.unit || "LS",
              contractQty: qty,
              rate,
              revisedQty: qty,
              variationOrderNo: existing.changeNo,
              extraItemSummary: existing.justification,
              extraData: {},
            });
          }
        }

        let targetEvent: ChangeEventRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          changeEvents: prev.changeEvents.map((c) => {
            if (c.id !== id) return c;
            targetEvent = {
              ...c,
              status,
              executedDate: status === "Executed" ? today : c.executedDate,
              cdeState: status === "Executed" ? "Published" : c.cdeState,
              boqItemId: createdVariationBoq?.id ?? c.boqItemId,
              boqItemRef: createdVariationBoq?.boqItemNo ?? c.boqItemRef,
            };
            return targetEvent;
          }),
        }));

        if (isSupabaseConfigured()) {
          if (targetEvent) {
            void upsertSuiteRow("change_events", {
              id: targetEvent.id,
              project_id: targetEvent.projectId,
              change_no: targetEvent.changeNo,
              event_type: targetEvent.eventType,
              title: targetEvent.title,
              status,
              executed_date: targetEvent.executedDate ?? null,
              cde_state: targetEvent.cdeState ?? "WIP",
              boq_item_id: targetEvent.boqItemId ?? null,
              boq_item_ref: targetEvent.boqItemRef ?? null,
            });
          }
          if (updatedBoq) {
            void upsertSuiteRow("contracts_boq_items", {
              id: updatedBoq.id,
              project_id: updatedBoq.projectId,
              contract_no: updatedBoq.contractNo,
              boq_item_no: updatedBoq.boqItemNo,
              description: updatedBoq.description,
              revised_qty: updatedBoq.revisedQty ?? null,
              variation_order_no: updatedBoq.variationOrderNo ?? null,
            });
          }
        }
      },
      [addContractBoqItem, setSuite]
    );

  const markHindranceFidicNotice: SuiteModulesContextValue["markHindranceFidicNotice"] =
    useCallback(
      (id, noticeRef) => {
        let target: HindranceRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          hindrances: prev.hindrances.map((h) => {
            if (h.id !== id) return h;
            target = {
              ...h,
              fidicNoticeSubmitted: true,
              fidicNoticeRef: noticeRef,
              linkedLetterRef: h.linkedLetterRef || noticeRef,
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
            fidic_notice_submitted: true,
            fidic_notice_ref: noticeRef,
            linked_letter_ref: target.linkedLetterRef ?? null,
          });
        }
      },
      [setSuite]
    );

  const updateScheduleLpsStatus: SuiteModulesContextValue["updateScheduleLpsStatus"] =
    useCallback(
      (id, lpsStatus, ppcCompleted) => {
        let target: ScheduleActivityRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          scheduleActivities: prev.scheduleActivities.map((a) => {
            if (a.id !== id) return a;
            target = {
              ...a,
              lpsStatus,
              ppcCompleted:
                ppcCompleted !== undefined
                  ? ppcCompleted
                  : lpsStatus === "Completed"
                    ? true
                    : a.ppcCompleted,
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
            lps_status: lpsStatus,
            ppc_completed: target.ppcCompleted ?? null,
          });
        }
      },
      [setSuite]
    );

  const addGatePass: SuiteModulesContextValue["addGatePass"] = useCallback(
    (gpInput) => {
      const rec: GatePassRecord = { ...gpInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, gatePasses: [rec, ...prev.gatePasses] }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("project_gate_passes", {
          id: rec.id,
          project_id: rec.projectId,
          contractor_org_id: rec.contractorOrgId ?? null,
          pass_no: rec.passNo,
          direction: rec.direction,
          pass_date: rec.passDate,
          vehicle_no: rec.vehicleNo,
          driver_name: rec.driverName,
          vendor_or_party: rec.vendorOrParty,
          material_summary: rec.materialSummary,
          qty_description: rec.qtyDescription,
          wbs_path: rec.wbsPath ?? null,
          po_or_challan_no: rec.poOrChallanNo ?? null,
          status: rec.status,
          requested_by: rec.requestedBy,
          approved_by: rec.approvedBy ?? null,
          security_guard_name: rec.securityGuardName ?? null,
          cleared_at: rec.clearedAt ?? null,
          photo_data_url: rec.photoDataUrl ?? null,
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const advanceGatePassStatus: SuiteModulesContextValue["advanceGatePassStatus"] =
    useCallback(
      (id, status) => {
        const curUser = authRef.current.people.find(
          (p) => p.id === authRef.current.currentUserId
        );
        const actor = curUser ? `${curUser.firstName} ${curUser.lastName}` : "Security";
        let target: GatePassRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          gatePasses: prev.gatePasses.map((gp) => {
            if (gp.id !== id) return gp;
            target = {
              ...gp,
              status,
              approvedBy: status === "PM Approved" ? actor : gp.approvedBy,
              securityGuardName: status === "Security Cleared" ? actor : gp.securityGuardName,
              clearedAt: status === "Security Cleared" ? new Date().toISOString() : gp.clearedAt,
            };
            return target;
          }),
        }));
        if (target && isSupabaseConfigured()) {
          void upsertSuiteRow("project_gate_passes", {
            id: target.id,
            project_id: target.projectId,
            pass_no: target.passNo,
            status,
            approved_by: target.approvedBy ?? null,
            security_guard_name: target.securityGuardName ?? null,
            cleared_at: target.clearedAt ?? null,
          });
        }
      },
      [setSuite]
    );

  const addInventoryTxn: SuiteModulesContextValue["addInventoryTxn"] = useCallback(
    (txnInput) => {
      const rec: SiteInventoryRecord = { ...txnInput, id: newUuid() };
      setSuite((prev) => ({
        ...prev,
        inventoryLedger: [rec, ...prev.inventoryLedger],
      }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("site_inventory_ledger", {
          id: rec.id,
          project_id: rec.projectId,
          contractor_org_id: rec.contractorOrgId ?? null,
          txn_no: rec.txnNo,
          txn_type: rec.txnType,
          txn_date: rec.txnDate,
          item_code: rec.itemCode,
          item_name: rec.itemName,
          unit: rec.unit,
          quantity: rec.quantity,
          wbs_path: rec.wbsPath ?? null,
          party_name: rec.partyName ?? null,
          equipment_id: rec.equipmentId ?? null,
          calibration_due_date: rec.calibrationDueDate ?? null,
          running_hours: rec.runningHours ?? null,
          recorded_by: rec.recordedBy,
          remarks: rec.remarks ?? null,
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const addProjectAsset: SuiteModulesContextValue["addProjectAsset"] = useCallback(
    (assetInput) => {
      const rec: ProjectAssetRecord = { ...assetInput, id: newUuid() };
      setSuite((prev) => ({ ...prev, projectAssets: [rec, ...prev.projectAssets] }));
      if (isSupabaseConfigured()) {
        void upsertSuiteRow("project_assets", {
          id: rec.id,
          project_id: rec.projectId,
          contractor_org_id: rec.contractorOrgId ?? null,
          asset_tag: rec.assetTag,
          asset_name: rec.assetName,
          discipline: rec.discipline,
          wbs_path: rec.wbsPath ?? null,
          location_text: rec.locationText,
          manufacturer: rec.manufacturer ?? null,
          serial_no: rec.serialNo ?? null,
          cx_stage: rec.cxStage,
          witness_by: rec.witnessBy ?? null,
          commissioned_date: rec.commissionedDate ?? null,
          om_manual_ref: rec.omManualRef ?? null,
          extra_data: rec.extraData,
        });
      }
      return rec;
    },
    [setSuite]
  );

  const updateAssetCxStatus: SuiteModulesContextValue["updateAssetCxStatus"] =
    useCallback(
      (id, cxStage) => {
        const curUser = authRef.current.people.find(
          (p) => p.id === authRef.current.currentUserId
        );
        const actor = curUser ? `${curUser.firstName} ${curUser.lastName}` : "Cx Lead";
        const today = new Date().toISOString().slice(0, 10);
        let target: ProjectAssetRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          projectAssets: prev.projectAssets.map((a) => {
            if (a.id !== id) return a;
            target = {
              ...a,
              cxStage,
              witnessBy: cxStage === "FPT Witnessed" || cxStage === "Commissioned" ? actor : a.witnessBy,
              commissionedDate: cxStage === "Commissioned" ? today : a.commissionedDate,
            };
            return target;
          }),
        }));
        if (target && isSupabaseConfigured()) {
          void upsertSuiteRow("project_assets", {
            id: target.id,
            project_id: target.projectId,
            asset_tag: target.assetTag,
            asset_name: target.assetName,
            cx_stage: cxStage,
            witness_by: target.witnessBy ?? null,
            commissioned_date: target.commissionedDate ?? null,
          });
        }
      },
      [setSuite]
    );

  const addPunchListItem: SuiteModulesContextValue["addPunchListItem"] =
    useCallback(
      (snagInput) => {
        const rec: PunchListItemRecord = { ...snagInput, id: newUuid() };
        setSuite((prev) => ({
          ...prev,
          punchListItems: [rec, ...prev.punchListItems],
        }));
        if (isSupabaseConfigured()) {
          void upsertSuiteRow("punch_list_items", {
            id: rec.id,
            project_id: rec.projectId,
            contractor_org_id: rec.contractorOrgId ?? null,
            snag_no: rec.snagNo,
            title: rec.title,
            discipline: rec.discipline,
            severity: rec.severity,
            wbs_path: rec.wbsPath ?? null,
            location_text: rec.locationText,
            assigned_trade: rec.assignedTrade,
            due_date: rec.dueDate ?? null,
            status: rec.status,
            raised_by: rec.raisedBy,
            rectified_by: rec.rectifiedBy ?? null,
            verified_by: rec.verifiedBy ?? null,
            pin_coords: rec.pinCoords ?? null,
            before_photo_url: rec.beforePhotoUrl ?? null,
            after_photo_url: rec.afterPhotoUrl ?? null,
            remarks: rec.remarks ?? null,
            extra_data: rec.extraData,
          });
        }
        return rec;
      },
      [setSuite]
    );

  const advancePunchStatus: SuiteModulesContextValue["advancePunchStatus"] =
    useCallback(
      (id, status, afterPhotoUrl) => {
        const curUser = authRef.current.people.find(
          (p) => p.id === authRef.current.currentUserId
        );
        const actor = curUser ? `${curUser.firstName} ${curUser.lastName}` : "QC";
        let target: PunchListItemRecord | undefined;
        setSuite((prev) => ({
          ...prev,
          punchListItems: prev.punchListItems.map((p) => {
            if (p.id !== id) return p;
            target = {
              ...p,
              status,
              rectifiedBy: status === "Rectified" ? actor : p.rectifiedBy,
              verifiedBy: status === "QC Verified" || status === "Closed" ? actor : p.verifiedBy,
              afterPhotoUrl: afterPhotoUrl ?? p.afterPhotoUrl,
            };
            return target;
          }),
        }));
        if (target && isSupabaseConfigured()) {
          void upsertSuiteRow("punch_list_items", {
            id: target.id,
            project_id: target.projectId,
            snag_no: target.snagNo,
            title: target.title,
            status,
            rectified_by: target.rectifiedBy ?? null,
            verified_by: target.verifiedBy ?? null,
            after_photo_url: target.afterPhotoUrl ?? null,
          });
        }
      },
      [setSuite]
    );

  const upsertHandoverRecord: SuiteModulesContextValue["upsertHandoverRecord"] =
    useCallback(
      (recInput) => {
        const rec: ProjectHandoverRecord = {
          ...recInput,
          id: recInput.id ?? newUuid(),
        };
        setSuite((prev) => {
          const exists = prev.handoverRecords.some((h) => h.id === rec.id);
          return {
            ...prev,
            handoverRecords: exists
              ? prev.handoverRecords.map((h) => (h.id === rec.id ? rec : h))
              : [rec, ...prev.handoverRecords],
          };
        });
        if (isSupabaseConfigured()) {
          void upsertSuiteRow("project_handover_records", {
            id: rec.id,
            project_id: rec.projectId,
            contractor_org_id: rec.contractorOrgId ?? null,
            certificate_no: rec.certificateNo,
            certificate_type: rec.certificateType,
            scope_area: rec.scopeArea,
            issued_date: rec.issuedDate ?? null,
            dnp_start_date: rec.dnpStartDate ?? null,
            dnp_end_date: rec.dnpEndDate ?? null,
            om_manuals_complete: rec.omManualsComplete,
            as_builts_complete: rec.asBuiltsComplete,
            spares_handed_over: rec.sparesHandedOver,
            training_completed: rec.trainingCompleted,
            final_account_settled: rec.finalAccountSettled,
            status: rec.status,
            signed_by: rec.signedBy ?? null,
            remarks: rec.remarks ?? null,
            extra_data: rec.extraData,
          });
        }
        return rec;
      },
      [setSuite]
    );

  const updateRfiPinCoords: SuiteModulesContextValue["updateRfiPinCoords"] =
    useCallback(
      (rfiId, pinCoords) => {
        let updatedRfi: RfiRecord | undefined;
        setRfiSlice((prev) => ({
          ...prev,
          rfis: prev.rfis.map((r) => {
            if (r.id !== rfiId) return r;
            updatedRfi = {
              ...r,
              updatedAt: new Date().toISOString(),
              revisions: r.revisions.map((rev) =>
                rev.revisionNo === r.currentRevision ? { ...rev, pinCoords } : rev
              ),
            };
            return updatedRfi;
          }),
        }));
        if (updatedRfi && isSupabaseConfigured()) {
          void syncRfiRecordToSupabase(updatedRfi);
        }
      },
      [setRfiSlice]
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
      updateProjectRegionalConfig,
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
      updateProjectRegionalConfig,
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
      recordAuthorityClearance,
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
      recordAuthorityClearance,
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
      addClassificationNode,
      mapWbsToClassification,
      unmapWbsClassification,
      addCrosswalkRule,
      addCodeClause,
      addSubmittalMar,
      reviewSubmittalMar,
      addPermitNoc,
      updatePermitNocStatus,
      addByolDocument,
      addByolClauseAnchor,
      registerRfiModuleLink,
      raiseLinkedNcrFromRfi,
      promoteCdeState,
      addStageGate,
      updateStageGateStatus,
      addProjectMail,
      respondProjectMail,
      addChangeEvent,
      advanceChangeEventStatus,
      markHindranceFidicNotice,
      updateScheduleLpsStatus,
      addGatePass,
      advanceGatePassStatus,
      addInventoryTxn,
      addProjectAsset,
      updateAssetCxStatus,
      addPunchListItem,
      advancePunchStatus,
      upsertHandoverRecord,
      updateRfiPinCoords,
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
      addClassificationNode,
      mapWbsToClassification,
      unmapWbsClassification,
      addCrosswalkRule,
      addCodeClause,
      addSubmittalMar,
      reviewSubmittalMar,
      addPermitNoc,
      updatePermitNocStatus,
      addByolDocument,
      addByolClauseAnchor,
      registerRfiModuleLink,
      raiseLinkedNcrFromRfi,
      promoteCdeState,
      addStageGate,
      updateStageGateStatus,
      addProjectMail,
      respondProjectMail,
      addChangeEvent,
      advanceChangeEventStatus,
      markHindranceFidicNotice,
      updateScheduleLpsStatus,
      addGatePass,
      advanceGatePassStatus,
      addInventoryTxn,
      addProjectAsset,
      updateAssetCxStatus,
      addPunchListItem,
      advancePunchStatus,
      upsertHandoverRecord,
      updateRfiPinCoords,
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
