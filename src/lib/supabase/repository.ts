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
  Tenant,
  WbsNode,
} from "../types";
import { getSupabaseClient } from "./client";

export const ALLOWED_UPLOAD_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

/** Strip volatile signed URLs / raw base64 when storagePath exists before storing in Postgres */
export function sanitizeAttachmentForDb(att: RfiAttachment): RfiAttachment {
  if (att.storagePath) {
    return {
      id: att.id,
      name: att.name,
      type: att.type,
      storagePath: att.storagePath,
      uploadedAt: att.uploadedAt,
      uploadedBy: att.uploadedBy,
    };
  }
  return att;
}

/** Batch-resolve fresh 1-hour signed URLs for storage paths on read */
export async function resolveSignedUrlMap(
  paths: string[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const supabase = getSupabaseClient();
  const unique = Array.from(new Set(paths.filter(Boolean)));
  if (!supabase || unique.length === 0) return map;

  try {
    const { data, error } = await supabase.storage
      .from("rfi-photos")
      .createSignedUrls(unique, 3600);
    if (!error && Array.isArray(data)) {
      data.forEach((item) => {
        if (item.path && item.signedUrl) {
          map.set(item.path, item.signedUrl);
        }
      });
    }
  } catch {
    // ignore signing errors
  }
  return map;
}

export function hydrateAttachment(
  att: RfiAttachment,
  signedMap: Map<string, string>
): RfiAttachment {
  if (att.storagePath && signedMap.has(att.storagePath)) {
    return { ...att, dataUrl: signedMap.get(att.storagePath) };
  }
  return att;
}

/** Upload a data-URL photo/PDF to Supabase Storage bucket `rfi-photos` and store immutable storagePath */
export async function uploadAttachmentToStorage(
  scopePath: string,
  att: RfiAttachment
): Promise<RfiAttachment> {
  const supabase = getSupabaseClient();
  if (!supabase || att.storagePath || !att.dataUrl || !att.dataUrl.startsWith("data:")) {
    return att;
  }
  const mime = (att.type || "image/jpeg").toLowerCase();
  if (!ALLOWED_UPLOAD_MIMES.has(mime)) {
    throw new Error(`Unsupported file type: ${mime}. Allowed: JPEG, PNG, WebP, GIF, PDF.`);
  }
  const res = await fetch(att.dataUrl);
  const blob = await res.blob();
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error(`File "${att.name}" exceeds the 5 MB upload limit.`);
  }

  const safeName = att.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${scopePath}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage
    .from("rfi-photos")
    .upload(path, blob, { contentType: mime, upsert: true });
  if (error) {
    throw new Error(`Storage upload failed for "${att.name}": ${error.message}`);
  }

  const { data: signed } = await supabase.storage
    .from("rfi-photos")
    .createSignedUrl(path, 3600);

  return {
    ...att,
    storagePath: path,
    dataUrl: signed?.signedUrl ?? att.dataUrl,
  };
}

export async function fetchAllAppDataFromSupabase(): Promise<{
  tenant: Tenant | null;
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

  // Ensure current authenticated user's auth_user_id is bound before reading RLS-protected tables
  await supabase.rpc("link_my_auth_person").then(
    () => undefined,
    () => undefined
  );

  const [
    tenantsRes,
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
    supabase.from("tenants").select("*").order("created_at", { ascending: true }),
    supabase.from("organizations").select("*").order("created_at", { ascending: true }),
    supabase.from("company_people").select("*").order("created_at", { ascending: true }),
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

  const rawTenant = !tenantsRes.error ? tenantsRes.data?.[0] : null;
  const storagePathsToSign: string[] = [];
  if (rawTenant?.logo_path) storagePathsToSign.push(rawTenant.logo_path);

  (revsRes.data ?? []).forEach((r) => {
    const atts = (r.attachments ?? []) as RfiAttachment[];
    const qcAtts = (r.qc_attachments ?? []) as RfiAttachment[];
    atts.forEach((a) => {
      if (a.storagePath) storagePathsToSign.push(a.storagePath);
    });
    qcAtts.forEach((a) => {
      if (a.storagePath) storagePathsToSign.push(a.storagePath);
    });
  });

  const signedMap = await resolveSignedUrlMap(storagePathsToSign);

  const tenant: Tenant | null = rawTenant
    ? {
        id: rawTenant.id,
        name: rawTenant.name,
        logoUrl:
          (rawTenant.logo_path ? signedMap.get(rawTenant.logo_path) : undefined) ??
          rawTenant.logo_url ??
          undefined,
        logoPath: rawTenant.logo_path ?? undefined,
        address: rawTenant.address ?? undefined,
        contact: rawTenant.contact ?? undefined,
        createdAt: rawTenant.created_at ?? undefined,
      }
    : null;

  const orgs: Organization[] = (orgsRes.data ?? []).map((o) => ({
    id: o.id,
    tenantId: o.tenant_id ?? undefined,
    name: o.name,
    type: o.type,
    logoUrl: o.logo_url ?? undefined,
    logoPath: o.logo_path ?? undefined,
    address: o.address ?? undefined,
    contact: o.contact ?? undefined,
  }));

  const people: CompanyPerson[] = (peopleRes.data ?? []).map((p) => ({
    id: p.id,
    tenantId: p.tenant_id ?? undefined,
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
    tenantId: p.tenant_id ?? undefined,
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
      attachments: ((r.attachments ?? []) as RfiAttachment[]).map((a) =>
        hydrateAttachment(a, signedMap)
      ),
      qcAttachments: ((r.qc_attachments ?? []) as RfiAttachment[]).map((a) =>
        hydrateAttachment(a, signedMap)
      ),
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
    tenant,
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

export async function syncRfiRecordToSupabase(
  rfi: RfiRecord
): Promise<{ ok: boolean; error?: string; rfiNumber?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: true };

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
  let { data: rfiData, error: rfiErr } = await supabase
    .from("rfis")
    .upsert(baseRow)
    .select("rfi_number")
    .maybeSingle();
  if (rfiErr && /comments/i.test(rfiErr.message)) {
    const { comments: _ignored, ...fallbackRow } = baseRow;
    void _ignored;
    const retry = await supabase
      .from("rfis")
      .upsert(fallbackRow)
      .select("rfi_number")
      .maybeSingle();
    rfiErr = retry.error;
    rfiData = retry.data;
  }
  if (rfiErr) {
    console.error("Supabase rfis upsert error:", rfiErr.message);
    return { ok: false, error: rfiErr.message };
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
        attachments: rev.attachments.map(sanitizeAttachmentForDb),
        qc_attachments: (rev.qcAttachments ?? []).map(sanitizeAttachmentForDb),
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
      return { ok: false, error: revErr.message };
    }
  }
  return { ok: true, rfiNumber: rfiData?.rfi_number ?? rfi.rfiNumber };
}

export async function insertAuditEventToSupabase(
  evt: RfiAuditEvent
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: true };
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
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function upsertWbsNodesToSupabase(
  nodes: WbsNode[]
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase || nodes.length === 0) return { ok: true };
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
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function deleteWbsNodesFromSupabase(
  nodeIds: string[]
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase || nodeIds.length === 0) return { ok: true };
  const { error } = await supabase.from("wbs_nodes").delete().in("id", nodeIds);
  if (error) {
    console.error("Supabase wbs_nodes delete error:", error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
