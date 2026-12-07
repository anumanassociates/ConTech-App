"use client";

import React, { use, useState } from "react";
import { X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { SafetyRecord } from "@/lib/modules/types";

const CHECKLIST_TYPES = [
  "Daily site",
  "PPE",
  "Scaffolding",
  "Excavation",
  "Lifting equipment",
  "Electrical",
  "Hot work",
  "Confined space",
  "Fire",
];

export default function SafetyChecksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    safetyRecords,
    currentUser,
    currentOrg,
    addSafetyRecord,
    updateSafetyStatus,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [showAdd, setShowAdd] = useState(false);
  const [locationText, setLocationText] = useState("");
  const [checklistType, setChecklistType] = useState("Daily site");
  const [observation, setObservation] = useState("");
  const [severity, setSeverity] = useState<SafetyRecord["severity"]>("Medium");
  const [correctiveAction, setCorrectiveAction] = useState("");
  const [responsiblePerson, setResponsiblePerson] = useState("");
  const [ptwNo, setPtwNo] = useState("");
  const [tbtTopic, setTbtTopic] = useState("");
  const [tbtAttendees, setTbtAttendees] = useState("20");
  const [manHours, setManHours] = useState("1000");
  const [ltiCount, setLtiCount] = useState("0");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const records = safetyRecords.filter(
    (r) => r.projectId === id && canUserSeeModuleRecord(r.contractorOrgId, currentUser)
  );
  const totalManHours = records.reduce((s, r) => s + (r.manHours || 0), 0);
  const totalLti = records.reduce((s, r) => s + (r.ltiCount || 0), 0);
  const openCount = records.filter((r) => r.status !== "Closed").length;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    addSafetyRecord({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      checklistId: `SAF-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(
        safetyRecords.length + 1
      ).padStart(3, "0")}`,
      recordDate: new Date().toISOString().slice(0, 10),
      inspectorName: `${currentUser.firstName} ${currentUser.lastName}`,
      inspectorRole: currentUser.designation,
      locationText,
      checklistType,
      observation,
      severity,
      correctiveAction,
      responsiblePerson,
      targetCloseDate: new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 10),
      status: "Open",
      ptwNo: ptwNo || undefined,
      tbtTopic: tbtTopic || undefined,
      tbtAttendees: Number(tbtAttendees) || 0,
      manHours: Number(manHours) || 0,
      ltiCount: Number(ltiCount) || 0,
      extraData,
    });
    setObservation("");
    setCorrectiveAction("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={4}
          actionLabel="Log Safety / PTW / TBT"
          onAction={() => setShowAdd(true)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Safe Man-Hours</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D] mt-1">
              {totalManHours.toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">LTI Count</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E] mt-1">
              {totalLti}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Open Safety Actions</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#B45309] mt-1">
              {openCount}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {records.map((rec) => (
            <div
              key={rec.id}
              className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                    {rec.checklistId}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#ECEEF0] text-[#434655]">
                    {rec.checklistType}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      rec.severity === "Critical" || rec.severity === "High"
                        ? "bg-[#FFDAD6] text-[#93000A]"
                        : "bg-[#FEF3C7] text-[#78350F]"
                    }`}
                  >
                    {rec.severity}
                  </span>
                  {rec.ptwNo && (
                    <span className="font-mono-tabular px-2 py-0.5 rounded text-[10px] font-bold bg-[#E0F2FE] text-[#0369A1]">
                      PTW: {rec.ptwNo}
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-[#191C1E]">{rec.observation}</div>
                <div className="text-xs text-[#434655]">
                  <strong>Location:</strong> {rec.locationText} ·{" "}
                  <strong>Action:</strong> {rec.correctiveAction} ({rec.responsiblePerson})
                </div>
                {rec.tbtTopic && (
                  <div className="text-[11px] text-[#006A63]">
                    TBT: {rec.tbtTopic} ({rec.tbtAttendees ?? 0} attendees)
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-2.5 py-1 rounded text-xs font-bold ${
                    rec.status === "Closed"
                      ? "bg-[#DCFCE7] text-[#14532D]"
                      : "bg-[#FEF3C7] text-[#78350F]"
                  }`}
                >
                  {rec.status}
                </span>
                {rec.status !== "Closed" && (
                  <button
                    type="button"
                    onClick={() => updateSafetyStatus(rec.id, "Closed")}
                    className="px-3 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                  >
                    Close Action
                  </button>
                )}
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
              <h2 className="font-headline font-bold text-lg">Log Safety Inspection / PTW / TBT</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <select
                value={checklistType}
                onChange={(e) => setChecklistType(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {CHECKLIST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as SafetyRecord["severity"])}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
              <input
                placeholder="PTW No. (optional)"
                value={ptwNo}
                onChange={(e) => setPtwNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              required
              placeholder="Location / Activity"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <textarea
              required
              rows={2}
              placeholder="Observation"
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Corrective action"
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                required
                placeholder="Responsible person"
                value={responsiblePerson}
                onChange={(e) => setResponsiblePerson(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-4 gap-2">
              <input
                placeholder="TBT Topic"
                value={tbtTopic}
                onChange={(e) => setTbtTopic(e.target.value)}
                className="col-span-2 px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Man-hours"
                value={manHours}
                onChange={(e) => setManHours(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="LTI"
                value={ltiCount}
                onChange={(e) => setLtiCount(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <DynamicModuleFields
              moduleNo={4}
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
                Save Safety Record
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
