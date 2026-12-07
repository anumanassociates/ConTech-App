import {
  CompanyPerson,
  DecisionOutcome,
  RfiAuditEvent,
  RfiRecord,
  RfiRevision,
  SlaConfig,
  UserRole,
} from "./types";

export function validateRevisionForSubmit(
  rev: RfiRevision,
  slaConfig: SlaConfig,
  nowMs: number = Date.now()
): string[] {
  const errors: string[] = [];
  if (!rev.tower) errors.push("Tower / Zone is required.");
  if (!rev.floor) errors.push("Floor / Level is required.");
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
  userRole: UserRole
): boolean {
  if (
    userRole === "contractor_engineer" ||
    userRole === "pm_contractor"
  ) {
    return rfi.contractorOrgId === user.orgId;
  }
  return true;
}

export function canUserWithdraw(rfi: RfiRecord, user: CompanyPerson): boolean {
  return (
    (rfi.status === "Submitted" || rfi.status === "Assigned") &&
    rfi.contractorOrgId === user.orgId
  );
}

export function canUserRevoke(rfi: RfiRecord, userRole: UserRole): boolean {
  return (
    userRole === "pm_qc" &&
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
