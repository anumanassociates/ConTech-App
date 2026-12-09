"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, Upload, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { WbsMspP6ImportModal } from "@/components/WbsMspP6ImportModal";
import { useApp } from "@/lib/store/AppContext";
import { computeLpsConstraints, computeScheduleStats } from "@/lib/modules/calculations";
import { ScheduleActivityRecord } from "@/lib/modules/types";
import { downloadWbsHierarchyCsv } from "@/lib/wbsExport";

function ScheduleOfProjectsInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");

  const {
    projects,
    wbsNodes,
    scheduleActivities,
    rfis,
    submittals,
    permitsNoc,
    currentUser,
    currentOrg,
    addScheduleActivity,
    updateScheduleProgress,
    updateScheduleLpsStatus,
    importScheduleWbsBatch,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [viewMode, setViewMode] = useState<"all" | "lookahead" | "critical" | "lps">(
    urlTab === "lps" ? "lps" : "all"
  );
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const [wbsCode, setWbsCode] = useState("1.1");
  const [activityId, setActivityId] = useState("");
  const [activityName, setActivityName] = useState("");
  const [durationDays, setDurationDays] = useState("7");
  const [plannedStart, setPlannedStart] = useState(new Date().toISOString().slice(0, 10));
  const [plannedFinish, setPlannedFinish] = useState(
    new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10)
  );
  const [predecessorRef, setPredecessorRef] = useState("");
  const [weightagePct, setWeightagePct] = useState("10");
  const [isMilestone, setIsMilestone] = useState(false);
  const [isCriticalPath, setIsCriticalPath] = useState(false);
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  useEffect(() => {
    if (urlTab === "lps") setViewMode("lps");
  }, [urlTab]);

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const allActivities = scheduleActivities.filter((a) => a.projectId === id);
  const stats = computeScheduleStats(allActivities);
  const lpsReport = computeLpsConstraints({
    activities: allActivities,
    rfis: rfis.filter((r) => r.projectId === id),
    submittals: submittals.filter((s) => s.projectId === id),
    permitsNoc: permitsNoc.filter((p) => p.projectId === id),
  });

  const visible =
    viewMode === "lookahead"
      ? stats.lookAhead3Weeks
      : viewMode === "critical"
      ? allActivities.filter((a) => a.isCriticalPath)
      : allActivities;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    addScheduleActivity({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      baselineVersion: "Baseline-R0",
      wbsCode,
      activityId: activityId || `A${1050 + allActivities.length * 10}`,
      activityName,
      durationDays: Number(durationDays) || 1,
      plannedStart,
      plannedFinish,
      predecessorRef: predecessorRef || undefined,
      plannedPct: 50,
      actualPct: 0,
      weightagePct: Number(weightagePct) || 5,
      isMilestone,
      isCriticalPath,
      totalFloatDays: isCriticalPath ? 0 : 5,
      workingCalendar: "6-day week",
      extraData,
    });
    setActivityName("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={12}
          actionLabel={currentUser.role !== "client" ? "Add Schedule Activity" : undefined}
          onAction={() => setShowAdd(true)}
          extraActions={
            <>
              <button
                type="button"
                onClick={() =>
                  downloadWbsHierarchyCsv({
                    project,
                    nodes: wbsNodes,
                    scheduleActivities,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-white hover:bg-[#F2F4F6] text-xs font-bold text-[#191C1E]"
              >
                <Download className="w-3.5 h-3.5 text-[#0037B0]" />
                WBS CSV
              </button>
              {currentUser.role !== "client" && (
                <button
                  type="button"
                  onClick={() => setShowImport(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#0037B0] bg-[#EEF2FF] hover:bg-[#E0E1F4] text-xs font-bold text-[#0037B0]"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import MSP / P6
                </button>
              )}
            </>
          }
        />

        {showImport && (
          <WbsMspP6ImportModal
            projectId={id}
            onClose={() => setShowImport(false)}
            onImport={({ projectId: pId, nodes, activities, replaceExistingWbs }) =>
              importScheduleWbsBatch({
                projectId: pId,
                nodes,
                activities,
                replaceExistingWbs,
              })
            }
          />
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Planned vs Actual %</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0] mt-1">
              {stats.plannedPct}% / {stats.actualPct}%
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Schedule Perf Index (SPI)</div>
            <div
              className={`font-mono-tabular text-2xl font-bold mt-1 ${
                stats.spi >= 1 ? "text-[#15803D]" : "text-[#B45309]"
              }`}
            >
              {stats.spi}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Critical Path Tasks</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#BA1A1A] mt-1">
              {stats.criticalCount}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">3-Week Look-Ahead</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#006A63] mt-1">
              {stats.lookAhead3Weeks.length} active
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: "all", label: `All Activities (${allActivities.length})` },
            { key: "lookahead", label: `3-Week Look-Ahead (${stats.lookAhead3Weeks.length})` },
            { key: "critical", label: `Critical Path (${stats.criticalCount})` },
            {
              key: "lps",
              label: `LPS Lookahead & Constraints (${lpsReport.blockedCount} blocked · PPC ${lpsReport.ppcPct}%)`,
            },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() =>
                setViewMode(t.key as "all" | "lookahead" | "critical" | "lps")
              }
              className={`px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                viewMode === t.key
                  ? "bg-[#0037B0] text-white border-[#0037B0]"
                  : "bg-white text-[#434655] border-[#C4C5D7]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {viewMode === "lps" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
                <div className="text-[11px] font-bold text-[#434655]">Make-Ready Activities</div>
                <div className="font-mono-tabular text-xl font-bold text-[#15803D]">
                  {lpsReport.makeReadyCount}
                </div>
              </div>
              <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
                <div className="text-[11px] font-bold text-[#434655]">Constraint Blocked</div>
                <div className="font-mono-tabular text-xl font-bold text-[#BA1A1A]">
                  {lpsReport.blockedCount}
                </div>
              </div>
              <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
                <div className="text-[11px] font-bold text-[#434655]">Weekly Plan Commitments</div>
                <div className="font-mono-tabular text-xl font-bold text-[#0037B0]">
                  {lpsReport.completedCommittedCount} / {lpsReport.committedCount}
                </div>
              </div>
              <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
                <div className="text-[11px] font-bold text-[#434655]">Percent Plan Complete (PPC)</div>
                <div className="font-mono-tabular text-xl font-bold text-[#006A63]">
                  {lpsReport.ppcPct}%
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                    <th className="py-2.5 px-3">WBS / Activity</th>
                    <th className="py-2.5 px-3">Auto-Detected Constraints (RFIs / MARs / Permits)</th>
                    <th className="py-2.5 px-3">Make-Ready Gate</th>
                    <th className="py-2.5 px-3">LPS Commitment &amp; PPC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF0]">
                  {lpsReport.items.map((item) => {
                    const act = allActivities.find((a) => a.id === item.activityId);
                    if (!act) return null;
                    return (
                      <tr key={`lps-${item.activityId}`} className="hover:bg-[#F7F9FB]">
                        <td className="py-3 px-3">
                          <div className="font-mono-tabular font-bold text-[#0037B0]">
                            {item.wbsCode} · {item.activityCode}
                          </div>
                          <div className="font-bold text-[#191C1E]">{item.activityName}</div>
                          <div className="text-[10px] text-[#747686]">
                            {item.plannedStart} → {item.plannedFinish}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {item.totalBlockers === 0 ? (
                            <span className="text-[11px] text-[#15803D] font-bold">
                              0 active blockers
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <div className="text-[11px] font-bold text-[#BA1A1A]">
                                {item.openRfis} RFIs · {item.pendingMars} MARs · {item.pendingPermits} Permits
                              </div>
                              <div className="text-[10px] text-[#434655]">
                                {item.blockerDetails.join(" · ")}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {item.makeReady ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" /> Sound / Make-Ready
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFDAD6] text-[#93000A] text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3" /> {item.totalBlockers} Constraints
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {currentUser.role !== "client" ? (
                            <select
                              value={act.lpsStatus ?? "Lookahead"}
                              onChange={(e) =>
                                updateScheduleLpsStatus(
                                  act.id,
                                  e.target.value as NonNullable<ScheduleActivityRecord["lpsStatus"]>
                                )
                              }
                              className="px-2 py-1 rounded border border-[#C4C5D7] text-[11px] font-bold bg-white"
                            >
                              {(
                                [
                                  "Master",
                                  "Lookahead",
                                  "Constraint Blocked",
                                  "Committed",
                                  "Completed",
                                ] as const
                              ).map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="font-bold text-[11px]">{act.lpsStatus ?? "Lookahead"}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                <th className="py-2.5 px-3">WBS / ID</th>
                <th className="py-2.5 px-3">Activity</th>
                <th className="py-2.5 px-3">Planned Dates</th>
                <th className="py-2.5 px-3">Predecessor &amp; Float</th>
                <th className="py-2.5 px-3">Planned vs Actual %</th>
                <th className="py-2.5 px-3">Update %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF0]">
              {visible.map((a) => (
                <tr key={a.id} className="hover:bg-[#F7F9FB]">
                  <td className="py-3 px-3 font-mono-tabular">
                    <div className="font-bold text-[#0037B0]">{a.wbsCode}</div>
                    <div className="text-[11px] text-[#434655]">{a.activityId}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#191C1E]">{a.activityName}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {a.isMilestone && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#E0F2FE] text-[#0369A1]">
                          Milestone
                        </span>
                      )}
                      {a.isCriticalPath && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FFDAD6] text-[#93000A]">
                          Critical
                        </span>
                      )}
                      <span className="text-[10px] text-[#747686]">Wt {a.weightagePct}%</span>
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono-tabular text-[11px]">
                    {a.plannedStart} → {a.plannedFinish} ({a.durationDays}d)
                  </td>
                  <td className="py-3 px-3 text-[11px] text-[#434655]">
                    <div>{a.predecessorRef ?? "—"}</div>
                    <div>Float: {a.totalFloatDays}d</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-mono-tabular font-bold mb-1">
                      Plan {a.plannedPct}% · Act {a.actualPct}%
                    </div>
                    <div className="w-28 h-2 rounded bg-[#ECEEF0] overflow-hidden">
                      <div
                        className="h-full bg-[#0037B0]"
                        style={{ width: `${Math.min(100, a.actualPct)}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    {currentUser.role !== "client" && (
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={a.actualPct}
                        onChange={(e) =>
                          updateScheduleProgress(a.id, Number(e.target.value))
                        }
                        className="w-24"
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-lg">Add Schedule Activity</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                placeholder="WBS Code (e.g. 1.4.1)"
                value={wbsCode}
                onChange={(e) => setWbsCode(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Activity ID"
                value={activityId}
                onChange={(e) => setActivityId(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Weightage %"
                value={weightagePct}
                onChange={(e) => setWeightagePct(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              required
              placeholder="Activity Name"
              value={activityName}
              onChange={(e) => setActivityName(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-3 gap-3">
              <input
                type="date"
                value={plannedStart}
                onChange={(e) => setPlannedStart(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="date"
                value={plannedFinish}
                onChange={(e) => setPlannedFinish(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Duration (days)"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3 items-center">
              <input
                placeholder="Predecessor (e.g. A1010 FS+0)"
                value={predecessorRef}
                onChange={(e) => setPredecessorRef(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <label className="flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={isMilestone}
                  onChange={(e) => setIsMilestone(e.target.checked)}
                />
                Milestone
              </label>
              <label className="flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={isCriticalPath}
                  onChange={(e) => setIsCriticalPath(e.target.checked)}
                />
                Critical Path
              </label>
            </div>
            <DynamicModuleFields
              moduleNo={12}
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
                Save Activity
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}

export default function ScheduleOfProjectsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#434655]">Loading Schedule &amp; LPS...</div>}>
      <ScheduleOfProjectsInner id={id} />
    </Suspense>
  );
}
