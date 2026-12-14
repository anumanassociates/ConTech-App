"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { Search, UserPlus } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { PointBadge, SlaBadge, StatusBadge } from "@/components/Badges";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla, formatShortDateTime } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";

export default function QcLeadQueuePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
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
  const project = projects.find((p) => p.id === id);

  const [disciplineFilter, setDisciplineFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [assigningRfiId, setAssigningRfiId] = useState<string | null>(null);
  const [selectedInspectorId, setSelectedInspectorId] = useState("");
  const [reassignReason, setReassignReason] = useState("");
  const [queueError, setQueueError] = useState("");

  if (!project) {
    return (
      <WebShell>
        <div className="text-sm text-[#434655]">Project not found.</div>
      </WebShell>
    );
  }

  if (!hasProjectAccess(id, "qcQueue", "view")) {
    return (
      <WebShell projectId={id}>
        <div className="p-6 bg-[#FFDAD6] border border-[#FCA5A5] rounded-[8px] text-sm font-bold text-[#93000A]">
          Access restricted: Your project group does not have QC Lead Queue access.
        </div>
      </WebShell>
    );
  }

  const queueRfis = rfis.filter(
    (r) =>
      r.projectId === id &&
      (r.status === "Submitted" || r.status === "Assigned" || r.status === "In Review")
  );

  const slaMap = new Map(
    queueRfis.map((r) => [r.id, computeRfiSla(r, project.slaConfig)])
  );

  const unassignedCount = queueRfis.filter((r) => r.status === "Submitted").length;
  const nearBreachCount = queueRfis.filter(
    (r) => slaMap.get(r.id)?.state === "near_breach"
  ).length;
  const breachedCount = queueRfis.filter(
    (r) => slaMap.get(r.id)?.state === "breached"
  ).length;

  const disciplines = ["All", "Structural", "MEP", "Civil"];

  const filtered = queueRfis.filter((r) => {
    const rev = r.revisions.find((x) => x.revisionNo === r.currentRevision);
    if (!rev) return false;
    if (disciplineFilter !== "All" && rev.discipline !== disciplineFilter) return false;
    if (statusFilter !== "All" && r.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${r.rfiNumber} ${rev.wbsPath ?? ""} ${rev.tower} ${rev.floor} ${rev.subLocation} ${rev.drawingNumber} ${rev.activityName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const assignedMembersByPerson = new Map(
    projectMembers
      .filter((m) => m.projectId === id && m.active)
      .map((m) => [m.personId, m])
  );
  const projectGroupsMap = new Map(
    projectGroups.filter((g) => g.projectId === id).map((g) => [g.id, g])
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
    queueRfis.filter((r) => r.assignedToPersonId === personId).length;

  const targetRfi = assigningRfiId
    ? queueRfis.find((r) => r.id === assigningRfiId)
    : undefined;

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
              QC team queue
            </h1>
            <p className="text-sm text-[#434655]">
              Triage incoming contractor RFIs, monitor SLA clocks, and assign inspectors.
            </p>
          </div>
          <span className="font-mono-tabular text-xs text-[#747686]">
            Assignment target: {project.slaConfig.assignmentHours}h
          </span>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Unassigned in queue</div>
            <div className="font-headline font-bold text-2xl text-[#191C1E] mt-1">
              {unassignedCount}
            </div>
            <div className="text-[11px] text-[#747686] mt-0.5">Assignment SLA</div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Near SLA breach</div>
            <div className="font-headline font-bold text-2xl text-[#B45309] mt-1">
              {nearBreachCount}
            </div>
            <div className="text-[11px] text-[#B45309] mt-0.5">
              &lt; {project.slaConfig.nearBreachHours}h left
            </div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">SLA breached</div>
            <div className="font-headline font-bold text-2xl text-[#BA1A1A] mt-1">
              {breachedCount}
            </div>
            <div className="text-[11px] text-[#BA1A1A] mt-0.5">Escalated to PM</div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Median assignment</div>
            <div className="font-headline font-bold text-2xl text-[#006A63] mt-1">
              1h 18m
            </div>
            <div className="text-[11px] text-[#747686] mt-0.5">
              Target {project.slaConfig.assignmentHours}h
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {disciplines.map((d) => {
              const count =
                d === "All"
                  ? queueRfis.length
                  : queueRfis.filter((r) => {
                      const rev = r.revisions.find(
                        (x) => x.revisionNo === r.currentRevision
                      );
                      return rev?.discipline === d;
                    }).length;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDisciplineFilter(d)}
                  className={`px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                    disciplineFilter === d
                      ? "bg-[#0037B0] text-white border-[#0037B0]"
                      : "bg-[#FFFFFF] text-[#434655] border-[#C4C5D7]"
                  }`}
                >
                  {d} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="RFI number, grid, or drawing..."
                className="pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs w-56"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold"
            >
              <option value="All">All statuses</option>
              <option value="Submitted">Submitted (Unassigned)</option>
              <option value="Assigned">Assigned</option>
              <option value="In Review">In Review</option>
            </select>
          </div>
        </div>

        {/* Inline Assignment Drawer */}
        {targetRfi && (
          <div className="bg-[#E0E1F4]/60 border border-[#0037B0] rounded-[8px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#191C1E]">
              <UserPlus className="w-4 h-4 text-[#0037B0]" />
              <span>
                {targetRfi.assignedToPersonId ? "Reassign" : "Assign"}{" "}
                <span className="font-mono-tabular">{targetRfi.rfiNumber} · R{targetRfi.currentRevision}</span>{" "}
                to inspector:
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={
                  qcInspectors.some((i) => i.id === selectedInspectorId)
                    ? selectedInspectorId
                    : qcInspectors[0]?.id ?? ""
                }
                onChange={(e) => setSelectedInspectorId(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold"
              >
                {qcInspectors.length === 0 ? (
                  <option value="">No QC members assigned to this project</option>
                ) : (
                  qcInspectors.map((ins) => (
                    <option key={ins.id} value={ins.id}>
                      {ins.firstName} {ins.lastName} ({ins.department} ·{" "}
                      {activeCountFor(ins.id)} active)
                      {ins.role === "qc_lead" ? " · Self-assign" : ""}
                    </option>
                  ))
                )}
              </select>
              {qcInspectors.length === 0 && (
                <Link
                  href={`/projects/${id}/setup`}
                  className="text-xs font-bold text-[#BA1A1A] underline"
                >
                  Add QC team in Project Setup &gt; People
                </Link>
              )}
              {targetRfi.assignedToPersonId && (
                <input
                  placeholder="Reassignment reason (required)"
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs w-56"
                />
              )}
        {queueError && (
          <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
            {queueError}
          </div>
        )}

              <button
                type="button"
                onClick={async () => {
                  const chosenId = qcInspectors.some((i) => i.id === selectedInspectorId)
                    ? selectedInspectorId
                    : qcInspectors[0]?.id;
                  if (!chosenId) return;
                  if (targetRfi.assignedToPersonId && !reassignReason.trim()) return;
                  setQueueError("");
                  const res = await assignRfi(
                    targetRfi.id,
                    chosenId,
                    reassignReason || undefined
                  );
                  if (!res.ok) {
                    setQueueError(res.error ?? "Failed to assign RFI.");
                    return;
                  }
                  setAssigningRfiId(null);
                  setReassignReason("");
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Confirm assignment
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssigningRfiId(null);
                  setReassignReason("");
                }}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Queue Table */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#C4C5D7] bg-[#F2F4F6] text-[11px] font-bold uppercase tracking-wider text-[#434655]">
                <th className="py-3 px-4">RFI &amp; Point</th>
                <th className="py-3 px-4">Activity &amp; Location</th>
                <th className="py-3 px-4">Requested</th>
                <th className="py-3 px-4">Status &amp; Owner</th>
                <th className="py-3 px-4">SLA Clock</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF0] text-sm">
              {filtered.map((rfi) => {
                const rev = rfi.revisions.find(
                  (x) => x.revisionNo === rfi.currentRevision
                );
                if (!rev) return null;
                const sla = slaMap.get(rfi.id) ?? computeRfiSla(rfi, project.slaConfig);

                return (
                  <tr key={rfi.id} className="hover:bg-[#F7F9FB]">
                    <td className="py-3 px-4 align-top">
                      <div className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                        {rfi.rfiNumber} · R{rfi.currentRevision}
                      </div>
                      <div className="mt-1">
                        <PointBadge point={rev.pointType} />
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-bold text-[#191C1E]">{rev.activityName}</div>
                      <div className="text-xs text-[#434655] mt-0.5">
                        {getRfiLocationDisplay(rev)} ·{" "}
                        <span className="font-bold">{rfi.contractorOrgName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top font-mono-tabular text-xs text-[#434655]">
                      {formatShortDateTime(rev.requestedInspectionAt)}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <StatusBadge status={rfi.status} />
                      <div className="text-xs text-[#434655] mt-1">
                        {rfi.assignedToName ?? "Unassigned"}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <SlaBadge sla={sla} />
                    </td>
                    <td className="py-3 px-4 align-top text-right space-x-2">
                      {rfi.status === "Submitted" && (
                        <button
                          type="button"
                          onClick={() => setAssigningRfiId(rfi.id)}
                          className="px-3 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                        >
                          Assign
                        </button>
                      )}
                      {rfi.status === "Assigned" && (
                        <button
                          type="button"
                          onClick={() => setAssigningRfiId(rfi.id)}
                          className="px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold text-[#191C1E]"
                        >
                          Reassign
                        </button>
                      )}
                      <Link
                        href={`/projects/${id}/quality/rfi/${rfi.id}`}
                        className="inline-block px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6] text-xs font-bold text-[#191C1E]"
                      >
                        Open review
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </WebShell>
  );
}
