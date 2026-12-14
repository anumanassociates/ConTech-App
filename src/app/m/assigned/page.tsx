"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { PointBadge, SlaBadge, StatusBadge } from "@/components/Badges";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";

function MobileAssignedInner() {
  const searchParams = useSearchParams();
  const { projects, rfis, currentUser, hasProjectAccess } = useApp();
  const projectId = searchParams.get("projectId") ?? projects[0]?.id ?? "";
  const project = projects.find((p) => p.id === projectId) ?? projects[0];

  if (!project || !currentUser) {
    return (
      <MobileShell title="Assigned to me" backHref="/m">
        <div className="text-sm text-[#434655]">Please sign in first.</div>
      </MobileShell>
    );
  }

  const isAdminOrManagement =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    hasProjectAccess(project.id, "qcQueue", "view") ||
    currentUser.department === "Management" ||
    currentUser.department === "CXO" ||
    currentUser.department === "PM";

  const assigned = rfis.filter((r) => {
    if (r.projectId !== project.id) return false;
    if (r.status !== "Assigned" && r.status !== "In Review") return false;
    return isAdminOrManagement ? true : r.assignedToPersonId === currentUser.id;
  });

  return (
    <MobileShell
      title="Assigned to me"
      subtitle={`${currentUser.firstName} ${currentUser.lastName} · ${currentUser.designation}`}
      backHref="/m"
      projectId={project.id}
      rightBadge={
        <span className="px-2 py-0.5 rounded-[4px] bg-[#E0E1F4] text-[#0037B0] text-[11px] font-bold">
          {assigned.length} pending
        </span>
      }
    >
      <div className="space-y-3">
        {assigned.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 text-center text-xs text-[#434655]">
            No RFIs assigned to you right now.
          </div>
        ) : (
          assigned.map((rfi) => {
            const rev = rfi.revisions.find(
              (x) => x.revisionNo === rfi.currentRevision
            );
            if (!rev) return null;
            const sla = computeRfiSla(rfi, project.slaConfig);

            return (
              <Link
                key={rfi.id}
                href={`/m/rfi/${rfi.id}`}
                className="block bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                      {rfi.rfiNumber} · R{rfi.currentRevision}
                    </span>
                    <PointBadge point={rev.pointType} />
                  </div>
                  <StatusBadge status={rfi.status} />
                </div>

                <div>
                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    {rev.activityName}
                  </div>
                  <div className="text-xs text-[#434655] mt-0.5">
                    {getRfiLocationDisplay(rev)} · {rfi.contractorOrgName}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#ECEEF0]">
                  <SlaBadge sla={sla} />
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0037B0]">
                    Open &amp; decide
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })
        )}
      </div>
    </MobileShell>
  );
}

export default function MobileAssignedPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs">Loading...</div>}>
      <MobileAssignedInner />
    </Suspense>
  );
}
