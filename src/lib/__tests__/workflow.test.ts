import { describe, expect, it } from "vitest";
import {
  canUserRevoke,
  canUserSeeRfi,
  canUserWithdraw,
  getActiveDelegator,
  validateRevisionForSubmit,
} from "../workflow";
import type {
  CompanyPerson,
  Delegation,
  RfiRecord,
  RfiRevision,
  SlaConfig,
  WbsNode,
} from "../types";

const SLA: SlaConfig = {
  assignmentHours: 4,
  reviewHours: 24,
  nearBreachHours: 2,
  noticePeriodHours: 24,
};

function makePerson(overrides: Partial<CompanyPerson> = {}): CompanyPerson {
  return {
    id: overrides.id ?? "u1",
    orgId: overrides.orgId ?? "org-1",
    employeeId: "E01",
    firstName: "Asha",
    lastName: "Patel",
    phone: "9999999999",
    email: "asha@example.com",
    designation: "Engineer",
    department: "QC",
    role: overrides.role ?? "employee",
    status: overrides.status ?? "Active",
    ...overrides,
  };
}

function makeRevision(overrides: Partial<RfiRevision> = {}): RfiRevision {
  return {
    revisionNo: 1,
    status: "Draft",
    wbsNodeId: "leaf-1",
    tower: "Tower A",
    floor: "L1",
    subLocation: "Grid A",
    element: "Slab",
    discipline: "Structure",
    templateId: "tpl-structure",
    activityName: "Structure Inspection",
    pointType: "Hold",
    workDescription: "Rebar checking before pour",
    drawingNumber: "STR-01 R1",
    requestedInspectionAt: "2026-12-03T12:00:00.000Z",
    siteContactName: "Ravi",
    siteContactPhone: "9999999999",
    selfCheckedBy: "Ravi",
    declarationAccepted: true,
    checklistAnswers: [],
    attachments: [
      {
        id: "a1",
        name: "photo.jpg",
        type: "image/jpeg",
        uploadedAt: "2026-12-01T10:00:00Z",
        uploadedBy: "Ravi",
      },
    ],
    isLocked: false,
    ...overrides,
  };
}

function makeRfi(overrides: Partial<RfiRecord> = {}): RfiRecord {
  return {
    id: "r1",
    rfiNumber: "RFI-001",
    projectId: "p1",
    contractorOrgId: "org-c1",
    contractorOrgName: "Apex Infra",
    currentRevision: 1,
    status: "Submitted",
    createdByPersonId: "c1",
    createdByName: "C1",
    revisions: [],
    auditLog: [],
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

describe("workflow", () => {
  it("validates notice period, WBS leaf eligibility, image proof, and R2 response", () => {
    const wbs: WbsNode[] = [
      { id: "root-1", projectId: "p1", parentId: null, depth: 1, sortOrder: 1, levelType: "Tower", name: "Tower A", code: "1", executionMode: "parallel", allowRfi: false },
      { id: "leaf-1", projectId: "p1", parentId: "root-1", depth: 2, sortOrder: 1, levelType: "Floor", name: "L1", code: "1.1", executionMode: "sequential" },
    ];
    const nowMs = new Date("2026-12-01T10:00:00.000Z").getTime();

    expect(validateRevisionForSubmit(makeRevision(), SLA, nowMs, wbs)).toEqual([]);

    const parentSelected = validateRevisionForSubmit(
      makeRevision({ wbsNodeId: "root-1" }),
      SLA,
      nowMs,
      wbs
    );
    expect(parentSelected.some((e) => e.includes("leaf level"))).toBe(true);

    const noNotice = validateRevisionForSubmit(
      makeRevision({ requestedInspectionAt: "2026-12-01T18:00:00.000Z" }),
      SLA,
      nowMs,
      wbs
    );
    expect(noNotice.some((e) => e.includes("24h project notice period"))).toBe(true);

    const noImage = validateRevisionForSubmit(
      makeRevision({ attachments: [] }),
      SLA,
      nowMs,
      wbs
    );
    expect(noImage.some((e) => e.includes("mandatory"))).toBe(true);

    const r2NoResp = validateRevisionForSubmit(
      makeRevision({ revisionNo: 2, resubmissionResponse: "" }),
      SLA,
      nowMs,
      wbs
    );
    expect(r2NoResp.some((e) => e.includes("Resubmission response"))).toBe(true);
  });

  it("enforces contractor isolation via role or modern isContractorScoped flag", () => {
    const rfi = makeRfi({ contractorOrgId: "org-c1" });
    const sameContractor = makePerson({ orgId: "org-c1", role: "employee" });
    const otherContractor = makePerson({ orgId: "org-c2", role: "employee" });

    expect(canUserSeeRfi(rfi, otherContractor, "employee", true)).toBe(false);
    expect(canUserSeeRfi(rfi, sameContractor, "employee", true)).toBe(true);
    expect(canUserSeeRfi(rfi, otherContractor, "employee", false)).toBe(true);
  });

  it("resolves active delegations and revoke/withdraw capabilities", () => {
    const lead = makePerson({ id: "lead", role: "employee" });
    const eng = makePerson({ id: "eng", role: "employee" });
    const delegations: Delegation[] = [
      { id: "d1", projectId: "p1", fromPersonId: "lead", toPersonId: "eng", startDate: "2026-12-01", endDate: "2026-12-10" },
    ];

    expect(getActiveDelegator("p1", "eng", delegations, [lead, eng], "2026-12-05")?.id).toBe("lead");
    expect(getActiveDelegator("p1", "eng", delegations, [lead, eng], "2026-12-12")).toBeNull();

    const approvedRfi = makeRfi({ status: "Approved" });
    expect(canUserRevoke(approvedRfi, "employee", false)).toBe(false);
    expect(canUserRevoke(approvedRfi, "employee", true)).toBe(true);

    const submittedRfi = makeRfi({ contractorOrgId: "org-1", status: "Submitted" });
    expect(canUserWithdraw(submittedRfi, makePerson({ orgId: "org-1" }))).toBe(true);
    expect(canUserWithdraw(submittedRfi, makePerson({ orgId: "org-2" }))).toBe(false);
  });
});
