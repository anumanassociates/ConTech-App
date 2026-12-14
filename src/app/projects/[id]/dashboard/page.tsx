"use client";

import React, { use, useState } from "react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla } from "@/lib/sla";
import { canUserSeeRfi } from "@/lib/workflow";
import { getProjectWbsStats, getRfiRollupBucket } from "@/lib/wbs";
import { getSampleDueSummary } from "@/lib/cubeRules";

export default function ProjectDashboardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    rfis,
    wbsNodes,
    cubeSamples,
    currentUser,
    isHydrated,
    isProjectContractorMember,
  } = useApp();
  const [rollupDepth, setRollupDepth] = useState<1 | 2 | "leaf">(1);
  const project = projects.find((p) => p.id === id);

  if (!isHydrated) {
    return (
      <WebShell projectId={id}>
        <div className="h-48 rounded-[8px] border border-[#C4C5D7] bg-[#FFFFFF] animate-pulse" />
      </WebShell>
    );
  }

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">
          {!project ? "Project not found." : "Please sign in."}
        </div>
      </WebShell>
    );
  }

  const isContractor = isProjectContractorMember(id);
  const scoped = rfis.filter(
    (r) => r.projectId === id && canUserSeeRfi(r, currentUser, currentUser.role, isContractor)
  );

  // Cube Testing Analytics (respecting contractor isolation)
  const scopedCubes = cubeSamples
    .filter((s) => s.projectId === id)
    .filter((s) =>
      isContractor ? s.contractorOrgId === currentUser.orgId : true
    );
  const cubesLinkedPct =
    scopedCubes.length > 0
      ? Math.round(
          (scopedCubes.filter((s) => !s.noRfiFlag).length / scopedCubes.length) *
            100
        )
      : 0;
  const cubesDueOrOverdue = scopedCubes.filter((s) => {
    const d = getSampleDueSummary(s, Date.now());
    return d.isDueToday || d.isOverdue;
  }).length;
  const cubesPassed = scopedCubes.filter((s) => s.status === "Passed").length;
  const cubesClosed28 = scopedCubes.filter(
    (s) =>
      s.status === "Passed" ||
      s.status === "Failed / Invalid" ||
      s.status === "Core test" ||
      s.status === "Final review"
  ).length;
  const cubePassRate =
    cubesClosed28 > 0 ? Math.round((cubesPassed / cubesClosed28) * 100) : 0;
  const cubesActionRequired = scopedCubes.filter(
    (s) =>
      s.status === "Failed / Invalid" ||
      s.status === "Core test" ||
      s.status === "Final review"
  ).length;

  const cubeStatusBuckets = [
    {
      label: "Curing",
      count: scopedCubes.filter(
        (s) => getSampleDueSummary(s).displayStatus === "Curing"
      ).length,
      color: "bg-[#0369A1]",
    },
    {
      label: "Due / Overdue",
      count: cubesDueOrOverdue,
      color: "bg-[#B45309]",
    },
    {
      label: "Provisional",
      count: scopedCubes.filter((s) => s.status === "Provisional").length,
      color: "bg-[#0037B0]",
    },
    {
      label: "Passed",
      count: cubesPassed,
      color: "bg-[#15803D]",
    },
    {
      label: "Failed / Core / Final",
      count: cubesActionRequired,
      color: "bg-[#BA1A1A]",
    },
  ];
  const maxCubeBucket = Math.max(1, ...cubeStatusBuckets.map((b) => b.count));

  const gradeStatsMap = new Map<
    string,
    { fck: number; sum28: number; count28: number; totalSamples: number }
  >();
  scopedCubes.forEach((s) => {
    const entry = gradeStatsMap.get(s.grade) ?? {
      fck: s.fck,
      sum28: 0,
      count28: 0,
      totalSamples: 0,
    };
    entry.totalSamples += 1;
    const r28 = s.results.find((r) => r.ageDays === 28);
    if (r28) {
      entry.sum28 += r28.averageMpa;
      entry.count28 += 1;
    }
    gradeStatsMap.set(s.grade, entry);
  });
  const gradeStatsRows = Array.from(gradeStatsMap.entries());

  // 1. KPI metrics
  const r1Decided = scoped.filter((r) => {
    const r1 = r.revisions.find((x) => x.revisionNo === 1);
    return r1 && r1.decision;
  });
  const r1FirstTimeApproved = r1Decided.filter((r) => {
    const r1 = r.revisions.find((x) => x.revisionNo === 1);
    return (
      r1?.decision === "Approved" || r1?.decision === "Approved with comments"
    );
  });
  const firstTimeRate =
    r1Decided.length > 0
      ? Math.round((r1FirstTimeApproved.length / r1Decided.length) * 100)
      : 0;

  const returnedCount = scoped.reduce(
    (acc, r) =>
      acc + r.revisions.filter((x) => x.decision === "Returned").length,
    0
  );
  const rejectedCount = scoped.reduce(
    (acc, r) =>
      acc + r.revisions.filter((x) => x.decision === "Rejected").length,
    0
  );
  const breachedCount = scoped.filter(
    (r) => computeRfiSla(r, project.slaConfig).state === "breached"
  ).length;

  // 2. RFI Aging Buckets (based on createdAt / submittedAt age)
  const nowMs = Date.now();
  const agingBuckets = [
    { label: "< 4 hrs", count: 0, color: "bg-[#15803D]" },
    { label: "4 – 24 hrs", count: 0, color: "bg-[#0369A1]" },
    { label: "1 – 3 days", count: 0, color: "bg-[#B45309]" },
    { label: "> 3 days", count: 0, color: "bg-[#BA1A1A]" },
  ];
  scoped.forEach((r) => {
    const ageHrs = (nowMs - new Date(r.createdAt).getTime()) / 3600000;
    if (ageHrs < 4) agingBuckets[0].count += 1;
    else if (ageHrs < 24) agingBuckets[1].count += 1;
    else if (ageHrs < 72) agingBuckets[2].count += 1;
    else agingBuckets[3].count += 1;
  });
  const maxAging = Math.max(1, ...agingBuckets.map((b) => b.count));

  // 3. Location-wise RFI status (WBS Roll-up supporting Synchronous L1/L2 & Asymmetric Leaf)
  const wbsStats = getProjectWbsStats(wbsNodes, id);
  const locationMap = new Map<
    string,
    { approved: number; pending: number; returnedRejected: number; draft: number }
  >();
  scoped.forEach((r) => {
    const rev = r.revisions.find((x) => x.revisionNo === r.currentRevision);
    const prevRev =
      r.currentRevision > 1
        ? r.revisions.find((x) => x.revisionNo === r.currentRevision - 1)
        : undefined;
    const loc = rev
      ? getRfiRollupBucket(rev, wbsNodes, id, rollupDepth)
      : "Unassigned";
    const entry = locationMap.get(loc) ?? {
      approved: 0,
      pending: 0,
      returnedRejected: 0,
      draft: 0,
    };
    if (r.status === "Approved" || r.status === "Approved with comments") {
      entry.approved += 1;
    } else if (
      r.status === "Submitted" ||
      r.status === "Assigned" ||
      r.status === "In Review"
    ) {
      entry.pending += 1;
    } else if (
      r.status === "Returned" ||
      r.status === "Rejected" ||
      (r.status === "Draft" &&
        (prevRev?.decision === "Returned" || prevRev?.decision === "Rejected"))
    ) {
      entry.returnedRejected += 1;
    } else {
      entry.draft += 1;
    }
    locationMap.set(loc, entry);
  });
  const locationRows = Array.from(locationMap.entries());

  // 4. Activity / Discipline-wise status
  const activityMap = new Map<
    string,
    { total: number; approved: number; pending: number; returnedRejected: number }
  >();
  scoped.forEach((r) => {
    const rev = r.revisions.find((x) => x.revisionNo === r.currentRevision);
    const prevRev =
      r.currentRevision > 1
        ? r.revisions.find((x) => x.revisionNo === r.currentRevision - 1)
        : undefined;
    const act = rev?.discipline || "Other";
    const entry = activityMap.get(act) ?? {
      total: 0,
      approved: 0,
      pending: 0,
      returnedRejected: 0,
    };
    entry.total += 1;
    if (r.status === "Approved" || r.status === "Approved with comments") {
      entry.approved += 1;
    } else if (
      r.status === "Submitted" ||
      r.status === "Assigned" ||
      r.status === "In Review"
    ) {
      entry.pending += 1;
    } else if (
      r.status === "Returned" ||
      r.status === "Rejected" ||
      (r.status === "Draft" &&
        (prevRev?.decision === "Returned" || prevRev?.decision === "Rejected"))
    ) {
      entry.returnedRejected += 1;
    }
    activityMap.set(act, entry);
  });
  const activityRows = Array.from(activityMap.entries());
  const maxActivity = Math.max(1, ...activityRows.map(([, v]) => v.total));

  // 5. SLA Health Breakdown
  const slaHealth = { onTime: 0, nearBreach: 0, breached: 0, completed: 0 };
  scoped.forEach((r) => {
    const sla = computeRfiSla(r, project.slaConfig, nowMs);
    if (sla.state === "breached") slaHealth.breached += 1;
    else if (sla.state === "near_breach") slaHealth.nearBreach += 1;
    else if (sla.state === "ok") slaHealth.onTime += 1;
    else slaHealth.completed += 1;
  });

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div>
          <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
            Quality Dashboard &amp; Analytics
          </h1>
          <p className="text-sm text-[#434655]">
            Live aging, location-wise, activity-wise, and SLA health metrics from the RFI event log.
          </p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5">
            <div className="text-xs font-bold text-[#434655]">
              First-Time Approval Rate
            </div>
            <div className="font-headline font-bold text-3xl text-[#15803D] mt-1">
              {firstTimeRate}%
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              {r1FirstTimeApproved.length} of {r1Decided.length} decided at R1
            </div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5">
            <div className="text-xs font-bold text-[#434655]">
              Returned (Paperwork)
            </div>
            <div className="font-headline font-bold text-3xl text-[#B45309] mt-1">
              {returnedCount}
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              Incomplete info / photos
            </div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5">
            <div className="text-xs font-bold text-[#434655]">
              Rejected (Workmanship)
            </div>
            <div className="font-headline font-bold text-3xl text-[#BA1A1A] mt-1">
              {rejectedCount}
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              Failed site inspection
            </div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5">
            <div className="text-xs font-bold text-[#434655]">
              Active SLA Breaches
            </div>
            <div className="font-headline font-bold text-3xl text-[#BA1A1A] mt-1">
              {breachedCount}
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              Escalated to PM
            </div>
          </div>
        </div>

        {/* Graphs Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Graph 1: RFI Aging */}
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div>
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                RFI Aging Distribution
              </h2>
              <p className="text-xs text-[#434655]">
                Time elapsed since RFI creation across all project RFIs
              </p>
            </div>
            <div className="h-44 flex items-end justify-around gap-4 pt-4 border-b border-[#ECEEF0]">
              {agingBuckets.map((b) => {
                const heightPct = Math.max(8, Math.round((b.count / maxAging) * 100));
                return (
                  <div
                    key={b.label}
                    className="flex-1 flex flex-col items-center justify-end h-full gap-1.5"
                  >
                    <span className="font-mono-tabular text-xs font-bold text-[#191C1E]">
                      {b.count}
                    </span>
                    <div
                      className={`w-full max-w-[56px] rounded-t-[4px] ${b.color}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-around text-xs font-bold text-[#434655]">
              {agingBuckets.map((b) => (
                <span key={b.label} className="text-center flex-1">
                  {b.label}
                </span>
              ))}
            </div>
          </div>

          {/* Graph 2: Location-wise RFI Status */}
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Location-wise RFI Status (WBS Roll-up)
                </h2>
                <p className="text-xs text-[#434655]">
                  {project.wbsMode ?? "hybrid"} WBS ·{" "}
                  {wbsStats.parallelRootCount} parallel L1 streams ·{" "}
                  {wbsStats.isAsymmetric
                    ? `Asymmetric L${wbsStats.minLeafDepth}–L${wbsStats.maxLeafDepth}`
                    : `Depth L${wbsStats.maxLeafDepth}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={rollupDepth}
                  onChange={(e) => {
                    const v = e.target.value;
                    setRollupDepth(v === "leaf" ? "leaf" : (Number(v) as 1 | 2));
                  }}
                  className="px-2 py-1 rounded-[4px] border border-[#C4C5D7] text-[11px] font-bold bg-[#F7F9FB]"
                >
                  <option value={1}>Roll-up: L1 Workstreams</option>
                  <option value={2}>Roll-up: L2 Sub-levels</option>
                  <option value="leaf">Full Asymmetric Leaf</option>
                </select>
                <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                  <span className="text-[#15803D]">● Approved</span>
                  <span className="text-[#0037B0]">● Pending QC</span>
                  <span className="text-[#BA1A1A]">● Returned/Rejected</span>
                </div>
              </div>
            </div>
            <div className="space-y-3">
              {locationRows.length === 0 ? (
                <div className="text-xs text-[#747686]">No location data yet.</div>
              ) : (
                locationRows.map(([loc, counts]) => {
                  const total =
                    counts.approved +
                    counts.pending +
                    counts.returnedRejected +
                    counts.draft;
                  return (
                    <div key={loc} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-[#191C1E]">
                        <span>{loc}</span>
                        <span className="font-mono-tabular text-[#434655]">
                          {total} RFIs
                        </span>
                      </div>
                      <div className="h-5 w-full rounded-[4px] bg-[#ECEEF0] overflow-hidden flex">
                        {counts.approved > 0 && (
                          <div
                            className="bg-[#15803D] h-full"
                            style={{ width: `${(counts.approved / total) * 100}%` }}
                            title={`Approved: ${counts.approved}`}
                          />
                        )}
                        {counts.pending > 0 && (
                          <div
                            className="bg-[#0037B0] h-full"
                            style={{ width: `${(counts.pending / total) * 100}%` }}
                            title={`Pending QC: ${counts.pending}`}
                          />
                        )}
                        {counts.returnedRejected > 0 && (
                          <div
                            className="bg-[#BA1A1A] h-full"
                            style={{
                              width: `${(counts.returnedRejected / total) * 100}%`,
                            }}
                            title={`Returned/Rejected: ${counts.returnedRejected}`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Graph 3: Activity-wise Status */}
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div>
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                Activity-wise RFI Status
              </h2>
              <p className="text-xs text-[#434655]">
                Volume and outcome split across construction activities
              </p>
            </div>
            <div className="space-y-3">
              {activityRows.map(([act, counts]) => (
                <div key={act} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-[#191C1E]">{act}</span>
                    <span className="font-mono-tabular text-[#434655]">
                      {counts.total} total ({counts.approved} App · {counts.pending} QC ·{" "}
                      {counts.returnedRejected} Ret/Rej)
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-[4px] bg-[#ECEEF0] overflow-hidden">
                    <div
                      className="h-full bg-[#006A63]"
                      style={{ width: `${(counts.total / maxActivity) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Graph 4: SLA Health & Bottleneck Summary */}
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div>
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                SLA Clock Health &amp; Queue Bottlenecks
              </h2>
              <p className="text-xs text-[#434655]">
                Real-time Assignment &amp; Review SLA adherence
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-[6px] bg-[#E0F2FE] border border-[#BAE6FD]">
                <div className="text-xs font-bold text-[#0C4A6E]">On-Time Active</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#0C4A6E] mt-1">
                  {slaHealth.onTime}
                </div>
              </div>
              <div className="p-3.5 rounded-[6px] bg-[#FEF3C7] border border-[#FDE68A]">
                <div className="text-xs font-bold text-[#78350F]">Near Breach</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#B45309] mt-1">
                  {slaHealth.nearBreach}
                </div>
              </div>
              <div className="p-3.5 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5]">
                <div className="text-xs font-bold text-[#93000A]">SLA Breached</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#BA1A1A] mt-1">
                  {slaHealth.breached}
                </div>
              </div>
              <div className="p-3.5 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0]">
                <div className="text-xs font-bold text-[#14532D]">Closed / Decided</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#15803D] mt-1">
                  {slaHealth.completed}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Cube Testing Insights & Analytics */}
        <div className="pt-4 border-t border-[#C4C5D7] space-y-4">
          <div>
            <h2 className="font-headline font-bold text-xl text-[#191C1E]">
              Concrete Cube Testing Insights
            </h2>
            <p className="text-xs text-[#434655]">
              Sample compliance, due/overdue tests, and 28-day strength performance by grade
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5">
              <div className="text-xs font-bold text-[#434655]">Total Cube Samples</div>
              <div className="font-headline font-bold text-3xl text-[#191C1E] mt-1">
                {scopedCubes.length}
              </div>
              <div className="text-[11px] text-[#747686] mt-1">
                {cubesLinkedPct}% linked to Pour RFI
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5">
              <div className="text-xs font-bold text-[#434655]">28-Day Pass Rate</div>
              <div className="font-headline font-bold text-3xl text-[#15803D] mt-1">
                {cubePassRate}%
              </div>
              <div className="text-[11px] text-[#747686] mt-1">
                {cubesPassed} of {cubesClosed28} evaluated
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5">
              <div className="text-xs font-bold text-[#434655]">Due / Overdue Tests</div>
              <div className="font-headline font-bold text-3xl text-[#B45309] mt-1">
                {cubesDueOrOverdue}
              </div>
              <div className="text-[11px] text-[#747686] mt-1">
                Awaiting lab entry
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5">
              <div className="text-xs font-bold text-[#434655]">Head Review / Core</div>
              <div className="font-headline font-bold text-3xl text-[#BA1A1A] mt-1">
                {cubesActionRequired}
              </div>
              <div className="text-[11px] text-[#747686] mt-1">
                Failed, Invalid, or Core test
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
              <div>
                <h3 className="font-headline font-bold text-base text-[#191C1E]">
                  Cube Status Distribution
                </h3>
                <p className="text-xs text-[#434655]">
                  Samples across curing, due, provisional, passed, and investigation stages
                </p>
              </div>
              <div className="space-y-2.5">
                {cubeStatusBuckets.map((b) => (
                  <div key={b.label} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-[#191C1E]">{b.label}</span>
                      <span className="font-mono-tabular text-[#434655]">{b.count}</span>
                    </div>
                    <div className="h-3.5 w-full rounded-[4px] bg-[#ECEEF0] overflow-hidden">
                      <div
                        className={`h-full ${b.color}`}
                        style={{ width: `${(b.count / maxCubeBucket) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
              <div>
                <h3 className="font-headline font-bold text-base text-[#191C1E]">
                  Grade-wise Mean 28-Day Strength vs. fck
                </h3>
                <p className="text-xs text-[#434655]">
                  Actual 28-day sample mean (MPa) compared to characteristic strength
                </p>
              </div>
              {gradeStatsRows.length === 0 ? (
                <div className="text-xs text-[#747686]">No cube samples registered yet.</div>
              ) : (
                <div className="space-y-3">
                  {gradeStatsRows.map(([gr, st]) => {
                    const mean28 =
                      st.count28 > 0 ? Math.round((st.sum28 / st.count28) * 10) / 10 : null;
                    const maxScale = Math.max(st.fck + 15, mean28 ?? 0);
                    return (
                      <div key={gr} className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span>
                            {gr} ({st.totalSamples} sample{st.totalSamples > 1 ? "s" : ""})
                          </span>
                          <span className="font-mono-tabular text-[#434655]">
                            {mean28 !== null ? `${mean28} MPa` : "Pending 28d"} · fck {st.fck} MPa
                          </span>
                        </div>
                        <div className="h-4 w-full rounded-[4px] bg-[#ECEEF0] overflow-hidden relative">
                          {mean28 !== null && (
                            <div
                              className={`h-full ${
                                mean28 >= st.fck ? "bg-[#15803D]" : "bg-[#BA1A1A]"
                              }`}
                              style={{ width: `${Math.min(100, (mean28 / maxScale) * 100)}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </WebShell>
  );
}
