"use client";

import React, { useState } from "react";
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
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla } from "@/lib/sla";

export default function MobileProjectHubPage() {
  const { projects, projectMembers, rfis, currentUser, currentOrg } = useApp();
  const allowedProjects = projects.filter(
    (p) =>
      currentUser?.role === "admin" ||
      projectMembers.some(
        (m) => m.projectId === p.id && m.personId === currentUser?.id && m.active
      )
  );
  const [selectedProjectId, setSelectedProjectId] = useState(
    allowedProjects[0]?.id ?? projects[0]?.id ?? ""
  );

  const project =
    allowedProjects.find((p) => p.id === selectedProjectId) ?? allowedProjects[0];
  const projectRfis = rfis.filter((r) => r.projectId === project?.id);

  const unassignedCount = projectRfis.filter((r) => r.status === "Submitted").length;
  const breachedCount = projectRfis.filter(
    (r) => project && computeRfiSla(r, project.slaConfig).state === "breached"
  ).length;
  const assignedToMeCount = projectRfis.filter(
    (r) =>
      (r.status === "Assigned" || r.status === "In Review") &&
      r.assignedToPersonId === currentUser?.id
  ).length;

  return (
    <MobileShell
      title="SiteCheck RFI"
      subtitle={
        currentUser
          ? `${currentUser.firstName} ${currentUser.lastName} · ${currentOrg?.name ?? ""}`
          : "Not signed in"
      }
      projectId={project?.id}
    >
      <div className="space-y-5">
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

        {/* Workspace Quick Tiles */}
        <div className="grid grid-cols-3 gap-2.5">
          <Link
            href={`/m/rfis?projectId=${project?.id}`}
            className="bg-[#FFFFFF] border border-[#0037B0] rounded-[8px] p-3 flex flex-col items-center gap-1.5 text-center"
          >
            <Verified className="w-5 h-5 text-[#0037B0]" />
            <span className="text-xs font-bold text-[#191C1E]">QC / RFI</span>
          </Link>
          <Link
            href={`/projects/${project?.id}/documents`}
            className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex flex-col items-center gap-1.5 text-center hover:border-[#0037B0]"
          >
            <Layers className="w-5 h-5 text-[#0037B0]" />
            <span className="text-xs font-bold text-[#191C1E]">Drawings</span>
          </Link>
          <Link
            href={`/projects/${project?.id}/schedule`}
            className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex flex-col items-center gap-1.5 text-center hover:border-[#0037B0]"
          >
            <Calendar className="w-5 h-5 text-[#0037B0]" />
            <span className="text-xs font-bold text-[#191C1E]">Schedule</span>
          </Link>
        </div>

        {/* Quality Control Hub */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-headline font-bold text-base text-[#191C1E]">
              Quality Control (QC)
            </h2>
            <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
              {projectRfis.length} RFIs
            </span>
          </div>

          <Link
            href={`/m/rfis?projectId=${project?.id}`}
            className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[6px] bg-[#E0E1F4] text-[#0037B0] flex items-center justify-center shrink-0">
                <FilePlus2 className="w-5 h-5" />
              </div>
              <div>
                <div className="font-headline font-bold text-sm text-[#191C1E]">
                  Create &amp; track RFIs
                </div>
                <div className="text-xs text-[#434655]">
                  My RFIs, offline drafts &amp; raise new
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#747686]" />
          </Link>

          {(currentUser?.role === "qc_lead" ||
            currentUser?.role === "admin" ||
            currentUser?.role === "pm_qc") && (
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
                    Assign RFIs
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
                  QC assigned to me
                </div>
                <div className="text-xs text-[#434655]">
                  {assignedToMeCount} inspection(s) ready for decision
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#747686]" />
          </Link>
        </div>

        {/* Field Quick-Capture (Modules 2, 4, 8, 10, 11, 14) */}
        <div className="space-y-2.5 pt-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#434655]">
            Field Logs &amp; Capture
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href={`/m/field?module=photos&projectId=${project?.id}`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
            >
              <Camera className="w-4 h-4 text-[#0037B0] shrink-0" />
              <span className="text-xs font-bold text-[#191C1E]">Site Photos</span>
            </Link>
            <Link
              href={`/m/field?module=dpr&projectId=${project?.id}`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
            >
              <ClipboardList className="w-4 h-4 text-[#006A63] shrink-0" />
              <span className="text-xs font-bold text-[#191C1E]">Daily DPR</span>
            </Link>
            <Link
              href={`/m/field?module=safety&projectId=${project?.id}`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
            >
              <ShieldAlert className="w-4 h-4 text-[#B45309] shrink-0" />
              <span className="text-xs font-bold text-[#191C1E]">Safety &amp; TBT</span>
            </Link>
            <Link
              href={`/m/field?module=hindrances&projectId=${project?.id}`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
            >
              <AlertTriangle className="w-4 h-4 text-[#BA1A1A] shrink-0" />
              <span className="text-xs font-bold text-[#191C1E]">Hindrance</span>
            </Link>
            <Link
              href={`/m/field?module=manpower&projectId=${project?.id}`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
            >
              <Users className="w-4 h-4 text-[#0037B0] shrink-0" />
              <span className="text-xs font-bold text-[#191C1E]">Manpower</span>
            </Link>
            <Link
              href={`/projects/${project?.id}/dashboard`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex items-center gap-2.5 hover:border-[#0037B0]"
            >
              <BarChart3 className="w-4 h-4 text-[#006A63] shrink-0" />
              <span className="text-xs font-bold text-[#191C1E]">KPI Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    </MobileShell>
  );
}
