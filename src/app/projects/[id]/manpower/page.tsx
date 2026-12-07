"use client";

import React, { use, useState } from "react";
import { X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { computeManDays } from "@/lib/modules/calculations";
import { ManpowerLogRecord } from "@/lib/modules/types";

export default function ManpowerReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { projects, manpowerLogs, currentUser, currentOrg, addManpowerLog } = useApp();
  const project = projects.find((p) => p.id === id);

  const [showAdd, setShowAdd] = useState(false);
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [contractorName, setContractorName] = useState(currentOrg?.name ?? "");
  const [category, setCategory] = useState<ManpowerLogRecord["category"]>("Skilled");
  const [trade, setTrade] = useState("");
  const [plannedHeadcount, setPlannedHeadcount] = useState("30");
  const [actualHeadcount, setActualHeadcount] = useState("28");
  const [locationText, setLocationText] = useState("");
  const [workingHours, setWorkingHours] = useState("8");
  const [overtimeHours, setOvertimeHours] = useState("0");
  const [complianceExpirySummary, setComplianceExpirySummary] = useState("");
  const [skillCertSummary, setSkillCertSummary] = useState("");
  const [inductionStatus, setInductionStatus] =
    useState<ManpowerLogRecord["inductionStatus"]>("Done");
  const [productivitySummary, setProductivitySummary] = useState("");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const logs = manpowerLogs.filter(
    (m) => m.projectId === id && canUserSeeModuleRecord(m.contractorOrgId, currentUser)
  );
  const totalWorkers = logs.reduce((s, l) => s + l.actualHeadcount, 0);
  const totalManDays = logs.reduce((s, l) => s + l.manDays, 0);
  const previewManDays = computeManDays(
    Number(actualHeadcount),
    Number(workingHours),
    Number(overtimeHours)
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    addManpowerLog({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      logDate,
      contractorName: contractorName || currentOrg?.name || "Contractor",
      category,
      trade,
      plannedHeadcount: Number(plannedHeadcount) || 0,
      actualHeadcount: Number(actualHeadcount) || 0,
      locationText,
      workingHours: Number(workingHours) || 8,
      overtimeHours: Number(overtimeHours) || 0,
      complianceExpirySummary: complianceExpirySummary || undefined,
      skillCertSummary: skillCertSummary || undefined,
      inductionStatus,
      productivitySummary: productivitySummary || undefined,
      extraData,
    });
    setTrade("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={11}
          actionLabel="Log Daily Manpower"
          onAction={() => setShowAdd(true)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Logged Actual Headcount</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E] mt-1">
              {totalWorkers}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Auto-Computed Man-Days</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0] mt-1">
              {totalManDays}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Induction Compliance</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D] mt-1">
              {logs.filter((l) => l.inductionStatus === "Done").length}/{logs.length} Done
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                <th className="py-2.5 px-3">Date &amp; Contractor</th>
                <th className="py-2.5 px-3">Category &amp; Trade</th>
                <th className="py-2.5 px-3">Planned / Actual</th>
                <th className="py-2.5 px-3">Hours + OT</th>
                <th className="py-2.5 px-3">Man-Days (Auto)</th>
                <th className="py-2.5 px-3">Compliance &amp; Induction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF0]">
              {logs.map((m) => (
                <tr key={m.id} className="hover:bg-[#F7F9FB]">
                  <td className="py-3 px-3">
                    <div className="font-mono-tabular font-bold text-[#0037B0]">{m.logDate}</div>
                    <div className="text-[11px] font-bold text-[#191C1E]">{m.contractorName}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#191C1E]">{m.trade}</div>
                    <div className="text-[11px] text-[#434655]">
                      {m.category} · {m.locationText}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono-tabular">
                    {m.plannedHeadcount} / <strong>{m.actualHeadcount}</strong>
                  </td>
                  <td className="py-3 px-3 font-mono-tabular">
                    {m.workingHours}h + {m.overtimeHours}h OT
                  </td>
                  <td className="py-3 px-3 font-mono-tabular font-bold text-[#0037B0]">
                    {m.manDays}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        m.inductionStatus === "Done"
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : "bg-[#FEF3C7] text-[#78350F]"
                      }`}
                    >
                      Induction: {m.inductionStatus}
                    </span>
                    <div className="text-[10px] text-[#747686] mt-0.5">
                      {m.complianceExpirySummary ?? ""}
                    </div>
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
              <h2 className="font-headline font-bold text-lg">Log Daily Manpower</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="date"
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Contractor / Sub-contractor"
                value={contractorName}
                onChange={(e) => setContractorName(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ManpowerLogRecord["category"])
                }
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Skilled">Skilled</option>
                <option value="Semi-skilled">Semi-skilled</option>
                <option value="Unskilled">Unskilled</option>
                <option value="Staff">Staff</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Trade (Mason, Bar bender, Welder, Fitter...)"
                value={trade}
                onChange={(e) => setTrade(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                required
                placeholder="Work location / activity"
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-4 gap-2">
              <input
                type="number"
                placeholder="Planned"
                value={plannedHeadcount}
                onChange={(e) => setPlannedHeadcount(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Actual"
                value={actualHeadcount}
                onChange={(e) => setActualHeadcount(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Working hrs"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="OT hrs"
                value={overtimeHours}
                onChange={(e) => setOvertimeHours(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="p-2.5 rounded bg-[#E0F2FE] text-xs font-bold text-[#0369A1]">
              Auto Man-Days Preview: <span className="font-mono-tabular">{previewManDays}</span> man-days
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Labour licence / PF / ESIC expiry"
                value={complianceExpirySummary}
                onChange={(e) => setComplianceExpirySummary(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Skill certs (WPQ / Rigger)"
                value={skillCertSummary}
                onChange={(e) => setSkillCertSummary(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <select
                value={inductionStatus}
                onChange={(e) =>
                  setInductionStatus(
                    e.target.value as ManpowerLogRecord["inductionStatus"]
                  )
                }
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Done">Induction: Done</option>
                <option value="Pending">Induction: Pending</option>
              </select>
            </div>
            <input
              placeholder="Productivity (output per man-day)"
              value={productivitySummary}
              onChange={(e) => setProductivitySummary(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <DynamicModuleFields
              moduleNo={11}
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
                Save Manpower Log
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
