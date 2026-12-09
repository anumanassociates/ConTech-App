"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  Layers,
  ShieldCheck,
  X,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import {
  useAuth,
  useProjectStore,
  useRfiStore,
  useSuiteModules,
} from "@/lib/store/AppContext";
import {
  AlertPriority,
  buildCompositeNotificationsAndTasks,
  getTimeGreeting,
} from "@/lib/notifications";
import { MODULE_DEFINITIONS, PROJECT_TYPE_LABELS } from "@/lib/modules/types";

const PRIORITY_BADGE_STYLES: Record<AlertPriority, string> = {
  High: "bg-[#FFDAD6] text-[#93000A] border-[#FCA5A5]",
  Medium: "bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]",
  Low: "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]",
};

export default function PersonalHomePage() {
  const { currentUser, currentOrg, dismissAlert } = useAuth();
  const { projects, projectMembers } = useProjectStore();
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
  } = useSuiteModules();

  const [priorityFilter, setPriorityFilter] = useState<"All" | AlertPriority>("All");

  const { alerts, tasks, countsByPriority } = useMemo(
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
    ]
  );

  const visibleProjects = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === "admin") return projects;
    const memberSet = new Set(
      projectMembers
        .filter((m) => m.personId === currentUser.id && m.active)
        .map((m) => m.projectId)
    );
    return projects.filter((p) => memberSet.has(p.id));
  }, [projects, projectMembers, currentUser]);

  const filteredAlerts = useMemo(
    () =>
      priorityFilter === "All"
        ? alerts
        : alerts.filter((a) => a.priority === priorityFilter),
    [alerts, priorityFilter]
  );

  if (!currentUser) {
    return (
      <WebShell>
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-8 text-center space-y-3">
          <h1 className="font-headline font-bold text-xl text-[#191C1E]">
            Sign in to view your personalized workspace
          </h1>
          <Link
            href="/login"
            className="inline-block px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-sm font-bold"
          >
            Go to Sign In
          </Link>
        </div>
      </WebShell>
    );
  }

  const greeting = getTimeGreeting();
  const roleLabel = currentUser.role.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <WebShell>
      <div className="space-y-6">
        {/* Personalized Greeting Hero */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0037B0]">
              <ShieldCheck className="w-4 h-4" />
              <span>{currentOrg?.name ?? "Organization"}</span>
              <span>·</span>
              <span>{roleLabel}</span>
            </div>
            <h1 className="font-headline font-bold text-[28px] leading-tight text-[#191C1E]">
              {greeting}, {currentUser.firstName}
            </h1>
            <p className="text-sm text-[#434655]">
              You have{" "}
              <strong className="text-[#BA1A1A]">{countsByPriority.High} high-priority</strong>,{" "}
              <strong className="text-[#B45309]">{countsByPriority.Medium} medium</strong> alerts and{" "}
              <strong className="text-[#0037B0]">{tasks.length} assigned task(s)</strong> across{" "}
              <strong>{visibleProjects.length} active project(s)</strong>.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="px-4 py-3 rounded-[8px] bg-[#FFDAD6]/50 border border-[#FCA5A5] text-center">
              <div className="text-[11px] font-bold text-[#93000A] uppercase">High Alerts</div>
              <div className="font-mono-tabular font-bold text-2xl text-[#BA1A1A]">
                {countsByPriority.High}
              </div>
            </div>
            <div className="px-4 py-3 rounded-[8px] bg-[#FEF3C7]/70 border border-[#FDE68A] text-center">
              <div className="text-[11px] font-bold text-[#78350F] uppercase">Medium</div>
              <div className="font-mono-tabular font-bold text-2xl text-[#B45309]">
                {countsByPriority.Medium}
              </div>
            </div>
            <div className="px-4 py-3 rounded-[8px] bg-[#EEF2FF] border border-[#C7D2FE] text-center">
              <div className="text-[11px] font-bold text-[#0037B0] uppercase">My Tasks</div>
              <div className="font-mono-tabular font-bold text-2xl text-[#0037B0]">
                {tasks.length}
              </div>
            </div>
          </div>
        </div>

        {/* Two-Column Split: Priority Alerts + Assigned Tasks */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Composite Priority Alerts Feed */}
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0037B0]" />
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Priority Alerts &amp; Notifications
                </h2>
              </div>
              <div className="flex items-center gap-1">
                {(["All", "High", "Medium", "Low"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setPriorityFilter(lvl)}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold transition-colors ${
                      priorityFilter === lvl
                        ? "bg-[#0037B0] text-white"
                        : "bg-[#F2F4F6] text-[#434655] hover:bg-[#E2E4EC]"
                    }`}
                  >
                    {lvl}
                    {lvl === "All"
                      ? ` (${alerts.length})`
                      : ` (${countsByPriority[lvl]})`}
                  </button>
                ))}
              </div>
            </div>

            {filteredAlerts.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-[#15803D] mx-auto" />
                <div className="text-xs font-bold text-[#434655]">
                  No {priorityFilter === "All" ? "" : `${priorityFilter.toLowerCase()} `}alerts pending right now.
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {filteredAlerts.slice(0, 20).map((alert) => (
                  <div
                    key={alert.id}
                    className="p-3 rounded-[6px] border border-[#E2E4EC] bg-[#F7F9FB] hover:border-[#0037B0]/50 flex items-start justify-between gap-2"
                  >
                    <Link href={alert.href} className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-[4px] border text-[10px] font-bold ${
                            PRIORITY_BADGE_STYLES[alert.priority]
                          }`}
                        >
                          {alert.priority}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-[#434655]">
                          {alert.categoryLabel}
                        </span>
                        <span className="text-[10px] text-[#747686]">· {alert.projectName}</span>
                      </div>
                      <div className="text-xs font-bold text-[#191C1E]">{alert.title}</div>
                      <div className="text-[11px] text-[#434655] line-clamp-2">{alert.body}</div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => dismissAlert(alert.id)}
                      title="Dismiss alert"
                      className="p-1 rounded text-[#747686] hover:text-[#191C1E] hover:bg-[#E2E4EC] shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assigned Tasks & Action Queue */}
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#006A63]" />
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Assigned Tasks &amp; Action Queue
                </h2>
              </div>
              <span className="text-[11px] font-bold text-[#747686]">
                Cross-Project Action Items
              </span>
            </div>

            {tasks.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <AlertTriangle className="w-7 h-7 text-[#747686]/50 mx-auto" />
                <div className="text-xs text-[#434655]">
                  Your assigned queue is clear across all active projects.
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {tasks.slice(0, 20).map((task) => (
                  <Link
                    key={task.id}
                    href={task.href}
                    className="p-3 rounded-[6px] border border-[#E2E4EC] bg-[#FFFFFF] hover:border-[#0037B0] flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-[4px] border text-[10px] font-bold ${
                            PRIORITY_BADGE_STYLES[task.priority]
                          }`}
                        >
                          {task.priority}
                        </span>
                        <span className="text-[10px] font-bold text-[#0037B0]">
                          {task.taskType}
                        </span>
                        <span className="text-[10px] text-[#747686]">· {task.projectName}</span>
                      </div>
                      <div className="text-xs font-bold text-[#191C1E] truncate">{task.title}</div>
                      <div className="text-[11px] text-[#434655] truncate">{task.subtitle}</div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#747686] shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Active Projects & Direct Module Jumpers */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline font-bold text-base text-[#191C1E] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0037B0]" />
              My Projects ({visibleProjects.length})
            </h2>
            <Link
              href="/projects"
              className="text-xs font-bold text-[#0037B0] hover:underline inline-flex items-center gap-1"
            >
              Manage All Projects
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleProjects.map((p) => {
              const enabled = p.enabledModules ?? ["rfi"];
              const isSingle = enabled.length === 1;
              const singleDef = MODULE_DEFINITIONS.find((m) => m.key === enabled[0]);
              const primaryHref = isSingle && singleDef
                ? `/projects/${p.id}/${singleDef.routeSegment}`
                : `/projects/${p.id}/dashboard`;

              return (
                <div
                  key={p.id}
                  className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-[11px] font-bold text-[#747686]">
                        {p.code}
                      </span>
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#99EFE5]/40 text-[#006A63] text-[10px] font-bold">
                        {PROJECT_TYPE_LABELS[p.projectType ?? "commercial"].replace(" Project", "")}
                      </span>
                    </div>
                    <div className="font-headline font-bold text-base text-[#191C1E]">
                      {p.name}
                    </div>
                    <div className="text-xs text-[#434655]">{p.location}</div>
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <Layers className="w-3 h-3 text-[#747686]" />
                      <span className="text-[11px] font-bold text-[#434655]">
                        {isSingle
                          ? `Single Module: ${singleDef?.name ?? enabled[0]}`
                          : `${enabled.length} Active Modules`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#ECEEF0]">
                    <Link
                      href={primaryHref}
                      className="flex-1 text-center py-1.5 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold"
                    >
                      {isSingle ? `Open ${singleDef?.name ?? "Module"}` : "Open Dashboard"}
                    </Link>
                    {!isSingle && (
                      <Link
                        href={`/projects/${p.id}/site-data`}
                        className="px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#434655] hover:bg-[#F2F4F6] inline-flex items-center gap-1"
                      >
                        <FolderKanban className="w-3.5 h-3.5" />
                        Modules
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </WebShell>
  );
}
