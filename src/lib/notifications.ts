import {
  ChangeEventRecord,
  ContractBoqItem,
  DprEntryRecord,
  GatePassRecord,
  HindranceRecord,
  IpcBillRecord,
  ModuleKey,
  MomMeetingRecord,
  PermitNocRecord,
  ProjectDocumentRecord,
  ProjectHandoverRecord,
  ProjectMailRecord,
  PunchListItemRecord,
  SafetyRecord,
  ScheduleActivityRecord,
  SubmittalMarRecord,
} from "./modules/types";
import { computeFidicTimeBarStatus } from "./modules/calculations";
import { getInspectionTerm } from "./global/regions";
import { computeRfiSla } from "./sla";
import { CompanyPerson, Project, ProjectMember, RfiRecord } from "./types";
import { canUserSeeModuleRecord, canUserSeeRfi } from "./workflow";

export type AlertPriority = "High" | "Medium" | "Low";

export interface CompositeAlert {
  id: string;
  priority: AlertPriority;
  projectId: string;
  projectName: string;
  moduleKey: ModuleKey;
  categoryLabel: string;
  title: string;
  body: string;
  timestamp: string;
  href: string;
  dismissed: boolean;
}

export interface AssignedTaskItem {
  id: string;
  projectId: string;
  projectName: string;
  priority: AlertPriority;
  taskType: string;
  title: string;
  subtitle: string;
  href: string;
}

export function getTimeGreeting(date: Date = new Date()): string {
  const hr = date.getHours();
  if (hr < 12) return "Good Morning";
  if (hr < 17) return "Good Afternoon";
  return "Good Evening";
}

const PRIORITY_RANK: Record<AlertPriority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

export function buildCompositeNotificationsAndTasks(params: {
  currentUser: CompanyPerson | null;
  projects: Project[];
  projectMembers: ProjectMember[];
  rfis: RfiRecord[];
  safetyRecords: SafetyRecord[];
  hindrances: HindranceRecord[];
  projectDocuments: ProjectDocumentRecord[];
  ipcBills: IpcBillRecord[];
  dprEntries: DprEntryRecord[];
  scheduleActivities: ScheduleActivityRecord[];
  momMeetings: MomMeetingRecord[];
  submittals?: SubmittalMarRecord[];
  permitsNoc?: PermitNocRecord[];
  contractsBoq?: ContractBoqItem[];
  projectMail?: ProjectMailRecord[];
  changeEvents?: ChangeEventRecord[];
  gatePasses?: GatePassRecord[];
  punchListItems?: PunchListItemRecord[];
  handoverRecords?: ProjectHandoverRecord[];
  nowMs?: number;
}): {
  alerts: CompositeAlert[];
  tasks: AssignedTaskItem[];
  countsByPriority: Record<AlertPriority, number>;
} {
  const {
    currentUser,
    projects,
    projectMembers,
    rfis,
    safetyRecords,
    hindrances,
    projectDocuments,
    ipcBills,
    dprEntries,
    scheduleActivities,
    momMeetings,
    submittals = [],
    permitsNoc = [],
    contractsBoq = [],
    projectMail = [],
    gatePasses = [],
    punchListItems = [],
    handoverRecords = [],
    nowMs = Date.now(),
  } = params;

  if (!currentUser) {
    return {
      alerts: [],
      tasks: [],
      countsByPriority: { High: 0, Medium: 0, Low: 0 },
    };
  }

  const allowedProjectMap = new Map<string, Project>();
  const memberSet = new Set(
    projectMembers
      .filter((m) => m.personId === currentUser.id && m.active)
      .map((m) => m.projectId)
  );
  projects.forEach((p) => {
    if (currentUser.role === "admin" || memberSet.has(p.id)) {
      allowedProjectMap.set(p.id, p);
    }
  });

  const dismissedSet = new Set(currentUser.dismissedAlertIds ?? []);
  const alerts: CompositeAlert[] = [];
  const tasks: AssignedTaskItem[] = [];
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);

  const isModEnabled = (p: Project, key: ModuleKey) =>
    !p.enabledModules || p.enabledModules.includes(key);

  // 1. IR & RFI Alerts & Assigned Tasks
  rfis.forEach((r) => {
    const project = allowedProjectMap.get(r.projectId);
    if (!project || !isModEnabled(project, "rfi")) return;
    if (!canUserSeeRfi(r, currentUser, currentUser.role)) return;

    const rev = r.revisions.find((x) => x.revisionNo === r.currentRevision);
    const sla = computeRfiSla(r, project.slaConfig, nowMs);
    const isInfo = rev?.rfiCategory === "Request for Information";
    const kindLabel = isInfo ? "Information Request" : "Inspection Request";

    if (sla.state === "breached") {
      alerts.push({
        id: `rfi-breach-${r.id}-R${r.currentRevision}`,
        priority: "High",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "rfi",
        categoryLabel: `${isInfo ? "RFI" : "IR"} SLA Breached`,
        title: `${r.rfiNumber} · ${sla.label}`,
        body: `${rev?.activityName ?? kindLabel} requires urgent ${
          r.status === "Submitted" ? "QC Lead assignment" : "decision"
        }.`,
        timestamp: r.updatedAt,
        href: `/projects/${project.id}/quality/rfi/${r.id}`,
        dismissed: false,
      });
    } else if (r.status === "Rejected" || r.status === "Revoked") {
      alerts.push({
        id: `rfi-rej-${r.id}-R${r.currentRevision}`,
        priority: "High",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "rfi",
        categoryLabel: kindLabel,
        title: `${r.rfiNumber} · ${r.status}`,
        body: rev?.officialRemarks || rev?.revokeReason || "Action required immediately.",
        timestamp: r.updatedAt,
        href: `/projects/${project.id}/quality/rfi/${r.id}`,
        dismissed: false,
      });
    } else if (r.status === "Draft" && r.currentRevision > 1) {
      alerts.push({
        id: `rfi-ret-${r.id}-R${r.currentRevision}`,
        priority: "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "rfi",
        categoryLabel: `${kindLabel} Returned`,
        title: `${r.rfiNumber} · R${r.currentRevision} Resubmission Needed`,
        body: rev?.activityName ?? "Address QC remarks and resubmit.",
        timestamp: r.updatedAt,
        href: `/projects/${project.id}/quality/rfi`,
        dismissed: false,
      });
    } else if (sla.state === "near_breach") {
      alerts.push({
        id: `rfi-warn-${r.id}-R${r.currentRevision}`,
        priority: "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "rfi",
        categoryLabel: `${isInfo ? "RFI" : "IR"} Near SLA`,
        title: `${r.rfiNumber} · ${sla.label}`,
        body: rev?.activityName ?? kindLabel,
        timestamp: r.updatedAt,
        href: `/projects/${project.id}/quality/rfi/${r.id}`,
        dismissed: false,
      });
    } else if (r.status === "Submitted" || r.status === "Assigned") {
      alerts.push({
        id: `rfi-upd-${r.id}-${r.status}`,
        priority: "Low",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "rfi",
        categoryLabel: kindLabel,
        title: `${r.rfiNumber} · ${r.status}`,
        body: `${rev?.activityName ?? ""} ${
          rev?.affectsQuantity ? `· Qty impact (${rev.qtyDelta ?? 0} ${rev.qtyUnit ?? ""})` : ""
        }`,
        timestamp: r.updatedAt,
        href: `/projects/${project.id}/quality/rfi/${r.id}`,
        dismissed: false,
      });
    }

    if (rev?.authorityHoldStatus === "Pending Authority Witness") {
      alerts.push({
        id: `rfi-auth-${r.id}-R${r.currentRevision}`,
        priority: "High",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "rfi",
        categoryLabel: `${getInspectionTerm(project.regionProfile)} Authority Hold`,
        title: `${r.rfiNumber} · Pending Authority Witness`,
        body: `${rev.activityName} requires Authority / Client clearance before closing hold point.`,
        timestamp: r.updatedAt,
        href: `/projects/${project.id}/quality/rfi/${r.id}`,
        dismissed: false,
      });
    }

    // Role-targeted tasks
    if (
      r.assignedToPersonId === currentUser.id &&
      (r.status === "Assigned" || r.status === "In Review")
    ) {
      tasks.push({
        id: `task-rfi-rev-${r.id}`,
        projectId: project.id,
        projectName: project.name,
        priority: sla.state === "breached" ? "High" : sla.state === "near_breach" ? "Medium" : "Low",
        taskType: isInfo ? "Answer RFI" : "Inspect IR",
        title: `${r.rfiNumber} · ${rev?.activityName ?? kindLabel}`,
        subtitle: `${r.status} · ${sla.label}`,
        href: `/projects/${project.id}/quality/rfi/${r.id}`,
      });
    } else if (
      r.status === "Submitted" &&
      (currentUser.role === "qc_lead" ||
        currentUser.role === "admin" ||
        currentUser.role === "pm_qc")
    ) {
      tasks.push({
        id: `task-rfi-assign-${r.id}`,
        projectId: project.id,
        projectName: project.name,
        priority: sla.state === "breached" ? "High" : "Medium",
        taskType: "Triage & Assign",
        title: `${r.rfiNumber} · ${rev?.activityName ?? kindLabel}`,
        subtitle: `Unassigned · Raised by ${r.createdByName}`,
        href: `/projects/${project.id}/quality/queue`,
      });
    } else if (
      r.status === "Draft" &&
      (currentUser.role === "contractor_engineer" || currentUser.role === "pm_contractor")
    ) {
      tasks.push({
        id: `task-rfi-draft-${r.id}`,
        projectId: project.id,
        projectName: project.name,
        priority: r.currentRevision > 1 ? "High" : "Medium",
        taskType: r.currentRevision > 1 ? "Resubmit Returned" : "Submit Draft",
        title: `${r.rfiNumber} · R${r.currentRevision}`,
        subtitle: rev?.activityName ?? "Draft saved",
        href: `/projects/${project.id}/quality/rfi`,
      });
    }
  });

  // 2. Safety Critical/High Hazards
  safetyRecords.forEach((s) => {
    const project = allowedProjectMap.get(s.projectId);
    if (!project || !isModEnabled(project, "safety") || s.status === "Closed") return;
    if (!canUserSeeModuleRecord(s.contractorOrgId, currentUser)) return;
    if (s.severity === "Critical" || s.severity === "High") {
      alerts.push({
        id: `safety-${s.id}`,
        priority: "High",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "safety",
        categoryLabel: `HSE ${s.severity}`,
        title: `${s.checklistId} · ${s.checklistType}`,
        body: s.observation,
        timestamp: s.recordDate,
        href: `/projects/${project.id}/safety`,
        dismissed: false,
      });
    }
  });

  // 3. Critical Path Hindrances & FIDIC 28-Day Time-Bar Clocks
  hindrances.forEach((h) => {
    const project = allowedProjectMap.get(h.projectId);
    if (!project || !isModEnabled(project, "hindrances") || h.status === "Resolved") return;
    if (!canUserSeeModuleRecord(h.contractorOrgId, currentUser)) return;
    const tb = computeFidicTimeBarStatus(h, nowMs);
    alerts.push({
      id: `hin-${h.id}`,
      priority: h.criticalPathImpact || tb.breached || tb.urgency === "critical" ? "High" : "Medium",
      projectId: project.id,
      projectName: project.name,
      moduleKey: "hindrances",
      categoryLabel: h.criticalPathImpact ? "Critical Hindrance" : "Hindrance",
      title: `${h.hindranceNo} · ${h.category} (${h.daysLost}d lost)`,
      body: h.description,
      timestamp: h.raisedDate,
      href: `/projects/${project.id}/hindrances`,
      dismissed: false,
    });

    if (!tb.submitted && (tb.breached || tb.daysRemaining <= 7)) {
      alerts.push({
        id: `hin-fidic-${h.id}`,
        priority: tb.breached || tb.daysRemaining <= 3 ? "High" : "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "hindrances",
        categoryLabel: "FIDIC 28d Time-Bar",
        title: `${h.hindranceNo} · ${tb.breached ? `Time-Bar Breached (${Math.abs(tb.daysRemaining)}d past)` : `Notice Due in ${tb.daysRemaining}d (Day ${tb.daysElapsed}/28)`}`,
        body: `Log formal Sub-Clause 20.1/20.2 Claim Notice before ${tb.dueDateIso} to preserve EOT/cost entitlement.`,
        timestamp: tb.dueDateIso,
        href: `/projects/${project.id}/hindrances`,
        dismissed: false,
      });
    }
  });

  // 4. Document Submittals Pending Review
  projectDocuments.forEach((d) => {
    const project = allowedProjectMap.get(d.projectId);
    if (!project || !isModEnabled(project, "documents")) return;
    if (!canUserSeeModuleRecord(d.contractorOrgId, currentUser, d.accessPermission)) return;
    if (d.status === "For approval") {
      const overdue = Boolean(d.reviewDueDate && d.reviewDueDate < todayIso);
      alerts.push({
        id: `doc-${d.id}`,
        priority: overdue ? "High" : "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "documents",
        categoryLabel: "Document Review",
        title: `${d.docNo} (${d.revisionNo}) · ${d.title}`,
        body: overdue ? `Review overdue (${d.reviewDueDate})` : `Awaiting code A-D review`,
        timestamp: d.submittedAt ?? d.revisionDate ?? todayIso,
        href: `/projects/${project.id}/documents`,
        dismissed: false,
      });
      if (
        currentUser.role === "admin" ||
        currentUser.role === "pm_qc" ||
        currentUser.role === "qc_lead"
      ) {
        tasks.push({
          id: `task-doc-${d.id}`,
          projectId: project.id,
          projectName: project.name,
          priority: overdue ? "High" : "Medium",
          taskType: "Approve Submittal",
          title: `${d.docNo} · ${d.title}`,
          subtitle: `${d.discipline} · Rev ${d.revisionNo}`,
          href: `/projects/${project.id}/documents`,
        });
      }
    }
  });

  // 5. IPC Billing Approvals (PMC Certified -> Client Approved -> Paid)
  ipcBills.forEach((bill) => {
    const project = allowedProjectMap.get(bill.projectId);
    if (!project || !isModEnabled(project, "ipc")) return;
    if (!canUserSeeModuleRecord(bill.contractorOrgId, currentUser)) return;
    if (bill.status === "Submitted" || bill.status === "Certified") {
      alerts.push({
        id: `ipc-${bill.id}-${bill.status}`,
        priority: "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "ipc",
        categoryLabel: "IPC Billing",
        title: `${bill.ipcNo} · ${bill.status}`,
        body: `Net payable: Rs. ${Math.round(bill.netPayableAmount).toLocaleString("en-IN")}`,
        timestamp: bill.pmcCertifiedAt ?? bill.billPeriodEnd ?? todayIso,
        href: `/projects/${project.id}/ipc`,
        dismissed: false,
      });
      if (
        (bill.status === "Certified" && currentUser.role === "client") ||
        (bill.status === "Submitted" &&
          (currentUser.role === "admin" || currentUser.role === "pm_qc"))
      ) {
        tasks.push({
          id: `task-ipc-${bill.id}`,
          projectId: project.id,
          projectName: project.name,
          priority: "Medium",
          taskType: bill.status === "Certified" ? "Client IPC Approval" : "Certify IPC Bill",
          title: `${bill.ipcNo} · ${bill.boqItemRef}`,
          subtitle: `Rs. ${Math.round(bill.netPayableAmount).toLocaleString("en-IN")}`,
          href: `/projects/${project.id}/ipc`,
        });
      }
    }
  });

  // 6. DPR Pending Verification + Upcoming Schedule Milestones
  dprEntries.forEach((d) => {
    const project = allowedProjectMap.get(d.projectId);
    if (!project || !isModEnabled(project, "dpr") || d.status !== "Submitted") return;
    if (!canUserSeeModuleRecord(d.contractorOrgId, currentUser)) return;
    alerts.push({
      id: `dpr-${d.id}`,
      priority: "Low",
      projectId: project.id,
      projectName: project.name,
      moduleKey: "dpr",
      categoryLabel: "DPR Pending",
      title: `DPR ${d.reportDate} · ${d.locationText}`,
      body: `${d.qtyToday} ${d.unit} reported by ${d.preparedBy}`,
      timestamp: d.reportDate,
      href: `/projects/${project.id}/dpr`,
      dismissed: false,
    });
  });

  scheduleActivities.forEach((act) => {
    const project = allowedProjectMap.get(act.projectId);
    if (!project || !isModEnabled(project, "schedule") || !act.isMilestone || act.actualPct >= 100) return;
    const diffDays = Math.ceil(
      (new Date(act.plannedFinish).getTime() - nowMs) / 86400000
    );
    if (diffDays <= 7) {
      alerts.push({
        id: `mile-${act.id}`,
        priority: diffDays < 0 ? "High" : "Low",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "schedule",
        categoryLabel: "Milestone",
        title: `${act.activityId} · ${act.activityName}`,
        body: diffDays < 0 ? `Milestone overdue by ${Math.abs(diffDays)}d` : `Due in ${diffDays}d`,
        timestamp: act.plannedFinish,
        href: `/projects/${project.id}/schedule`,
        dismissed: false,
      });
    }
  });

  // 7. MOM Action Items
  momMeetings.forEach((m) => {
    const project = allowedProjectMap.get(m.projectId);
    if (!project || !isModEnabled(project, "mom")) return;
    m.actionItems
      .filter((a) => a.status === "Open")
      .forEach((a) => {
        const overdue = Boolean(a.dueDate && a.dueDate < todayIso);
        alerts.push({
          id: `mom-${m.id}-${a.id}`,
          priority: overdue ? "High" : "Low",
          projectId: project.id,
          projectName: project.name,
          moduleKey: "mom",
          categoryLabel: "MOM Action",
          title: `${m.momNo} · ${a.responsible}`,
          body: `${a.action} (Due ${a.dueDate})`,
          timestamp: a.dueDate || m.meetingDate,
          href: `/projects/${project.id}/mom`,
          dismissed: false,
        });
        if (
          a.responsible
            .toLowerCase()
            .includes(currentUser.firstName.toLowerCase())
        ) {
          tasks.push({
            id: `task-mom-${m.id}-${a.id}`,
            projectId: project.id,
            projectName: project.name,
            priority: overdue ? "High" : "Medium",
            taskType: "MOM Action Item",
            title: a.action,
            subtitle: `${m.momNo} · Due ${a.dueDate}`,
            href: `/projects/${project.id}/mom`,
          });
        }
      });
  });

  // 9. Critical-Path Permits & NOC Expiries (Module 16)
  const plus30Iso = new Date(nowMs + 30 * 86400 * 1000).toISOString().slice(0, 10);
  permitsNoc.forEach((perm) => {
    const project = allowedProjectMap.get(perm.projectId);
    if (!project || !isModEnabled(project, "permits")) return;
    if (!canUserSeeModuleRecord(perm.contractorOrgId, currentUser)) return;
    const isExpiring = Boolean(perm.expiryDate && perm.expiryDate <= plus30Iso);
    if (
      perm.status === "Expired" ||
      perm.status === "Query Raised" ||
      (perm.isCriticalPath && perm.status !== "Approved") ||
      isExpiring
    ) {
      alerts.push({
        id: `perm-${perm.id}-${perm.status}`,
        priority: perm.isCriticalPath || perm.status === "Expired" ? "High" : "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "permits",
        categoryLabel: "Statutory Permit / NOC",
        title: `${perm.permitCode} · ${perm.authorityName}`,
        body: `${perm.permitTitle} (${perm.status}${perm.expiryDate ? ` · Exp ${perm.expiryDate}` : ""})`,
        timestamp: perm.expiryDate ?? perm.targetApprovalDate ?? perm.createdAt.slice(0, 10),
        href: `/projects/${project.id}/permits`,
        dismissed: false,
      });
    }
  });

  // 10. MAR & Submittal Certificate / Review Alerts (Module 15)
  submittals.forEach((sub) => {
    const project = allowedProjectMap.get(sub.projectId);
    if (!project || !isModEnabled(project, "submittals")) return;
    if (!canUserSeeModuleRecord(sub.contractorOrgId, currentUser)) return;
    const certExpired = Boolean(sub.certificateExpiry && sub.certificateExpiry < todayIso);
    const reviewOverdue = Boolean(
      sub.status === "Submitted" && sub.reviewDueDate && sub.reviewDueDate < todayIso
    );
    if (certExpired || reviewOverdue || sub.status === "Submitted" || sub.status === "Revise & Resubmit (C)") {
      alerts.push({
        id: `mar-${sub.id}-${sub.status}`,
        priority: certExpired || reviewOverdue ? "High" : "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "submittals",
        categoryLabel: certExpired ? "MAR Cert Expired" : "Submittal / MAR",
        title: `${sub.submittalNumber} · ${sub.title}`,
        body: certExpired
          ? `${sub.certificateType ?? "Compliance"} cert expired (${sub.certificateExpiry})`
          : `${sub.status}${sub.reviewDueDate ? ` · Due ${sub.reviewDueDate}` : ""}`,
        timestamp: sub.reviewDueDate ?? sub.createdAt.slice(0, 10),
        href: `/projects/${project.id}/submittals`,
        dismissed: false,
      });
    }
  });

  // 11. Subcontractor COI & Bond Expiries (Module 5)
  contractsBoq.forEach((boq) => {
    const project = allowedProjectMap.get(boq.projectId);
    if (!project || !isModEnabled(project, "contracts")) return;
    if (!canUserSeeModuleRecord(boq.contractorOrgId, currentUser)) return;
    const coiExp = boq.coiExpiryDate;
    const bondExp = boq.bondExpiryDate;
    const hasCoiAlert = Boolean(coiExp && coiExp <= plus30Iso);
    const hasBondAlert = Boolean(bondExp && bondExp <= plus30Iso);
    if (hasCoiAlert || hasBondAlert) {
      const earliest = [coiExp, bondExp].filter(Boolean).sort()[0] ?? todayIso;
      const isAlreadyExpired = earliest < todayIso;
      alerts.push({
        id: `coi-${boq.id}-${earliest}`,
        priority: isAlreadyExpired ? "High" : "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "contracts",
        categoryLabel: isAlreadyExpired ? "COI / Bond Expired" : "COI / Bond Renewal",
        title: `${boq.boqItemNo} · ${boq.subcontractorSummary || boq.contractorName}`,
        body: `${hasCoiAlert ? `COI ${coiExp}` : ""}${hasCoiAlert && hasBondAlert ? " · " : ""}${hasBondAlert ? `Bond ${bondExp}` : ""}`,
        timestamp: earliest,
        href: `/projects/${project.id}/contracts?tab=coi`,
        dismissed: false,
      });
    }
  });

  // 12. Overdue Formal Mail (Folder 03_04 / Module 3)
  projectMail.forEach((m) => {
    const project = allowedProjectMap.get(m.projectId);
    if (!project || !isModEnabled(project, "documents") || m.status !== "Open") return;
    if (!canUserSeeModuleRecord(m.contractorOrgId, currentUser)) return;
    const overdue = Boolean(m.responseDueDate && m.responseDueDate < todayIso);
    if (overdue || m.mailType === "Contractual Notice") {
      alerts.push({
        id: `mail-${m.id}`,
        priority: overdue ? "High" : "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "documents",
        categoryLabel: overdue ? "Mail SLA Overdue" : "Formal Mail",
        title: `${m.mailNo} · ${m.subject}`,
        body: `${m.mailType} (${m.senderOrg} -> ${m.recipientOrg})${m.responseDueDate ? ` · Due ${m.responseDueDate}` : ""}`,
        timestamp: m.responseDueDate ?? m.sentDate,
        href: `/projects/${project.id}/documents?tab=mail`,
        dismissed: false,
      });
    }
  });

  // 13. Pending Gate Passes (Module 17)
  gatePasses.forEach((gp) => {
    const project = allowedProjectMap.get(gp.projectId);
    if (!project || !isModEnabled(project, "logistics")) return;
    if (!canUserSeeModuleRecord(gp.contractorOrgId, currentUser)) return;
    if (gp.status !== "Security Cleared" && gp.status !== "Rejected") {
      alerts.push({
        id: `gp-${gp.id}-${gp.status}`,
        priority: gp.direction === "Outward" ? "Medium" : "Low",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "logistics",
        categoryLabel: "Gate Pass Clearance",
        title: `${gp.passNo} (${gp.direction}) · ${gp.status}`,
        body: `${gp.materialSummary} · Vehicle ${gp.vehicleNo}`,
        timestamp: gp.passDate,
        href: `/projects/${project.id}/logistics`,
        dismissed: false,
      });
      if (
        currentUser.role === "admin" ||
        currentUser.role === "pm_qc" ||
        currentUser.role === "pm_contractor"
      ) {
        tasks.push({
          id: `task-gp-${gp.id}`,
          projectId: project.id,
          projectName: project.name,
          priority: "Medium",
          taskType: "Clear Gate Pass",
          title: `${gp.passNo} · ${gp.materialSummary}`,
          subtitle: `${gp.status} · ${gp.vendorOrParty}`,
          href: `/projects/${project.id}/logistics`,
        });
      }
    }
  });

  // 14. Open Critical Snags & DNP Expiration (Module 18)
  punchListItems.forEach((snag) => {
    const project = allowedProjectMap.get(snag.projectId);
    if (!project || !isModEnabled(project, "closeout")) return;
    if (!canUserSeeModuleRecord(snag.contractorOrgId, currentUser)) return;
    if (snag.status === "Open" || snag.status === "Rectified") {
      if (snag.severity === "Critical" || snag.status === "Rectified") {
        alerts.push({
          id: `snag-${snag.id}-${snag.status}`,
          priority: snag.severity === "Critical" ? "High" : "Medium",
          projectId: project.id,
          projectName: project.name,
          moduleKey: "closeout",
          categoryLabel: `${snag.severity} Snag`,
          title: `${snag.snagNo} · ${snag.title}`,
          body: `${snag.status} · Trade: ${snag.assignedTrade}${snag.dueDate ? ` · Due ${snag.dueDate}` : ""}`,
          timestamp: snag.dueDate ?? todayIso,
          href: `/projects/${project.id}/closeout?tab=punch`,
          dismissed: false,
        });
      }
    }
  });

  handoverRecords.forEach((hr) => {
    const project = allowedProjectMap.get(hr.projectId);
    if (!project || !isModEnabled(project, "closeout")) return;
    if (hr.dnpEndDate && hr.dnpEndDate <= plus30Iso && hr.status !== "Final Signed Off") {
      alerts.push({
        id: `dnp-${hr.id}`,
        priority: hr.dnpEndDate < todayIso ? "High" : "Medium",
        projectId: project.id,
        projectName: project.name,
        moduleKey: "closeout",
        categoryLabel: "DNP Warranty Window",
        title: `${hr.certificateNo} · DNP Ends ${hr.dnpEndDate}`,
        body: `Inspect remaining defects and release final retention before Performance Certificate.`,
        timestamp: hr.dnpEndDate,
        href: `/projects/${project.id}/closeout?tab=handover`,
        dismissed: false,
      });
    }
  });

  const withDismissed = alerts
    .map((a) => ({ ...a, dismissed: dismissedSet.has(a.id) }))
    .filter((a) => !a.dismissed)
    .sort((a, b) => {
      const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rankDiff !== 0) return rankDiff;
      return b.timestamp.localeCompare(a.timestamp);
    });

  const countsByPriority: Record<AlertPriority, number> = {
    High: 0,
    Medium: 0,
    Low: 0,
  };
  withDismissed.forEach((a) => {
    countsByPriority[a.priority] += 1;
  });

  tasks.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);

  return {
    alerts: withDismissed,
    tasks,
    countsByPriority,
  };
}
