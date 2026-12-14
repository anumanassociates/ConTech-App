import {
  CompanyPerson,
  DecisionOutcome,
  Delegation,
  RfiAuditEvent,
  RfiRecord,
  RfiRevision,
  SlaConfig,
  UserRole,
  WbsNode,
} from "./types";
import {
  getWbsNodeById,
  isWbsNodeRfiEligible,
  resolveWbsNodeFromLegacy,
} from "./wbs";

export function validateRevisionForSubmit(
  rev: RfiRevision,
  slaConfig: SlaConfig,
  nowMs: number = Date.now(),
  projectWbsNodes?: WbsNode[]
): string[] {
  const errors: string[] = [];
  if (projectWbsNodes && projectWbsNodes.length > 0) {
    const projectId = projectWbsNodes[0].projectId;
    const selectedNode = rev.wbsNodeId
      ? getWbsNodeById(projectWbsNodes, rev.wbsNodeId)
      : resolveWbsNodeFromLegacy(projectWbsNodes, projectId, rev.tower, rev.floor);

    if (!selectedNode && !rev.tower.trim()) {
      errors.push("WBS Location is required.");
    } else if (selectedNode && !isWbsNodeRfiEligible(projectWbsNodes, selectedNode)) {
      errors.push(
        `Please select down to a leaf level under "${selectedNode.name}" (or enable Allow RFI on that node).`
      );
    }
  } else if (!rev.tower.trim()) {
    errors.push("WBS Location is required.");
  }
  if (!rev.subLocation.trim()) errors.push("Sub Location / Grid is required.");
  if (!rev.discipline) errors.push("Activity / Discipline is required.");
  if (!rev.workDescription.trim()) errors.push("Activity details are required.");
  if (!rev.drawingNumber.trim()) errors.push("Drawing number & revision are required.");
  if (!rev.requestedInspectionAt) {
    errors.push("Requested inspection date & time is required.");
  } else {
    const reqMs = new Date(rev.requestedInspectionAt).getTime();
    const minMs = nowMs + slaConfig.noticePeriodHours * 3600 * 1000;
    if (reqMs < minMs) {
      errors.push(
        `Requested inspection time must meet the ${slaConfig.noticePeriodHours}h project notice period.`
      );
    }
  }
  if (!rev.declarationAccepted) {
    errors.push("Self-inspection declaration must be checked.");
  }

  const hasImage = rev.attachments.some(
    (a) => a.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(a.name)
  );
  if (!hasImage) {
    errors.push("At least one inspection photo/image is mandatory to verify the work.");
  }

  if (rev.revisionNo > 1 && !rev.resubmissionResponse?.trim()) {
    errors.push("Resubmission response to previous comments is required for R2+.");
  }

  return errors;
}

export function canUserSeeRfi(
  rfi: RfiRecord,
  user: CompanyPerson,
  userRole: UserRole,
  isContractorScoped?: boolean
): boolean {
  if (
    userRole === "contractor_engineer" ||
    userRole === "pm_contractor" ||
    isContractorScoped
  ) {
    return rfi.contractorOrgId === user.orgId;
  }
  return true;
}

export function getActiveDelegator(
  projectId: string,
  personId: string,
  delegations: Delegation[],
  people: CompanyPerson[],
  todayStr: string = new Date().toISOString().slice(0, 10)
): CompanyPerson | null {
  const activeDel = delegations.find(
    (d) =>
      d.projectId === projectId &&
      d.toPersonId === personId &&
      d.startDate <= todayStr &&
      d.endDate >= todayStr
  );
  if (!activeDel) return null;
  return people.find((p) => p.id === activeDel.fromPersonId && p.status === "Active") ?? null;
}

export function canUserWithdraw(rfi: RfiRecord, user: CompanyPerson): boolean {
  return (
    (rfi.status === "Submitted" || rfi.status === "Assigned") &&
    rfi.contractorOrgId === user.orgId
  );
}

export function canUserRevoke(
  rfi: RfiRecord,
  userRole: UserRole,
  hasAdminPermission: boolean = false
): boolean {
  return (
    (userRole === "pm_qc" || userRole === "admin" || hasAdminPermission) &&
    (rfi.status === "Approved" || rfi.status === "Approved with comments")
  );
}

export function createAuditEvent(params: {
  rfiId: string;
  revisionNo: number;
  eventType: RfiAuditEvent["eventType"];
  actor: CompanyPerson;
  actorRole: UserRole;
  actorCompany: string;
  reason?: string;
  details?: string;
  onBehalfOfName?: string;
}): RfiAuditEvent {
  const now = new Date().toISOString();
  const id =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `00000000-0000-4000-8000-${String(Date.now()).padStart(12, "0").slice(-12)}`;
  return {
    id,
    rfiId: params.rfiId,
    revisionNo: params.revisionNo,
    eventType: params.eventType,
    actorId: params.actor.id,
    actorName: `${params.actor.firstName} ${params.actor.lastName}`,
    actorRole: params.actorRole,
    actorCompany: params.actorCompany,
    onBehalfOfName: params.onBehalfOfName,
    serverTime: now,
    deviceTime: now,
    reason: params.reason,
    details: params.details,
  };
}

export function decisionRequiresComment(decision: DecisionOutcome): boolean {
  return decision !== "Approved";
}
