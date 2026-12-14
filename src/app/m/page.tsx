"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Box,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  FilePlus2,
  Layers,
  UserPlus,
  Verified,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla } from "@/lib/sla";
import { getSampleDueSummary } from "@/lib/cubeRules";

export default function MobileProjectHubPage() {
  const {
    projects,
    projectMembers,
    rfis,
    cubeSamples,
    currentUser,
    currentOrg,
    isHydrated,
    hasProjectAccess,
    isProjectContractorMember,
  } = useApp();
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
  const isContractor = project ? isProjectContractorMember(project.id) : false;
  const projectRfis = rfis
    .filter((r) => r.projectId === project?.id)
    .filter((r) =>
      isContractor && currentUser
        ? r.contractorOrgId === currentUser.orgId || r.createdByPersonId === currentUser.id
        : true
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
  const dueCubesCount = cubeSamples
    .filter((s) => s.projectId === project?.id)
    .filter((s) => (isContractor && currentUser ? s.contractorOrgId === currentUser.orgId : true))
    .filter((s) => {
      const d = getSampleDueSummary(s);
      return d.isDueToday || d.isOverdue;
    }).length;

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
        {!isHydrated ? (
          <div className="h-32 rounded-[8px] border border-[#C4C5D7] bg-[#FFFFFF] animate-pulse" />
        ) : !project ? (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 text-center text-xs text-[#434655]">
            No projects assigned yet. Contact your Admin.
          </div>
        ) : null}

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
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex flex-col items-center gap-1.5 text-center opacity-60">
            <Layers className="w-5 h-5 text-[#434655]" />
            <span className="text-xs font-bold text-[#434655]">Drawings</span>
          </div>
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3 flex flex-col items-center gap-1.5 text-center opacity-60">
            <Calendar className="w-5 h-5 text-[#434655]" />
            <span className="text-xs font-bold text-[#434655]">Schedule</span>
          </div>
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

          {project && hasProjectAccess(project.id, "rfi", "view") && (
            <Link
              href={`/m/rfis?projectId=${project.id}`}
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
          )}

          {project && hasProjectAccess(project.id, "qcQueue", "view") && (
            <Link
              href={`/m/assign?projectId=${project.id}`}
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

          {project && hasProjectAccess(project.id, "rfi", "edit") && !isContractor && (
            <Link
              href={`/m/assigned?projectId=${project.id}`}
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
          )}

          {project && hasProjectAccess(project.id, "cube", "view") && (
            <Link
              href={`/m/cubes?projectId=${project.id}`}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[#E0F2FE] text-[#0C4A6E] flex items-center justify-center shrink-0">
                  <Box className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    Cube Tests
                  </div>
                  <div className="text-xs text-[#434655]">
                    {dueCubesCount} due / overdue test(s)
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#747686]" />
            </Link>
          )}
        </div>
      </div>
    </MobileShell>
  );
}
