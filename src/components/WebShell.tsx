"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertOctagon,
  ArrowLeftRight,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  Camera,
  CheckSquare,
  ChevronLeft,
  ClipboardCheck,
  ClipboardList,
  FileBadge,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  FolderTree,
  HardHat,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  PackageCheck,
  ReceiptIndianRupee,
  ScrollText,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Truck,
  UserCheck,
  Users,
} from "lucide-react";
import {
  useAuth,
  useProjectStore,
  useRfiStore,
  useSuiteModules,
} from "@/lib/store/AppContext";
import { MODULE_DEFINITIONS, ModuleKey, PROJECT_TYPE_LABELS } from "@/lib/modules/types";
import { getInspectionTerm, getMarTerm } from "@/lib/global/regions";
import { AlertPriority, buildCompositeNotificationsAndTasks } from "@/lib/notifications";
import { GlossaryDrawer } from "./GlossaryTooltip";

export function WebShell({
  projectId,
  children,
}: {
  projectId?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    isCloudConnected,
    currentUser,
    currentOrg,
    orgs,
    people,
    signInAsPerson,
    signOut,
  } = useAuth();
  const {
    projects,
    projectMembers,
    ensureProjectLoaded,
    loadingProjectId,
    addDelegation,
  } = useProjectStore();
  const { rfis } = useRfiStore();
  const {
    safetyRecords,
    hindrances,
    projectDocuments,
    ipcBills,
    dprEntries,
    scheduleActivities,
    momMeetings,
    submittals,
    permitsNoc,
    contractsBoq,
    projectMail,
    changeEvents,
    gatePasses,
    punchListItems,
    handoverRecords,
  } = useSuiteModules();

  const [showSwitcher, setShowSwitcher] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [alertFilter, setAlertFilter] = useState<"All" | AlertPriority>("All");
  const [showModuleSwitcher, setShowModuleSwitcher] = useState(false);
  const [showGlossary, setShowGlossary] = useState(false);
  const [showDelegateModal, setShowDelegateModal] = useState(false);
  const [delegateToId, setDelegateToId] = useState("");
  const [delegateStart, setDelegateStart] = useState("2026-12-04");
  const [delegateEnd, setDelegateEnd] = useState("2026-12-10");

  const project = useMemo(
    () => (projectId ? projects.find((p) => p.id === projectId) : undefined),
    [projectId, projects]
  );

  useEffect(() => {
    if (projectId) {
      void ensureProjectLoaded(projectId);
    }
  }, [projectId, ensureProjectLoaded]);

  const enabledSet = useMemo(
    () => new Set<ModuleKey>(project?.enabledModules ?? MODULE_DEFINITIONS.map((m) => m.key)),
    [project?.enabledModules]
  );
  const isSingleModule = Boolean(project && enabledSet.size === 1);
  const activeModules = useMemo(
    () => MODULE_DEFINITIONS.filter((m) => enabledSet.has(m.key)),
    [enabledSet]
  );

  const qcPeople = useMemo(
    () =>
      people.filter((p) => {
        if (p.status !== "Active") return false;
        const org = orgs.find((o) => o.id === p.orgId);
        return org?.type === "qc_team" || p.department === "QC";
      }),
    [people, orgs]
  );

  const resolvedDelegateToId = qcPeople.some(
    (p) => p.id === delegateToId && p.id !== currentUser?.id
  )
    ? delegateToId
    : qcPeople.find((p) => p.id !== currentUser?.id)?.id ?? "";

  useEffect(() => {
    if (isCloudConnected && !currentUser) {
      router.replace("/login");
    }
  }, [isCloudConnected, currentUser, router]);

  const { alerts, countsByPriority } = useMemo(
    () =>
      buildCompositeNotificationsAndTasks({
        currentUser,
        projects,
        projectMembers,
        rfis,
        safetyRecords,
        hindrances,
        projectDocuments,
        ipcBills,
        dprEntries,
        scheduleActivities,
        momMeetings,
        submittals,
        permitsNoc,
        contractsBoq,
        projectMail,
        changeEvents,
        gatePasses,
        punchListItems,
        handoverRecords,
      }),
    [
      currentUser,
      projects,
      projectMembers,
      rfis,
      safetyRecords,
      hindrances,
      projectDocuments,
      ipcBills,
      dprEntries,
      scheduleActivities,
      momMeetings,
      submittals,
      permitsNoc,
      contractsBoq,
      projectMail,
      changeEvents,
      gatePasses,
      punchListItems,
      handoverRecords,
    ]
  );

  const notifications = useMemo(
    () =>
      (alertFilter === "All"
        ? alerts
        : alerts.filter((a) => a.priority === alertFilter)
      ).slice(0, 10),
    [alerts, alertFilter]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#191C1E]">
      {/* Top Bar */}
      <header className="no-print h-14 bg-[#FFFFFF] border-b border-[#C4C5D7] px-5 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-6">
          <Link href="/home" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[6px] bg-[#0037B0] text-white flex items-center justify-center">
              <CheckSquare className="w-4 h-4" />
            </div>
            <span className="font-headline font-bold text-[17px] tracking-tight text-[#191C1E]">
              Anuman App
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <Link
              href="/home"
              className={`px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors inline-flex items-center gap-1.5 ${
                pathname === "/home"
                  ? "bg-[#E0E1F4] text-[#0037B0]"
                  : "text-[#434655] hover:bg-[#F2F4F6]"
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              Home
            </Link>
            <Link
              href="/projects"
              className={`px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors ${
                pathname.startsWith("/projects")
                  ? "bg-[#E0E1F4] text-[#0037B0]"
                  : "text-[#434655] hover:bg-[#F2F4F6]"
              }`}
            >
              Projects
            </Link>
            <Link
              href="/engine"
              className={`px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors ${
                pathname.startsWith("/engine")
                  ? "bg-[#E0E1F4] text-[#0037B0]"
                  : "text-[#434655] hover:bg-[#F2F4F6]"
              }`}
            >
              Engine
            </Link>
          </nav>

          {/* Active Multi-Module Switcher */}
          {project && !isSingleModule && (
            <div className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => {
                  setShowModuleSwitcher((v) => !v);
                  setShowNotifications(false);
                  setShowSwitcher(false);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] hover:bg-[#E0E1F4]/60 text-xs font-bold text-[#0037B0]"
              >
                <Layers className="w-3.5 h-3.5" />
                Switch Module ({activeModules.length})
              </button>
              {showModuleSwitcher && (
                <div className="absolute left-0 mt-2 w-72 bg-white border border-[#C4C5D7] rounded-[8px] p-2 z-50 shadow-lg max-h-80 overflow-y-auto space-y-0.5">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#747686]">
                    Enabled Modules on {project.code}
                  </div>
                  {activeModules.map((mod) => (
                    <Link
                      key={mod.key}
                      href={`/projects/${project.id}/${mod.routeSegment}`}
                      onClick={() => setShowModuleSwitcher(false)}
                      className="block px-2.5 py-1.5 rounded-[6px] text-xs font-bold text-[#191C1E] hover:bg-[#EEF2FF] hover:text-[#0037B0]"
                    >
                      {mod.moduleNo}. {mod.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {loadingProjectId === projectId && (
            <span className="hidden md:inline-block text-[11px] font-bold text-[#0037B0] bg-[#EEF2FF] px-2 py-1 rounded-[4px]">
              Syncing project...
            </span>
          )}
          <span
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-bold border ${
              isCloudConnected
                ? "bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]"
                : "bg-[#F2F4F6] text-[#434655] border-[#C4C5D7]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isCloudConnected ? "bg-[#15803D]" : "bg-[#747686]"
              }`}
            />
            {isCloudConnected ? "Supabase Live" : "Local Mode"}
          </span>
          <button
            type="button"
            onClick={() => setShowGlossary(true)}
            title="Acronym Glossary (IR, RFI, WBS, BOQ, IPC, SPI)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white hover:bg-[#F2F4F6] text-xs font-bold text-[#434655]"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#0037B0]" />
            <span className="hidden xl:inline">Glossary</span>
          </button>
          <Link
            href="/m"
            title="Switch to Mobile Field UI"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6] hover:bg-[#E0E1F4] text-xs font-bold text-[#191C1E]"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#0037B0]" />
            <span className="hidden sm:inline">Mobile UI</span>
          </Link>
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifications((v) => !v);
                setShowSwitcher(false);
                setShowModuleSwitcher(false);
              }}
              title="Priority Notifications"
              className="p-2 rounded-[6px] text-[#434655] hover:bg-[#F2F4F6] relative"
            >
              <Bell className="w-4 h-4" />
              {alerts.length > 0 && (
                <span
                  className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                    countsByPriority.High > 0 ? "bg-[#BA1A1A]" : "bg-[#0037B0]"
                  }`}
                />
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-96 bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 z-50 space-y-2 shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#747686]">
                    Alerts ({alerts.length})
                  </span>
                  <Link
                    href="/home"
                    onClick={() => setShowNotifications(false)}
                    className="text-[11px] font-bold text-[#0037B0] hover:underline"
                  >
                    Open Home Feed →
                  </Link>
                </div>
                <div className="flex items-center gap-1">
                  {(["All", "High", "Medium", "Low"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setAlertFilter(lvl)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        alertFilter === lvl
                          ? "bg-[#0037B0] text-white"
                          : "bg-[#F2F4F6] text-[#434655]"
                      }`}
                    >
                      {lvl} ({lvl === "All" ? alerts.length : countsByPriority[lvl]})
                    </button>
                  ))}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#ECEEF0]">
                  {notifications.length === 0 ? (
                    <div className="px-2.5 py-4 text-xs text-[#747686] text-center">
                      No {alertFilter === "All" ? "" : `${alertFilter.toLowerCase()} `}alerts
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <Link
                        key={n.id}
                        href={n.href}
                        onClick={() => setShowNotifications(false)}
                        className="block px-2 py-2 rounded-[6px] hover:bg-[#F2F4F6] space-y-0.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              n.priority === "High"
                                ? "bg-[#FFDAD6] text-[#93000A]"
                                : n.priority === "Medium"
                                ? "bg-[#FEF3C7] text-[#78350F]"
                                : "bg-[#E0F2FE] text-[#0369A1]"
                            }`}
                          >
                            {n.priority}
                          </span>
                          <span className="text-[10px] font-bold text-[#747686]">
                            {n.categoryLabel}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#191C1E]">{n.title}</div>
                        <div className="text-[11px] text-[#434655] line-clamp-2">
                          {n.body}
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Role / User Switcher for Demo & Testing */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSwitcher((v) => !v)}
              className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6] hover:bg-[#E6E8EA] text-left"
            >
              <div className="w-7 h-7 rounded-full bg-[#0037B0] text-white flex items-center justify-center text-xs font-bold">
                {currentUser ? `${currentUser.firstName[0]}${currentUser.lastName[0]}` : "?"}
              </div>
              <div className="hidden sm:block leading-tight">
                <div className="text-xs font-bold text-[#191C1E]">
                  {currentUser
                    ? `${currentUser.firstName} ${currentUser.lastName}`
                    : "Signed out"}
                </div>
                <div className="text-[11px] text-[#434655]">
                  {currentUser?.role.replace("_", " ")} · {currentOrg?.name ?? ""}
                </div>
              </div>
            </button>

            {showSwitcher && (
              <div className="absolute right-0 mt-2 w-72 bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-2 z-50">
                {!isCloudConnected && (
                  <>
                    <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#747686]">
                      Switch Active User (Local Demo)
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-[#ECEEF0]">
                      {people
                        .filter((p) => p.status === "Active")
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              signInAsPerson(p.id);
                              setShowSwitcher(false);
                            }}
                            className={`w-full text-left px-2.5 py-2 rounded-[6px] text-xs hover:bg-[#F2F4F6] flex items-center justify-between ${
                              currentUser?.id === p.id ? "bg-[#E0E1F4] font-bold" : ""
                            }`}
                          >
                            <div>
                              <div className="text-[#191C1E]">
                                {p.firstName} {p.lastName}
                              </div>
                              <div className="text-[11px] text-[#434655]">
                                {p.designation} · {p.role}
                              </div>
                            </div>
                            {currentUser?.id === p.id && (
                              <span className="text-[10px] text-[#0037B0]">Active</span>
                            )}
                          </button>
                        ))}
                    </div>
                  </>
                )}
                <div className={!isCloudConnected ? "border-t border-[#ECEEF0] mt-1 pt-1" : ""}>
                  <button
                    type="button"
                    onClick={async () => {
                      await signOut();
                      setShowSwitcher(false);
                      router.push("/login");
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-bold text-[#BA1A1A] hover:bg-[#FFDAD6] rounded-[6px]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out to Login Screen
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* 240px Left Rail inside a Project */}
        {project && (
          <aside className="no-print w-[240px] shrink-0 bg-[#FFFFFF] border-r border-[#C4C5D7] flex flex-col justify-between p-4">
            <div className="space-y-4">
              <Link
                href="/projects"
                className="flex items-center gap-1.5 text-xs font-bold text-[#434655] hover:text-[#0037B0]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                All Projects
              </Link>

              <div className="p-3 rounded-[6px] bg-[#F2F4F6] border border-[#C4C5D7]">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono-tabular text-[11px] text-[#747686]">
                    {project.code}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
                    {PROJECT_TYPE_LABELS[project.projectType ?? "commercial"].replace(" Project", "")}
                  </span>
                </div>
                <div className="font-headline font-bold text-sm text-[#191C1E] truncate mt-0.5">
                  {project.name}
                </div>
                <div className="text-xs text-[#434655] mt-0.5">{project.location}</div>
              </div>

              <nav className="space-y-1">
                <Link
                  href={`/projects/${project.id}/setup`}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold ${
                    pathname.includes("/setup")
                      ? "bg-[#E0E1F4] text-[#0037B0]"
                      : "text-[#434655] hover:bg-[#F2F4F6]"
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Project Setup
                </Link>

                {!isSingleModule && (
                  <>
                    <Link
                      href={`/projects/${project.id}/workflows`}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold ${
                        pathname.includes("/workflows")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <FolderTree className="w-4 h-4" />
                      Workflows (00–10)
                    </Link>
                    <Link
                      href={`/projects/${project.id}/site-data`}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold ${
                        pathname.endsWith("/site-data")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <FolderKanban className="w-4 h-4" />
                      Site Data ({activeModules.length} Modules)
                    </Link>
                  </>
                )}

                <div className="pt-1 space-y-0.5">
                  {!isSingleModule &&
                    (enabledSet.has("rfi") ||
                      enabledSet.has("photos") ||
                      enabledSet.has("documents") ||
                      enabledSet.has("safety") ||
                      enabledSet.has("quality")) && (
                      <div className="px-3 pt-1 text-[10px] font-bold uppercase tracking-wider text-[#747686]">
                        Quality &amp; Field
                      </div>
                    )}

                  {enabledSet.has("rfi") && (
                    <>
                      <Link
                        href={`/projects/${project.id}/quality/rfi?cat=inspection`}
                        className={`flex items-center gap-2 ${
                          isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                        } rounded-[6px] font-bold ${
                          pathname.includes("/quality/rfi")
                            ? "bg-[#E0E1F4] text-[#0037B0]"
                            : "text-[#434655] hover:bg-[#F2F4F6]"
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        {isSingleModule
                          ? `Inspection Requests (${getInspectionTerm(project.regionProfile)})`
                          : `1a. Inspection (${getInspectionTerm(project.regionProfile)})`}
                      </Link>
                      <Link
                        href={`/projects/${project.id}/quality/rfi?cat=information`}
                        className={`flex items-center gap-2 ${
                          isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                        } rounded-[6px] font-bold ${
                          pathname.includes("/quality/rfi")
                            ? "text-[#1D4ED8] hover:bg-[#F2F4F6]"
                            : "text-[#434655] hover:bg-[#F2F4F6]"
                        }`}
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        {isSingleModule ? "Information Requests (RFI)" : "1b. Information (RFI)"}
                      </Link>
                      {(currentUser?.role === "qc_lead" ||
                        currentUser?.role === "pm_qc" ||
                        currentUser?.role === "admin") && (
                        <Link
                          href={`/projects/${project.id}/quality/queue`}
                          className={`flex items-center gap-2 ${
                            isSingleModule ? "px-3 py-2 text-xs" : "pl-8 pr-3 py-1 text-[11px]"
                          } rounded-[6px] font-bold ${
                            pathname.includes("/quality/queue")
                              ? "bg-[#F2F4F6] text-[#0037B0]"
                              : "text-[#747686] hover:bg-[#F2F4F6]"
                          }`}
                        >
                          <UserCheck className="w-3 h-3" />
                          QC Lead Queue
                        </Link>
                      )}
                    </>
                  )}

                  {enabledSet.has("submittals") && (
                    <Link
                      href={`/projects/${project.id}/submittals`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/submittals")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      {isSingleModule ? `${getMarTerm(project.regionProfile)} / Submittals` : `15. Submittals (${getMarTerm(project.regionProfile)})`}
                    </Link>
                  )}

                  {enabledSet.has("photos") && (
                    <Link
                      href={`/projects/${project.id}/photos`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/photos")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {isSingleModule ? "Site Photographs" : "2. Site Photographs"}
                    </Link>
                  )}

                  {enabledSet.has("documents") && (
                    <Link
                      href={`/projects/${project.id}/documents`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/documents")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {isSingleModule ? "Document Management" : "3. Document Mgmt"}
                    </Link>
                  )}

                  {enabledSet.has("safety") && (
                    <Link
                      href={`/projects/${project.id}/safety`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/safety")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <HardHat className="w-3.5 h-3.5" />
                      {isSingleModule ? "Safety Checks" : "4. Safety Checks"}
                    </Link>
                  )}

                  {enabledSet.has("quality") && (
                    <Link
                      href={`/projects/${project.id}/quality/checks`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/quality/checks")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      {isSingleModule ? "Quality Checks" : "6. Quality Check"}
                    </Link>
                  )}

                  {!isSingleModule &&
                    (enabledSet.has("dpr") ||
                      enabledSet.has("hindrances") ||
                      enabledSet.has("manpower") ||
                      enabledSet.has("logistics")) && (
                      <div className="px-3 pt-2 text-[10px] font-bold uppercase tracking-wider text-[#747686]">
                        Daily &amp; Logs
                      </div>
                    )}

                  {enabledSet.has("dpr") && (
                    <Link
                      href={`/projects/${project.id}/dpr`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/dpr")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <ScrollText className="w-3.5 h-3.5" />
                      {isSingleModule ? "DPR (Daily)" : "8. DPR (Daily)"}
                    </Link>
                  )}

                  {enabledSet.has("hindrances") && (
                    <Link
                      href={`/projects/${project.id}/hindrances`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/hindrances")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <AlertOctagon className="w-3.5 h-3.5" />
                      {isSingleModule ? "Hindrances" : "10. Hindrances"}
                    </Link>
                  )}

                  {enabledSet.has("manpower") && (
                    <Link
                      href={`/projects/${project.id}/manpower`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/manpower")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      {isSingleModule ? "Manpower Report" : "11. Manpower Report"}
                    </Link>
                  )}

                  {enabledSet.has("logistics") && (
                    <Link
                      href={`/projects/${project.id}/logistics`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/logistics")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      {isSingleModule ? "Logistics & Gate Pass" : "17. Logistics & Gate Pass"}
                    </Link>
                  )}

                  {!isSingleModule &&
                    (enabledSet.has("contracts") ||
                      enabledSet.has("ipc") ||
                      enabledSet.has("schedule")) && (
                      <div className="px-3 pt-2 text-[10px] font-bold uppercase tracking-wider text-[#747686]">
                        Commercial &amp; Plan
                      </div>
                    )}

                  {enabledSet.has("contracts") && (
                    <Link
                      href={`/projects/${project.id}/contracts`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/contracts")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      {isSingleModule ? "Contracts (BOQ)" : "5. Contracts (BOQ)"}
                    </Link>
                  )}

                  {enabledSet.has("ipc") && (
                    <Link
                      href={`/projects/${project.id}/ipc`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/ipc")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <ReceiptIndianRupee className="w-3.5 h-3.5" />
                      {isSingleModule ? "IPC (Bills)" : "7. IPC (Bills)"}
                    </Link>
                  )}

                  {enabledSet.has("schedule") && (
                    <Link
                      href={`/projects/${project.id}/schedule`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/schedule")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      {isSingleModule ? "Schedule" : "12. Schedule"}
                    </Link>
                  )}

                  {!isSingleModule &&
                    (enabledSet.has("mpr") ||
                      enabledSet.has("mom") ||
                      enabledSet.has("permits") ||
                      enabledSet.has("closeout")) && (
                      <div className="px-3 pt-2 text-[10px] font-bold uppercase tracking-wider text-[#747686]">
                        Governance
                      </div>
                    )}

                  {enabledSet.has("permits") && (
                    <Link
                      href={`/projects/${project.id}/permits`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/permits")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <FileBadge className="w-3.5 h-3.5" />
                      {isSingleModule ? "Permits & NOC" : "16. Permits & NOC"}
                    </Link>
                  )}

                  {enabledSet.has("mpr") && (
                    <Link
                      href={`/projects/${project.id}/mpr`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/mpr")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {isSingleModule ? "MPR (Monthly)" : "9. MPR (Monthly)"}
                    </Link>
                  )}

                  {enabledSet.has("mom") && (
                    <Link
                      href={`/projects/${project.id}/mom`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/mom")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <MessageSquareText className="w-3.5 h-3.5" />
                      {isSingleModule ? "MOM" : "13. MOM"}
                    </Link>
                  )}

                  {enabledSet.has("closeout") && (
                    <Link
                      href={`/projects/${project.id}/closeout`}
                      className={`flex items-center gap-2 ${
                        isSingleModule ? "px-3 py-2 text-sm" : "pl-6 pr-3 py-1.5 text-xs"
                      } rounded-[6px] font-bold ${
                        pathname.includes("/closeout")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {isSingleModule ? "Commissioning & Handover" : "18. Cx, Snag & Handover"}
                    </Link>
                  )}
                </div>

                {enabledSet.has("dashboards") && (
                  <Link
                    href={`/projects/${project.id}/dashboard`}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold mt-2 ${
                      pathname.includes("/dashboard")
                        ? "bg-[#E0E1F4] text-[#0037B0]"
                        : "text-[#434655] hover:bg-[#F2F4F6]"
                    }`}
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    {isSingleModule ? "Analytics Dashboard" : "14. Dashboards"}
                  </Link>
                )}

                {(currentUser?.role === "qc_lead" || currentUser?.role === "pm_qc") && (
                  <button
                    type="button"
                    onClick={() => setShowDelegateModal(true)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold text-[#006A63] hover:bg-[#99EFE5]/40"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                    Delegate role
                  </button>
                )}
              </nav>
            </div>

            <div className="pt-4 border-t border-[#ECEEF0]">
              <Link
                href={`/projects/${project.id}/setup?tab=quality`}
                className="flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold text-[#434655] hover:bg-[#F2F4F6]"
              >
                <Settings className="w-4 h-4" />
                Setting
              </Link>
            </div>
          </aside>
        )}

        {/* Main Workspace */}
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Delegate Role Modal */}
      {showDelegateModal && project && currentUser && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
            <h3 className="font-headline font-bold text-lg text-[#191C1E]">
              Delegate QC Lead Role
            </h3>
            <p className="text-xs text-[#434655]">
              Actions taken by the delegate during this window are logged &ldquo;on behalf of{" "}
              {currentUser.firstName} {currentUser.lastName}&rdquo;.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Delegate to
                </label>
                <select
                  value={resolvedDelegateToId}
                  onChange={(e) => setDelegateToId(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm"
                >
                  {qcPeople
                    .filter((p) => p.id !== currentUser.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.firstName} {p.lastName} ({p.designation})
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={delegateStart}
                    onChange={(e) => setDelegateStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={delegateEnd}
                    onChange={(e) => setDelegateEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDelegateModal(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#434655]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!resolvedDelegateToId) return;
                  addDelegation({
                    projectId: project.id,
                    fromPersonId: currentUser.id,
                    toPersonId: resolvedDelegateToId,
                    startDate: delegateStart,
                    endDate: delegateEnd,
                  });
                  setShowDelegateModal(false);
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save delegation
              </button>
            </div>
          </div>
        </div>
      )}

      {showGlossary && <GlossaryDrawer onClose={() => setShowGlossary(false)} />}
    </div>
  );
}
