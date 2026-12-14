import { describe, expect, it } from "vitest";
import { computeRfiSla, formatDuration } from "../sla";
import type { RfiRecord, SlaConfig } from "../types";

const CONFIG: SlaConfig = {
  assignmentHours: 4,
  reviewHours: 24,
  nearBreachHours: 2,
  noticePeriodHours: 24,
};

function makeRfi(overrides: Partial<RfiRecord> = {}): RfiRecord {
  return {
    id: "r1",
    rfiNumber: "RFI-001",
    projectId: "p1",
    contractorOrgId: "org-1",
    contractorOrgName: "Apex Infra",
    currentRevision: 1,
    status: "Submitted",
    createdByPersonId: "u1",
    createdByName: "U1",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    revisions: [
      {
        revisionNo: 1,
        status: "Submitted",
        submittedAt: "2026-12-01T08:00:00.000Z",
        assignedAt: "2026-12-01T10:00:00.000Z",
        tower: "T1",
        floor: "L1",
        subLocation: "S1",
        element: "Slab",
        discipline: "Structure",
        templateId: "t1",
        activityName: "Pour",
        pointType: "Hold",
        workDescription: "Check",
        drawingNumber: "D1",
        requestedInspectionAt: "2026-12-02T10:00:00.000Z",
        siteContactName: "A",
        siteContactPhone: "1",
        selfCheckedBy: "A",
        declarationAccepted: true,
        checklistAnswers: [],
        attachments: [],
        isLocked: true,
      },
    ],
    auditLog: [],
    ...overrides,
  };
}

describe("sla", () => {
  it("formats durations cleanly", () => {
    expect(formatDuration(90 * 60 * 1000)).toBe("01h 30m");
  });

  it("tracks assignment clock (ok, near_breach, breached)", () => {
    const rfi = makeRfi({ status: "Submitted" });
    // submittedAt = 08:00Z, due = 12:00Z
    expect(computeRfiSla(rfi, CONFIG, new Date("2026-12-01T09:00:00Z").getTime()).state).toBe("ok");
    expect(computeRfiSla(rfi, CONFIG, new Date("2026-12-01T11:00:00Z").getTime()).state).toBe("near_breach");
    expect(computeRfiSla(rfi, CONFIG, new Date("2026-12-01T13:00:00Z").getTime()).state).toBe("breached");
  });

  it("tracks review clock from max(requestedAt, assignedAt) and marks terminal states completed", () => {
    const assigned = makeRfi({ status: "In Review" });
    // max(2026-12-02T10:00Z, 2026-12-01T10:00Z) + 24h = 2026-12-03T10:00Z
    expect(computeRfiSla(assigned, CONFIG, new Date("2026-12-03T05:00:00Z").getTime()).state).toBe("ok");
    expect(computeRfiSla(assigned, CONFIG, new Date("2026-12-03T11:00:00Z").getTime()).state).toBe("breached");

    const approved = makeRfi({ status: "Approved" });
    expect(computeRfiSla(approved, CONFIG).clockType).toBe("Completed");
  });
});
