import {
  ChecklistTemplate,
  CompanyPerson,
  Delegation,
  InviteCode,
  Organization,
  Project,
  ProjectMember,
  RfiAttachment,
  RfiAuditEvent,
  RfiRecord,
  RfiRevision,
  WbsNode,
} from "../types";
import { getSupabaseClient } from "./client";
import {
  EMPTY_SUITE_MODULE_DATA,
  fetchProjectSuiteModulesFromSupabase,
  fetchSuiteModuleDataFromSupabase,
  SuiteModuleData,
} from "./modulesRepository";
import { ModuleKey } from "../modules/types";

const ALL_MODULES: ModuleKey[] = [
  "rfi",
  "submittals",
  "photos",
  "documents",
  "safety",
  "contracts",
  "quality",
  "ipc",
  "dpr",
  "mpr",
  "hindrances",
  "manpower",
  "schedule",
  "mom",
  "permits",
  "dashboards",
  "logistics",
  "closeout",
];

// Explicit projections — avoid `select("*")` and heavy JSON media arrays at boot
const PEOPLE_COLS_004 =
  "id,org_id,employee_id,first_name,last_name,phone,email,designation,department,role,discipline,status,dismissed_alert_ids";
const PEOPLE_COLS_FALLBACK =
  "id,org_id,employee_id,first_name,last_name,phone,email,designation,department,role,discipline,status";

const PROJECT_COLS_005 =
  "id,code,name,client_name,location,currency,project_type,region_profile,classification_standard,commercial_mode,tax_config,authority_hold_gating,mar_strict_gate,schedule_type,wbs_mode,start_date,end_date,pm_name,modules,enabled_modules,sla_config";
const PROJECT_COLS =
  "id,code,name,client_name,location,currency,project_type,schedule_type,wbs_mode,start_date,end_date,pm_name,modules,enabled_modules,sla_config";

const WBS_COLS_004 =
  "id,project_id,parent_id,level_type,name,code,depth,execution_mode,stream_group,allow_rfi,sort_order,source_external_id,rolled_up_activity_count,planned_qty,qty_unit";
const WBS_COLS_FALLBACK =
  "id,project_id,parent_id,level_type,name,code,depth,execution_mode,stream_group,allow_rfi,sort_order";

const REV_LIST_COLS_005 =
  "rfi_id,revision_no,status,rfi_category,rfi_type,cost_or_time_impact,affects_quantity,boq_item_id,qty_delta,qty_unit,cost_impact_estimate,linked_hindrance_id,linked_reference,linked_item_id,linked_mar_id,authority_hold_status,authority_signed_by,authority_signed_at,authority_clearance_ref,extra_data,wbs_node_id,wbs_path,tower,floor,sub_location,element,discipline,template_id,activity_name,point_type,work_description,drawing_number,requested_inspection_at,site_contact_name,site_contact_phone,meeting_point,self_checked_by,declaration_accepted,prerequisite_rfi_number,checklist_answers,resubmission_response,summary_of_changes,submitted_at,assigned_at,review_started_at,decided_at,decided_by,decision,official_remarks,withdrawal_reason,revoke_reason,is_locked";
const REV_LIST_COLS_004 =
  "rfi_id,revision_no,status,rfi_category,rfi_type,cost_or_time_impact,affects_quantity,boq_item_id,qty_delta,qty_unit,cost_impact_estimate,linked_hindrance_id,linked_item_id,extra_data,wbs_node_id,wbs_path,tower,floor,sub_location,element,discipline,template_id,activity_name,point_type,work_description,drawing_number,requested_inspection_at,site_contact_name,site_contact_phone,meeting_point,self_checked_by,declaration_accepted,prerequisite_rfi_number,checklist_answers,resubmission_response,summary_of_changes,submitted_at,assigned_at,review_started_at,decided_at,decided_by,decision,official_remarks,withdrawal_reason,revoke_reason,is_locked";
const REV_LIST_COLS_003 =
  "rfi_id,revision_no,status,rfi_type,cost_or_time_impact,linked_hindrance_id,linked_item_id,extra_data,wbs_node_id,wbs_path,tower,floor,sub_location,element,discipline,template_id,activity_name,point_type,work_description,drawing_number,requested_inspection_at,site_contact_name,site_contact_phone,meeting_point,self_checked_by,declaration_accepted,prerequisite_rfi_number,checklist_answers,resubmission_response,summary_of_changes,submitted_at,assigned_at,review_started_at,decided_at,decided_by,decision,official_remarks,withdrawal_reason,revoke_reason,is_locked";
const REV_LIST_COLS_BASE =
  "rfi_id,revision_no,status,wbs_node_id,wbs_path,tower,floor,sub_location,element,discipline,template_id,activity_name,point_type,work_description,drawing_number,requested_inspection_at,site_contact_name,site_contact_phone,meeting_point,self_checked_by,declaration_accepted,prerequisite_rfi_number,checklist_answers,resubmission_response,summary_of_changes,submitted_at,assigned_at,review_started_at,decided_at,decided_by,decision,official_remarks,withdrawal_reason,revoke_reason,is_locked";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RawRow = Record<string, any>;

function mapWbsRows(rawRows: RawRow[]): WbsNode[] {
  const mapped: WbsNode[] = rawRows.map((w, idx) => ({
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
    sourceExternalId: w.source_external_id ?? undefined,
    rolledUpActivityCount:
      typeof w.rolled_up_activity_count === "number"
        ? w.rolled_up_activity_count
        : undefined,
    plannedQty: w.planned_qty != null ? Number(w.planned_qty) : undefined,
    qtyUnit: w.qty_unit ?? undefined,
  }));

  const wbsById = new Map(mapped.map((w) => [w.id, w]));
  return mapped.map((w) => {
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
}

function mapRevisionRow(r: RawRow): RfiRevision {
  const inferCat =
    r.rfi_category ??
    (r.rfi_type === "Technical query" ||
    r.rfi_type === "Drawing clarification" ||
    r.rfi_type === "Change"
      ? "Request for Information"
      : "Request for Inspection");
  return {
    revisionNo: r.revision_no,
    status: r.status,
    rfiCategory: inferCat,
    rfiType: r.rfi_type ?? "Inspection",
    costOrTimeImpact: Boolean(r.cost_or_time_impact),
    affectsQuantity: Boolean(r.affects_quantity),
    boqItemId: r.boq_item_id ?? undefined,
    qtyDelta: r.qty_delta != null ? Number(r.qty_delta) : undefined,
    qtyUnit: r.qty_unit ?? undefined,
    costImpactEstimate:
      r.cost_impact_estimate != null ? Number(r.cost_impact_estimate) : undefined,
    linkedHindranceId: r.linked_hindrance_id ?? undefined,
    linkedReference: r.linked_reference ?? undefined,
    linkedItemId: r.linked_item_id ?? undefined,
    linkedMarId: r.linked_mar_id ?? undefined,
    authorityHoldStatus: r.authority_hold_status ?? "Not Required",
    authoritySignedByName: r.authority_signed_by ?? undefined,
    authoritySignedAt: r.authority_signed_at ?? undefined,
    authorityClearanceRef: r.authority_clearance_ref ?? undefined,
    cdeState: r.cde_state ?? undefined,
    suitabilityCode: r.suitability_code ?? undefined,
    pinCoords: r.pin_coords ?? undefined,
    extraData: r.extra_data ?? {},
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
  };
}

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
      storagePath: path,
      dataUrl: signed?.signedUrl ?? att.dataUrl,
    };
  } catch {
    return att;
  }
}

export interface BootstrapIdentityData {
  orgs: Organization[];
  people: CompanyPerson[];
  projects: Project[];
  projectMembers: ProjectMember[];
  templates: ChecklistTemplate[];
  inviteCodes: InviteCode[];
  delegations: Delegation[];
  rfis: RfiRecord[];
}

/**
 * Fast Boot Fetcher (Phase 2 optimization):
 * Fetches identity, project headers, lightweight RFI summaries (excluding heavy
 * attachment JSON arrays) and audit summaries cleanly in 1 parallel burst.
 * Modules 2-13 + WBS trees are fetched lazily per project via `fetchProjectWorkspaceFromSupabase`.
 */
export async function fetchBootstrapIdentityFromSupabase(): Promise<BootstrapIdentityData | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const peopleQuery = async () => {
    const res = await supabase.from("company_people").select(PEOPLE_COLS_004);
    if (res.error) return supabase.from("company_people").select(PEOPLE_COLS_FALLBACK);
    return res;
  };

  const projectsQuery = async () => {
    const p5 = await supabase
      .from("projects")
      .select(PROJECT_COLS_005)
      .order("created_at", { ascending: false });
    if (!p5.error) return p5;
    return supabase
      .from("projects")
      .select(PROJECT_COLS)
      .order("created_at", { ascending: false });
  };

  const revsSummaryQuery = async () => {
    const r5 = await supabase
      .from("rfi_revisions")
      .select(REV_LIST_COLS_005)
      .order("revision_no", { ascending: true });
    if (!r5.error) return r5;
    const r4 = await supabase
      .from("rfi_revisions")
      .select(REV_LIST_COLS_004)
      .order("revision_no", { ascending: true });
    if (!r4.error) return r4;
    const r3 = await supabase
      .from("rfi_revisions")
      .select(REV_LIST_COLS_003)
      .order("revision_no", { ascending: true });
    if (!r3.error) return r3;
    return supabase
      .from("rfi_revisions")
      .select(REV_LIST_COLS_BASE)
      .order("revision_no", { ascending: true });
  };

  const [
    orgsRes,
    peopleRes,
    projectsRes,
    membersRes,
    tplRes,
    invRes,
    delRes,
    rfisRes,
    revsRes,
    auditRes,
  ] = await Promise.all([
    supabase.from("organizations").select("id,name,type"),
    peopleQuery(),
    projectsQuery(),
    supabase.from("project_members").select("id,project_id,person_id,role,discipline,active"),
    supabase.from("checklist_templates").select("id,discipline,activity_name,point_type,mandatory_attachments,items"),
    supabase.from("invite_codes").select("id,code,project_id,org_id,role,discipline,created_at,expires_at,used_by_email").order("created_at", { ascending: false }),
    supabase.from("delegations").select("id,project_id,from_person_id,to_person_id,start_date,end_date"),
    supabase.from("rfis").select("id,project_id,rfi_number,contractor_org_id,contractor_org_name,created_by_person_id,created_by_name,assigned_to_person_id,assigned_to_name,current_revision,status,created_at,updated_at").order("updated_at", { ascending: false }),
    revsSummaryQuery(),
    supabase.from("rfi_audit_events").select("id,rfi_id,revision_no,event_type,actor_id,actor_name,actor_role,actor_company,on_behalf_of_name,server_time,device_time,reason,details").order("server_time", { ascending: true }),
  ]);

  if (orgsRes.error || peopleRes.error || projectsRes.error) {
    return null;
  }

  const orgs: Organization[] = (orgsRes.data ?? []).map((o: RawRow) => ({
    id: o.id,
    name: o.name,
    type: o.type,
  }));

  const people: CompanyPerson[] = (peopleRes.data ?? []).map((p: RawRow) => ({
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
    dismissedAlertIds: Array.isArray(p.dismissed_alert_ids)
      ? p.dismissed_alert_ids
      : undefined,
  }));

  const projects: Project[] = (projectsRes.data ?? []).map((p: RawRow) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    clientName: p.client_name,
    location: p.location,
    currency: p.currency,
    projectType: p.project_type ?? "commercial",
    regionProfile: p.region_profile ?? "india",
    classificationStandard: p.classification_standard ?? "cpwd_is",
    commercialMode: p.commercial_mode ?? "boq_sor",
    taxConfig: p.tax_config ?? { taxType: "GST", ratePct: 18, splitMode: "cgst_sgst", tdsPct: 2 },
    authorityHoldGating: Boolean(p.authority_hold_gating),
    marStrictGate: Boolean(p.mar_strict_gate),
    scheduleType: p.schedule_type,
    wbsMode: p.wbs_mode ?? "hybrid",
    startDate: p.start_date,
    endDate: p.end_date,
    pmName: p.pm_name,
    modules: p.modules ?? ["Design", "Execution", "Quality", "Safety"],
    enabledModules: p.enabled_modules ?? ALL_MODULES,
    slaConfig: p.sla_config ?? {
      assignmentHours: 4,
      reviewHours: 24,
      nearBreachHours: 2,
      noticePeriodHours: 24,
    },
  }));

  const projectMembers: ProjectMember[] = (membersRes.data ?? []).map((m: RawRow) => ({
    id: m.id,
    projectId: m.project_id,
    personId: m.person_id,
    role: m.role,
    discipline: m.discipline ?? undefined,
    active: m.active,
  }));

  const templates: ChecklistTemplate[] = (tplRes.data ?? []).map((t: RawRow) => ({
    id: t.id,
    discipline: t.discipline,
    activityName: t.activity_name,
    pointType: t.point_type,
    mandatoryAttachments: t.mandatory_attachments ?? [],
    items: t.items ?? [],
  }));

  const inviteCodes: InviteCode[] = (invRes.data ?? []).map((c: RawRow) => ({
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

  const delegations: Delegation[] = (delRes.data ?? []).map((d: RawRow) => ({
    id: d.id,
    projectId: d.project_id,
    fromPersonId: d.from_person_id,
    toPersonId: d.to_person_id,
    startDate: d.start_date,
    endDate: d.end_date,
  }));

  const revsByRfi = new Map<string, RfiRevision[]>();
  (revsRes.data ?? []).forEach((r: RawRow) => {
    const list = revsByRfi.get(r.rfi_id) ?? [];
    list.push(mapRevisionRow(r));
    revsByRfi.set(r.rfi_id, list);
  });

  const auditByRfi = new Map<string, RfiAuditEvent[]>();
  (auditRes.data ?? []).forEach((a: RawRow) => {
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

  const rfis: RfiRecord[] = (rfisRes.data ?? []).map((r: RawRow) => ({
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
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  return {
    orgs,
    people,
    projects,
    projectMembers,
    templates,
    inviteCodes,
    delegations,
    rfis,
  };
}

/**
 * Lazy Per-Project Workspace Loader:
 * Fetches WBS nodes + only enabled suite modules filtered to `.eq("project_id", projectId)`.
 */
export async function fetchProjectWorkspaceFromSupabase(
  projectId: string,
  enabledModules?: ModuleKey[]
): Promise<{ wbsNodes: WbsNode[]; suiteData: SuiteModuleData }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { wbsNodes: [], suiteData: { ...EMPTY_SUITE_MODULE_DATA } };
  }

  const wbsQuery = async () => {
    const r4 = await supabase
      .from("wbs_nodes")
      .select(WBS_COLS_004)
      .eq("project_id", projectId)
      .order("sort_order", { ascending: true });
    if (!r4.error) return r4;
    return supabase
      .from("wbs_nodes")
      .select(WBS_COLS_FALLBACK)
      .eq("project_id", projectId)
      .order("sort_order", { ascending: true });
  };

  const [wbsRes, suiteData] = await Promise.all([
    wbsQuery(),
    fetchProjectSuiteModulesFromSupabase(projectId, enabledModules),
  ]);

  return {
    wbsNodes: mapWbsRows(wbsRes.data ?? []),
    suiteData,
  };
}

/**
 * On-demand attachment fetcher for RFI detail/edit pages (resolving any storagePath URLs cleanly).
 */
export async function fetchRfiAttachmentsFromSupabase(
  rfiId: string
): Promise<Map<number, { attachments: RfiAttachment[]; qcAttachments: RfiAttachment[] }>> {
  const result = new Map<
    number,
    { attachments: RfiAttachment[]; qcAttachments: RfiAttachment[] }
  >();
  const supabase = getSupabaseClient();
  if (!supabase) return result;

  const { data } = await supabase
    .from("rfi_revisions")
    .select("revision_no,attachments,qc_attachments")
    .eq("rfi_id", rfiId);

  if (!data) return result;

  for (const row of data) {
    const rawAtts = (row.attachments ?? []) as RfiAttachment[];
    const rawQc = (row.qc_attachments ?? []) as RfiAttachment[];

    const refreshSigned = async (list: RfiAttachment[]) =>
      Promise.all(
        list.map(async (att) => {
          if (!att.storagePath) return att;
          const { data: signed } = await supabase.storage
            .from("rfi-photos")
            .createSignedUrl(att.storagePath, 60 * 60 * 12);
          return signed?.signedUrl ? { ...att, dataUrl: signed.signedUrl } : att;
        })
      );

    result.set(row.revision_no, {
      attachments: await refreshSigned(rawAtts),
      qcAttachments: await refreshSigned(rawQc),
    });
  }

  return result;
}

/** Legacy full-table loader retained for fallback compatibility */
export async function fetchAllAppDataFromSupabase(): Promise<
  (BootstrapIdentityData & { wbsNodes: WbsNode[] } & SuiteModuleData) | null
> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const boot = await fetchBootstrapIdentityFromSupabase();
  if (!boot) return null;

  const [wbsRes, suiteData] = await Promise.all([
    supabase.from("wbs_nodes").select(WBS_COLS_FALLBACK),
    fetchSuiteModuleDataFromSupabase(),
  ]);

  return {
    ...boot,
    wbsNodes: mapWbsRows(wbsRes.data ?? []),
    ...suiteData,
  };
}

export async function syncRfiRecordToSupabase(
  rfi: RfiRecord,
  targetRevisionNo?: number
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error: rfiErr } = await supabase.from("rfis").upsert({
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
    created_at: rfi.createdAt,
    updated_at: rfi.updatedAt,
  });
  if (rfiErr) {
    console.error("Supabase rfis upsert error:", rfiErr.message);
  }

  const revsToSync =
    targetRevisionNo != null
      ? rfi.revisions.filter((rev) => rev.revisionNo === targetRevisionNo)
      : rfi.revisions;

  for (const rev of revsToSync) {
    const baseRow = {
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
    };

    const extendedRow003 = {
      ...baseRow,
      rfi_type: rev.rfiType ?? "Inspection",
      cost_or_time_impact: Boolean(rev.costOrTimeImpact),
      linked_hindrance_id: rev.linkedHindranceId ?? null,
      linked_item_id: rev.linkedItemId ?? null,
      extra_data: rev.extraData ?? {},
    };

    const extendedRow004 = {
      ...extendedRow003,
      rfi_category: rev.rfiCategory ?? "Request for Inspection",
      affects_quantity: Boolean(rev.affectsQuantity),
      boq_item_id: rev.boqItemId ?? null,
      qty_delta: rev.qtyDelta ?? null,
      qty_unit: rev.qtyUnit ?? null,
      cost_impact_estimate: rev.costImpactEstimate ?? null,
    };

    const extendedRow005 = {
      ...extendedRow004,
      linked_reference: rev.linkedReference ?? null,
      linked_mar_id: rev.linkedMarId ?? null,
      authority_hold_status: rev.authorityHoldStatus ?? "Not Required",
      authority_signed_by: rev.authoritySignedByName ?? null,
      authority_signed_at: rev.authoritySignedAt ?? null,
      authority_clearance_ref: rev.authorityClearanceRef ?? null,
    };

    const extendedRow006 = {
      ...extendedRow005,
      cde_state: rev.cdeState ?? "WIP",
      suitability_code: rev.suitabilityCode ?? "S1",
      pin_coords: rev.pinCoords ?? null,
    };

    const { error: err006 } = await supabase
      .from("rfi_revisions")
      .upsert(extendedRow006, { onConflict: "rfi_id,revision_no" });

    if (err006) {
      const { error: err005 } = await supabase
        .from("rfi_revisions")
        .upsert(extendedRow005, { onConflict: "rfi_id,revision_no" });

      if (err005) {
        const { error: err004 } = await supabase
          .from("rfi_revisions")
          .upsert(extendedRow004, { onConflict: "rfi_id,revision_no" });

        if (err004) {
          const { error: err003 } = await supabase
            .from("rfi_revisions")
            .upsert(extendedRow003, { onConflict: "rfi_id,revision_no" });
          if (err003) {
            const { error: fallbackErr } = await supabase
              .from("rfi_revisions")
              .upsert(baseRow, { onConflict: "rfi_id,revision_no" });
            if (fallbackErr) {
              console.error("Supabase rfi_revisions upsert error:", fallbackErr.message);
            }
          }
        }
      }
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

  const baseRows = nodes.map((n) => ({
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

  const rows004 = nodes.map((n, idx) => ({
    ...baseRows[idx],
    source_external_id: n.sourceExternalId ?? null,
    rolled_up_activity_count: n.rolledUpActivityCount ?? 0,
    planned_qty: n.plannedQty ?? null,
    qty_unit: n.qtyUnit ?? null,
  }));

  const { error } = await supabase.from("wbs_nodes").upsert(rows004);
  if (error) {
    const { error: fallbackErr } = await supabase.from("wbs_nodes").upsert(baseRows);
    if (fallbackErr) {
      console.error("Supabase wbs_nodes upsert error:", fallbackErr.message);
    }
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
