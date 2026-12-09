"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FileBadge, MapPin, ShieldCheck, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import DrawingPinViewer, { DrawingPinItem } from "@/components/DrawingPinViewer";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { DrawingPinCoords, SafetyRecord } from "@/lib/modules/types";
import { getRegionProfileMeta, REGIONAL_EHS_CONFIGS } from "@/lib/global/regions";

type SafetyTab = "all" | NonNullable<SafetyRecord["safetyCategory"]>;

const SAFETY_TABS: Array<{ key: SafetyTab; label: string }> = [
  { key: "all", label: "All EHS Logs" },
  { key: "inspection", label: "Inspections & Audits" },
  { key: "jha_swms", label: "JHA / SWMS & TBT" },
  { key: "ptw_loto", label: "PTW & LOTO Isolations" },
  { key: "incident_nearmiss", label: "Incidents & Near-Miss" },
  { key: "swppp_esg", label: "SWPPP & Waste ESG" },
];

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
  "JHA / SWMS Review",
  "LOTO Isolation Audit",
  "SWPPP Erosion Check",
];

function SafetyChecksInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as SafetyTab | null;

  const {
    projects,
    safetyRecords,
    projectDocuments,
    currentUser,
    currentOrg,
    addSafetyRecord,
    updateSafetyStatus,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [tab, setTab] = useState<SafetyTab>(
    urlTab && SAFETY_TABS.some((t) => t.key === urlTab) ? urlTab : "all"
  );
  const [showPinMap, setShowPinMap] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [safetyCategory, setSafetyCategory] =
    useState<NonNullable<SafetyRecord["safetyCategory"]>>("inspection");
  const [lotoTagNo, setLotoTagNo] = useState("");
  const [swpppMetric, setSwpppMetric] = useState("");
  const [pinCoords, setPinCoords] = useState<DrawingPinCoords | undefined>(undefined);
  const [showModalPinPicker, setShowModalPinPicker] = useState(false);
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

  useEffect(() => {
    if (urlTab && SAFETY_TABS.some((t) => t.key === urlTab)) {
      setTab(urlTab);
    }
  }, [urlTab]);

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const allProjectRecords = safetyRecords.filter(
    (r) => r.projectId === id && canUserSeeModuleRecord(r.contractorOrgId, currentUser)
  );
  const records =
    tab === "all"
      ? allProjectRecords
      : allProjectRecords.filter((r) => (r.safetyCategory ?? "inspection") === tab);

  const projectDocs = projectDocuments.filter((d) => d.projectId === id);
  const safetyPins: DrawingPinItem[] = allProjectRecords
    .filter((r) => Boolean(r.pinCoords))
    .map((r) => ({
      id: r.id,
      kind: "Safety",
      code: r.checklistId,
      title: r.observation,
      status: r.status,
      coords: r.pinCoords!,
    }));

  const totalManHours = allProjectRecords.reduce((s, r) => s + (r.manHours || 0), 0);
  const totalLti = allProjectRecords.reduce((s, r) => s + (r.ltiCount || 0), 0);
  const openCount = allProjectRecords.filter((r) => r.status !== "Closed").length;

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
      safetyCategory,
      lotoTagNo: lotoTagNo.trim() || undefined,
      swpppMetric: swpppMetric.trim() || undefined,
      pinCoords,
      extraData,
    });
    setObservation("");
    setCorrectiveAction("");
    setLotoTagNo("");
    setSwpppMetric("");
    setPinCoords(undefined);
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
          extraActions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPinMap((m) => !m)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#0037B0] text-[#0037B0] text-xs font-bold hover:bg-[#E0E1F4]/40"
              >
                <MapPin className="w-3.5 h-3.5" />
                {showPinMap ? "Hide Safety Hazard Map" : `2D Hazard Pins (${safetyPins.length})`}
              </button>
              <Link
                href={`/projects/${id}/permits`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#006A63] text-[#006A63] text-xs font-bold hover:bg-[#99EFE5]/30"
              >
                <FileBadge className="w-3.5 h-3.5" />
                Module 16: Permits &amp; NOC
              </Link>
            </div>
          }
        />

        {showPinMap && projectDocs.length > 0 && (
          <DrawingPinViewer
            documents={projectDocs}
            pins={safetyPins}
            title="EHS Hazard & PTW 2D Drawing Overlay"
            compact
          />
        )}

        {/* 5-Tab EHS Taxonomy Filter */}
        <div className="flex flex-wrap gap-2 border-b border-[#C4C5D7] pb-2">
          {SAFETY_TABS.map((t) => {
            const cnt =
              t.key === "all"
                ? allProjectRecords.length
                : allProjectRecords.filter((r) => (r.safetyCategory ?? "inspection") === t.key).length;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                  tab === t.key
                    ? "bg-[#0037B0] text-white border-[#0037B0]"
                    : "bg-white text-[#434655] border-[#C4C5D7]"
                }`}
              >
                {t.label} ({cnt})
              </button>
            );
          })}
        </div>

        {(() => {
          const regionMeta = getRegionProfileMeta(project.regionProfile);
          const ehsCfg = REGIONAL_EHS_CONFIGS[regionMeta.ehsProfileKey];
          return (
            <div className="p-3.5 rounded-[8px] bg-[#EEF2FF] border border-[#C4C5D7] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#0037B0]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Active Regional EHS Standard: {ehsCfg.frameworkTitle}
              </div>
              <span className="text-[#434655]">{regionMeta.keyCodesSummary}</span>
            </div>
          );
        })()}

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
                  {rec.lotoTagNo && (
                    <span className="font-mono-tabular px-2 py-0.5 rounded text-[10px] font-bold bg-[#FCE7F3] text-[#9D174D]">
                      LOTO: {rec.lotoTagNo}
                    </span>
                  )}
                  {rec.swpppMetric && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#DCFCE7] text-[#15803D]">
                      SWPPP: {rec.swpppMetric}
                    </span>
                  )}
                  {rec.pinCoords && (
                    <span className="font-mono-tabular px-2 py-0.5 rounded text-[10px] font-bold bg-[#FEF3C7] text-[#92400E]">
                      Pin: {rec.pinCoords.docNo || "DWG"} ({rec.pinCoords.xPct}%, {rec.pinCoords.yPct}%)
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
                {Object.entries(rec.extraData || {})
                  .filter(([, v]) => v !== "" && v !== false)
                  .slice(0, 3)
                  .length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {Object.entries(rec.extraData || {})
                      .filter(([, v]) => v !== "" && v !== false)
                      .slice(0, 4)
                      .map(([k, v]) => (
                        <span
                          key={k}
                          className="px-1.5 py-0.5 rounded bg-[#F7F9FB] border border-[#E0E2EC] text-[10px] font-mono-tabular text-[#434655]"
                        >
                          {k}: {String(v)}
                        </span>
                      ))}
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
            <div className="grid grid-cols-3 gap-2">
              <select
                value={safetyCategory}
                onChange={(e) =>
                  setSafetyCategory(
                    e.target.value as NonNullable<SafetyRecord["safetyCategory"]>
                  )
                }
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="inspection">Inspection / Audit</option>
                <option value="jha_swms">JHA / SWMS</option>
                <option value="ptw_loto">PTW &amp; LOTO</option>
                <option value="incident_nearmiss">Incident / Near-Miss</option>
                <option value="swppp_esg">SWPPP &amp; Waste ESG</option>
              </select>
              <input
                placeholder="LOTO Lock/Tag No. (optional)"
                value={lotoTagNo}
                onChange={(e) => setLotoTagNo(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="SWPPP / ESG Metric (optional)"
                value={swpppMetric}
                onChange={(e) => setSwpppMetric(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <select
                value={checklistType}
                onChange={(e) => setChecklistType(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {Array.from(
                  new Set([
                    ...REGIONAL_EHS_CONFIGS[
                      getRegionProfileMeta(project.regionProfile).ehsProfileKey
                    ].checklistTypes,
                    ...CHECKLIST_TYPES,
                  ])
                ).map((t) => (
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
            <div className="p-3 rounded-[6px] bg-[#F7F9FB] border border-[#E0E2EC] space-y-2">
              <div className="text-[11px] font-bold text-[#0037B0]">
                {REGIONAL_EHS_CONFIGS[getRegionProfileMeta(project.regionProfile).ehsProfileKey].frameworkTitle}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {REGIONAL_EHS_CONFIGS[
                  getRegionProfileMeta(project.regionProfile).ehsProfileKey
                ].extraFields.map((rf) => (
                  <input
                    key={rf.key}
                    type={rf.type === "number" ? "number" : "text"}
                    placeholder={`${rf.label} (${rf.placeholder})`}
                    value={String(extraData[rf.key] ?? "")}
                    onChange={(e) =>
                      setExtraData((prev) => ({
                        ...prev,
                        [rf.key]:
                          rf.type === "number" ? Number(e.target.value) : e.target.value,
                      }))
                    }
                    className="px-2.5 py-1.5 rounded border border-[#C4C5D7] text-xs bg-white"
                  />
                ))}
              </div>
            </div>
            <DynamicModuleFields
              moduleNo={4}
              projectType={project.projectType ?? "commercial"}
              values={extraData}
              onChange={setExtraData}
            />
            {projectDocs.length > 0 && (
              <div className="space-y-2 border border-[#E0E2EC] rounded-[6px] p-3 bg-[#FAFBFD]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#191C1E] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0037B0]" />
                    2D Drawing Hazard Pin {pinCoords ? `(${pinCoords.docNo}: ${pinCoords.xPct}%, ${pinCoords.yPct}%)` : "(Optional)"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowModalPinPicker((v) => !v)}
                    className="text-[#0037B0] font-bold hover:underline"
                  >
                    {showModalPinPicker ? "Hide Map" : "Drop Hazard Pin"}
                  </button>
                </div>
                {showModalPinPicker && (
                  <DrawingPinViewer
                    documents={projectDocs}
                    pins={safetyPins}
                    selectedCoords={pinCoords}
                    onSelectCoords={setPinCoords}
                    compact
                  />
                )}
              </div>
            )}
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

export default function SafetyChecksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#434655]">Loading Safety EHS...</div>}>
      <SafetyChecksInner id={id} />
    </Suspense>
  );
}
