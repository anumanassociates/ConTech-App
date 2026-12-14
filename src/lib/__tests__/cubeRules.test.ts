import { describe, expect, it } from "vitest";
import {
  computeCubeStrengthMpa,
  computeDueDateIso,
  evaluateAgeResult,
  evaluateCoreStrengths,
  evaluateGroupOrSmallPour,
  evaluateThreeCubeSpecimens,
  getSampleDueSummary,
  isLateTestEntry,
  isSameOrAfterCalendarDay,
  roundToHalf,
  toProjectDateStr,
} from "../cubeRules";
import type { CubeSample, CubeSettings } from "../types";

const BASE_SETTINGS: CubeSettings = {
  id: "cs1",
  projectId: "p1",
  cubeSizeMm: 150,
  target7dPct: 70,
  target14dPct: 90,
  groupingMode: "Group of 4",
  ruleVersion: "IS456-2000-v1",
  labs: ["Site Lab", "3rd-Party Lab"],
  sigmaOverrides: {},
};

function makeSample(overrides: Partial<CubeSample> = {}): CubeSample {
  const castingAt = overrides.castingAt ?? "2026-12-01T10:00:00.000Z";
  return {
    id: overrides.id ?? "s1",
    projectId: "p1",
    cubeId: overrides.cubeId ?? "CUBE-0001",
    contractorOrgId: "org-1",
    contractorOrgName: "Apex Infra",
    noRfiFlag: false,
    wbsPath: "Tower A > Slab",
    element: "Slab",
    subLocation: "Grid A1",
    grade: "M30",
    fck: 30,
    pourVolumeM3: 24,
    mixSource: "RMC Supplier",
    supplierName: "UltraTech",
    challanNo: "CH-1",
    cementType: "OPC 53",
    castingAt,
    due7d: computeDueDateIso(castingAt, 7),
    due14d: computeDueDateIso(castingAt, 14),
    due28d: computeDueDateIso(castingAt, 28),
    labType: "Site Lab",
    status: "Curing",
    tags: [],
    results: [],
    evaluations: [],
    investigations: [],
    auditLog: [],
    createdByPersonId: "u1",
    createdByName: "Test QC",
    createdAt: castingAt,
    updatedAt: castingAt,
    ...overrides,
  };
}

describe("cubeRules", () => {
  it("rounds to nearest 0.5 MPa and computes cube compressive strength", () => {
    expect(roundToHalf(29.74)).toBe(29.5);
    expect(roundToHalf(29.76)).toBe(30);
    // 675 kN on 150x150 mm (22,500 mm2) = 30.0 MPa
    expect(computeCubeStrengthMpa(675, 150)).toBe(30);
    // 320 kN on 100x100 mm (10,000 mm2) = 32.0 MPa
    expect(computeCubeStrengthMpa(320, 100)).toBe(32);
  });

  it("handles IST project calendar dates safely across UTC midnight", () => {
    // 2026-12-01T20:00:00Z is 2026-12-02 01:30 IST
    const castingIso = "2026-12-01T20:00:00.000Z";
    expect(toProjectDateStr(castingIso)).toBe("2026-12-02");
    const due7 = computeDueDateIso(castingIso, 7);
    expect(toProjectDateStr(due7)).toBe("2026-12-09");
    expect(isSameOrAfterCalendarDay("2026-12-09T02:00:00+05:30", due7)).toBe(true);
    expect(isLateTestEntry("2026-12-09T22:00:00+05:30", due7)).toBe(false);
    expect(isLateTestEntry("2026-12-10T01:00:00+05:30", due7)).toBe(true);
  });

  it("validates +/- 15% specimen variation per IS 516 / IS 456", () => {
    const valid = evaluateThreeCubeSpecimens([
      { cubeNo: 1, sizeMm: 150, strengthMpa: 32 },
      { cubeNo: 2, sizeMm: 150, strengthMpa: 33 },
      { cubeNo: 3, sizeMm: 150, strengthMpa: 34 },
    ]);
    expect(valid.isValid).toBe(true);
    expect(valid.averageMpa).toBe(33);

    const invalid = evaluateThreeCubeSpecimens([
      { cubeNo: 1, sizeMm: 150, strengthMpa: 20 },
      { cubeNo: 2, sizeMm: 150, strengthMpa: 35 },
      { cubeNo: 3, sizeMm: 150, strengthMpa: 36 },
    ]);
    expect(invalid.isValid).toBe(false);
  });

  it("evaluates 7-day low strength tag and 28-day provisional/individual bounds", () => {
    const sample = makeSample({ grade: "M30" });
    const low7 = evaluateAgeResult({
      sample,
      settings: BASE_SETTINGS,
      result: {
        id: "r7",
        sampleId: sample.id,
        ageDays: 7,
        testDate: sample.due7d,
        labType: "Site Lab",
        enteredByPersonId: "u1",
        enteredByName: "QC",
        isLate: false,
        specimens: [],
        averageMpa: 18, // 60% of 30 < 70%
        isValid: true,
        attachments: [],
        isLocked: true,
      },
    });
    expect(low7.outcome).toBe("Low");
    expect(low7.addLowTag).toBe(true);

    const prov28 = evaluateAgeResult({
      sample,
      settings: BASE_SETTINGS,
      result: {
        id: "r28",
        sampleId: sample.id,
        ageDays: 28,
        testDate: sample.due28d,
        labType: "Site Lab",
        enteredByPersonId: "u1",
        enteredByName: "QC",
        isLate: false,
        specimens: [],
        averageMpa: 35,
        isValid: true,
        attachments: [],
        isLocked: true,
      },
    });
    expect(prov28.outcome).toBe("Provisional");
  });

  it("applies R9 small pour and R7 group-of-4 evaluation without re-evaluating closed chunks", () => {
    const s1 = makeSample({
      id: "s1",
      cubeId: "CB-001",
      pourVolumeM3: 20,
      status: "Provisional",
      results: [
        {
          id: "r1",
          sampleId: "s1",
          ageDays: 28,
          testDate: "2026-12-29T12:00:00Z",
          labType: "Site Lab",
          enteredByPersonId: "u1",
          enteredByName: "QC",
          isLate: false,
          specimens: [],
          averageMpa: 35,
          isValid: true,
          attachments: [],
          isLocked: true,
        },
      ],
    });
    const smallPour = evaluateGroupOrSmallPour({
      samplesInProject: [s1],
      grade: "M30",
      supplierName: "UltraTech",
      settings: BASE_SETTINGS,
    });
    expect(smallPour.passedSampleIds).toEqual(["s1"]);

    // Group of 8: first 4 already Passed, next 4 are Provisional -> only second chunk is evaluated
    const makeGroupMember = (idx: number, status: CubeSample["status"], avg: number) =>
      makeSample({
        id: `g${idx}`,
        cubeId: `CUBE-000${idx}`,
        pourVolumeM3: 60,
        castingAt: `2026-12-0${idx}T10:00:00Z`,
        status,
        results: [
          {
            id: `rg${idx}`,
            sampleId: `g${idx}`,
            ageDays: 28,
            testDate: "2026-12-29T12:00:00Z",
            labType: "Site Lab",
            enteredByPersonId: "u1",
            enteredByName: "QC",
            isLate: false,
            specimens: [],
            averageMpa: avg,
            isValid: true,
            attachments: [],
            isLocked: true,
          },
        ],
      });

    const projectSamples = [
      makeGroupMember(1, "Passed", 36),
      makeGroupMember(2, "Passed", 36),
      makeGroupMember(3, "Passed", 36),
      makeGroupMember(4, "Passed", 36),
      makeGroupMember(5, "Provisional", 35),
      makeGroupMember(6, "Provisional", 35),
      makeGroupMember(7, "Provisional", 35),
      makeGroupMember(8, "Provisional", 35),
    ];

    const grp = evaluateGroupOrSmallPour({
      samplesInProject: projectSamples,
      grade: "M30",
      supplierName: "UltraTech",
      settings: BASE_SETTINGS,
    });
    expect(grp.passedSampleIds).toEqual(["g5", "g6", "g7", "g8"]);
  });

  it("evaluates core test acceptance (R12) and live due/overdue status", () => {
    expect(evaluateCoreStrengths([26, 27, 25], 30).passed).toBe(true);
    expect(evaluateCoreStrengths([21, 27, 28], 30).passed).toBe(false); // 21 < 22.5 (75%)

    const sample = makeSample();
    const dueTime = new Date(sample.due7d).getTime();
    expect(getSampleDueSummary(sample, dueTime).displayStatus).toBe("Due");
    expect(getSampleDueSummary(sample, dueTime + 2 * 86400 * 1000).displayStatus).toBe(
      "Overdue"
    );
  });
});
