import {
  CubeAuditEvent,
  CubeEvaluation,
  CubeInvestigation,
  CubeResult,
  CubeSample,
  CubeSettings,
  RfiAttachment,
} from "../types";
import { getSupabaseClient } from "./client";
import {
  hydrateAttachment,
  resolveSignedUrlMap,
  sanitizeAttachmentForDb,
} from "./repository";

export async function fetchCubeDataFromSupabase(): Promise<{
  cubeSettings: CubeSettings[];
  cubeSamples: CubeSample[];
} | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const [
    settingsRes,
    samplesRes,
    resultsRes,
    specimensRes,
    evalsRes,
    invRes,
    auditRes,
  ] = await Promise.all([
    supabase.from("cube_settings").select("*"),
    supabase.from("cube_samples").select("*").order("casting_at", { ascending: false }),
    supabase.from("cube_results").select("*").order("age_days", { ascending: true }),
    supabase.from("cube_specimens").select("*").order("cube_no", { ascending: true }),
    supabase.from("cube_evaluations").select("*").order("evaluated_at", { ascending: true }),
    supabase.from("cube_investigations").select("*").order("ordered_at", { ascending: true }),
    supabase.from("cube_audit_events").select("*").order("server_time", { ascending: true }),
  ]);

  if (samplesRes.error) {
    console.error("Supabase cube_samples fetch error:", samplesRes.error.message);
    return null;
  }

  const cubeSettings: CubeSettings[] = (settingsRes.data ?? []).map((s) => ({
    id: s.id,
    projectId: s.project_id,
    cubeSizeMm: s.cube_size_mm,
    target7dPct: Number(s.target_7d_pct),
    target14dPct: Number(s.target_14d_pct),
    groupingMode: s.grouping_mode,
    ruleVersion: s.rule_version,
    labs: s.labs ?? ["Site Lab", "NABL Third-Party Lab"],
    sigmaOverrides: s.sigma_overrides ?? {},
  }));

  const specsByResult = new Map<string, CubeResult["specimens"]>();
  (specimensRes.data ?? []).forEach((sp) => {
    const list = specsByResult.get(sp.result_id) ?? [];
    list.push({
      cubeNo: sp.cube_no,
      loadKn: sp.load_kn != null ? Number(sp.load_kn) : undefined,
      sizeMm: sp.size_mm,
      weightKg: sp.weight_kg != null ? Number(sp.weight_kg) : undefined,
      strengthMpa: Number(sp.strength_mpa),
    });
    specsByResult.set(sp.result_id, list);
  });

  const cubePaths: string[] = [];
  (samplesRes.data ?? []).forEach((s) => {
    const photo = s.casting_photo as RfiAttachment | null;
    if (photo?.storagePath) cubePaths.push(photo.storagePath);
  });
  (resultsRes.data ?? []).forEach((r) => {
    ((r.attachments ?? []) as RfiAttachment[]).forEach((a) => {
      if (a.storagePath) cubePaths.push(a.storagePath);
    });
  });
  (invRes.data ?? []).forEach((inv) => {
    const rep = inv.core_report as RfiAttachment | null;
    const adv = inv.consultant_advice as RfiAttachment | null;
    if (rep?.storagePath) cubePaths.push(rep.storagePath);
    if (adv?.storagePath) cubePaths.push(adv.storagePath);
  });
  const signedMap = await resolveSignedUrlMap(cubePaths);

  const resultsBySample = new Map<string, CubeResult[]>();
  (resultsRes.data ?? []).forEach((r) => {
    const list = resultsBySample.get(r.sample_id) ?? [];
    list.push({
      id: r.id,
      sampleId: r.sample_id,
      ageDays: r.age_days,
      testDate: r.test_date,
      averageMpa: Number(r.average_mpa),
      isValid: r.is_valid,
      isLate: r.is_late,
      labType: r.lab_type,
      attachments: ((r.attachments ?? []) as RfiAttachment[]).map((a) =>
        hydrateAttachment(a, signedMap)
      ),
      enteredByPersonId: r.entered_by_person_id ?? undefined,
      enteredByName: r.entered_by_name,
      isLocked: r.is_locked,
      specimens: specsByResult.get(r.id) ?? [],
    });
    resultsBySample.set(r.sample_id, list);
  });

  const evalsBySample = new Map<string, CubeEvaluation[]>();
  (evalsRes.data ?? []).forEach((e) => {
    const list = evalsBySample.get(e.sample_id) ?? [];
    list.push({
      id: e.id,
      sampleId: e.sample_id,
      evalScope: e.eval_scope,
      groupSampleIds: e.group_sample_ids ?? [],
      ruleVersion: e.rule_version,
      requiredLimitMpa: Number(e.required_limit_mpa),
      actualMeanMpa: Number(e.actual_mean_mpa),
      outcome: e.outcome,
      notes: e.notes ?? undefined,
      evaluatedAt: e.evaluated_at,
    });
    evalsBySample.set(e.sample_id, list);
  });

  const invBySample = new Map<string, CubeInvestigation[]>();
  (invRes.data ?? []).forEach((inv) => {
    const list = invBySample.get(inv.sample_id) ?? [];
    list.push({
      id: inv.id,
      sampleId: inv.sample_id,
      investigationType: inv.investigation_type,
      orderedByPersonId: inv.ordered_by_person_id ?? undefined,
      orderedByName: inv.ordered_by_name,
      orderReason: inv.order_reason,
      orderedAt: inv.ordered_at,
      coreValues: inv.core_values ?? [],
      coreMeanMpa: inv.core_mean_mpa != null ? Number(inv.core_mean_mpa) : undefined,
      corePassed: inv.core_passed ?? undefined,
      coreReport: inv.core_report
        ? hydrateAttachment(inv.core_report as RfiAttachment, signedMap)
        : undefined,
      finalDecision: inv.final_decision ?? undefined,
      finalReason: inv.final_reason ?? undefined,
      consultantAdvice: inv.consultant_advice
        ? hydrateAttachment(inv.consultant_advice as RfiAttachment, signedMap)
        : undefined,
      decidedByName: inv.decided_by_name ?? undefined,
      decidedAt: inv.decided_at ?? undefined,
      isLocked: inv.is_locked,
    });
    invBySample.set(inv.sample_id, list);
  });

  const auditBySample = new Map<string, CubeAuditEvent[]>();
  (auditRes.data ?? []).forEach((a) => {
    const list = auditBySample.get(a.sample_id) ?? [];
    list.push({
      id: a.id,
      sampleId: a.sample_id,
      eventType: a.event_type,
      actorId: a.actor_id ?? undefined,
      actorName: a.actor_name,
      actorRole: a.actor_role,
      serverTime: a.server_time,
      reason: a.reason ?? undefined,
      oldValues: a.old_values ?? undefined,
      newValues: a.new_values ?? undefined,
      details: a.details ?? undefined,
    });
    auditBySample.set(a.sample_id, list);
  });

  const cubeSamples: CubeSample[] = (samplesRes.data ?? []).map((s) => ({
    id: s.id,
    cubeId: s.cube_id,
    projectId: s.project_id,
    contractorOrgId: s.contractor_org_id,
    contractorOrgName: s.contractor_org_name,
    rfiId: s.rfi_id ?? undefined,
    rfiNumber: s.rfi_number ?? undefined,
    noRfiFlag: s.no_rfi_flag,
    wbsNodeId: s.wbs_node_id ?? undefined,
    wbsPath: s.wbs_path,
    element: s.element,
    subLocation: s.sub_location,
    grade: s.grade,
    fck: Number(s.fck),
    pourVolumeM3: Number(s.pour_volume_m3),
    mixSource: s.mix_source,
    supplierName: s.supplier_name,
    challanNo: s.challan_no,
    cementType: s.cement_type,
    castingAt: s.casting_at,
    slumpMm: s.slump_mm != null ? Number(s.slump_mm) : undefined,
    labType: s.lab_type,
    cubeLabels: s.cube_labels ?? [],
    castingPhoto: s.casting_photo
      ? hydrateAttachment(s.casting_photo as RfiAttachment, signedMap)
      : undefined,
    status: s.status,
    tags: s.tags ?? [],
    due7d: s.due_7d,
    due14d: s.due_14d,
    due28d: s.due_28d,
    createdByPersonId: s.created_by_person_id ?? undefined,
    createdByName: s.created_by_name,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
    results: resultsBySample.get(s.id) ?? [],
    evaluations: evalsBySample.get(s.id) ?? [],
    investigations: invBySample.get(s.id) ?? [],
    auditLog: auditBySample.get(s.id) ?? [],
  }));

  return { cubeSettings, cubeSamples };
}

export async function syncCubeSampleToSupabase(
  sample: CubeSample
): Promise<{ ok: boolean; error?: string; cubeId?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: true };

  const { data: sampleRow, error: sampleErr } = await supabase
    .from("cube_samples")
    .upsert({
      id: sample.id,
      cube_id: sample.cubeId,
      project_id: sample.projectId,
      contractor_org_id: sample.contractorOrgId,
      contractor_org_name: sample.contractorOrgName,
      rfi_id: sample.rfiId ?? null,
      rfi_number: sample.rfiNumber ?? null,
      no_rfi_flag: sample.noRfiFlag,
      wbs_node_id: sample.wbsNodeId ?? null,
      wbs_path: sample.wbsPath,
      element: sample.element,
      sub_location: sample.subLocation,
      grade: sample.grade,
      fck: sample.fck,
      pour_volume_m3: sample.pourVolumeM3,
      mix_source: sample.mixSource,
      supplier_name: sample.supplierName,
      challan_no: sample.challanNo,
      cement_type: sample.cementType,
      casting_at: sample.castingAt,
      slump_mm: sample.slumpMm ?? null,
      lab_type: sample.labType,
      cube_labels: sample.cubeLabels ?? [],
      casting_photo: sample.castingPhoto
        ? sanitizeAttachmentForDb(sample.castingPhoto)
        : null,
      status: sample.status,
      tags: sample.tags,
      due_7d: sample.due7d,
      due_14d: sample.due14d,
      due_28d: sample.due28d,
      created_by_person_id: sample.createdByPersonId ?? null,
      created_by_name: sample.createdByName,
      created_at: sample.createdAt,
      updated_at: sample.updatedAt,
    })
    .select("cube_id")
    .maybeSingle();

  if (sampleErr) {
    console.error("Supabase cube_samples upsert error:", sampleErr.message);
    return { ok: false, error: sampleErr.message };
  }

  for (const res of sample.results) {
    const { error: resErr } = await supabase.from("cube_results").upsert(
      {
        id: res.id,
        sample_id: sample.id,
        age_days: res.ageDays,
        test_date: res.testDate,
        average_mpa: res.averageMpa,
        is_valid: res.isValid,
        is_late: res.isLate,
        lab_type: res.labType,
        attachments: res.attachments.map(sanitizeAttachmentForDb),
        entered_by_person_id: res.enteredByPersonId ?? null,
        entered_by_name: res.enteredByName,
        is_locked: res.isLocked,
      },
      { onConflict: "sample_id,age_days" }
    );
    if (resErr) {
      console.error("Supabase cube_results upsert error:", resErr.message);
      return { ok: false, error: resErr.message };
    }

    if (res.specimens.length > 0) {
      const { error: specErr } = await supabase.from("cube_specimens").upsert(
        res.specimens.map((sp) => ({
          result_id: res.id,
          cube_no: sp.cubeNo,
          load_kn: sp.loadKn ?? null,
          size_mm: sp.sizeMm,
          weight_kg: sp.weightKg ?? null,
          strength_mpa: sp.strengthMpa,
        })),
        { onConflict: "result_id,cube_no" }
      );
      if (specErr) {
        console.error("Supabase cube_specimens upsert error:", specErr.message);
        return { ok: false, error: specErr.message };
      }
    }
  }

  if (sample.evaluations.length > 0) {
    const { error: evalErr } = await supabase.from("cube_evaluations").upsert(
      sample.evaluations.map((ev) => ({
        id: ev.id,
        sample_id: sample.id,
        eval_scope: ev.evalScope,
        group_sample_ids: ev.groupSampleIds,
        rule_version: ev.ruleVersion,
        required_limit_mpa: ev.requiredLimitMpa,
        actual_mean_mpa: ev.actualMeanMpa,
        outcome: ev.outcome,
        notes: ev.notes ?? null,
        evaluated_at: ev.evaluatedAt,
      }))
    );
    if (evalErr) {
      console.error("Supabase cube_evaluations upsert error:", evalErr.message);
      return { ok: false, error: evalErr.message };
    }
  }

  for (const inv of sample.investigations) {
    const { error: invErr } = await supabase.from("cube_investigations").upsert({
      id: inv.id,
      sample_id: sample.id,
      investigation_type: inv.investigationType,
      ordered_by_person_id: inv.orderedByPersonId ?? null,
      ordered_by_name: inv.orderedByName,
      order_reason: inv.orderReason,
      ordered_at: inv.orderedAt,
      core_values: inv.coreValues,
      core_mean_mpa: inv.coreMeanMpa ?? null,
      core_passed: inv.corePassed ?? null,
      core_report: inv.coreReport ? sanitizeAttachmentForDb(inv.coreReport) : null,
      final_decision: inv.finalDecision ?? null,
      final_reason: inv.finalReason ?? null,
      consultant_advice: inv.consultantAdvice
        ? sanitizeAttachmentForDb(inv.consultantAdvice)
        : null,
      decided_by_name: inv.decidedByName ?? null,
      decided_at: inv.decidedAt ?? null,
      is_locked: inv.isLocked,
    });
    if (invErr) {
      console.error("Supabase cube_investigations upsert error:", invErr.message);
      return { ok: false, error: invErr.message };
    }
  }

  return { ok: true, cubeId: sampleRow?.cube_id ?? sample.cubeId };
}

export async function syncCubeSamplesBatchToSupabase(
  samples: CubeSample[]
): Promise<{ ok: boolean; error?: string }> {
  for (const s of samples) {
    const res = await syncCubeSampleToSupabase(s);
    if (!res.ok) return res;
  }
  return { ok: true };
}

export async function insertCubeAuditEventToSupabase(
  evt: CubeAuditEvent
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: true };
  const { error } = await supabase.from("cube_audit_events").insert({
    id: evt.id,
    sample_id: evt.sampleId,
    event_type: evt.eventType,
    actor_id: evt.actorId ?? null,
    actor_name: evt.actorName,
    actor_role: evt.actorRole,
    server_time: evt.serverTime,
    reason: evt.reason ?? null,
    old_values: evt.oldValues ?? null,
    new_values: evt.newValues ?? null,
    details: evt.details ?? null,
  });
  if (error) {
    console.error("Supabase cube_audit_events insert error:", error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function syncCubeSettingsToSupabase(
  settings: CubeSettings
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: true };
  const { error } = await supabase.from("cube_settings").upsert(
    {
      id: settings.id,
      project_id: settings.projectId,
      cube_size_mm: settings.cubeSizeMm,
      target_7d_pct: settings.target7dPct,
      target14d_pct: settings.target14dPct,
      grouping_mode: settings.groupingMode,
      rule_version: settings.ruleVersion,
      labs: settings.labs,
      sigma_overrides: settings.sigmaOverrides,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "project_id" }
  );
  if (error) {
    console.error("Supabase cube_settings upsert error:", error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
