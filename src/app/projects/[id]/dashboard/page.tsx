"use client";

import React, { use, useState } from "react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla } from "@/lib/sla";
import { canUserSeeModuleRecord, canUserSeeRfi } from "@/lib/workflow";
import { getProjectWbsStats, getRfiRollupBucket } from "@/lib/wbs";
import {
  computeCloseoutReadiness,
  computeExecutiveDashboardMetrics,
  computeLpsConstraints,
} from "@/lib/modules/calculations";
import { buildCrossModuleWbsHealthMatrix } from "@/lib/modules/suiteHooks";
import { formatMoney } from "@/lib/global/currencyAndTax";
import { useModuleFieldCatalog } from "@/lib/modules/catalogLoader";
import { PROJECT_TYPE_LABELS, ProjectType } from "@/lib/modules/types";

function formatInrCompact(amount: number): string {
  if (amount >= 10_000_000) return `Rs. ${(amount / 10_000_000).toFixed(2)} Cr`;
  if (amount >= 100_000) return `Rs. ${(amount / 100_000).toFixed(2)} L`;
  return `Rs. ${Math.round(amount).toLocaleString("en-IN")}`;
}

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
    currentUser,
    contractsBoq,
    ipcBills,
    qualityChecks,
    safetyRecords,
    manpowerLogs,
    hindrances,
    projectDocuments,
    scheduleActivities,
    momMeetings,
    dprEntries,
    mprReports,
    submittals,
    permitsNoc,
    changeEvents,
    gatePasses,
    projectAssets,
    punchListItems,
    handoverRecords,
  } = useApp();
  const [rollupDepth, setRollupDepth] = useState<1 | 2 | "leaf">(1);
  const defaultRoleView: "PMC" | "Contractor" | "Client" =
    currentUser?.role === "client"
      ? "Client"
      : currentUser?.role === "contractor_engineer" ||
        currentUser?.role === "pm_contractor"
      ? "Contractor"
      : "PMC";
  const [roleView, setRoleView] = useState<"PMC" | "Contractor" | "Client">(
    defaultRoleView
  );
  const project = projects.find((p) => p.id === id);
  const { sectorOnly: typeSpecificKpiDefs } = useModuleFieldCatalog(
    14,
    project?.projectType ?? "commercial"
  );

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">
          {!project ? "Project not found." : "Please sign in."}
        </div>
      </WebShell>
    );
  }

  const pt: ProjectType = project.projectType ?? "commercial";
  const isContractorUser =
    currentUser.role === "contractor_engineer" ||
    currentUser.role === "pm_contractor";
  const isClientUser = currentUser.role === "client";
  const effectiveView: "PMC" | "Contractor" | "Client" = isContractorUser
    ? "Contractor"
    : isClientUser
    ? "Client"
    : roleView;

  const filterScoped = <T extends { projectId: string; contractorOrgId?: string }>(
    rows: T[]
  ) =>
    rows.filter(
      (row) =>
        row.projectId === id &&
        canUserSeeModuleRecord(row.contractorOrgId, currentUser)
    );

  const projectBoq = filterScoped(contractsBoq);
  const projectIpcs = filterScoped(ipcBills);
  const projectChecks = filterScoped(qualityChecks);
  const projectSafety = filterScoped(safetyRecords);
  const projectManpower = filterScoped(manpowerLogs);
  const projectHindrances = filterScoped(hindrances);
  const projectDocs = projectDocuments.filter(
    (d) =>
      d.projectId === id &&
      canUserSeeModuleRecord(
        d.contractorOrgId,
        currentUser,
        d.accessPermission
      ) &&
      (effectiveView === "PMC" || d.accessPermission !== "PMC only")
  );
  const projectSchedule = filterScoped(scheduleActivities);
  const projectMoms = filterScoped(momMeetings);
  const projectDprs = filterScoped(dprEntries);
  const projectMprs = filterScoped(mprReports).sort((a, b) =>
    a.reportingMonth.localeCompare(b.reportingMonth)
  );

  const metrics = computeExecutiveDashboardMetrics({
    boqItems: projectBoq,
    ipcs: projectIpcs,
    qualityChecks: projectChecks,
    safetyRecords: projectSafety,
    manpowerLogs: projectManpower,
    hindrances: projectHindrances,
    documents: projectDocs,
    schedule: projectSchedule,
    moms: projectMoms,
  });
  const closeoutHealth = computeCloseoutReadiness({
    assets: filterScoped(projectAssets),
    punchItems: filterScoped(punchListItems),
    handoverRecords: handoverRecords.filter((h) => h.projectId === id),
    changeEvents: filterScoped(changeEvents),
    gatePasses: filterScoped(gatePasses),
  });
  const lpsStats = computeLpsConstraints({
    activities: projectSchedule,
    rfis: rfis.filter((r) => r.projectId === id),
    submittals: submittals.filter((s) => s.projectId === id),
    permitsNoc: permitsNoc.filter((p) => p.projectId === id),
  });
  const cdePublishedPct =
    projectDocs.length > 0
      ? Math.round(
          (projectDocs.filter((d) => (d.cdeState ?? "WIP") === "Published").length /
            projectDocs.length) *
            100
        )
      : 0;
  const totalDprQty = projectDprs.reduce((s, d) => s + (d.qtyToday || 0), 0);
  const totalHindranceDays = projectHindrances.reduce(
    (s, h) => s + (h.daysLost || 0),
    0
  );
  const maxHindranceCauseDays = Math.max(
    1,
    ...metrics.hindranceByCause.map(([, days]) => days)
  );
  const sCurvePoints =
    projectMprs.length > 0
      ? projectMprs.map((m) => ({
          label: m.reportingMonth,
          planned: m.plannedPhysicalPct,
          actual: m.actualPhysicalPct,
        }))
      : [
          {
            label: "Current Baseline",
            planned: metrics.sched.plannedPct,
            actual: metrics.sched.actualPct,
          },
        ];
  const milestoneRows = projectSchedule.filter((s) => s.isMilestone);
  const recentManpowerByDate = Array.from(
    projectManpower
      .reduce((acc, m) => {
        const cur = acc.get(m.logDate) ?? { planned: 0, actual: 0 };
        cur.planned += m.plannedHeadcount || 0;
        cur.actual += m.actualHeadcount || 0;
        acc.set(m.logDate, cur);
        return acc;
      }, new Map<string, { planned: number; actual: number }>())
      .entries()
  ).sort(([a], [b]) => a.localeCompare(b));

  const getTypeSpecificMetricSummary = (key: string, fallback: string) => {
    const k = key.toLowerCase();
    if (k.includes("steel") || k.includes("concrete") || k.includes("floor")) {
      return `${totalDprQty.toLocaleString("en-IN")} units logged`;
    }
    if (k.includes("weld") || k.includes("pass") || k.includes("hydrotest")) {
      return `${metrics.testPassRate}% pass (${projectChecks.length} checks)`;
    }
    if (k.includes("cost") || k.includes("budget") || k.includes("billing")) {
      return `${formatMoney(metrics.totalBilled, project.currency, true)} / ${formatMoney(metrics.totalContractValue, project.currency, true)}`;
    }
    if (k.includes("delay") || k.includes("hindrance") || k.includes("row")) {
      return `${totalHindranceDays} days lost (${projectHindrances.filter((h) => h.status !== "Resolved").length} open)`;
    }
    if (k.includes("snag") || k.includes("ncr")) {
      return `${metrics.openNcrs} open NCRs`;
    }
    if (k.includes("km") || k.includes("chainage") || k.includes("pipeline") || k.includes("station") || k.includes("pile")) {
      return `${metrics.sched.actualPct}% actual vs ${metrics.sched.plannedPct}% plan`;
    }
    return fallback;
  };

  const formatProjectMoney = (amount: number) =>
    formatMoney(amount, project.currency, true);

  const wbsHealthMatrix = buildCrossModuleWbsHealthMatrix({
    projectId: id,
    wbsNodes,
    rfis,
    qualityChecks: projectChecks,
    hindrances: projectHindrances,
    dprEntries: projectDprs,
    submittals: submittals.filter((s) => s.projectId === id),
    permitsNoc: permitsNoc.filter((p) => p.projectId === id),
    slaConfig: project.slaConfig,
  });

  const scoped = rfis.filter(
    (r) => r.projectId === id && canUserSeeRfi(r, currentUser, currentUser.role)
  );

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
        <ModuleHeader
          projectId={id}
          projectType={pt}
          moduleNo={14}
          subtitle={`Executive portfolio, schedule (SPI/CPI), quality, safety & ${PROJECT_TYPE_LABELS[pt]} KPIs`}
          extraActions={
            !isContractorUser && !isClientUser ? (
              <div className="flex items-center gap-1 rounded-[6px] border border-[#C4C5D7] bg-white p-0.5">
                {(["PMC", "Contractor", "Client"] as const).map((viewOpt) => (
                  <button
                    key={viewOpt}
                    type="button"
                    onClick={() => setRoleView(viewOpt)}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold transition-colors ${
                      effectiveView === viewOpt
                        ? "bg-[#0037B0] text-white"
                        : "text-[#434655] hover:bg-[#F2F4F6]"
                    }`}
                  >
                    {viewOpt} View
                  </button>
                ))}
              </div>
            ) : (
              <span className="px-2.5 py-1 rounded-[6px] bg-[#E0E1F4] text-[#0037B0] text-xs font-bold">
                {effectiveView} View
              </span>
            )
          }
        />

        {/* Composite Lifecycle Health Strip (CDE, PCOs, LPS, Logistics & Closeout) */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[10px] font-bold uppercase text-[#434655]">CDE Published (A1–A4)</div>
            <div className="font-mono-tabular text-lg font-bold text-[#15803D] mt-0.5">
              {cdePublishedPct}%
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[10px] font-bold uppercase text-[#434655]">Open PCO / VO Exposure</div>
            <div className="font-mono-tabular text-lg font-bold text-[#B45309] mt-0.5">
              {formatProjectMoney(closeoutHealth.pendingChangeExposure)}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[10px] font-bold uppercase text-[#434655]">LPS Constraints / PPC</div>
            <div className="font-mono-tabular text-lg font-bold text-[#0037B0] mt-0.5">
              {lpsStats.blockedCount} blocked · {lpsStats.ppcPct}%
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[10px] font-bold uppercase text-[#434655]">Pending Gate Passes</div>
            <div className="font-mono-tabular text-lg font-bold text-[#191C1E] mt-0.5">
              {closeoutHealth.pendingGatePasses} passes
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[10px] font-bold uppercase text-[#434655]">Cx % &amp; Open Snags</div>
            <div className="font-mono-tabular text-lg font-bold text-[#006A63] mt-0.5">
              {closeoutHealth.cxCompletionPct}% · {closeoutHealth.openSnags} snags
            </div>
          </div>
        </div>

        {/* Executive Portfolio KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Schedule Index (SPI)</div>
            <div
              className={`font-headline font-bold text-2xl mt-1 ${
                metrics.sched.spi >= 0.95
                  ? "text-[#15803D]"
                  : metrics.sched.spi >= 0.85
                  ? "text-[#B45309]"
                  : "text-[#BA1A1A]"
              }`}
            >
              {metrics.sched.spi.toFixed(2)}
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              Plan {metrics.sched.plannedPct}% · Actual {metrics.sched.actualPct}%
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Cost Index (CPI)</div>
            <div
              className={`font-headline font-bold text-2xl mt-1 ${
                metrics.cpi >= 0.95 ? "text-[#15803D]" : "text-[#B45309]"
              }`}
            >
              {metrics.cpi.toFixed(2)}
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              Billed {formatProjectMoney(metrics.totalBilled)}
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Quality Test Pass Rate</div>
            <div className="font-headline font-bold text-2xl text-[#0037B0] mt-1">
              {metrics.testPassRate}%
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              {metrics.openNcrs} open NCR(s) · {projectChecks.length} checks
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Safety &amp; Manpower</div>
            <div className="font-headline font-bold text-2xl text-[#006A63] mt-1">
              {metrics.totalManHours.toLocaleString("en-IN")} hrs
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              LTI: {metrics.totalLti} · {metrics.totalManDays.toLocaleString("en-IN")} man-days
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 col-span-2 lg:col-span-1">
            <div className="text-xs font-bold text-[#434655]">Submittals &amp; Actions</div>
            <div className="font-headline font-bold text-2xl text-[#191C1E] mt-1">
              {metrics.pendingDocs + metrics.openMomActions}
            </div>
            <div className="text-[11px] text-[#747686] mt-1">
              {metrics.pendingDocs} docs pending · {metrics.openMomActions} MOM open
            </div>
          </div>
        </div>

        {/* S-Curve & Cash Flow Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Physical Progress S-Curve (Planned vs Actual)
                </h2>
                <p className="text-xs text-[#434655]">
                  Variance: {metrics.sched.variancePct >= 0 ? "+" : ""}
                  {metrics.sched.variancePct}% · {metrics.sched.criticalCount} critical path tasks
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-[4px] bg-[#E0E1F4] text-[#0037B0] text-[11px] font-bold">
                Schedule &amp; MPR
              </span>
            </div>
            <div className="space-y-3">
              {sCurvePoints.map((ptRow) => (
                <div key={ptRow.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#191C1E]">
                    <span>{ptRow.label}</span>
                    <span className="font-mono-tabular text-[#434655]">
                      Plan {ptRow.planned}% vs Actual {ptRow.actual}%
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-[#ECEEF0] overflow-hidden">
                      <div
                        className="h-full bg-[#747686] rounded-full"
                        style={{ width: `${Math.min(100, ptRow.planned)}%` }}
                      />
                    </div>
                    <div className="h-2.5 rounded-full bg-[#ECEEF0] overflow-hidden">
                      <div
                        className="h-full bg-[#0037B0] rounded-full"
                        style={{ width: `${Math.min(100, ptRow.actual)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Cash Flow &amp; Billing vs Payment ({effectiveView})
                </h2>
                <p className="text-xs text-[#434655]">
                  Contract value vs cumulative IPC billing and client settlement
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-[4px] bg-[#99EFE5]/40 text-[#006A63] text-[11px] font-bold">
                {projectIpcs.length} IPCs
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-[6px] bg-[#F7F9FB] border border-[#ECEEF0]">
                <div className="text-[11px] text-[#747686]">Contract Value</div>
                <div className="font-mono-tabular font-bold text-sm text-[#191C1E] mt-1">
                  {formatProjectMoney(metrics.totalContractValue)}
                </div>
              </div>
              <div className="p-3 rounded-[6px] bg-[#EEF2FF] border border-[#C7D2FE]">
                <div className="text-[11px] text-[#434655]">Total Billed</div>
                <div className="font-mono-tabular font-bold text-sm text-[#0037B0] mt-1">
                  {formatProjectMoney(metrics.totalBilled)}
                </div>
              </div>
              <div className="p-3 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0]">
                <div className="text-[11px] text-[#14532D]">Total Paid Net</div>
                <div className="font-mono-tabular font-bold text-sm text-[#15803D] mt-1">
                  {formatProjectMoney(metrics.totalPaid)}
                </div>
              </div>
            </div>
            {metrics.totalContractValue > 0 && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#434655]">
                  <span>Billing Progress vs Contract Value</span>
                  <span className="font-mono-tabular font-bold">
                    {Math.round((metrics.totalBilled / metrics.totalContractValue) * 100)}% billed
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[#ECEEF0] overflow-hidden flex">
                  <div
                    className="h-full bg-[#15803D]"
                    style={{
                      width: `${Math.min(
                        100,
                        (metrics.totalPaid / metrics.totalContractValue) * 100
                      )}%`,
                    }}
                    title="Paid Net"
                  />
                  <div
                    className="h-full bg-[#0037B0]"
                    style={{
                      width: `${Math.min(
                        100,
                        (Math.max(0, metrics.totalBilled - metrics.totalPaid) /
                          metrics.totalContractValue) *
                          100
                      )}%`,
                    }}
                    title="Billed Pending Payment"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Project-Type-Specific KPI Strip */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                {PROJECT_TYPE_LABELS[pt]} — Sector Executive KPIs
              </h2>
              <p className="text-xs text-[#434655]">
                Auto-configured from the Module 14 Key Points schema for {PROJECT_TYPE_LABELS[pt]}
              </p>
            </div>
            <span className="text-[11px] font-semibold text-[#006A63] bg-[#99EFE5]/40 px-2.5 py-0.5 rounded-[4px]">
              {typeSpecificKpiDefs.length} Sector KPIs Active
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {typeSpecificKpiDefs.map((kpi) => (
              <div
                key={kpi.id}
                className="p-3.5 rounded-[6px] bg-[#F7F9FB] border border-[#ECEEF0] space-y-1"
              >
                <div className="text-[11px] font-bold text-[#434655] leading-snug">
                  {kpi.label}
                </div>
                <div className="font-headline font-bold text-base text-[#0037B0]">
                  {getTypeSpecificMetricSummary(kpi.label, kpi.exampleValue)}
                </div>
                <div className="text-[10px] text-[#747686]">
                  Benchmark target: {kpi.exampleValue}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quality RFI Analytics Header */}
        <div className="pt-2 border-t border-[#C4C5D7]">
          <h2 className="font-headline font-bold text-lg text-[#191C1E]">
            Module 1 Quality RFI Analytics &amp; WBS Roll-up
          </h2>
          <p className="text-xs text-[#434655]">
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

        {/* Hindrance Days Lost, Manpower Trend & 3-Week Look-Ahead */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div>
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                Hindrance Days Lost by Cause
              </h2>
              <p className="text-xs text-[#434655]">
                Total {totalHindranceDays} days across {projectHindrances.length} records
              </p>
            </div>
            {metrics.hindranceByCause.length === 0 ? (
              <div className="text-xs text-[#747686]">No hindrances recorded.</div>
            ) : (
              <div className="space-y-3">
                {metrics.hindranceByCause.map(([cause, days]) => (
                  <div key={cause} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-[#191C1E]">
                      <span>{cause}</span>
                      <span className="font-mono-tabular text-[#BA1A1A]">{days} days</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#ECEEF0] overflow-hidden">
                      <div
                        className="h-full bg-[#BA1A1A] rounded-full"
                        style={{
                          width: `${Math.max(8, (days / maxHindranceCauseDays) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div>
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                Daily Manpower Deployment
              </h2>
              <p className="text-xs text-[#434655]">
                Planned vs actual headcount &amp; safety TBTs ({metrics.tbtCount})
              </p>
            </div>
            {recentManpowerByDate.length === 0 ? (
              <div className="text-xs text-[#747686]">No manpower logs yet.</div>
            ) : (
              <div className="space-y-2.5">
                {recentManpowerByDate.slice(-5).map(([dateKey, counts]) => {
                  const pct =
                    counts.planned > 0
                      ? Math.min(100, Math.round((counts.actual / counts.planned) * 100))
                      : 100;
                  return (
                    <div key={dateKey} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-mono-tabular text-[#434655]">{dateKey}</span>
                        <span className="font-mono-tabular font-bold text-[#191C1E]">
                          {counts.actual} / {counts.planned} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#ECEEF0] overflow-hidden">
                        <div
                          className="h-full bg-[#006A63] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
            <div>
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                Milestones &amp; 3-Week Look-Ahead
              </h2>
              <p className="text-xs text-[#434655]">
                {milestoneRows.length} milestones · {metrics.sched.lookAhead3Weeks.length} look-ahead tasks
              </p>
            </div>
            {metrics.sched.lookAhead3Weeks.length === 0 && milestoneRows.length === 0 ? (
              <div className="text-xs text-[#747686]">No active schedule activities.</div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {(metrics.sched.lookAhead3Weeks.length > 0
                  ? metrics.sched.lookAhead3Weeks
                  : milestoneRows
                )
                  .slice(0, 8)
                  .map((act) => (
                    <div
                      key={act.id}
                      className="p-2.5 rounded-[6px] bg-[#F7F9FB] border border-[#ECEEF0] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#191C1E] truncate">
                          {act.activityId} · {act.activityName}
                        </span>
                        {act.isCriticalPath && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#FFDAD6] text-[#BA1A1A] text-[10px] font-bold">
                            Critical
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#434655]">
                        <span>Finish: {act.plannedFinish}</span>
                        <span className="font-mono-tabular font-bold">
                          {act.actualPct}% / {act.plannedPct}% plan
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Consolidated PRD + V3.1 Cross-Module WBS Health Matrix */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
          <div>
            <h2 className="font-headline font-bold text-base text-[#191C1E]">
              Cross-Module WBS Health Matrix
            </h2>
            <p className="text-xs text-[#434655]">
              Unified suite roll-up across WBS branches: Inspections, First-Time Pass %, Open NCRs, DPR Verified, Hindrance Days, MAR Blockers &amp; Critical Permits.
            </p>
          </div>
          {wbsHealthMatrix.length === 0 ? (
            <div className="text-xs text-[#747686]">No WBS nodes mapped yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                    <th className="py-2 px-3">WBS Branch</th>
                    <th className="py-2 px-3">RFIs / IRs</th>
                    <th className="py-2 px-3">Approved</th>
                    <th className="py-2 px-3">R1 Pass %</th>
                    <th className="py-2 px-3">SLA Breach</th>
                    <th className="py-2 px-3">Open NCRs</th>
                    <th className="py-2 px-3">Hindrance Days</th>
                    <th className="py-2 px-3">Pending MARs</th>
                    <th className="py-2 px-3">Critical Permits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF0] font-mono-tabular">
                  {wbsHealthMatrix.map((row) => (
                    <tr key={row.wbsNodeId} className="hover:bg-[#F7F9FB]">
                      <td className="py-2.5 px-3 font-sans font-bold text-[#191C1E]">
                        {row.wbsLabel}
                      </td>
                      <td className="py-2.5 px-3">{row.rfiCount}</td>
                      <td className="py-2.5 px-3 text-[#15803D] font-bold">{row.approvedCount}</td>
                      <td className="py-2.5 px-3">{row.firstTimePassPct}%</td>
                      <td className="py-2.5 px-3 text-[#BA1A1A] font-bold">{row.slaBreaches}</td>
                      <td className="py-2.5 px-3 text-[#BA1A1A] font-bold">{row.openNcrCount}</td>
                      <td className="py-2.5 px-3 text-[#B45309]">{row.hindranceDaysLost}d</td>
                      <td className="py-2.5 px-3">{row.pendingMarCount}</td>
                      <td className="py-2.5 px-3 text-[#93000A] font-bold">
                        {row.openCriticalPermits}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </WebShell>
  );
}
