"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MobileShell } from "@/components/MobileShell";
import { PointBadge, SlaBadge } from "@/components/Badges";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla, formatShortDateTime } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";

function MobileAssignInner() {
  const searchParams = useSearchParams();
  const {
    projects,
    rfis,
    orgs,
    people,
    projectMembers,
    projectGroups,
    hasProjectAccess,
    assignRfi,
  } = useApp();
  const projectId = searchParams.get("projectId") ?? projects[0]?.id ?? "";
  const project = projects.find((p) => p.id === projectId) ?? projects[0];
  const [selectedByRfi, setSelectedByRfi] = useState<Record<string, string>>({});
  const [assignError, setAssignError] = useState("");

  if (!project) {
    return (
      <MobileShell title="Assign RFIs" backHref="/m">
        <div className="text-sm text-[#434655]">Project not found.</div>
      </MobileShell>
    );
  }

  if (!hasProjectAccess(project.id, "qcQueue", "view")) {
    return (
      <MobileShell title="Access Restricted" backHref="/m" projectId={project.id}>
        <div className="p-3 rounded-[6px] bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
          Your group does not have QC Queue assignment permission.
        </div>
      </MobileShell>
    );
  }

  const unassigned = rfis.filter(
    (r) => r.projectId === project.id && r.status === "Submitted"
  );
  const queueAll = rfis.filter(
    (r) =>
      r.projectId === project.id &&
      (r.status === "Submitted" || r.status === "Assigned" || r.status === "In Review")
  );
  const breachedCount = unassigned.filter(
    (r) => computeRfiSla(r, project.slaConfig).state === "breached"
  ).length;

  const assignedMembersByPerson = new Map(
    projectMembers
      .filter((m) => m.projectId === project.id && m.active)
      .map((m) => [m.personId, m])
  );
  const projectGroupsMap = new Map(
    projectGroups.filter((g) => g.projectId === project.id).map((g) => [g.id, g])
  );
  const qcInspectors = people.filter((p) => {
    if (p.status !== "Active") return false;
    const mem = assignedMembersByPerson.get(p.id);
    if (!mem) return false;
    const org = orgs.find((o) => o.id === p.orgId);
    if (
      org?.type === "contractor" ||
      p.role === "contractor_engineer" ||
      p.role === "pm_contractor"
    ) {
      return false;
    }
    const gIds =
      mem.groupIds && mem.groupIds.length > 0
        ? mem.groupIds
        : mem.groupId
          ? [mem.groupId]
          : [];
    const hasQcGroupPerm = gIds.some((gid) => {
      const g = projectGroupsMap.get(gid);
      return Boolean(
        g?.matrix?.["quality.rfi"]?.edit ||
          g?.matrix?.["quality.qcQueue"]?.edit ||
          g?.modules.qcQueue
      );
    });
    return (
      hasQcGroupPerm ||
      org?.type === "qc_team" ||
      p.department === "QC" ||
      p.role === "qc_inspector" ||
      p.role === "qc_lead"
    );
  });

  const activeCountFor = (personId: string) =>
    queueAll.filter((r) => r.assignedToPersonId === personId).length;

  return (
    <MobileShell
      title="Assign RFIs"
      subtitle={`${project.name} · QC Lead`}
      backHref="/m"
      projectId={project.id}
      rightBadge={
        breachedCount > 0 ? (
          <span className="px-2 py-0.5 rounded-[4px] bg-[#FFDAD6] text-[#93000A] text-[11px] font-bold">
            {breachedCount} breached
          </span>
        ) : undefined
      }
    >
      <div className="space-y-3">
        {assignError && (
          <div className="p-2.5 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
            {assignError}
          </div>
        )}
        {unassigned.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 text-center text-xs text-[#434655]">
            No unassigned RFIs in the queue.
          </div>
        ) : (
          unassigned.map((rfi) => {
            const rev = rfi.revisions.find(
              (x) => x.revisionNo === rfi.currentRevision
            );
            if (!rev) return null;
            const sla = computeRfiSla(rfi, project.slaConfig);
            const chosenId =
              selectedByRfi[rfi.id] ?? qcInspectors[0]?.id ?? "";

            return (
              <div
                key={rfi.id}
                className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                      {rfi.rfiNumber} · R{rfi.currentRevision}
                    </span>
                    <PointBadge point={rev.pointType} />
                  </div>
                  <SlaBadge sla={sla} />
                </div>

                <div>
                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    {rev.activityName}
                  </div>
                  <div className="text-xs text-[#434655] mt-0.5">
                    {getRfiLocationDisplay(rev)}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[#747686] mt-0.5">
                    Requested {formatShortDateTime(rev.requestedInspectionAt)}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#ECEEF0]">
                  <label className="block text-[11px] font-bold text-[#434655]">
                    Assign inspector (Project QC Team)
                  </label>
                  {qcInspectors.length === 0 ? (
                    <div className="text-xs font-bold text-[#BA1A1A]">
                      No QC members assigned to this project.{" "}
                      <Link
                        href={`/projects/${project.id}/setup`}
                        className="underline"
                      >
                        Add in Project Setup
                      </Link>
                    </div>
                  ) : (
                    <>
                      <select
                        value={chosenId}
                        onChange={(e) =>
                          setSelectedByRfi((prev) => ({
                            ...prev,
                            [rfi.id]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6] text-xs font-bold"
                      >
                        {qcInspectors.map((ins) => (
                          <option key={ins.id} value={ins.id}>
                            {ins.firstName} {ins.lastName} ({ins.department} ·{" "}
                            {activeCountFor(ins.id)} active)
                            {ins.role === "qc_lead" ? " · Self-assign" : ""}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          setAssignError("");
                          const res = await assignRfi(rfi.id, chosenId);
                          if (!res.ok) {
                            setAssignError(res.error ?? "Failed to assign RFI.");
                          }
                        }}
                        className="w-full py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                      >
                        Confirm assignment
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </MobileShell>
  );
}

export default function MobileAssignPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs">Loading...</div>}>
      <MobileAssignInner />
    </Suspense>
  );
}
