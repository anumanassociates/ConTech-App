"use client";

import React, { use, useState } from "react";
import { X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { computeFidicTimeBarStatus } from "@/lib/modules/calculations";
import { HindranceRecord } from "@/lib/modules/types";

const HINDRANCE_CATEGORIES = [
  "Land / ROW",
  "Utility",
  "Forest or tree clearance",
  "Drawing delay",
  "Client decision",
  "Statutory approval",
  "Weather",
  "Material supply",
  "Traffic",
  "Contractor-cause",
];

export default function HindrancesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    hindrances,
    currentUser,
    currentOrg,
    addHindrance,
    updateHindranceStatus,
    markHindranceFidicNotice,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [showAdd, setShowAdd] = useState(false);
  const [category, setCategory] = useState("Utility");
  const [locationText, setLocationText] = useState("");
  const [wbsPath, setWbsPath] = useState("");
  const [daysLost, setDaysLost] = useState("3");
  const [responsibleParty, setResponsibleParty] =
    useState<HindranceRecord["responsibleParty"]>("Third party");
  const [description, setDescription] = useState("");
  const [criticalPathImpact, setCriticalPathImpact] = useState(false);
  const [eotOrCostClaim, setEotOrCostClaim] = useState("");
  const [actionTaken, setActionTaken] = useState("");
  const [linkedLetterRef, setLinkedLetterRef] = useState("");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const list = hindrances.filter(
    (h) => h.projectId === id && canUserSeeModuleRecord(h.contractorOrgId, currentUser)
  );
  const totalDaysLost = list.reduce((s, h) => s + (h.daysLost || 0), 0);
  const openCount = list.filter((h) => h.status !== "Resolved").length;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    addHindrance({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      hindranceNo: `HIN-${String(hindrances.length + 5).padStart(3, "0")}`,
      raisedDate: today,
      category,
      locationText,
      wbsPath: wbsPath || undefined,
      startDate: today,
      daysLost: Number(daysLost) || 0,
      responsibleParty,
      description,
      criticalPathImpact,
      eotOrCostClaim: eotOrCostClaim || undefined,
      actionTaken: actionTaken || undefined,
      status: "Open",
      linkedLetterRef: linkedLetterRef || undefined,
      extraData,
    });
    setDescription("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={10}
          actionLabel="Raise Hindrance"
          onAction={() => setShowAdd(true)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Active Hindrances</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#BA1A1A] mt-1">
              {openCount}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Total Days Lost</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#B45309] mt-1">
              {totalDaysLost} days
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Critical Path Impacts</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0] mt-1">
              {list.filter((h) => h.criticalPathImpact).length}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {list.map((h) => {
            const tb = computeFidicTimeBarStatus(h);
            return (
              <div
                key={h.id}
                className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                      {h.hindranceNo}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#ECEEF0] text-[#191C1E]">
                      {h.category}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E0F2FE] text-[#0369A1]">
                      Party: {h.responsibleParty}
                    </span>
                    {h.criticalPathImpact && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FFDAD6] text-[#93000A]">
                        Critical Path
                      </span>
                    )}
                    <span
                      className={`font-mono-tabular px-2 py-0.5 rounded text-[10px] font-bold ${
                        tb.submitted
                          ? "bg-[#DCFCE7] text-[#15803D]"
                          : tb.breached || tb.urgency === "critical"
                            ? "bg-[#FFDAD6] text-[#93000A]"
                            : tb.urgency === "warning"
                              ? "bg-[#FEF3C7] text-[#B45309]"
                              : "bg-[#F2F4F6] text-[#434655]"
                      }`}
                    >
                      {tb.submitted
                        ? `FIDIC Notice Sent (${h.fidicNoticeRef || h.linkedLetterRef || "Logged"})`
                        : tb.breached
                          ? `FIDIC 28d Time-Bar Breached (${Math.abs(tb.daysRemaining)}d past)`
                          : `FIDIC 28d Notice: Day ${tb.daysElapsed}/28 (${tb.daysRemaining}d left)`}
                    </span>
                    {(h.linkedLetterRef || h.extraData?.linkedRfiNumber) && (
                      <span className="font-mono-tabular px-2 py-0.5 rounded text-[10px] font-bold bg-[#E0E1F4] text-[#0037B0]">
                        Linked {String(h.extraData?.linkedRfiNumber || h.linkedLetterRef)}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-[#191C1E]">{h.description}</div>
                  <div className="text-xs text-[#434655]">
                    <strong>Location:</strong> {h.locationText} ·{" "}
                    <strong>Days Lost:</strong> {h.daysLost} ·{" "}
                    <strong>Claim/EOT:</strong> {h.eotOrCostClaim ?? "—"}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!tb.submitted && h.status !== "Resolved" && (
                    <button
                      type="button"
                      onClick={() =>
                        markHindranceFidicNotice(
                          h.id,
                          `FIDIC-20.1-${h.hindranceNo}-${new Date().toISOString().slice(0, 10)}`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-[6px] border border-[#0037B0] text-[#0037B0] text-xs font-bold hover:bg-[#E0E1F4]/40"
                    >
                      Log Formal 28d Notice
                    </button>
                  )}
                  <span
                    className={`px-2.5 py-1 rounded text-xs font-bold ${
                      h.status === "Resolved"
                        ? "bg-[#DCFCE7] text-[#14532D]"
                        : "bg-[#FEF3C7] text-[#78350F]"
                    }`}
                  >
                    {h.status}
                  </span>
                  {h.status !== "Resolved" && (
                    <button
                      type="button"
                      onClick={() =>
                        updateHindranceStatus(
                          h.id,
                          "Resolved",
                          new Date().toISOString().slice(0, 10)
                        )
                      }
                      className="px-3 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-lg">Log Hindrance</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {HINDRANCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={responsibleParty}
                onChange={(e) =>
                  setResponsibleParty(
                    e.target.value as HindranceRecord["responsibleParty"]
                  )
                }
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Client">Client</option>
                <option value="PMC">PMC</option>
                <option value="Contractor">Contractor</option>
                <option value="Third party">Third party</option>
              </select>
              <input
                type="number"
                placeholder="Days lost"
                value={daysLost}
                onChange={(e) => setDaysLost(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Location / Chainage"
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Activity affected (WBS)"
                value={wbsPath}
                onChange={(e) => setWbsPath(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder="Hindrance description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="EOT or Cost Claim"
                value={eotOrCostClaim}
                onChange={(e) => setEotOrCostClaim(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Action taken & Letter ref"
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 items-center">
              <input
                placeholder="Linked letter / photo ref"
                value={linkedLetterRef}
                onChange={(e) => setLinkedLetterRef(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <label className="flex items-center gap-2 text-xs font-bold text-[#191C1E]">
                <input
                  type="checkbox"
                  checked={criticalPathImpact}
                  onChange={(e) => setCriticalPathImpact(e.target.checked)}
                />
                Impacts Critical Path
              </label>
            </div>
            <DynamicModuleFields
              moduleNo={10}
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
                Save Hindrance
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
