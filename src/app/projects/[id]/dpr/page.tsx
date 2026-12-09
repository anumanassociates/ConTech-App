"use client";

import React, { use, useState } from "react";
import { AlertTriangle, Sparkles, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import {
  resolveInitialWbsSelection,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { listApprovedRfisByWbs } from "@/lib/modules/suiteHooks";

export default function DprPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    wbsNodes,
    rfis,
    dprEntries,
    currentUser,
    currentOrg,
    addDprEntry,
    verifyDprEntry,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [showAdd, setShowAdd] = useState(false);
  const [wbsSel, setWbsSel] = useState<WbsSelectionValue>(() =>
    resolveInitialWbsSelection(wbsNodes, id)
  );
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [weather, setWeather] = useState("Clear");
  const [workHoursLost, setWorkHoursLost] = useState("0");
  const [locationText, setLocationText] = useState("");
  const [qtyToday, setQtyToday] = useState("0");
  const [qtyCumulative, setQtyCumulative] = useState("0");
  const [plannedQtyToday, setPlannedQtyToday] = useState("0");
  const [unit, setUnit] = useState("cum");
  const [manpowerSummary, setManpowerSummary] = useState("");
  const [equipmentSummary, setEquipmentSummary] = useState("");
  const [materialSummary, setMaterialSummary] = useState("");
  const [testsRfisSummary, setTestsRfisSummary] = useState("");
  const [hindrancesSummary, setHindrancesSummary] = useState("");
  const [safetySummary, setSafetySummary] = useState("");
  const [nextDayPlan, setNextDayPlan] = useState("");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const isPmc =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "qc_lead" ||
    currentUser.role === "qc_inspector";

  const projectRfiHooks = listApprovedRfisByWbs({ rfis, projectId: id });
  const modalWbsHook = listApprovedRfisByWbs({
    rfis,
    projectId: id,
    wbsNodeId: wbsSel.wbsNodeId || undefined,
    dateUpTo: reportDate,
  });

  const handleAutoPopulateRfis = () => {
    const approvedText =
      modalWbsHook.approvedRfis.length > 0
        ? modalWbsHook.approvedRfis
            .map((r) => `${r.rfiNumber} R${r.revisionNo} (${r.activityName})`)
            .join("; ")
        : "No approved RFIs found for selected WBS date range.";
    const revokedWarn =
      modalWbsHook.revokedRfis.length > 0
        ? ` [WARNING: Revoked ${modalWbsHook.revokedRfis.map((x) => x.rfiNumber).join(", ")} — Pending R2]`
        : "";
    setTestsRfisSummary(`${approvedText}${revokedWarn}`);
  };

  const entries = dprEntries.filter(
    (d) => d.projectId === id && canUserSeeModuleRecord(d.contractorOrgId, currentUser)
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    addDprEntry({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      reportDate,
      weather,
      workHoursLost: Number(workHoursLost) || 0,
      wbsNodeId: wbsSel.wbsNodeId,
      wbsPath: wbsSel.wbsPath,
      locationText: locationText || wbsSel.wbsPath,
      qtyToday: Number(qtyToday) || 0,
      qtyCumulative: Number(qtyCumulative) || 0,
      unit,
      plannedQtyToday: Number(plannedQtyToday) || 0,
      manpowerSummary,
      equipmentSummary,
      materialSummary,
      testsRfisSummary,
      hindrancesSummary: hindrancesSummary || undefined,
      safetySummary: safetySummary || undefined,
      nextDayPlan: nextDayPlan || undefined,
      photosCount: 0,
      preparedBy: `${currentUser.firstName} ${currentUser.lastName}`,
      status: "Submitted",
      extraData,
    });
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={8}
          actionLabel={currentUser.role !== "client" ? "New DPR Entry" : undefined}
          onAction={() => setShowAdd(true)}
        />

        {projectRfiHooks.revokedRfis.length > 0 && (
          <div className="p-3.5 rounded-[8px] bg-[#FFDAD6] border border-[#BA1A1A]/40 text-xs text-[#93000A] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">RFI Revoked — Pending R2:</span>{" "}
              {projectRfiHooks.revokedRfis
                .map(
                  (r) =>
                    `${r.rfiNumber} (${r.discipline}${r.revokeReason ? `: ${r.revokeReason}` : ""})`
                )
                .join(" · ")}
              . Review affected DPR progress entries prior to billing certification.
            </div>
          </div>
        )}

        {projectRfiHooks.uninspectedHoldNodes.length > 0 && (
          <div className="p-3 rounded-[8px] bg-[#FEF3C7] border border-[#F59E0B]/40 text-xs text-[#78350F]">
            <strong>Hold Point Advisory:</strong> Open Hold-Point RFIs pending inspection approval:{" "}
            <span className="font-mono-tabular font-bold">
              {projectRfiHooks.uninspectedHoldNodes.slice(0, 6).join(", ")}
            </span>
          </div>
        )}

        <div className="space-y-3">
          {entries.map((d) => (
            <div
              key={d.id}
              className="bg-white border border-[#C4C5D7] rounded-[8px] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
                    {d.reportDate}
                  </span>
                  <span className="font-headline font-bold text-sm text-[#191C1E]">
                    {d.wbsPath || d.locationText}
                  </span>
                  <span className="text-xs text-[#434655]">
                    Weather: {d.weather} ({d.workHoursLost}h lost)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      d.status === "Verified"
                        ? "bg-[#DCFCE7] text-[#14532D]"
                        : "bg-[#FEF3C7] text-[#78350F]"
                    }`}
                  >
                    {d.status}
                  </span>
                  {isPmc && d.status !== "Verified" && (
                    <button
                      type="button"
                      onClick={() => verifyDprEntry(d.id)}
                      className="px-2.5 py-1 rounded bg-[#0037B0] text-white text-[11px] font-bold"
                    >
                      PMC Verify
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-[#ECEEF0]">
                <div>
                  <span className="text-[#747686] block font-bold">Qty (Planned / Today / Cum)</span>
                  <span className="font-mono-tabular font-bold text-[#191C1E]">
                    {d.plannedQtyToday} / {d.qtyToday} / {d.qtyCumulative} {d.unit}
                  </span>
                </div>
                <div>
                  <span className="text-[#747686] block font-bold">Manpower</span>
                  <span>{d.manpowerSummary || "—"}</span>
                </div>
                <div>
                  <span className="text-[#747686] block font-bold">Equipment</span>
                  <span>{d.equipmentSummary || "—"}</span>
                </div>
                <div>
                  <span className="text-[#747686] block font-bold">Materials</span>
                  <span>{d.materialSummary || "—"}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-[#434655]">
                <div>
                  <strong>Tests &amp; RFIs:</strong> {d.testsRfisSummary || "—"}
                </div>
                <div>
                  <strong>Next-Day Plan:</strong> {d.nextDayPlan || "—"}
                </div>
                <div>
                  <strong>Prepared / Verified:</strong> {d.preparedBy} / {d.verifiedBy ?? "Pending"}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-lg">Log Daily Progress Report (DPR)</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Weather (e.g. Clear / Rain)"
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Work hours lost"
                value={workHoursLost}
                onChange={(e) => setWorkHoursLost(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>

            <WbsCascadingSelector
              projectId={id}
              wbsNodes={wbsNodes}
              value={wbsSel}
              onChange={setWbsSel}
            />

            <div className="grid grid-cols-4 gap-2">
              <input
                type="number"
                placeholder="Planned Today"
                value={plannedQtyToday}
                onChange={(e) => setPlannedQtyToday(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Actual Today"
                value={qtyToday}
                onChange={(e) => setQtyToday(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Cumulative Qty"
                value={qtyCumulative}
                onChange={(e) => setQtyCumulative(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Unit (cum/m/sq.m)"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Location / Chainage"
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Manpower by category (e.g. Mason 8, Fitter 12)"
                value={manpowerSummary}
                onChange={(e) => setManpowerSummary(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Equipment (type, nos, working hrs)"
                value={equipmentSummary}
                onChange={(e) => setEquipmentSummary(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Material received & consumed"
                value={materialSummary}
                onChange={(e) => setMaterialSummary(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <div className="flex gap-1.5 items-center">
                <input
                  placeholder="Tests & RFIs done today"
                  value={testsRfisSummary}
                  onChange={(e) => setTestsRfisSummary(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
                <button
                  type="button"
                  onClick={handleAutoPopulateRfis}
                  title="Auto-populate from Approved RFIs for selected WBS"
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 rounded-[6px] bg-[#006A63] text-white text-[11px] font-bold"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Auto-Fill
                </button>
              </div>
              <input
                placeholder="Next-day plan"
                value={nextDayPlan}
                onChange={(e) => setNextDayPlan(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Hindrances faced (if any)"
                value={hindrancesSummary}
                onChange={(e) => setHindrancesSummary(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Safety summary / TBT"
                value={safetySummary}
                onChange={(e) => setSafetySummary(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>

            <DynamicModuleFields
              moduleNo={8}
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
                Submit DPR
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
