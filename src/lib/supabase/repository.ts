import {
  ChecklistTemplate,
  CompanyPerson,
  Delegation,
  InviteCode,
  Organization,
  Project,
  ProjectGroup,
  ProjectMember,
  RfiAttachment,
  RfiAuditEvent,
  RfiComment,
  RfiRecord,
  RfiRevision,
  WbsNode,
} from "../types";
import { getSupabaseClient } from "./client";

/** Upload a data-URL photo to Supabase Storage bucket `rfi-photos` and return a signed/public path */
export async function uploadAttachmentToStorage(
  rfiId: string,
  att: RfiAttachment
): Promise<RfiAttachment> {
  const supabase = getSupabaseClient();
  if (!supabase || !att.dataUrl || !att.dataUrl.startsWith("data:")) {
    return att;
  }
  try {
    const res = await fetch(att.dataUrl);
    const blob = await res.blob();
    const safeName = att.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${rfiId}/${Date.now()}-${safeName}`;
    const { error } = await supabase.storage
      .from("rfi-photos")
      .upload(path, blob, { contentType: att.type, upsert: true });
    if (error) return att;

    const { data: signed } = await supabase.storage
      .from("rfi-photos")
      .createSignedUrl(path, 60 * 60 * 24 * 7);
    return {
      ...att,
      dataUrl: signed?.signedUrl ?? att.dataUrl,
    };
  } catch {
    return att;
  }
}

export async function fetchAllAppDataFromSupabase(): Promise<{
  orgs: Organization[];
  people: CompanyPerson[];
  projects: Project[];
  projectMembers: ProjectMember[];
  projectGroups: ProjectGroup[];
  wbsNodes: WbsNode[];
  templates: ChecklistTemplate[];
  inviteCodes: InviteCode[];
  rfis: RfiRecord[];
  delegations: Delegation[];
} | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const [
    orgsRes,
    peopleRes,
    projectsRes,
    membersRes,
    groupsRes,
    wbsRes,
    tplRes,
    invRes,
    rfisRes,
    revsRes,
    auditRes,
    delRes,
  ] = await Promise.all([
    supabase.from("organizations").select("*"),
    supabase.from("company_people").select("*"),
    supabase.from("projects").select("*").order("created_at", { ascending: false }),
    supabase.from("project_members").select("*"),
    supabase.from("project_groups").select("*").order("created_at", { ascending: true }),
    supabase.from("wbs_nodes").select("*"),
    supabase.from("checklist_templates").select("*"),
    supabase.from("invite_codes").select("*").order("created_at", { ascending: false }),
    supabase.from("rfis").select("*").order("updated_at", { ascending: false }),
    supabase.from("rfi_revisions").select("*").order("revision_no", { ascending: true }),
    supabase.from("rfi_audit_events").select("*").order("server_time", { ascending: true }),
    supabase.from("delegations").select("*"),
  ]);

  if (orgsRes.error || peopleRes.error || projectsRes.error) {
    return null;
  }

  const orgs: Organization[] = (orgsRes.data ?? []).map((o) => ({
    id: o.id,
    name: o.name,
    type: o.type,
    logoUrl: o.logo_url ?? undefined,
    address: o.address ?? undefined,
    contact: o.contact ?? undefined,
  }));

  const people: CompanyPerson[] = (peopleRes.data ?? []).map((p) => ({
    id: p.id,
    orgId: p.org_id,
    employeeId: p.employee_id,
    firstName: p.first_name,
    lastName: p.last_name,
    phone: p.phone,
    email: p.email,
    designation: p.designation,
    department: p.department,
    role: p.role,
    discipline: p.discipline ?? undefined,
    status: p.status,
  }));

  const projects: Project[] = (projectsRes.data ?? []).map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    clientName: p.client_name,
    location: p.location,
    currency: p.currency,
    scheduleType: p.schedule_type,
    wbsMode: p.wbs_mode ?? "hybrid",
    startDate: p.start_date,
    endDate: p.end_date,
    pmName: p.pm_name,
    modules: p.modules ?? ["Design", "Execution", "Quality", "Safety"],
    slaConfig: p.sla_config ?? {
      assignmentHours: 4,
      reviewHours: 24,
      nearBreachHours: 2,
      noticePeriodHours: 24,
    },
  }));

  const projectMembers: ProjectMember[] = (membersRes.data ?? []).map((m) => ({
    id: m.id,
    projectId: m.project_id,
    personId: m.person_id,
    role: m.role,
    groupId: m.group_id ?? undefined,
    groupIds: Array.isArray(m.group_ids)
      ? m.group_ids
      : m.group_id
        ? [m.group_id]
        : [],
    discipline: m.discipline ?? undefined,
    active: m.active,
  }));

  const projectGroups: ProjectGroup[] = (groupsRes.error ? [] : groupsRes.data ?? []).map((g) => ({
    id: g.id,
    projectId: g.project_id,
    name: g.name,
    description: g.description ?? undefined,
    permissions: g.permissions ?? {
      create: false,
      view: true,
      edit: false,
      delete: false,
      admin: false,
    },
    modules: g.modules ?? {
      projectSetup: false,
      rfi: true,
      cube: true,
      qcQueue: false,
    },
    matrix: g.matrix ?? undefined,
    createdAt: g.created_at ?? undefined,
  }));

  const rawWbs: WbsNode[] = (wbsRes.data ?? []).map((w, idx) => ({
    id: w.id,
    projectId: w.project_id,
    parentId: w.parent_id,
    levelType: w.level_type,
    name: w.name,
    code: w.code ?? "",
    depth: typeof w.depth === "number" ? w.depth : 1,
    executionMode: w.execution_mode ?? "parallel",
    streamGroup: w.stream_group ?? undefined,
    allowRfi: Boolean(w.allow_rfi),
    sortOrder: typeof w.sort_order === "number" ? w.sort_order : idx + 1,
  }));

  // Backfill depth/code in memory for legacy rows created prior to migration 002
  const wbsById = new Map(rawWbs.map((w) => [w.id, w]));
  const wbsNodes: WbsNode[] = rawWbs.map((w) => {
    if (!w.parentId || w.depth > 1) return w;
    let d = 1;
    let cur = w.parentId ? wbsById.get(w.parentId) : undefined;
    const seen = new Set<string>([w.id]);
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      d += 1;
      cur = cur.parentId ? wbsById.get(cur.parentId) : undefined;
    }
    return { ...w, depth: d };
  });

  const templates: ChecklistTemplate[] = (tplRes.data ?? []).map((t) => ({
    id: t.id,
    discipline: t.discipline,
    activityName: t.activity_name,
    pointType: t.point_type,
    mandatoryAttachments: t.mandatory_attachments ?? [],
    items: t.items ?? [],
  }));

  const inviteCodes: InviteCode[] = (invRes.data ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    projectId: c.project_id,
    orgId: c.org_id,
    role: c.role,
    discipline: c.discipline ?? undefined,
    createdAt: c.created_at,
    expiresAt: c.expires_at,
    usedByEmail: c.used_by_email ?? undefined,
  }));

  const revsByRfi = new Map<string, RfiRevision[]>();
  (revsRes.data ?? []).forEach((r) => {
    const list = revsByRfi.get(r.rfi_id) ?? [];
    list.push({
      revisionNo: r.revision_no,
      status: r.status,
      wbsNodeId: r.wbs_node_id ?? undefined,
      wbsPath: r.wbs_path ?? undefined,
      tower: r.tower,
      floor: r.floor ?? "",
      subLocation: r.sub_location,
      element: r.element,
      discipline: r.discipline,
      templateId: r.template_id ?? "",
      activityName: r.activity_name,
      pointType: r.point_type,
      workDescription: r.work_description,
      drawingNumber: r.drawing_number,
      requestedInspectionAt: r.requested_inspection_at,
      siteContactName: r.site_contact_name,
      siteContactPhone: r.site_contact_phone,
      meetingPoint: r.meeting_point ?? undefined,
      selfCheckedBy: r.self_checked_by,
      declarationAccepted: r.declaration_accepted,
      prerequisiteRfiNumber: r.prerequisite_rfi_number ?? undefined,
      checklistAnswers: r.checklist_answers ?? [],
      attachments: r.attachments ?? [],
      qcAttachments: r.qc_attachments ?? [],
      resubmissionResponse: r.resubmission_response ?? undefined,
      summaryOfChanges: r.summary_of_changes ?? undefined,
      submittedAt: r.submitted_at ?? undefined,
      assignedAt: r.assigned_at ?? undefined,
      reviewStartedAt: r.review_started_at ?? undefined,
      decidedAt: r.decided_at ?? undefined,
      decidedBy: r.decided_by ?? undefined,
      decision: r.decision ?? undefined,
      officialRemarks: r.official_remarks ?? undefined,
      withdrawalReason: r.withdrawal_reason ?? undefined,
      revokeReason: r.revoke_reason ?? undefined,
      isLocked: r.is_locked,
    });
    revsByRfi.set(r.rfi_id, list);
  });

  const auditByRfi = new Map<string, RfiAuditEvent[]>();
  (auditRes.data ?? []).forEach((a) => {
    const list = auditByRfi.get(a.rfi_id) ?? [];
    list.push({
      id: a.id,
      rfiId: a.rfi_id,
      revisionNo: a.revision_no,
      eventType: a.event_type,
      actorId: a.actor_id,
      actorName: a.actor_name,
      actorRole: a.actor_role,
      actorCompany: a.actor_company,
      onBehalfOfName: a.on_behalf_of_name ?? undefined,
      serverTime: a.server_time,
      deviceTime: a.device_time ?? undefined,
      reason: a.reason ?? undefined,
      details: a.details ?? undefined,
    });
    auditByRfi.set(a.rfi_id, list);
  });

  const rfis: RfiRecord[] = (rfisRes.data ?? []).map((r) => ({
    id: r.id,
    projectId: r.project_id,
    rfiNumber: r.rfi_number,
    contractorOrgId: r.contractor_org_id,
    contractorOrgName: r.contractor_org_name,
    createdByPersonId: r.created_by_person_id,
    createdByName: r.created_by_name,
    assignedToPersonId: r.assigned_to_person_id ?? undefined,
    assignedToName: r.assigned_to_name ?? undefined,
    currentRevision: r.current_revision,
    status: r.status,
    revisions: revsByRfi.get(r.id) ?? [],
    auditLog: auditByRfi.get(r.id) ?? [],
    comments: Array.isArray(r.comments) ? (r.comments as RfiComment[]) : [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const delegations: Delegation[] = (delRes.data ?? []).map((d) => ({
    id: d.id,
    projectId: d.project_id,
    fromPersonId: d.from_person_id,
    toPersonId: d.to_person_id,
    startDate: d.start_date,
    endDate: d.end_date,
  }));

  return {
    orgs,
    people,
    projects,
    projectMembers,
    projectGroups,
    wbsNodes,
    templates,
    inviteCodes,
    rfis,
    delegations,
  };
}

export async function syncRfiRecordToSupabase(rfi: RfiRecord): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const baseRow = {
    id: rfi.id,
    project_id: rfi.projectId,
    rfi_number: rfi.rfiNumber,
    contractor_org_id: rfi.contractorOrgId,
    contractor_org_name: rfi.contractorOrgName,
    created_by_person_id: rfi.createdByPersonId,
    created_by_name: rfi.createdByName,
    assigned_to_person_id: rfi.assignedToPersonId ?? null,
    assigned_to_name: rfi.assignedToName ?? null,
    current_revision: rfi.currentRevision,
    status: rfi.status,
    comments: rfi.comments ?? [],
    created_at: rfi.createdAt,
    updated_at: rfi.updatedAt,
  };
  let { error: rfiErr } = await supabase.from("rfis").upsert(baseRow);
  if (rfiErr && /comments/i.test(rfiErr.message)) {
    const { comments: _ignored, ...fallbackRow } = baseRow;
    void _ignored;
    const retry = await supabase.from("rfis").upsert(fallbackRow);
    rfiErr = retry.error;
  }
  if (rfiErr) {
    console.error("Supabase rfis upsert error:", rfiErr.message);
  }

  for (const rev of rfi.revisions) {
    const { error: revErr } = await supabase.from("rfi_revisions").upsert(
      {
        rfi_id: rfi.id,
        revision_no: rev.revisionNo,
        status: rev.status,
        wbs_node_id: rev.wbsNodeId ?? null,
        wbs_path: rev.wbsPath ?? null,
        tower: rev.tower,
        floor: rev.floor ?? "",
        sub_location: rev.subLocation,
        element: rev.element,
        discipline: rev.discipline,
        template_id: rev.templateId,
        activity_name: rev.activityName,
        point_type: rev.pointType,
        work_description: rev.workDescription,
        drawing_number: rev.drawingNumber,
        requested_inspection_at: rev.requestedInspectionAt,
        site_contact_name: rev.siteContactName,
        site_contact_phone: rev.siteContactPhone,
        meeting_point: rev.meetingPoint ?? null,
        self_checked_by: rev.selfCheckedBy,
        declaration_accepted: rev.declarationAccepted,
        prerequisite_rfi_number: rev.prerequisiteRfiNumber ?? null,
        checklist_answers: rev.checklistAnswers,
        attachments: rev.attachments,
        qc_attachments: rev.qcAttachments ?? [],
        resubmission_response: rev.resubmissionResponse ?? null,
        summary_of_changes: rev.summaryOfChanges ?? null,
        submitted_at: rev.submittedAt ?? null,
        assigned_at: rev.assignedAt ?? null,
        review_started_at: rev.reviewStartedAt ?? null,
        decided_at: rev.decidedAt ?? null,
        decided_by: rev.decidedBy ?? null,
        decision: rev.decision ?? null,
        official_remarks: rev.officialRemarks ?? null,
        withdrawal_reason: rev.withdrawalReason ?? null,
        revoke_reason: rev.revokeReason ?? null,
        is_locked: rev.isLocked,
      },
      { onConflict: "rfi_id,revision_no" }
    );
    if (revErr) {
      console.error("Supabase rfi_revisions upsert error:", revErr.message);
    }
  }
}

export async function insertAuditEventToSupabase(evt: RfiAuditEvent): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from("rfi_audit_events").insert({
    id: evt.id,
    rfi_id: evt.rfiId,
    revision_no: evt.revisionNo,
    event_type: evt.eventType,
    actor_id: evt.actorId,
    actor_name: evt.actorName,
    actor_role: evt.actorRole,
    actor_company: evt.actorCompany,
    on_behalf_of_name: evt.onBehalfOfName ?? null,
    server_time: evt.serverTime,
    device_time: evt.deviceTime ?? null,
    reason: evt.reason ?? null,
    details: evt.details ?? null,
  });
  if (error) {
    console.error("Supabase audit insert error:", error.message);
  }
}

export async function upsertWbsNodesToSupabase(nodes: WbsNode[]): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || nodes.length === 0) return;
  const rows = nodes.map((n) => ({
    id: n.id,
    project_id: n.projectId,
    parent_id: n.parentId,
    level_type: n.levelType,
    name: n.name,
    code: n.code,
    depth: n.depth,
    execution_mode: n.executionMode,
    stream_group: n.streamGroup ?? null,
    allow_rfi: Boolean(n.allowRfi),
    sort_order: n.sortOrder,
  }));
  const { error } = await supabase.from("wbs_nodes").upsert(rows);
  if (error) {
    console.error("Supabase wbs_nodes upsert error:", error.message);
  }
}

export async function deleteWbsNodesFromSupabase(nodeIds: string[]): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || nodeIds.length === 0) return;
  const { error } = await supabase.from("wbs_nodes").delete().in("id", nodeIds);
  if (error) {
    console.error("Supabase wbs_nodes delete error:", error.message);
  }
}
