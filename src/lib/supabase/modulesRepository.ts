import {
  ContractBoqItem,
  DprEntryRecord,
  HindranceRecord,
  IpcBillRecord,
  ManpowerLogRecord,
  ModuleKey,
  MomMeetingRecord,
  MprReportRecord,
  ProjectDocumentRecord,
  ProjectItemRecord,
  QualityCheckRecord,
  SafetyRecord,
  ScheduleActivityRecord,
  SitePhotoRecord,
} from "../modules/types";
import { getSupabaseClient } from "./client";

export interface SuiteModuleData {
  projectItems: ProjectItemRecord[];
  sitePhotos: SitePhotoRecord[];
  projectDocuments: ProjectDocumentRecord[];
  safetyRecords: SafetyRecord[];
  contractsBoq: ContractBoqItem[];
  qualityChecks: QualityCheckRecord[];
  ipcBills: IpcBillRecord[];
  dprEntries: DprEntryRecord[];
  mprReports: MprReportRecord[];
  hindrances: HindranceRecord[];
  manpowerLogs: ManpowerLogRecord[];
  scheduleActivities: ScheduleActivityRecord[];
  momMeetings: MomMeetingRecord[];
}

export const EMPTY_SUITE_MODULE_DATA: SuiteModuleData = {
  projectItems: [],
  sitePhotos: [],
  projectDocuments: [],
  safetyRecords: [],
  contractsBoq: [],
  qualityChecks: [],
  ipcBills: [],
  dprEntries: [],
  mprReports: [],
  hindrances: [],
  manpowerLogs: [],
  scheduleActivities: [],
  momMeetings: [],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RawRow = Record<string, any>;

function mapProjectItemRow(r: RawRow): ProjectItemRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    itemNo: r.item_no,
    itemName: r.item_name,
    subItemNo: r.sub_item_no,
    subItemName: r.sub_item_name,
    source: r.source ?? "Catalog",
    remarks: r.remarks ?? undefined,
  };
}

function mapSitePhotoRow(r: RawRow): SitePhotoRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    photoCode: r.photo_code,
    capturedAt: r.captured_at,
    gpsLat: r.gps_lat ?? undefined,
    gpsLng: r.gps_lng ?? undefined,
    locationText: r.location_text ?? "",
    wbsNodeId: r.wbs_node_id ?? undefined,
    wbsPath: r.wbs_path ?? "",
    stage: r.stage ?? "During",
    category: r.category ?? "Progress",
    caption: r.caption ?? "",
    takenBy: r.taken_by ?? "",
    linkedRecordType: r.linked_record_type ?? undefined,
    linkedRecordRef: r.linked_record_ref ?? undefined,
    isVideo: Boolean(r.is_video),
    dataUrl: r.data_url ?? undefined,
    storagePath: r.storage_path ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

function mapDocumentRow(r: RawRow): ProjectDocumentRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    docNo: r.doc_no,
    title: r.title,
    category: r.category,
    discipline: r.discipline,
    revisionNo: r.revision_no,
    revisionDate: r.revision_date ?? undefined,
    status: r.status,
    submittedBy: r.submitted_by ?? "",
    submittedAt: r.submitted_at ?? undefined,
    transmittalNo: r.transmittal_no ?? undefined,
    reviewDueDate: r.review_due_date ?? undefined,
    reviewCode: r.review_code ?? undefined,
    reviewedBy: r.reviewed_by ?? undefined,
    reviewedAt: r.reviewed_at ?? undefined,
    validityExpiryDate: r.validity_expiry_date ?? undefined,
    linkedWbsPath: r.linked_wbs_path ?? undefined,
    linkedRfiNumber: r.linked_rfi_number ?? undefined,
    accessPermission: r.access_permission ?? "Contractor",
    fileName: r.file_name ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

function mapSafetyRow(r: RawRow): SafetyRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    checklistId: r.checklist_id,
    recordDate: r.record_date,
    inspectorName: r.inspector_name ?? "",
    inspectorRole: r.inspector_role ?? "",
    locationText: r.location_text ?? "",
    wbsPath: r.wbs_path ?? undefined,
    checklistType: r.checklist_type ?? "Daily site",
    observation: r.observation ?? "",
    severity: r.severity ?? "Medium",
    correctiveAction: r.corrective_action ?? "",
    responsiblePerson: r.responsible_person ?? "",
    targetCloseDate: r.target_close_date ?? undefined,
    status: r.status ?? "Open",
    ptwNo: r.ptw_no ?? undefined,
    tbtTopic: r.tbt_topic ?? undefined,
    tbtAttendees: r.tbt_attendees ?? 0,
    incidentSummary: r.incident_summary ?? undefined,
    manHours: Number(r.man_hours ?? 0),
    ltiCount: r.lti_count ?? 0,
    firstAidCount: r.first_aid_count ?? 0,
    inductionSummary: r.induction_summary ?? undefined,
    equipmentFitnessSummary: r.equipment_fitness_summary ?? undefined,
    emergencyDrillSummary: r.emergency_drill_summary ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

function mapContractBoqRow(r: RawRow): ContractBoqItem {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    contractNo: r.contract_no,
    contractTitle: r.contract_title ?? "",
    agreementDate: r.agreement_date ?? undefined,
    employerName: r.employer_name ?? "",
    pmcName: r.pmc_name ?? "",
    contractorName: r.contractor_name ?? "",
    contractType: r.contract_type ?? "Item rate",
    contractValue: Number(r.contract_value ?? 0),
    startDate: r.start_date ?? undefined,
    completionDate: r.completion_date ?? undefined,
    dlpMonths: r.dlp_months ?? 12,
    boqItemNo: r.boq_item_no,
    description: r.description,
    unit: r.unit,
    contractQty: Number(r.contract_qty ?? 0),
    rate: Number(r.rate ?? 0),
    amount: Number(r.amount ?? 0),
    revisedQty: r.revised_qty != null ? Number(r.revised_qty) : undefined,
    variationOrderNo: r.variation_order_no ?? undefined,
    extraItemSummary: r.extra_item_summary ?? undefined,
    escalationClause: r.escalation_clause ?? undefined,
    advancePct: r.advance_pct != null ? Number(r.advance_pct) : undefined,
    retentionPct: r.retention_pct != null ? Number(r.retention_pct) : undefined,
    pbgSummary: r.pbg_summary ?? undefined,
    ldClause: r.ld_clause ?? undefined,
    subcontractorSummary: r.subcontractor_summary ?? undefined,
    eotSummary: r.eot_summary ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

function mapQualityCheckRow(r: RawRow): QualityCheckRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    testId: r.test_id,
    checkDate: r.check_date,
    activityOrMaterial: r.activity_or_material,
    locationText: r.location_text ?? "",
    wbsPath: r.wbs_path ?? undefined,
    testType: r.test_type,
    applicableStandard: r.applicable_standard ?? "",
    sampleId: r.sample_id ?? "",
    labType: r.lab_type ?? "",
    resultValue: r.result_value ?? "",
    acceptanceCriteria: r.acceptance_criteria ?? "",
    resultStatus: r.result_status ?? "Pass",
    itpStage: r.itp_stage ?? "Hold point",
    ncrNo: r.ncr_no ?? undefined,
    ncrRootCause: r.ncr_root_cause ?? undefined,
    ncrCorrectiveAction: r.ncr_corrective_action ?? undefined,
    ncrClosureDate: r.ncr_closure_date ?? undefined,
    materialApprovalStatus: r.material_approval_status ?? undefined,
    calibrationValidity: r.calibration_validity ?? undefined,
    verifiedBy: r.verified_by ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

function mapIpcRow(r: RawRow): IpcBillRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    ipcNo: r.ipc_no,
    billPeriodStart: r.bill_period_start ?? undefined,
    billPeriodEnd: r.bill_period_end ?? undefined,
    billType: r.bill_type ?? "Running",
    boqItemId: r.boq_item_id ?? undefined,
    boqItemRef: r.boq_item_ref ?? "",
    previousQty: Number(r.previous_qty ?? 0),
    currentQty: Number(r.current_qty ?? 0),
    cumulativeQty: Number(r.cumulative_qty ?? 0),
    rate: Number(r.rate ?? 0),
    amount: Number(r.amount ?? 0),
    mbReference: r.mb_reference ?? undefined,
    materialOnSiteAmount: Number(r.material_on_site_amount ?? 0),
    deductionsAmount: Number(r.deductions_amount ?? 0),
    deductionsNotes: r.deductions_notes ?? undefined,
    gstInvoiceNo: r.gst_invoice_no ?? undefined,
    gstin: r.gstin ?? undefined,
    netPayableAmount: Number(r.net_payable_amount ?? 0),
    pmcCertifiedAt: r.pmc_certified_at ?? undefined,
    clientApprovedAt: r.client_approved_at ?? undefined,
    paymentReceivedAt: r.payment_received_at ?? undefined,
    utrNumber: r.utr_number ?? undefined,
    cumulativeBilledPct: Number(r.cumulative_billed_pct ?? 0),
    status: r.status ?? "Draft",
    extraData: r.extra_data ?? {},
  };
}

function mapDprRow(r: RawRow): DprEntryRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    reportDate: r.report_date,
    weather: r.weather ?? "Clear",
    workHoursLost: Number(r.work_hours_lost ?? 0),
    wbsNodeId: r.wbs_node_id ?? undefined,
    wbsPath: r.wbs_path ?? "",
    locationText: r.location_text ?? "",
    qtyToday: Number(r.qty_today ?? 0),
    qtyCumulative: Number(r.qty_cumulative ?? 0),
    unit: r.unit ?? "cum",
    plannedQtyToday: Number(r.planned_qty_today ?? 0),
    manpowerSummary: r.manpower_summary ?? "",
    equipmentSummary: r.equipment_summary ?? "",
    materialSummary: r.material_summary ?? "",
    testsRfisSummary: r.tests_rfis_summary ?? "",
    hindrancesSummary: r.hindrances_summary ?? undefined,
    safetySummary: r.safety_summary ?? undefined,
    visitorInstructions: r.visitor_instructions ?? undefined,
    nextDayPlan: r.next_day_plan ?? undefined,
    photosCount: r.photos_count ?? 0,
    preparedBy: r.prepared_by ?? "",
    verifiedBy: r.verified_by ?? undefined,
    status: r.status ?? "Submitted",
    extraData: r.extra_data ?? {},
  };
}

function mapMprRow(r: RawRow): MprReportRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    reportingMonth: r.reporting_month,
    executiveSummary: r.executive_summary ?? "",
    plannedPhysicalPct: Number(r.planned_physical_pct ?? 0),
    actualPhysicalPct: Number(r.actual_physical_pct ?? 0),
    cumulativePhysicalPct: Number(r.cumulative_physical_pct ?? 0),
    billedAmount: Number(r.billed_amount ?? 0),
    certifiedAmount: Number(r.certified_amount ?? 0),
    paidAmount: Number(r.paid_amount ?? 0),
    milestonesSummary: r.milestones_summary ?? undefined,
    scheduleVariancePct: Number(r.schedule_variance_pct ?? 0),
    delayReasons: r.delay_reasons ?? undefined,
    qualitySummary: r.quality_summary ?? undefined,
    safetySummary: r.safety_summary ?? undefined,
    manpowerEquipmentSummary: r.manpower_equipment_summary ?? undefined,
    rfiSummary: r.rfi_summary ?? undefined,
    hindranceSummary: r.hindrance_summary ?? undefined,
    materialReconciliation: r.material_reconciliation ?? undefined,
    costToComplete: Number(r.cost_to_complete ?? 0),
    threeMonthLookahead: r.three_month_lookahead ?? undefined,
    riskHighlights: r.risk_highlights ?? undefined,
    issuesNeedingClient: r.issues_needing_client ?? undefined,
    photosCount: r.photos_count ?? 0,
    status: r.status ?? "Draft",
    extraData: r.extra_data ?? {},
  };
}

function mapHindranceRow(r: RawRow): HindranceRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    hindranceNo: r.hindrance_no,
    raisedDate: r.raised_date,
    category: r.category,
    locationText: r.location_text ?? "",
    wbsPath: r.wbs_path ?? undefined,
    startDate: r.start_date,
    resolutionDate: r.resolution_date ?? undefined,
    daysLost: r.days_lost ?? 0,
    responsibleParty: r.responsible_party ?? "Third party",
    description: r.description ?? "",
    criticalPathImpact: Boolean(r.critical_path_impact),
    eotOrCostClaim: r.eot_or_cost_claim ?? undefined,
    actionTaken: r.action_taken ?? undefined,
    nextFollowupDate: r.next_followup_date ?? undefined,
    status: r.status ?? "Open",
    linkedLetterRef: r.linked_letter_ref ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

function mapManpowerRow(r: RawRow): ManpowerLogRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    logDate: r.log_date,
    contractorName: r.contractor_name ?? "",
    category: r.category ?? "Skilled",
    trade: r.trade ?? "",
    plannedHeadcount: r.planned_headcount ?? 0,
    actualHeadcount: r.actual_headcount ?? 0,
    locationText: r.location_text ?? "",
    workingHours: Number(r.working_hours ?? 8),
    overtimeHours: Number(r.overtime_hours ?? 0),
    manDays: Number(r.man_days ?? 0),
    keyPersonnelPresent: r.key_personnel_present ?? undefined,
    complianceExpirySummary: r.compliance_expiry_summary ?? undefined,
    skillCertSummary: r.skill_cert_summary ?? undefined,
    inductionStatus: r.induction_status ?? "Done",
    productivitySummary: r.productivity_summary ?? undefined,
    verifiedBy: r.verified_by ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

function mapScheduleRow(r: RawRow): ScheduleActivityRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    baselineVersion: r.baseline_version ?? "Baseline-R0",
    wbsCode: r.wbs_code ?? "1",
    activityId: r.activity_id,
    activityName: r.activity_name,
    durationDays: r.duration_days ?? 1,
    plannedStart: r.planned_start,
    plannedFinish: r.planned_finish,
    actualStart: r.actual_start ?? undefined,
    actualFinish: r.actual_finish ?? undefined,
    predecessorRef: r.predecessor_ref ?? undefined,
    plannedPct: Number(r.planned_pct ?? 0),
    actualPct: Number(r.actual_pct ?? 0),
    weightagePct: Number(r.weightage_pct ?? 0),
    isMilestone: Boolean(r.is_milestone),
    isCriticalPath: Boolean(r.is_critical_path),
    totalFloatDays: r.total_float_days ?? 0,
    resourceLoading: r.resource_loading ?? undefined,
    revisedVersion: r.revised_version ?? undefined,
    workingCalendar: r.working_calendar ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

function mapMomRow(r: RawRow): MomMeetingRecord {
  return {
    id: r.id,
    projectId: r.project_id,
    contractorOrgId: r.contractor_org_id ?? undefined,
    momNo: r.mom_no,
    meetingDate: r.meeting_date,
    meetingTime: r.meeting_time ?? "11:00",
    venue: r.venue ?? "",
    meetingType: r.meeting_type ?? "Weekly progress",
    attendees: r.attendees ?? "",
    agenda: r.agenda ?? "",
    discussionPoints: r.discussion_points ?? "",
    decisionsTaken: r.decisions_taken ?? "",
    actionItems: r.action_items ?? [],
    carryOverOpenCount: r.carry_over_open_count ?? 0,
    nextMeetingDate: r.next_meeting_date ?? undefined,
    distributionList: r.distribution_list ?? undefined,
    linkedRefs: r.linked_refs ?? undefined,
    verifiedBy: r.verified_by ?? undefined,
    extraData: r.extra_data ?? {},
  };
}

const SITE_PHOTO_LIST_COLS_004 =
  "id,project_id,contractor_org_id,photo_code,captured_at,gps_lat,gps_lng,location_text,wbs_node_id,wbs_path,stage,category,caption,taken_by,linked_record_type,linked_record_ref,is_video,storage_path,extra_data";
const SITE_PHOTO_LIST_COLS_FALLBACK =
  "id,project_id,contractor_org_id,photo_code,captured_at,gps_lat,gps_lng,location_text,wbs_node_id,wbs_path,stage,category,caption,taken_by,linked_record_type,linked_record_ref,is_video,extra_data";

/**
 * Lazy-loads only the enabled module tables scoped to `projectId` (eliminates
 * the boot-time all-project `select("*")` waterfall and omits heavy `data_url` blobs).
 */
export async function fetchProjectSuiteModulesFromSupabase(
  projectId: string,
  enabledModules?: ModuleKey[]
): Promise<SuiteModuleData> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ...EMPTY_SUITE_MODULE_DATA };

  const enabled = enabledModules ? new Set<ModuleKey>(enabledModules) : null;
  const need = (k: ModuleKey) => !enabled || enabled.has(k) || enabled.has("dashboards") || enabled.has("mpr");

  const emptyRes = { data: [] as RawRow[], error: null };

  const photosPromise = need("photos")
    ? (async () => {
        const res = await supabase
          .from("site_photos")
          .select(SITE_PHOTO_LIST_COLS_004)
          .eq("project_id", projectId)
          .order("captured_at", { ascending: false });
        if (res.error) {
          return supabase
            .from("site_photos")
            .select(SITE_PHOTO_LIST_COLS_FALLBACK)
            .eq("project_id", projectId)
            .order("captured_at", { ascending: false });
        }
        return res;
      })()
    : Promise.resolve(emptyRes);

  const [
    itemsRes,
    photosRes,
    docsRes,
    safetyRes,
    boqRes,
    qcRes,
    ipcRes,
    dprRes,
    mprRes,
    hinRes,
    mpRes,
    schRes,
    momRes,
  ] = await Promise.all([
    supabase
      .from("project_items")
      .select("id,project_id,item_no,item_name,sub_item_no,sub_item_name,source,remarks")
      .eq("project_id", projectId)
      .order("item_no", { ascending: true }),
    photosPromise,
    need("documents")
      ? supabase
          .from("project_documents")
          .select("*")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
      : Promise.resolve(emptyRes),
    need("safety")
      ? supabase
          .from("safety_records")
          .select("*")
          .eq("project_id", projectId)
          .order("record_date", { ascending: false })
      : Promise.resolve(emptyRes),
    need("contracts") || need("ipc") || need("rfi")
      ? supabase
          .from("contracts_boq_items")
          .select("*")
          .eq("project_id", projectId)
          .order("boq_item_no", { ascending: true })
      : Promise.resolve(emptyRes),
    need("quality")
      ? supabase
          .from("quality_checks")
          .select("*")
          .eq("project_id", projectId)
          .order("check_date", { ascending: false })
      : Promise.resolve(emptyRes),
    need("ipc")
      ? supabase
          .from("ipc_bills")
          .select("*")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
      : Promise.resolve(emptyRes),
    need("dpr")
      ? supabase
          .from("dpr_entries")
          .select("*")
          .eq("project_id", projectId)
          .order("report_date", { ascending: false })
      : Promise.resolve(emptyRes),
    need("mpr") || need("dashboards")
      ? supabase
          .from("mpr_reports")
          .select("*")
          .eq("project_id", projectId)
          .order("reporting_month", { ascending: false })
      : Promise.resolve(emptyRes),
    need("hindrances") || need("rfi")
      ? supabase
          .from("hindrances")
          .select("*")
          .eq("project_id", projectId)
          .order("raised_date", { ascending: false })
      : Promise.resolve(emptyRes),
    need("manpower")
      ? supabase
          .from("manpower_logs")
          .select("*")
          .eq("project_id", projectId)
          .order("log_date", { ascending: false })
      : Promise.resolve(emptyRes),
    need("schedule") || need("dashboards")
      ? supabase
          .from("schedule_activities")
          .select("*")
          .eq("project_id", projectId)
          .order("wbs_code", { ascending: true })
      : Promise.resolve(emptyRes),
    need("mom")
      ? supabase
          .from("mom_meetings")
          .select("*")
          .eq("project_id", projectId)
          .order("meeting_date", { ascending: false })
      : Promise.resolve(emptyRes),
  ]);

  const rawPhotos: SitePhotoRecord[] = (photosRes.data ?? []).map(mapSitePhotoRow);
  const signedPhotos = await Promise.all(
    rawPhotos.map(async (p) => {
      if (!p.storagePath) return p;
      const { data } = await supabase.storage
        .from("rfi-photos")
        .createSignedUrl(p.storagePath, 60 * 60 * 12);
      return data?.signedUrl ? { ...p, dataUrl: data.signedUrl } : p;
    })
  );

  return {
    projectItems: (itemsRes.data ?? []).map(mapProjectItemRow),
    sitePhotos: signedPhotos,
    projectDocuments: (docsRes.data ?? []).map(mapDocumentRow),
    safetyRecords: (safetyRes.data ?? []).map(mapSafetyRow),
    contractsBoq: (boqRes.data ?? []).map(mapContractBoqRow),
    qualityChecks: (qcRes.data ?? []).map(mapQualityCheckRow),
    ipcBills: (ipcRes.data ?? []).map(mapIpcRow),
    dprEntries: (dprRes.data ?? []).map(mapDprRow),
    mprReports: (mprRes.data ?? []).map(mapMprRow),
    hindrances: (hinRes.data ?? []).map(mapHindranceRow),
    manpowerLogs: (mpRes.data ?? []).map(mapManpowerRow),
    scheduleActivities: (schRes.data ?? []).map(mapScheduleRow),
    momMeetings: (momRes.data ?? []).map(mapMomRow),
  };
}

/** On-demand fetch for legacy inline site_photos.data_url when storage_path is absent */
export async function fetchSitePhotoDataUrlFromSupabase(
  photoId: string
): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("site_photos")
    .select("data_url,storage_path")
    .eq("id", photoId)
    .maybeSingle();
  if (!data) return null;
  if (data.storage_path) {
    const { data: signed } = await supabase.storage
      .from("rfi-photos")
      .createSignedUrl(data.storage_path, 60 * 60 * 12);
    if (signed?.signedUrl) return signed.signedUrl;
  }
  return data.data_url ?? null;
}

/** Legacy full-table fetcher retained for backwards compatibility */
export async function fetchSuiteModuleDataFromSupabase(): Promise<SuiteModuleData> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ...EMPTY_SUITE_MODULE_DATA };

  const [
    itemsRes,
    photosRes,
    docsRes,
    safetyRes,
    boqRes,
    qcRes,
    ipcRes,
    dprRes,
    mprRes,
    hinRes,
    mpRes,
    schRes,
    momRes,
  ] = await Promise.all([
    supabase.from("project_items").select("*").order("item_no", { ascending: true }),
    supabase.from("site_photos").select(SITE_PHOTO_LIST_COLS_FALLBACK).order("captured_at", { ascending: false }),
    supabase.from("project_documents").select("*").order("created_at", { ascending: false }),
    supabase.from("safety_records").select("*").order("record_date", { ascending: false }),
    supabase.from("contracts_boq_items").select("*").order("boq_item_no", { ascending: true }),
    supabase.from("quality_checks").select("*").order("check_date", { ascending: false }),
    supabase.from("ipc_bills").select("*").order("created_at", { ascending: false }),
    supabase.from("dpr_entries").select("*").order("report_date", { ascending: false }),
    supabase.from("mpr_reports").select("*").order("reporting_month", { ascending: false }),
    supabase.from("hindrances").select("*").order("raised_date", { ascending: false }),
    supabase.from("manpower_logs").select("*").order("log_date", { ascending: false }),
    supabase.from("schedule_activities").select("*").order("wbs_code", { ascending: true }),
    supabase.from("mom_meetings").select("*").order("meeting_date", { ascending: false }),
  ]);

  return {
    projectItems: (itemsRes.data ?? []).map(mapProjectItemRow),
    sitePhotos: (photosRes.data ?? []).map(mapSitePhotoRow),
    projectDocuments: (docsRes.data ?? []).map(mapDocumentRow),
    safetyRecords: (safetyRes.data ?? []).map(mapSafetyRow),
    contractsBoq: (boqRes.data ?? []).map(mapContractBoqRow),
    qualityChecks: (qcRes.data ?? []).map(mapQualityCheckRow),
    ipcBills: (ipcRes.data ?? []).map(mapIpcRow),
    dprEntries: (dprRes.data ?? []).map(mapDprRow),
    mprReports: (mprRes.data ?? []).map(mapMprRow),
    hindrances: (hinRes.data ?? []).map(mapHindranceRow),
    manpowerLogs: (mpRes.data ?? []).map(mapManpowerRow),
    scheduleActivities: (schRes.data ?? []).map(mapScheduleRow),
    momMeetings: (momRes.data ?? []).map(mapMomRow),
  };
}

export async function upsertSuiteRow(
  table: string,
  row: Record<string, unknown>
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from(table).upsert(row);
  if (error) {
    console.error(`Supabase ${table} upsert error:`, error.message);
  }
}

export async function upsertSuiteRowsBatch(
  table: string,
  rows: Record<string, unknown>[]
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || rows.length === 0) return;
  const { error } = await supabase.from(table).upsert(rows);
  if (error) {
    console.error(`Supabase ${table} batch upsert error:`, error.message);
  }
}

export async function deleteSuiteRow(table: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) {
    console.error(`Supabase ${table} delete error:`, error.message);
  }
}
