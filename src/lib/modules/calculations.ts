import { RfiRecord } from "../types";
import {
  ChangeEventRecord,
  ContractBoqItem,
  DprEntryRecord,
  GatePassRecord,
  HindranceRecord,
  IpcBillRecord,
  ManpowerLogRecord,
  MomMeetingRecord,
  MprReportRecord,
  PermitNocRecord,
  ProjectAssetRecord,
  ProjectDocumentRecord,
  ProjectHandoverRecord,
  PunchListItemRecord,
  QualityCheckRecord,
  SafetyRecord,
  ScheduleActivityRecord,
  SiteInventoryRecord,
  SitePhotoRecord,
  SubmittalMarRecord,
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

export interface FidicTimeBarStatus {
  daysElapsed: number;
  daysRemaining: number;
  dueDateIso: string;
  breached: boolean;
  submitted: boolean;
  urgency: "ok" | "warning" | "critical" | "breached" | "submitted";
}

export function computeFidicTimeBarStatus(
  hindrance: Pick<
    HindranceRecord,
    "startDate" | "raisedDate" | "fidicNoticeDueAt" | "fidicNoticeSubmitted" | "status"
  >,
  nowMs: number = Date.now()
): FidicTimeBarStatus {
  const baseDateStr = hindrance.startDate || hindrance.raisedDate;
  const baseMs = Date.parse(baseDateStr);
  const dueMs = hindrance.fidicNoticeDueAt
    ? Date.parse(hindrance.fidicNoticeDueAt)
    : Number.isFinite(baseMs)
      ? baseMs + 28 * 86400000
      : nowMs + 28 * 86400000;
  const dueDateIso = new Date(dueMs).toISOString().slice(0, 10);
  const daysRemaining = Math.ceil((dueMs - nowMs) / 86400000);
  const daysElapsed = Math.max(0, 28 - daysRemaining);
  const submitted = Boolean(hindrance.fidicNoticeSubmitted);
  const breached = !submitted && hindrance.status !== "Resolved" && daysRemaining < 0;

  let urgency: FidicTimeBarStatus["urgency"] = "ok";
  if (submitted) urgency = "submitted";
  else if (hindrance.status !== "Resolved") {
    if (daysRemaining < 0) urgency = "breached";
    else if (daysRemaining <= 3) urgency = "critical";
    else if (daysRemaining <= 7) urgency = "warning";
  }

  return { daysElapsed, daysRemaining, dueDateIso, breached, submitted, urgency };
}

export interface LpsActivityConstraint {
  activityId: string;
  activityCode: string;
  activityName: string;
  wbsCode: string;
  plannedStart: string;
  plannedFinish: string;
  openRfis: number;
  pendingMars: number;
  pendingPermits: number;
  totalBlockers: number;
  blockerDetails: string[];
  makeReady: boolean;
}

export function computeLpsConstraints(params: {
  activities: ScheduleActivityRecord[];
  rfis: RfiRecord[];
  submittals: SubmittalMarRecord[];
  permitsNoc: PermitNocRecord[];
}): {
  items: LpsActivityConstraint[];
  blockedCount: number;
  makeReadyCount: number;
  committedCount: number;
  completedCommittedCount: number;
  ppcPct: number;
} {
  const openRfiList = params.rfis.filter(
    (r) =>
      r.status !== "Approved" &&
      r.status !== "Approved with comments" &&
      r.status !== "Withdrawn" &&
      r.status !== "Revoked"
  );
  const pendingMarList = params.submittals.filter(
    (s) => s.status !== "Approved (A)" && s.status !== "Approved with Comments (B)"
  );
  const pendingPermitList = params.permitsNoc.filter((p) => p.status !== "Approved");

  const norm = (v?: string) => (v ?? "").trim().toLowerCase();
  const matchesWbs = (wbsCode: string, activityName: string, wbsPath?: string, fallbackText?: string) => {
    const code = norm(wbsCode);
    const path = norm(wbsPath);
    const act = norm(activityName);
    const fb = norm(fallbackText);
    if (code && path && (path.includes(code) || code.includes(path))) return true;
    if (act && path && path.includes(act.split(" ")[0])) return true;
    if (code && fb && fb.includes(code)) return true;
    return false;
  };

  const items: LpsActivityConstraint[] = params.activities.map((a) => {
    const matchingRfis = openRfiList.filter((r) => {
      const rev = r.revisions.find((x) => x.revisionNo === r.currentRevision);
      return matchesWbs(a.wbsCode, a.activityName, rev?.wbsPath, rev?.activityName);
    });
    const matchingMars = pendingMarList.filter((m) =>
      matchesWbs(a.wbsCode, a.activityName, m.wbsPath, m.title)
    );
    const matchingPermits = pendingPermitList.filter((p) =>
      matchesWbs(a.wbsCode, a.activityName, p.wbsPath, p.permitTitle)
    );
    const blockerDetails: string[] = [
      ...matchingRfis.slice(0, 2).map((r) => `RFI ${r.rfiNumber} (${r.status})`),
      ...matchingMars.slice(0, 2).map((m) => `MAR ${m.submittalNumber} (${m.status})`),
      ...matchingPermits.slice(0, 2).map((p) => `Permit ${p.permitCode} (${p.status})`),
    ];
    const totalBlockers = matchingRfis.length + matchingMars.length + matchingPermits.length;
    return {
      activityId: a.id,
      activityCode: a.activityId,
      activityName: a.activityName,
      wbsCode: a.wbsCode,
      plannedStart: a.plannedStart,
      plannedFinish: a.plannedFinish,
      openRfis: matchingRfis.length,
      pendingMars: matchingMars.length,
      pendingPermits: matchingPermits.length,
      totalBlockers,
      blockerDetails,
      makeReady: totalBlockers === 0,
    };
  });

  const committed = params.activities.filter(
    (a) => a.lpsStatus === "Committed" || a.lpsStatus === "Completed" || a.ppcCompleted != null
  );
  const completedCommitted = committed.filter(
    (a) => a.lpsStatus === "Completed" || a.ppcCompleted === true || a.actualPct >= 100
  );
  const ppcPct =
    committed.length > 0
      ? Math.round((completedCommitted.length / committed.length) * 1000) / 10
      : 0;

  return {
    items,
    blockedCount: items.filter((i) => !i.makeReady).length,
    makeReadyCount: items.filter((i) => i.makeReady).length,
    committedCount: committed.length,
    completedCommittedCount: completedCommitted.length,
    ppcPct,
  };
}

export interface InventoryStockItem {
  itemCode: string;
  itemName: string;
  unit: string;
  openingQty: number;
  grnQty: number;
  returnedQty: number;
  issuedQty: number;
  currentBalance: number;
}

export function computeInventoryStock(ledger: SiteInventoryRecord[]): InventoryStockItem[] {
  const byCode = new Map<string, InventoryStockItem>();
  ledger.forEach((row) => {
    const key = row.itemCode.trim().toUpperCase();
    const cur = byCode.get(key) ?? {
      itemCode: row.itemCode,
      itemName: row.itemName,
      unit: row.unit,
      openingQty: 0,
      grnQty: 0,
      returnedQty: 0,
      issuedQty: 0,
      currentBalance: 0,
    };
    const qty = Number(row.quantity) || 0;
    if (row.txnType === "Opening") cur.openingQty += qty;
    else if (row.txnType === "GRN") cur.grnQty += qty;
    else if (row.txnType === "Return") cur.returnedQty += qty;
    else if (row.txnType === "Store Issue") cur.issuedQty += qty;
    cur.currentBalance = Math.round((cur.openingQty + cur.grnQty + cur.returnedQty - cur.issuedQty) * 100) / 100;
    byCode.set(key, cur);
  });
  return Array.from(byCode.values()).sort((a, b) => a.itemCode.localeCompare(b.itemCode));
}

export function computeCloseoutReadiness(params: {
  assets: ProjectAssetRecord[];
  punchItems: PunchListItemRecord[];
  handoverRecords: ProjectHandoverRecord[];
  changeEvents?: ChangeEventRecord[];
  gatePasses?: GatePassRecord[];
  nowMs?: number;
}) {
  const nowMs = params.nowMs ?? Date.now();
  const totalAssets = params.assets.length;
  const commissionedAssets = params.assets.filter((a) => a.cxStage === "Commissioned").length;
  const cxCompletionPct =
    totalAssets > 0 ? Math.round((commissionedAssets / totalAssets) * 1000) / 10 : 0;

  const totalSnags = params.punchItems.length;
  const openSnags = params.punchItems.filter(
    (p) => p.status === "Open" || p.status === "Rectified"
  ).length;
  const criticalOpenSnags = params.punchItems.filter(
    (p) => p.severity === "Critical" && p.status !== "QC Verified" && p.status !== "Closed"
  ).length;
  const closedSnags = totalSnags - openSnags;
  const snagClosurePct =
    totalSnags > 0 ? Math.round((closedSnags / totalSnags) * 1000) / 10 : 100;

  const activeDnp = params.handoverRecords.find(
    (h) => h.dnpEndDate && (h.status === "Issued" || h.status === "In DNP")
  );
  const dnpDaysRemaining = activeDnp?.dnpEndDate
    ? Math.ceil((Date.parse(activeDnp.dnpEndDate) - nowMs) / 86400000)
    : null;

  const pendingChangeExposure = (params.changeEvents ?? [])
    .filter((c) => c.status !== "Executed" && c.status !== "Rejected")
    .reduce((s, c) => s + (Number(c.costDelta) || 0), 0);

  const pendingGatePasses = (params.gatePasses ?? []).filter(
    (g) => g.status !== "Security Cleared" && g.status !== "Rejected"
  ).length;

  return {
    totalAssets,
    commissionedAssets,
    cxCompletionPct,
    totalSnags,
    openSnags,
    criticalOpenSnags,
    snagClosurePct,
    dnpDaysRemaining,
    pendingChangeExposure,
    pendingGatePasses,
  };
}
