import { RfiRecord } from "../types";
import {
  ContractBoqItem,
  DprEntryRecord,
  HindranceRecord,
  IpcBillRecord,
  ManpowerLogRecord,
  MomMeetingRecord,
  MprReportRecord,
  ProjectDocumentRecord,
  QualityCheckRecord,
  SafetyRecord,
  ScheduleActivityRecord,
  SitePhotoRecord,
} from "./types";

export function computeManDays(
  actualHeadcount: number,
  workingHours: number,
  overtimeHours = 0
): number {
  const safeHead = Math.max(0, Number(actualHeadcount) || 0);
  const totalHrs = Math.max(0, (Number(workingHours) || 0) + (Number(overtimeHours) || 0));
  if (totalHrs === 0) return safeHead;
  return Math.round((safeHead * (totalHrs / 8)) * 100) / 100;
}

export function computeBoqAmount(qty: number, rate: number): number {
  return Math.round((Number(qty) || 0) * (Number(rate) || 0) * 100) / 100;
}

export function computeIpcMetrics(params: {
  previousQty: number;
  currentQty: number;
  rate: number;
  materialOnSiteAmount: number;
  deductionsAmount: number;
  totalContractValue: number;
  priorBilledAmount?: number;
}) {
  const cumulativeQty = (Number(params.previousQty) || 0) + (Number(params.currentQty) || 0);
  const amount = Math.round((Number(params.currentQty) || 0) * (Number(params.rate) || 0) * 100) / 100;
  const netPayableAmount = Math.max(
    0,
    Math.round(
      (amount + (Number(params.materialOnSiteAmount) || 0) - (Number(params.deductionsAmount) || 0)) *
        100
    ) / 100
  );
  const totalBilled = (Number(params.priorBilledAmount) || 0) + amount;
  const cumulativeBilledPct =
    params.totalContractValue > 0
      ? Math.round((totalBilled / params.totalContractValue) * 1000) / 10
      : 0;

  return {
    cumulativeQty,
    amount,
    netPayableAmount,
    cumulativeBilledPct,
  };
}

export function computeScheduleStats(activities: ScheduleActivityRecord[]) {
  if (activities.length === 0) {
    return {
      plannedPct: 0,
      actualPct: 0,
      spi: 1,
      variancePct: 0,
      criticalCount: 0,
      milestoneCount: 0,
      lookAhead3Weeks: [] as ScheduleActivityRecord[],
    };
  }

  let totalWeight = 0;
  let weightedPlanned = 0;
  let weightedActual = 0;

  activities.forEach((a) => {
    const w = a.weightagePct > 0 ? a.weightagePct : 1;
    totalWeight += w;
    weightedPlanned += a.plannedPct * w;
    weightedActual += a.actualPct * w;
  });

  const plannedPct = Math.round((weightedPlanned / totalWeight) * 10) / 10;
  const actualPct = Math.round((weightedActual / totalWeight) * 10) / 10;
  const spi = plannedPct > 0 ? Math.round((actualPct / plannedPct) * 100) / 100 : 1;
  const variancePct = Math.round((actualPct - plannedPct) * 10) / 10;

  const now = Date.now();
  const in21Days = now + 21 * 24 * 3600 * 1000;
  const lookAhead3Weeks = activities.filter((a) => {
    const startMs = new Date(a.plannedStart).getTime();
    return a.actualPct < 100 && startMs <= in21Days;
  });

  return {
    plannedPct,
    actualPct,
    spi,
    variancePct,
    criticalCount: activities.filter((a) => a.isCriticalPath).length,
    milestoneCount: activities.filter((a) => a.isMilestone).length,
    lookAhead3Weeks,
  };
}

export function compileMonthlyMprFromProjectData(params: {
  projectId: string;
  reportingMonth: string;
  contractorOrgId?: string;
  schedule: ScheduleActivityRecord[];
  boqItems: ContractBoqItem[];
  ipcs: IpcBillRecord[];
  qualityChecks: QualityCheckRecord[];
  safetyRecords: SafetyRecord[];
  manpowerLogs: ManpowerLogRecord[];
  rfis: RfiRecord[];
  hindrances: HindranceRecord[];
  dprs: DprEntryRecord[];
  photos: SitePhotoRecord[];
}): Omit<MprReportRecord, "id"> {
  const sched = computeScheduleStats(params.schedule);
  const totalContractValue = params.boqItems.reduce(
    (s, b) => s + (b.contractValue > 0 ? 0 : b.amount),
    0
  );
  const explicitContractVal =
    params.boqItems.find((b) => b.contractValue > 0)?.contractValue ?? totalContractValue;

  const billedAmount = params.ipcs.reduce((s, b) => s + b.amount, 0);
  const certifiedAmount = params.ipcs
    .filter((b) => b.status === "Certified" || b.status === "Client Approved" || b.status === "Paid")
    .reduce((s, b) => s + b.netPayableAmount, 0);
  const paidAmount = params.ipcs
    .filter((b) => b.status === "Paid")
    .reduce((s, b) => s + b.netPayableAmount, 0);

  const totalTests = params.qualityChecks.length;
  const failedTests = params.qualityChecks.filter((q) => q.resultStatus === "Fail").length;
  const openNcrs = params.qualityChecks.filter((q) => q.ncrNo && !q.ncrClosureDate).length;

  const totalManHours = params.safetyRecords.reduce((s, r) => s + (r.manHours || 0), 0);
  const totalLti = params.safetyRecords.reduce((s, r) => s + (r.ltiCount || 0), 0);

  const totalHeadcount = params.manpowerLogs.reduce((s, m) => s + m.actualHeadcount, 0);
  const totalManDays = params.manpowerLogs.reduce((s, m) => s + m.manDays, 0);

  const closedRfis = params.rfis.filter(
    (r) => r.status === "Approved" || r.status === "Approved with comments"
  ).length;
  const openRfis = params.rfis.filter(
    (r) => r.status === "Submitted" || r.status === "Assigned" || r.status === "In Review"
  ).length;

  const activeHindrances = params.hindrances.filter((h) => h.status !== "Resolved").length;
  const totalDaysLost = params.hindrances.reduce((s, h) => s + (h.daysLost || 0), 0);

  const costToComplete = Math.max(0, Math.round((explicitContractVal - billedAmount) * 100) / 100);
  const lookAheadLines = sched.lookAhead3Weeks
    .slice(0, 5)
    .map((a) => `${a.wbsCode} ${a.activityName} (${a.plannedStart} → ${a.plannedFinish})`)
    .join("; ");

  return {
    projectId: params.projectId,
    contractorOrgId: params.contractorOrgId,
    reportingMonth: params.reportingMonth,
    executiveSummary: `Physical ${sched.actualPct}% vs Planned ${sched.plannedPct}% (SPI ${sched.spi}). ${params.dprs.length} DPR logs recorded.`,
    plannedPhysicalPct: sched.plannedPct,
    actualPhysicalPct: sched.actualPct,
    cumulativePhysicalPct: sched.actualPct,
    billedAmount,
    certifiedAmount,
    paidAmount,
    milestonesSummary: `${sched.milestoneCount} milestones tracked · ${sched.criticalCount} critical path activities`,
    scheduleVariancePct: sched.variancePct,
    delayReasons:
      params.hindrances
        .filter((h) => h.status !== "Resolved")
        .map((h) => h.description)
        .slice(0, 3)
        .join("; ") || "No active delays reported",
    qualitySummary: `${totalTests} tests, ${failedTests} failed, ${openNcrs} open NCRs`,
    safetySummary: `${totalLti} LTI, ${totalManHours.toLocaleString()} safe man-hours`,
    manpowerEquipmentSummary: `${totalHeadcount} logged workers (${totalManDays} man-days)`,
    rfiSummary: `Raised ${params.rfis.length} / Approved ${closedRfis} / Open ${openRfis}`,
    hindranceSummary: `${activeHindrances} active hindrances, ${totalDaysLost} days lost`,
    materialReconciliation: `${params.dprs.length} daily material consumption entries compiled`,
    costToComplete,
    threeMonthLookahead: lookAheadLines || "Schedule activities pending baseline upload",
    riskHighlights:
      params.hindrances
        .filter((h) => h.criticalPathImpact)
        .map((h) => h.category)
        .join(", ") || "None on critical path",
    issuesNeedingClient:
      params.hindrances
        .filter((h) => h.responsibleParty === "Client" && h.status !== "Resolved")
        .map((h) => h.description)
        .join("; ") || "No pending client decisions",
    photosCount: params.photos.length,
    status: "Draft",
    extraData: {},
  };
}

export function computeExecutiveDashboardMetrics(params: {
  boqItems: ContractBoqItem[];
  ipcs: IpcBillRecord[];
  qualityChecks: QualityCheckRecord[];
  safetyRecords: SafetyRecord[];
  manpowerLogs: ManpowerLogRecord[];
  hindrances: HindranceRecord[];
  documents: ProjectDocumentRecord[];
  schedule: ScheduleActivityRecord[];
  moms: MomMeetingRecord[];
}) {
  const sched = computeScheduleStats(params.schedule);
  const totalContractValue =
    params.boqItems.find((b) => b.contractValue > 0)?.contractValue ||
    params.boqItems.reduce((s, b) => s + b.amount, 0);
  const totalBilled = params.ipcs.reduce((s, b) => s + b.amount, 0);
  const totalPaid = params.ipcs
    .filter((b) => b.status === "Paid")
    .reduce((s, b) => s + b.netPayableAmount, 0);

  const earnedValue = (sched.actualPct / 100) * totalContractValue;
  const cpi =
    totalBilled > 0
      ? Math.round((earnedValue / totalBilled) * 100) / 100
      : 1;

  const passedTests = params.qualityChecks.filter((q) => q.resultStatus === "Pass").length;
  const testPassRate =
    params.qualityChecks.length > 0
      ? Math.round((passedTests / params.qualityChecks.length) * 1000) / 10
      : 100;
  const openNcrs = params.qualityChecks.filter((q) => q.ncrNo && !q.ncrClosureDate).length;

  const totalManHours = params.safetyRecords.reduce((s, r) => s + (r.manHours || 0), 0);
  const totalLti = params.safetyRecords.reduce((s, r) => s + (r.ltiCount || 0), 0);
  const tbtCount = params.safetyRecords.filter((r) => Boolean(r.tbtTopic)).length;

  const hindranceByCause = new Map<string, number>();
  params.hindrances.forEach((h) => {
    hindranceByCause.set(
      h.category,
      (hindranceByCause.get(h.category) ?? 0) + (h.daysLost || 0)
    );
  });

  const pendingDocs = params.documents.filter((d) => d.status === "For approval").length;
  const openMomActions = params.moms.reduce(
    (s, m) => s + m.actionItems.filter((a) => a.status === "Open").length,
    0
  );

  return {
    sched,
    totalContractValue,
    totalBilled,
    totalPaid,
    cpi,
    testPassRate,
    openNcrs,
    totalManHours,
    totalLti,
    tbtCount,
    hindranceByCause: Array.from(hindranceByCause.entries()),
    pendingDocs,
    openMomActions,
    totalManDays: params.manpowerLogs.reduce((s, m) => s + m.manDays, 0),
  };
}
