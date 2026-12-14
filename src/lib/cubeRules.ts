import type {
  CubeAgeDays,
  CubeEvaluation,
  CubeResult,
  CubeSample,
  CubeSettings,
  CubeSpecimen,
} from "./types";

export const CUBE_RULE_VERSION = "IS456-2000-v1";

export const CONCRETE_GRADES: { grade: string; fck: number; sigma: number }[] = [
  { grade: "M10", fck: 10, sigma: 3.5 },
  { grade: "M15", fck: 15, sigma: 3.5 },
  { grade: "M20", fck: 20, sigma: 4.0 },
  { grade: "M25", fck: 25, sigma: 4.0 },
  { grade: "M30", fck: 30, sigma: 5.0 },
  { grade: "M35", fck: 35, sigma: 5.0 },
  { grade: "M40", fck: 40, sigma: 5.0 },
  { grade: "M45", fck: 45, sigma: 5.0 },
  { grade: "M50", fck: 50, sigma: 5.0 },
  { grade: "M60", fck: 60, sigma: 5.0 },
];

export function getGradeSpec(grade: string): { fck: number; sigma: number } {
  const found = CONCRETE_GRADES.find((g) => g.grade === grade);
  if (found) return { fck: found.fck, sigma: found.sigma };
  const parsed = Number(grade.replace(/[^0-9]/g, "")) || 25;
  const sigma = parsed <= 15 ? 3.5 : parsed <= 25 ? 4.0 : 5.0;
  return { fck: parsed, sigma };
}

/** R2: Round to nearest 0.5 MPa */
export function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

/** R2: Cube strength (MPa) = load (kN) * 1000 / loaded area (mm2), rounded to 0.5 */
export function computeCubeStrengthMpa(loadKn: number, sizeMm: number): number {
  const area = sizeMm * sizeMm;
  if (area <= 0) return 0;
  return roundToHalf((loadKn * 1000) / area);
}

const PROJECT_TIMEZONE = "Asia/Kolkata";

/** Convert an ISO timestamp or epoch ms to YYYY-MM-DD in the project timezone */
export function toProjectDateStr(
  dateInput: string | number | Date,
  timeZone: string = PROJECT_TIMEZONE
): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput).slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(d);
}

/** R4: Due date = casting date + 7, 14, or 28 calendar days */
export function computeDueDateIso(castingAtIso: string, ageDays: CubeAgeDays): string {
  const baseStr = toProjectDateStr(castingAtIso);
  const [y, m, day] = baseStr.split("-").map(Number);
  const d = new Date(Date.UTC(y, (m || 1) - 1, day || 1, 12, 0, 0));
  d.setUTCDate(d.getUTCDate() + ageDays);
  return d.toISOString();
}

export function isSameOrAfterCalendarDay(testIso: string, dueIso: string): boolean {
  const t = toProjectDateStr(testIso);
  const d = toProjectDateStr(dueIso);
  return t >= d;
}

export function isLateTestEntry(testIso: string, dueIso: string): boolean {
  return toProjectDateStr(testIso) > toProjectDateStr(dueIso);
}

/** R3: Sample result = average of 3 cubes; if any cube differs from average by > 15%, Invalid */
export function evaluateThreeCubeSpecimens(specimens: CubeSpecimen[]): {
  averageMpa: number;
  isValid: boolean;
  maxDeviationPct: number;
} {
  if (specimens.length !== 3) {
    return { averageMpa: 0, isValid: false, maxDeviationPct: 100 };
  }
  const sum = specimens.reduce((acc, s) => acc + s.strengthMpa, 0);
  const averageMpa = Math.round((sum / 3) * 100) / 100;
  if (averageMpa <= 0) {
    return { averageMpa: 0, isValid: false, maxDeviationPct: 100 };
  }
  let maxDeviationPct = 0;
  for (const s of specimens) {
    const dev = Math.abs(s.strengthMpa - averageMpa) / averageMpa;
    if (dev > maxDeviationPct) maxDeviationPct = dev;
  }
  return {
    averageMpa,
    isValid: maxDeviationPct <= 0.15,
    maxDeviationPct: Math.round(maxDeviationPct * 1000) / 10,
  };
}

/** Evaluate 7-day, 14-day, or 28-day individual result */
export function evaluateAgeResult(params: {
  sample: CubeSample;
  result: CubeResult;
  settings: CubeSettings;
}): {
  outcome: "Low" | "Target Met" | "Provisional" | "Failed" | "Invalid";
  evaluation: Omit<CubeEvaluation, "id">;
  addLowTag: boolean;
} {
  const { sample, result, settings } = params;
  const nowIso = new Date().toISOString();

  if (!result.isValid) {
    return {
      outcome: "Invalid",
      addLowTag: false,
      evaluation: {
        sampleId: sample.id,
        evalScope:
          result.ageDays === 7
            ? "7d"
            : result.ageDays === 14
            ? "14d"
            : "28d_individual",
        groupSampleIds: [sample.id],
        ruleVersion: settings.ruleVersion || CUBE_RULE_VERSION,
        requiredLimitMpa: sample.fck,
        actualMeanMpa: result.averageMpa,
        outcome: "Invalid (>15% cube variance, R3)",
        notes: "One or more cubes differ from sample average by more than 15%.",
        evaluatedAt: nowIso,
      },
    };
  }

  if (result.ageDays === 7 || result.ageDays === 14) {
    const pct =
      result.ageDays === 7 ? settings.target7dPct : settings.target14dPct;
    const limit = roundToHalf((sample.fck * pct) / 100);
    const met = result.averageMpa >= limit;
    return {
      outcome: met ? "Target Met" : "Low",
      addLowTag: !met,
      evaluation: {
        sampleId: sample.id,
        evalScope: result.ageDays === 7 ? "7d" : "14d",
        groupSampleIds: [sample.id],
        ruleVersion: settings.ruleVersion || CUBE_RULE_VERSION,
        requiredLimitMpa: limit,
        actualMeanMpa: result.averageMpa,
        outcome: met ? "Target Met" : "Strength not yet achieved",
        notes: `${result.ageDays}-day target is ${pct}% of M${sample.fck} (${limit} MPa).`,
        evaluatedAt: nowIso,
      },
    };
  }

  // 28-day individual check (R6: result >= fck - 3)
  const limit28Ind = sample.fck - 3;
  const passedInd = result.averageMpa >= limit28Ind;
  return {
    outcome: passedInd ? "Provisional" : "Failed",
    addLowTag: false,
    evaluation: {
      sampleId: sample.id,
      evalScope: "28d_individual",
      groupSampleIds: [sample.id],
      ruleVersion: settings.ruleVersion || CUBE_RULE_VERSION,
      requiredLimitMpa: limit28Ind,
      actualMeanMpa: result.averageMpa,
      outcome: passedInd ? "Individual Check Passed (Provisional)" : "Failed (< fck - 3)",
      notes: `R6 limit: ${limit28Ind} MPa (fck - 3).`,
      evaluatedAt: nowIso,
    },
  };
}

/** R7, R8, R9, R10, R11: Group & Small-Pour 28-day acceptance check */
export function evaluateGroupOrSmallPour(params: {
  samplesInProject: CubeSample[];
  grade: string;
  supplierName: string;
  settings: CubeSettings;
}): {
  passedSampleIds: string[];
  failedSampleIds: string[];
  evaluations: Omit<CubeEvaluation, "id">[];
} {
  const { samplesInProject, grade, supplierName, settings } = params;
  const { fck, sigma: defaultSigma } = getGradeSpec(grade);
  const sigma = settings.sigmaOverrides[grade] ?? defaultSigma;
  const nowIso = new Date().toISOString();

  // R10: Group by project, grade, and supplier, in casting order
  const groupCandidates = samplesInProject
    .filter(
      (s) =>
        s.grade === grade &&
        s.supplierName.trim().toLowerCase() === supplierName.trim().toLowerCase()
    )
    .sort((a, b) => new Date(a.castingAt).getTime() - new Date(b.castingAt).getTime());

  const valid28 = groupCandidates.filter((s) => {
    const r28 = s.results.find((r) => r.ageDays === 28);
    return (
      r28 &&
      r28.isValid &&
      s.status !== "Core test" &&
      s.status !== "Final review"
    );
  });

  const passedSampleIds: string[] = [];
  const failedSampleIds: string[] = [];
  const evaluations: Omit<CubeEvaluation, "id">[] = [];

  // R9: Small pour <= 30 m3 with fewer than 4 samples
  if (valid28.length > 0 && valid28.length < 4) {
    const allSmallPour = valid28.every((s) => s.pourVolumeM3 <= 30);
    if (allSmallPour) {
      const avgs = valid28.map(
        (s) => s.results.find((r) => r.ageDays === 28)!.averageMpa
      );
      const mean = Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 100) / 100;
      const limitMean = fck + 4;
      const eachOk = avgs.every((v) => v >= fck - 2);
      const ok = mean >= limitMean && eachOk;
      const ids = valid28.map((s) => s.id);
      if (ok) passedSampleIds.push(...ids);
      else failedSampleIds.push(...ids);
      for (const s of valid28) {
        evaluations.push({
          sampleId: s.id,
          evalScope: "28d_small_pour",
          groupSampleIds: ids,
          ruleVersion: settings.ruleVersion || CUBE_RULE_VERSION,
          requiredLimitMpa: limitMean,
          actualMeanMpa: mean,
          outcome: ok ? "Passed (Small Pour R9)" : "Failed (Small Pour R9)",
          notes: `R9: mean >= ${limitMean} MPa and each >= ${fck - 2} MPa.`,
          evaluatedAt: nowIso,
        });
      }
      return { passedSampleIds, failedSampleIds, evaluations };
    }
  }

  // R7 & R8: Non-overlapping groups of 4 consecutive samples (only evaluate chunks with pending Provisional samples)
  const limitGroup = Math.max(fck + 3, roundToHalf(fck + 0.825 * sigma));
  for (let i = 0; i + 4 <= valid28.length; i += 4) {
    const chunk = valid28.slice(i, i + 4);
    const hasPendingInChunk = chunk.some((s) => s.status === "Provisional");
    if (!hasPendingInChunk) continue;
    const avgs = chunk.map(
      (s) => s.results.find((r) => r.ageDays === 28)!.averageMpa
    );
    const mean = Math.round((avgs.reduce((a, b) => a + b, 0) / 4) * 100) / 100;
    const allIndOk = avgs.every((v) => v >= fck - 3);
    const ok = mean >= limitGroup && allIndOk;
    const ids = chunk.map((s) => s.id);
    if (ok) passedSampleIds.push(...ids);
    else failedSampleIds.push(...ids);

    for (const s of chunk) {
      evaluations.push({
        sampleId: s.id,
        evalScope: "28d_group",
        groupSampleIds: ids,
        ruleVersion: settings.ruleVersion || CUBE_RULE_VERSION,
        requiredLimitMpa: limitGroup,
        actualMeanMpa: mean,
        outcome: ok ? "Passed (Group of 4, R7)" : "Failed (Group Mean R7/R11)",
        notes: `Group mean ${mean} MPa vs limit ${limitGroup} MPa (sigma=${sigma}).`,
        evaluatedAt: nowIso,
      });
    }
  }

  return { passedSampleIds, failedSampleIds, evaluations };
}

/** R12: Cores: at least 3. Average >= 85% of fck, each >= 75% of fck */
export function evaluateCoreStrengths(
  coreValues: number[],
  fck: number
): { passed: boolean; meanMpa: number; minRequiredMean: number; minRequiredEach: number } {
  if (coreValues.length < 3) {
    return {
      passed: false,
      meanMpa: 0,
      minRequiredMean: roundToHalf(0.85 * fck),
      minRequiredEach: roundToHalf(0.75 * fck),
    };
  }
  const meanMpa =
    Math.round(
      (coreValues.reduce((a, b) => a + b, 0) / coreValues.length) * 100
    ) / 100;
  const minRequiredMean = 0.85 * fck;
  const minRequiredEach = 0.75 * fck;
  const passed =
    meanMpa >= minRequiredMean && coreValues.every((v) => v >= minRequiredEach);
  return {
    passed,
    meanMpa,
    minRequiredMean: Math.round(minRequiredMean * 100) / 100,
    minRequiredEach: Math.round(minRequiredEach * 100) / 100,
  };
}

/** Compute live display status (Curing / Due / Overdue) for samples awaiting tests */
export function getSampleDueSummary(
  sample: CubeSample,
  nowMs: number = Date.now()
): {
  nextAge: CubeAgeDays | null;
  dueDateIso: string | null;
  isDueToday: boolean;
  isOverdue: boolean;
  displayStatus: CubeSample["status"];
} {
  if (
    sample.status === "Passed" ||
    sample.status === "Failed / Invalid" ||
    sample.status === "Core test" ||
    sample.status === "Final review"
  ) {
    return {
      nextAge: null,
      dueDateIso: null,
      isDueToday: false,
      isOverdue: false,
      displayStatus: sample.status,
    };
  }

  const has7 = sample.results.some((r) => r.ageDays === 7);
  const has28 = sample.results.some((r) => r.ageDays === 28);

  const nextAge: CubeAgeDays | null = !has7 ? 7 : !has28 ? 28 : null;
  if (!nextAge) {
    return {
      nextAge: null,
      dueDateIso: null,
      isDueToday: false,
      isOverdue: false,
      displayStatus: sample.status,
    };
  }

  const dueDateIso = nextAge === 7 ? sample.due7d : sample.due28d;
  const todayStr = toProjectDateStr(nowMs);
  const dueStr = toProjectDateStr(dueDateIso);

  const isOverdue = todayStr > dueStr;
  const isDueToday = todayStr === dueStr;
  const displayStatus: CubeSample["status"] = isOverdue
    ? "Overdue"
    : isDueToday
    ? "Due"
    : sample.status;

  return { nextAge, dueDateIso, isDueToday, isOverdue, displayStatus };
}
