import { RfiRecord, WbsNode } from "../types";
import {
  DprEntryRecord,
  HindranceRecord,
  PermitNocRecord,
  QualityCheckRecord,
  RfiModuleLink,
  SubmittalMarRecord,
} from "./types";
import { computeRfiSla } from "../sla";

export interface ApprovedWbsRfiSummary {
  approvedRfis: Array<{
    rfiId: string;
    rfiNumber: string;
    revisionNo: number;
    status: string;
    discipline: string;
    activityName: string;
    decidedAt?: string;
    pointType: string;
  }>;
  revokedRfis: Array<{
    rfiId: string;
    rfiNumber: string;
    revokeReason?: string;
    discipline: string;
    wbsNodeId?: string;
  }>;
  uninspectedHoldNodes: string[];
}

export function listApprovedRfisByWbs(params: {
  rfis: RfiRecord[];
  projectId: string;
  wbsNodeId?: string;
  discipline?: string;
  dateUpTo?: string;
}): ApprovedWbsRfiSummary {
  const { rfis, projectId, wbsNodeId, discipline, dateUpTo } = params;
  const approvedRfis: ApprovedWbsRfiSummary["approvedRfis"] = [];
  const revokedRfis: ApprovedWbsRfiSummary["revokedRfis"] = [];

  for (const rfi of rfis) {
    if (rfi.projectId !== projectId) continue;
    const curRev =
      rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision) ??
      rfi.revisions[rfi.revisions.length - 1];
    if (!curRev) continue;

    if (wbsNodeId && curRev.wbsNodeId && curRev.wbsNodeId !== wbsNodeId) {
      // Allow match if no explicit wbs filter or exact WBS match
      continue;
    }
    if (discipline && discipline !== "All" && curRev.discipline !== discipline) {
      continue;
    }

    const revokedRev = rfi.revisions.find((rev) => rev.status === "Revoked");
    if (revokedRev && rfi.status !== "Approved" && rfi.status !== "Approved with comments") {
      revokedRfis.push({
        rfiId: rfi.id,
        rfiNumber: rfi.rfiNumber,
        revokeReason: revokedRev.revokeReason,
        discipline: curRev.discipline,
        wbsNodeId: curRev.wbsNodeId,
      });
    }

    if (
      rfi.status === "Approved" ||
      rfi.status === "Approved with comments"
    ) {
      if (dateUpTo && curRev.decidedAt && curRev.decidedAt.slice(0, 10) > dateUpTo) {
        continue;
      }
      approvedRfis.push({
        rfiId: rfi.id,
        rfiNumber: rfi.rfiNumber,
        revisionNo: curRev.revisionNo,
        status: rfi.status,
        discipline: curRev.discipline,
        activityName: curRev.activityName,
        decidedAt: curRev.decidedAt,
        pointType: curRev.pointType,
      });
    }
  }

  const uninspectedHoldNodes = Array.from(
    new Set(
      rfis
        .filter((r) => {
          if (r.projectId !== projectId) return false;
          const rev = r.revisions.find((x) => x.revisionNo === r.currentRevision);
          return (
            rev &&
            rev.pointType === "Hold" &&
            (!wbsNodeId || rev.wbsNodeId === wbsNodeId) &&
            !["Approved", "Approved with comments", "Withdrawn"].includes(r.status)
          );
        })
        .map((r) => r.rfiNumber)
    )
  );

  return { approvedRfis, revokedRfis, uninspectedHoldNodes };
}

export function getRfiHookContext(params: {
  rfi: RfiRecord;
  rfiModuleLinks: RfiModuleLink[];
  qualityChecks: QualityCheckRecord[];
  hindrances: HindranceRecord[];
  submittals: SubmittalMarRecord[];
}) {
  const { rfi, rfiModuleLinks, qualityChecks, hindrances, submittals } = params;
  const curRev =
    rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision) ??
    rfi.revisions[0];
  const links = rfiModuleLinks.filter((l) => l.rfiId === rfi.id);

  const linkedNcrs = qualityChecks.filter(
    (q) =>
      links.some((l) => l.targetModule === "quality_check" && l.targetRecordId === q.id) ||
      q.extraData?.linkedRfiNumber === rfi.rfiNumber
  );

  const linkedHindrances = hindrances.filter(
    (h) =>
      h.id === curRev?.linkedHindranceId ||
      h.linkedLetterRef === rfi.rfiNumber ||
      links.some((l) => l.targetModule === "hindrance" && l.targetRecordId === h.id)
  );

  const linkedSubmittal =
    submittals.find(
      (s) =>
        s.id === curRev?.linkedMarId ||
        links.some((l) => l.targetModule === "submittals" && l.targetRecordId === s.id)
    ) ??
    (curRev?.wbsNodeId
      ? submittals.find(
          (s) =>
            s.projectId === rfi.projectId &&
            s.wbsNodeId === curRev.wbsNodeId &&
            (s.status === "Approved (A)" || s.status === "Approved with Comments (B)")
        )
      : undefined);

  return {
    links,
    linkedNcrs,
    linkedHindrances,
    linkedSubmittal,
  };
}

export interface WbsHealthMatrixRow {
  wbsNodeId: string;
  wbsLabel: string;
  rfiCount: number;
  approvedCount: number;
  firstTimePassPct: number;
  openNcrCount: number;
  hindranceDaysLost: number;
  dprVerifiedCount: number;
  pendingMarCount: number;
  openCriticalPermits: number;
  slaBreaches: number;
}

export function buildCrossModuleWbsHealthMatrix(params: {
  projectId: string;
  wbsNodes: WbsNode[];
  rfis: RfiRecord[];
  qualityChecks: QualityCheckRecord[];
  hindrances: HindranceRecord[];
  dprEntries: DprEntryRecord[];
  submittals: SubmittalMarRecord[];
  permitsNoc: PermitNocRecord[];
  slaConfig: { assignmentHours: number; reviewHours: number; nearBreachHours: number; noticePeriodHours: number };
}): WbsHealthMatrixRow[] {
  const {
    projectId,
    wbsNodes,
    rfis,
    qualityChecks,
    hindrances,
    dprEntries,
    submittals,
    permitsNoc,
    slaConfig,
  } = params;

  const projectWbs = wbsNodes.filter((n) => n.projectId === projectId);
  const topNodes = projectWbs.filter((n) => n.parentId === null || n.depth === 1);
  const nodeMap = new Map(projectWbs.map((n) => [n.id, n]));

  const findRootId = (nodeId?: string): string => {
    if (!nodeId) return "unmapped";
    let cur = nodeMap.get(nodeId);
    const seen = new Set<string>();
    while (cur && cur.parentId && !seen.has(cur.id)) {
      seen.add(cur.id);
      const parent = nodeMap.get(cur.parentId);
      if (!parent) break;
      cur = parent;
    }
    return cur?.id ?? nodeId;
  };

  const buckets = new Map<string, WbsHealthMatrixRow>();
  const ensureBucket = (rootId: string, label: string): WbsHealthMatrixRow => {
    const existing = buckets.get(rootId);
    if (existing) return existing;
    const row: WbsHealthMatrixRow = {
      wbsNodeId: rootId,
      wbsLabel: label,
      rfiCount: 0,
      approvedCount: 0,
      firstTimePassPct: 100,
      openNcrCount: 0,
      hindranceDaysLost: 0,
      dprVerifiedCount: 0,
      pendingMarCount: 0,
      openCriticalPermits: 0,
      slaBreaches: 0,
    };
    buckets.set(rootId, row);
    return row;
  };

  topNodes.forEach((n) => ensureBucket(n.id, `${n.code ? `${n.code} · ` : ""}${n.name}`));

  const r1DecidedByBucket = new Map<string, { total: number; passed: number }>();

  for (const rfi of rfis) {
    if (rfi.projectId !== projectId) continue;
    const rev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision) ?? rfi.revisions[0];
    const rootId = findRootId(rev?.wbsNodeId);
    const rootNode = nodeMap.get(rootId);
    const bucket = ensureBucket(
      rootId,
      rootNode ? `${rootNode.code ? `${rootNode.code} · ` : ""}${rootNode.name}` : rev?.tower || "General WBS"
    );
    bucket.rfiCount += 1;
    if (rfi.status === "Approved" || rfi.status === "Approved with comments") {
      bucket.approvedCount += 1;
    }
    const sla = computeRfiSla(rfi, slaConfig);
    if (sla.state === "breached") bucket.slaBreaches += 1;

    const r1 = rfi.revisions.find((r) => r.revisionNo === 1);
    if (r1?.decision) {
      const stat = r1DecidedByBucket.get(rootId) ?? { total: 0, passed: 0 };
      stat.total += 1;
      if (r1.decision === "Approved" || r1.decision === "Approved with comments") {
        stat.passed += 1;
      }
      r1DecidedByBucket.set(rootId, stat);
    }
  }

  for (const [rootId, stat] of r1DecidedByBucket.entries()) {
    const bucket = buckets.get(rootId);
    if (bucket && stat.total > 0) {
      bucket.firstTimePassPct = Math.round((stat.passed / stat.total) * 100);
    }
  }

  for (const qc of qualityChecks) {
    if (qc.projectId !== projectId || !qc.ncrNo || qc.ncrClosureDate) continue;
    const linkedRfi = rfis.find((r) => r.rfiNumber === qc.extraData?.linkedRfiNumber);
    const rev = linkedRfi?.revisions[0];
    const rootId = findRootId(rev?.wbsNodeId);
    const bucket = ensureBucket(rootId, nodeMap.get(rootId)?.name ?? "General / Project-wide");
    bucket.openNcrCount += 1;
  }

  for (const h of hindrances) {
    if (h.projectId !== projectId) continue;
    const matched = topNodes.find(
      (n) => h.wbsPath?.includes(n.name) || h.locationText.includes(n.name)
    );
    const bucket = ensureBucket(matched?.id ?? "unmapped", matched?.name ?? "General / Project-wide");
    bucket.hindranceDaysLost += h.daysLost || 0;
  }

  for (const d of dprEntries) {
    if (d.projectId !== projectId || d.status !== "Verified") continue;
    const matched = topNodes.find((n) => d.wbsPath?.includes(n.name));
    const bucket = ensureBucket(matched?.id ?? "unmapped", matched?.name ?? "General / Project-wide");
    bucket.dprVerifiedCount += 1;
  }

  for (const sub of submittals) {
    if (
      sub.projectId !== projectId ||
      sub.status === "Approved (A)" ||
      sub.status === "Approved with Comments (B)"
    ) {
      continue;
    }
    const rootId = findRootId(sub.wbsNodeId);
    const bucket = ensureBucket(rootId, nodeMap.get(rootId)?.name ?? "General / Project-wide");
    bucket.pendingMarCount += 1;
  }

  for (const perm of permitsNoc) {
    if (perm.projectId !== projectId || perm.status === "Approved" || !perm.isCriticalPath) {
      continue;
    }
    const rootId = findRootId(perm.wbsNodeId);
    const bucket = ensureBucket(rootId, nodeMap.get(rootId)?.name ?? "General / Project-wide");
    bucket.openCriticalPermits += 1;
  }

  return Array.from(buckets.values()).filter(
    (b) =>
      b.rfiCount > 0 ||
      b.openNcrCount > 0 ||
      b.hindranceDaysLost > 0 ||
      b.pendingMarCount > 0 ||
      b.openCriticalPermits > 0 ||
      b.wbsNodeId !== "unmapped"
  );
}
