"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  Camera,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FilePlus2,
  Layers,
  ShieldAlert,
  UserPlus,
  Users,
  Verified,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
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
import { computeRfiSla } from "@/lib/sla";
import { ModuleKey } from "@/lib/modules/types";
import { getInspectionTerm, getMarTerm } from "@/lib/global/regions";
import { resolveDelegatedAuthority } from "@/lib/workflow";

const PRIORITY_STYLES: Record<AlertPriority, string> = {
  High: "bg-[#FFDAD6] text-[#93000A]",
  Medium: "bg-[#FEF3C7] text-[#78350F]",
  Low: "bg-[#E0F2FE] text-[#0369A1]",
};

export default function MobileProjectHubPage() {
  const { currentUser, currentOrg, people } = useAuth();
  const { projects, projectMembers, delegations, ensureProjectLoaded } = useProjectStore();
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

  const allowedProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          currentUser?.role === "admin" ||
          projectMembers.some(
            (m) => m.projectId === p.id && m.personId === currentUser?.id && m.active
          )
      ),
    [projects, projectMembers, currentUser]
  );

  const [selectedProjectId, setSelectedProjectId] = useState(
    allowedProjects[0]?.id ?? projects[0]?.id ?? ""
  );
  const [alertFilter, setAlertFilter] = useState<"All" | AlertPriority>("All");

  const project =
    allowedProjects.find((p) => p.id === selectedProjectId) ?? allowedProjects[0];

  useEffect(() => {
    if (project?.id) {
      void ensureProjectLoaded(project.id);
    }
  }, [project?.id, ensureProjectLoaded]);

  const enabled = useMemo(
    () => new Set<ModuleKey>(project?.enabledModules ?? ["rfi"]),
    [project?.enabledModules]
  );
  const isSingleModule = enabled.size === 1;

  const projectRfis = useMemo(
    () => rfis.filter((r) => r.projectId === project?.id),
    [rfis, project?.id]
  );

  const unassignedCount = projectRfis.filter((r) => r.status === "Submitted").length;
  const breachedCount = projectRfis.filter(
    (r) => project && computeRfiSla(r, project.slaConfig).state === "breached"
  ).length;
  const assignedToMeCount = projectRfis.filter(
    (r) =>
      (r.status === "Assigned" || r.status === "In Review") &&
      r.assignedToPersonId === currentUser?.id
  ).length;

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

  const delegated = useMemo(
    () =>
      resolveDelegatedAuthority({
        delegations,
        people,
        currentUser,
        projectId: project?.id ?? "",
      }),
    [delegations, people, currentUser, project?.id]
  );
  const inspTerm = getInspectionTerm(project?.regionProfile);
  const marTerm = getMarTerm(project?.regionProfile);

  const shownAlerts = useMemo(
    () =>
      (alertFilter === "All"
        ? alerts
        : alerts.filter((a) => a.priority === alertFilter)
      ).slice(0, 4),
    [alerts, alertFilter]
  );

  return (
    <MobileShell
      title="Anuman Field"
      subtitle={
        currentUser
          ? `${currentUser.firstName} ${currentUser.lastName} · ${currentOrg?.name ?? ""}`
          : "Not signed in"
      }
      projectId={project?.id}
    >
      <div className="space-y-4">
        {/* Personalized Greeting Hero */}
        {currentUser && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-headline font-bold text-base text-[#191C1E]">
                  {getTimeGreeting()}, {currentUser.firstName}
                </div>
                <div className="text-[11px] text-[#434655]">
                  {tasks.length} assigned task(s) · {countsByPriority.High} high-priority alerts
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-[4px] bg-[#E0E1F4] text-[#0037B0] text-[10px] font-bold">
                {currentUser.role.replace(/_/g, " ")}
              </span>
            </div>

            {alerts.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-[#ECEEF0]">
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
                {shownAlerts.map((a) => (
                  <Link
                    key={a.id}
                    href={a.href}
                    className="block p-2 rounded-[6px] bg-[#F7F9FB] border border-[#ECEEF0] space-y-0.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${PRIORITY_STYLES[a.priority]}`}
                      >
                        {a.priority}
                      </span>
                      <span className="text-[11px] font-bold text-[#191C1E] truncate">
                        {a.title}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#434655] truncate">{a.body}</div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Project Switcher */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#747686]">
            Select active project
          </label>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-full py-2 px-2.5 rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6] font-headline font-bold text-sm text-[#191C1E]"
          >
            {allowedProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.code})
              </option>
            ))}
          </select>
        </div>

        {/* Subscription-Aware Workspace Quick Tiles */}
        {!isSingleModule && (
          <div className="grid grid-cols-3 gap-2.5">
            {enabled.has("rfi") && (
              <Link
                href={`/m/rfis?projectId=${project?.id}`}
                className="bg-[#FFFFFF] border border-[#0037B0] rounded-[8px] p-3 flex flex-col items-center gap-1.5 text-center"
              >
                <Verified className="w-5 h-5 text-[#0037B0]" />
                <span className="text-xs font-bold text-[#191C1E]">IR / RFI</span>
              </Link>
            )}
            {enabled.has("documents") && (
              <Link
                href={`/projects/${project?.id}/documents`}
                className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex flex-col items-center gap-1.5 text-center hover:border-[#0037B0]"
              >
                <Layers className="w-5 h-5 text-[#0037B0]" />
                <span className="text-xs font-bold text-[#191C1E]">Drawings</span>
              </Link>
            )}
            {enabled.has("schedule") && (
              <Link
                href={`/projects/${project?.id}/schedule`}
                className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex flex-col items-center gap-1.5 text-center hover:border-[#0037B0]"
              >
                <Calendar className="w-5 h-5 text-[#0037B0]" />
                <span className="text-xs font-bold text-[#191C1E]">Schedule</span>
              </Link>
            )}
          </div>
        )}

        {/* Primary IR & RFI Hub Cards (when RFI enabled) */}
        {enabled.has("rfi") && (
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#434655]">
              {isSingleModule ? "Inspection & Information Workflows" : "IR & RFI Hub"}
            </div>

            <Link
              href={`/m/rfis?projectId=${project?.id}&cat=inspection`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[#E0E1F4] text-[#0037B0] flex items-center justify-center shrink-0">
                  <FilePlus2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    Inspection Requests ({inspTerm})
                  </div>
                  <div className="text-xs text-[#434655]">
                    Quantity-free Hold/Witness checks &amp; drafts
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#747686]" />
            </Link>

            <Link
              href={`/m/rfis?projectId=${project?.id}&cat=information`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[#EEF2FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    Information Requests (RFI)
                  </div>
                  <div className="text-xs text-[#434655]">
                    Technical queries, drawings &amp; BOQ qty impact
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#747686]" />
            </Link>

            {(currentUser?.role === "qc_lead" ||
              currentUser?.role === "admin" ||
              currentUser?.role === "pm_qc" ||
              delegated.actingRoles.includes("qc_lead")) && (
              <Link
                href={`/m/assign?projectId=${project?.id}`}
                className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[6px] bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-headline font-bold text-sm text-[#191C1E]">
                      Assign Queue
                    </div>
                    <div className="text-xs text-[#434655]">
                      {unassignedCount} unassigned ·{" "}
                      <span className={breachedCount > 0 ? "text-[#BA1A1A] font-bold" : ""}>
                        {breachedCount} SLA breached
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#747686]" />
              </Link>
            )}

            <Link
              href={`/m/assigned?projectId=${project?.id}`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[#99EFE5]/60 text-[#006F67] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    Assigned to me
                  </div>
                  <div className="text-xs text-[#434655]">
                    {assignedToMeCount} item(s) ready for decision
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#747686]" />
            </Link>

            {enabled.has("submittals") && (
              <Link
                href={`/projects/${project?.id}/submittals`}
                className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="text-xs font-bold text-[#191C1E]">
                  Module 15 · Submittals &amp; {marTerm}
                </div>
                <ChevronRight className="w-4 h-4 text-[#747686]" />
              </Link>
            )}
            {enabled.has("permits") && (
              <Link
                href={`/projects/${project?.id}/permits`}
                className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="text-xs font-bold text-[#191C1E]">
                  Module 16 · Statutory Permits &amp; NOC
                </div>
                <ChevronRight className="w-4 h-4 text-[#747686]" />
              </Link>
            )}
          </div>
        )}

        {/* Field Quick-Capture (only shown when relevant modules are enabled) */}
        {!isSingleModule &&
          (enabled.has("photos") ||
            enabled.has("dpr") ||
            enabled.has("safety") ||
            enabled.has("hindrances") ||
            enabled.has("manpower") ||
            enabled.has("dashboards")) && (
            <div className="space-y-2.5 pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#434655]">
                Active Module Capture
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {enabled.has("photos") && (
                  <Link
                    href={`/m/field?module=photos&projectId=${project?.id}`}
                    className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
                  >
                    <Camera className="w-4 h-4 text-[#0037B0] shrink-0" />
                    <span className="text-xs font-bold text-[#191C1E]">Site Photos</span>
                  </Link>
                )}
                {enabled.has("dpr") && (
                  <Link
                    href={`/m/field?module=dpr&projectId=${project?.id}`}
                    className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
                  >
                    <ClipboardList className="w-4 h-4 text-[#006A63] shrink-0" />
                    <span className="text-xs font-bold text-[#191C1E]">Daily DPR</span>
                  </Link>
                )}
                {enabled.has("safety") && (
                  <Link
                    href={`/m/field?module=safety&projectId=${project?.id}`}
                    className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
                  >
                    <ShieldAlert className="w-4 h-4 text-[#B45309] shrink-0" />
                    <span className="text-xs font-bold text-[#191C1E]">Safety &amp; TBT</span>
                  </Link>
                )}
                {enabled.has("hindrances") && (
                  <Link
                    href={`/m/field?module=hindrances&projectId=${project?.id}`}
                    className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
                  >
                    <AlertTriangle className="w-4 h-4 text-[#BA1A1A] shrink-0" />
                    <span className="text-xs font-bold text-[#191C1E]">Hindrance</span>
                  </Link>
                )}
                {enabled.has("manpower") && (
                  <Link
                    href={`/m/field?module=manpower&projectId=${project?.id}`}
                    className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
                  >
                    <Users className="w-4 h-4 text-[#0037B0] shrink-0" />
                    <span className="text-xs font-bold text-[#191C1E]">Manpower</span>
                  </Link>
                )}
                {enabled.has("dashboards") && (
                  <Link
                    href={`/projects/${project?.id}/dashboard`}
                    className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
                  >
                    <BarChart3 className="w-4 h-4 text-[#006A63] shrink-0" />
                    <span className="text-xs font-bold text-[#191C1E]">KPI Dashboard</span>
                  </Link>
                )}
              </div>
            </div>
          )}
      </div>
    </MobileShell>
  );
}
