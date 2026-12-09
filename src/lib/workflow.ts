import {
  ChecklistTemplate,
  CompanyPerson,
  DecisionOutcome,
  Delegation,
  Project,
  RfiAuditEvent,
  RfiRecord,
  RfiRevision,
  SlaConfig,
  UserRole,
  WbsNode,
} from "./types";
import {
  ClassificationCrosswalkRule,
  SubmittalMarRecord,
  WbsClassificationMap,
} from "./modules/types";
import {
  getWbsNodeById,
  isWbsNodeRfiEligible,
  resolveWbsNodeFromLegacy,
} from "./wbs";

export function validateRevisionForSubmit(
  rev: RfiRevision,
  slaConfig: SlaConfig,
  nowMs: number = Date.now(),
  projectWbsNodes?: WbsNode[],
  template?: ChecklistTemplate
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
  if (!rev.discipline) errors.push("Activity / Discipline is required.");
  if (!rev.workDescription.trim()) errors.push("Details / Description is required.");

  const isInfoRequest = rev.rfiCategory === "Request for Information";
  if (isInfoRequest) {
    if (rev.affectsQuantity) {
      if (!rev.boqItemId) {
        errors.push("Linked BOQ Item is required when Quantity Impact is enabled.");
      }
      if (rev.qtyDelta === undefined || Number.isNaN(rev.qtyDelta) || rev.qtyDelta === 0) {
        errors.push("Non-zero Quantity Delta (+/-) is required when Quantity Impact is enabled.");
      }
      if (!rev.qtyUnit?.trim()) {
        errors.push("Unit of measurement is required for Quantity Impact.");
      }
    }
  } else {
    // Inspection Requests (IR): quantity-free, require drawing/grid, 24h notice, self-check & evidence photo
    if (!rev.subLocation.trim()) errors.push("Sub Location / Grid is required.");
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
  }

  if (rev.revisionNo > 1 && !rev.resubmissionResponse?.trim()) {
    errors.push("Resubmission response to previous comments is required for R2+.");
  }

  if (template) {
    template.items.forEach((item) => {
      if (!item.required) return;
      const ans = rev.checklistAnswers.find((a) => a.itemId === item.id);
      if (item.dataType && item.dataType !== "check") {
        if (!ans?.measuredValue?.trim()) {
          errors.push(`Measured value required for "${item.text}".`);
        }
      } else if (!ans?.result) {
        errors.push(`Checklist response required for "${item.text}".`);
      }
    });
  }

  return errors;
}

export interface DelegatedAuthorityInfo {
  actingRoles: UserRole[];
  onBehalfOfName?: string;
  delegator?: CompanyPerson;
}

export function resolveDelegatedAuthority(params: {
  delegations: Delegation[];
  people: CompanyPerson[];
  currentUser: CompanyPerson | null;
  projectId: string;
  nowMs?: number;
}): DelegatedAuthorityInfo {
  const { delegations, people, currentUser, projectId, nowMs = Date.now() } = params;
  if (!currentUser) return { actingRoles: [] };
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);
  const activeDelegation = delegations.find(
    (d) =>
      d.projectId === projectId &&
      d.toPersonId === currentUser.id &&
      d.startDate <= todayStr &&
      todayStr <= d.endDate
  );
  if (!activeDelegation) return { actingRoles: [currentUser.role] };
  const delegator = people.find((p) => p.id === activeDelegation.fromPersonId);
  if (!delegator) return { actingRoles: [currentUser.role] };
  const roles = Array.from(new Set<UserRole>([currentUser.role, delegator.role]));
  return {
    actingRoles: roles,
    onBehalfOfName: `${delegator.firstName} ${delegator.lastName}`,
    delegator,
  };
}

export function evaluateMarGateForWbs(params: {
  project?: Project;
  wbsNodeId?: string;
  wbsMaps: WbsClassificationMap[];
  crosswalkRules: ClassificationCrosswalkRule[];
  submittals: SubmittalMarRecord[];
}): {
  required: boolean;
  satisfied: boolean;
  blocking: boolean;
  approvedMar?: SubmittalMarRecord;
  message?: string;
} {
  const { project, wbsNodeId, wbsMaps, crosswalkRules, submittals } = params;
  if (!project || !wbsNodeId) {
    return { required: false, satisfied: true, blocking: false };
  }
  const clsIds = wbsMaps
    .filter((m) => m.wbsNodeId === wbsNodeId)
    .map((m) => m.classificationNodeId);
  const requiresMar = crosswalkRules.some(
    (r) => clsIds.includes(r.classificationNodeId) && r.requiresMarApproval
  );
  if (!requiresMar) {
    return { required: false, satisfied: true, blocking: false };
  }

  const approvedMar = submittals.find(
    (s) =>
      s.projectId === project.id &&
      (s.wbsNodeId === wbsNodeId ||
        (s.classificationNodeId && clsIds.includes(s.classificationNodeId))) &&
      (s.status === "Approved (A)" || s.status === "Approved with Comments (B)")
  );
  if (approvedMar) {
    return { required: true, satisfied: true, blocking: false, approvedMar };
  }

  const blocking = Boolean(project.marStrictGate);
  return {
    required: true,
    satisfied: false,
    blocking,
    message: blocking
      ? "Material Pre-Approval Gate (Strict): An Approved (A/B) MAR / Submittal is required on this WBS classification before requesting site inspection."
      : "Advisory: Crosswalk requires an Approved (A/B) MAR / Submittal for this WBS classification.",
  };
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

export function canUserSeeModuleRecord(
  recordContractorOrgId: string | undefined,
  user: CompanyPerson,
  accessPermission?: "PMC only" | "Contractor" | "Client"
): boolean {
  if (accessPermission === "PMC only") {
    return (
      user.role === "admin" ||
      user.role === "pm_qc" ||
      user.role === "qc_lead" ||
      user.role === "qc_inspector"
    );
  }
  if (user.role === "client") {
    return accessPermission ? accessPermission === "Client" : true;
  }
  if (user.role === "contractor_engineer" || user.role === "pm_contractor") {
    return !recordContractorOrgId || recordContractorOrgId === user.orgId;
  }
  return true;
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
  delegatedRoles: UserRole[] = []
): boolean {
  const effectiveRoles = [userRole, ...delegatedRoles];
  return (
    effectiveRoles.includes("pm_qc") &&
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
