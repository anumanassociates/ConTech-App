"use client";

import React, { use, useState } from "react";
import { X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { QualityCheckRecord } from "@/lib/modules/types";

export default function QualityCheckPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    qualityChecks,
    currentUser,
    currentOrg,
    addQualityCheck,
    closeQualityNcr,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [showAdd, setShowAdd] = useState(false);
  const [activityOrMaterial, setActivityOrMaterial] = useState("");
  const [locationText, setLocationText] = useState("");
  const [testType, setTestType] = useState("Cube strength");
  const [applicableStandard, setApplicableStandard] = useState("IS 516 / IS 456");
  const [sampleId, setSampleId] = useState("");
  const [labType, setLabType] = useState("Site lab");
  const [resultValue, setResultValue] = useState("");
  const [acceptanceCriteria, setAcceptanceCriteria] = useState("");
  const [resultStatus, setResultStatus] =
    useState<QualityCheckRecord["resultStatus"]>("Pass");
  const [itpStage, setItpStage] =
    useState<QualityCheckRecord["itpStage"]>("Hold point");
  const [ncrRootCause, setNcrRootCause] = useState("");
  const [ncrCorrectiveAction, setNcrCorrectiveAction] = useState("");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const checks = qualityChecks.filter(
    (q) => q.projectId === id && canUserSeeModuleRecord(q.contractorOrgId, currentUser)
  );
  const passCount = checks.filter((c) => c.resultStatus === "Pass").length;
  const passRate = checks.length > 0 ? Math.round((passCount / checks.length) * 1000) / 10 : 100;
  const openNcrs = checks.filter((c) => c.ncrNo && !c.ncrClosureDate).length;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const isFail = resultStatus === "Fail";
    addQualityCheck({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      testId: `QC-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(
        qualityChecks.length + 1
      ).padStart(3, "0")}`,
      checkDate: new Date().toISOString().slice(0, 10),
      activityOrMaterial,
      locationText,
      testType,
      applicableStandard,
      sampleId: sampleId || `SMP-${qualityChecks.length + 1}`,
      labType,
      resultValue,
      acceptanceCriteria,
      resultStatus,
      itpStage,
      ncrNo: isFail ? `NCR-${String(qualityChecks.length + 10).padStart(3, "0")}` : undefined,
      ncrRootCause: isFail ? ncrRootCause : undefined,
      ncrCorrectiveAction: isFail ? ncrCorrectiveAction : undefined,
      verifiedBy: `${currentUser.firstName} ${currentUser.lastName}`,
      extraData,
    });
    setActivityOrMaterial("");
    setResultValue("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={6}
          actionLabel="Record Lab / Field Test"
          onAction={() => setShowAdd(true)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Total Tests Logged</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E] mt-1">
              {checks.length}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Test Pass Rate</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D] mt-1">
              {passRate}%
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Open NCRs</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#BA1A1A] mt-1">
              {openNcrs}
            </div>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                <th className="py-2.5 px-3">Test ID &amp; Date</th>
                <th className="py-2.5 px-3">Activity / Material</th>
                <th className="py-2.5 px-3">Test &amp; Standard</th>
                <th className="py-2.5 px-3">Result vs Acceptance</th>
                <th className="py-2.5 px-3">Status &amp; NCR</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF0]">
              {checks.map((q) => (
                <tr key={q.id} className="hover:bg-[#F7F9FB]">
                  <td className="py-3 px-3 font-mono-tabular">
                    <div className="font-bold text-[#0037B0]">{q.testId}</div>
                    <div className="text-[11px] text-[#434655]">{q.checkDate}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#191C1E]">{q.activityOrMaterial}</div>
                    <div className="text-[11px] text-[#434655]">
                      {q.locationText} · {q.itpStage}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold">{q.testType}</div>
                    <div className="text-[11px] text-[#434655]">
                      {q.applicableStandard} · {q.sampleId} ({q.labType})
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#191C1E]">{q.resultValue}</div>
                    <div className="text-[11px] text-[#747686]">Criteria: {q.acceptanceCriteria}</div>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        q.resultStatus === "Pass"
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : q.resultStatus === "Fail"
                          ? "bg-[#FFDAD6] text-[#93000A]"
                          : "bg-[#FEF3C7] text-[#78350F]"
                      }`}
                    >
                      {q.resultStatus}
                    </span>
                    {q.ncrNo && (
                      <div className="text-[11px] text-[#BA1A1A] font-bold mt-1">
                        {q.ncrNo}: {q.ncrClosureDate ? `Closed ${q.ncrClosureDate}` : "Open"}
                      </div>
                    )}
                    {q.extraData?.linkedRfiNumber && (
                      <div className="text-[10px] font-mono-tabular font-bold text-[#0037B0] mt-0.5">
                        Source RFI: {String(q.extraData.linkedRfiNumber)}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {q.ncrNo && !q.ncrClosureDate && (
                      <button
                        type="button"
                        onClick={() =>
                          closeQualityNcr(q.id, new Date().toISOString().slice(0, 10))
                        }
                        className="px-2.5 py-1 rounded bg-[#0037B0] text-white text-[11px] font-bold"
                      >
                        Close NCR
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-lg">Record Quality Check / Test</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Activity or Material"
                value={activityOrMaterial}
                onChange={(e) => setActivityOrMaterial(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                required
                placeholder="Location / Chainage"
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                required
                placeholder="Test type (e.g. Cube strength)"
                value={testType}
                onChange={(e) => setTestType(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Standard (IS 516 / IRC / MoRTH)"
                value={applicableStandard}
                onChange={(e) => setApplicableStandard(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Sample ID"
                value={sampleId}
                onChange={(e) => setSampleId(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                required
                placeholder="Result value (e.g. 31.2 MPa)"
                value={resultValue}
                onChange={(e) => setResultValue(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                required
                placeholder="Acceptance criteria"
                value={acceptanceCriteria}
                onChange={(e) => setAcceptanceCriteria(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <select
                value={labType}
                onChange={(e) => setLabType(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Site lab">Site lab</option>
                <option value="NABL lab">NABL lab</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={resultStatus}
                onChange={(e) =>
                  setResultStatus(e.target.value as QualityCheckRecord["resultStatus"])
                }
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Pass">Result: Pass</option>
                <option value="Fail">Result: Fail (Raises NCR)</option>
                <option value="Retest">Result: Retest</option>
              </select>
              <select
                value={itpStage}
                onChange={(e) =>
                  setItpStage(e.target.value as QualityCheckRecord["itpStage"])
                }
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Hold point">ITP: Hold point</option>
                <option value="Witness point">ITP: Witness point</option>
                <option value="Review point">ITP: Review point</option>
              </select>
            </div>
            {resultStatus === "Fail" && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded bg-[#FFDAD6]/40 border border-[#FCA5A5]">
                <input
                  required
                  placeholder="NCR Root Cause *"
                  value={ncrRootCause}
                  onChange={(e) => setNcrRootCause(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#FCA5A5] bg-white text-xs"
                />
                <input
                  required
                  placeholder="NCR Corrective Action *"
                  value={ncrCorrectiveAction}
                  onChange={(e) => setNcrCorrectiveAction(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#FCA5A5] bg-white text-xs"
                />
              </div>
            )}
            <DynamicModuleFields
              moduleNo={6}
              projectType={project.projectType ?? "commercial"}
              values={extraData}
              onChange={setExtraData}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save Test Result
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
