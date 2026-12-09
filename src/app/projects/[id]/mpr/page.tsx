"use client";

import React, { use, useState } from "react";
import { FileDown, Sparkles } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { getCurrencyMeta } from "@/lib/global/currencyAndTax";

export default function MprReportsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { projects, mprReports, currentUser, compileMonthlyMpr, updateMprReport } =
    useApp();
  const project = projects.find((p) => p.id === id);

  const [monthInput, setMonthInput] = useState(
    new Date().toISOString().slice(0, 7)
  );
  const [selectedMprId, setSelectedMprId] = useState<string>("");

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const curSymbol = getCurrencyMeta(project.currency).symbol;
  const reports = mprReports.filter((m) => m.projectId === id);
  const active = reports.find((r) => r.id === selectedMprId) ?? reports[0];

  const handleCompile = () => {
    const created = compileMonthlyMpr(id, monthInput);
    setSelectedMprId(created.id);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={9}
          extraActions={
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="month"
                value={monthInput}
                onChange={(e) => setMonthInput(e.target.value)}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-mono-tabular"
              />
              <button
                type="button"
                onClick={handleCompile}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#006A63] hover:bg-[#00554f] text-white text-xs font-bold"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Auto-Compile Monthly MPR
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold"
              >
                <FileDown className="w-3.5 h-3.5" />
                Export PDF
              </button>
            </div>
          }
        />

        {reports.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {reports.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedMprId(r.id)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                  active?.id === r.id
                    ? "bg-[#0037B0] text-white border-[#0037B0]"
                    : "bg-white text-[#434655] border-[#C4C5D7]"
                }`}
              >
                {r.reportingMonth} · {r.status}
              </button>
            ))}
          </div>
        )}

        {active ? (
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEEF0]">
              <div>
                <h2 className="font-headline font-bold text-xl text-[#191C1E]">
                  Monthly Progress Report — {active.reportingMonth}
                </h2>
                <p className="text-xs text-[#434655] mt-0.5">{active.executiveSummary}</p>
              </div>
              <select
                value={active.status}
                onChange={(e) =>
                  updateMprReport(active.id, {
                    status: e.target.value as typeof active.status,
                  })
                }
                className="px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs font-bold bg-[#F7F9FB]"
              >
                <option value="Draft">Draft</option>
                <option value="Submitted">Submitted</option>
                <option value="Verified">PMC Verified</option>
              </select>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-3.5 rounded-[6px] bg-[#F7F9FB] border border-[#E2E4EC]">
                <div className="text-[11px] font-bold text-[#747686]">Physical Progress</div>
                <div className="font-mono-tabular text-lg font-bold text-[#0037B0] mt-1">
                  {active.actualPhysicalPct}% vs {active.plannedPhysicalPct}%
                </div>
                <div className="text-[11px] text-[#434655]">
                  Variance: {active.scheduleVariancePct}%
                </div>
              </div>
              <div className="p-3.5 rounded-[6px] bg-[#F7F9FB] border border-[#E2E4EC]">
                <div className="text-[11px] font-bold text-[#747686]">Financial Progress</div>
                <div className="font-mono-tabular text-sm font-bold text-[#191C1E] mt-1">
                  Billed: {curSymbol}{active.billedAmount.toLocaleString()}
                </div>
                <div className="text-[11px] text-[#15803D]">
                  Certified: {curSymbol}{active.certifiedAmount.toLocaleString()} · Paid: {curSymbol}
                  {active.paidAmount.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 rounded-[6px] bg-[#F7F9FB] border border-[#E2E4EC]">
                <div className="text-[11px] font-bold text-[#747686]">Cost-to-Complete Forecast</div>
                <div className="font-mono-tabular text-lg font-bold text-[#191C1E] mt-1">
                  {curSymbol}{active.costToComplete.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 rounded-[6px] bg-[#F7F9FB] border border-[#E2E4EC]">
                <div className="text-[11px] font-bold text-[#747686]">RFI &amp; Quality</div>
                <div className="text-xs font-bold text-[#191C1E] mt-1">{active.rfiSummary}</div>
                <div className="text-[11px] text-[#434655]">{active.qualitySummary}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded border border-[#ECEEF0] space-y-1">
                <div className="font-bold text-[#0037B0]">Safety, Manpower &amp; Hindrances</div>
                <div><strong>Safety:</strong> {active.safetySummary}</div>
                <div><strong>Manpower:</strong> {active.manpowerEquipmentSummary}</div>
                <div><strong>Hindrances:</strong> {active.hindranceSummary}</div>
                <div><strong>Material Reconciliation:</strong> {active.materialReconciliation}</div>
              </div>
              <div className="p-3.5 rounded border border-[#ECEEF0] space-y-1">
                <div className="font-bold text-[#006A63]">Look-Ahead, Risks &amp; Client Decisions</div>
                <div><strong>Milestones:</strong> {active.milestonesSummary}</div>
                <div><strong>3-Month Look-Ahead:</strong> {active.threeMonthLookahead}</div>
                <div><strong>Risks:</strong> {active.riskHighlights}</div>
                <div className="text-[#BA1A1A]">
                  <strong>Issues Needing Client Decision:</strong> {active.issuesNeedingClient}
                </div>
              </div>
            </div>

            <DynamicModuleFields
              moduleNo={9}
              projectType={project.projectType ?? "commercial"}
              values={active.extraData}
              onChange={(next) => updateMprReport(active.id, { extraData: next })}
            />
          </div>
        ) : (
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-8 text-center text-xs text-[#747686]">
            No MPR reports compiled yet. Click &quot;Auto-Compile Monthly MPR&quot; above.
          </div>
        )}
      </div>
    </WebShell>
  );
}
