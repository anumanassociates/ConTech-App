"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, FileSpreadsheet, Layers, Upload, X } from "lucide-react";
import {
  applyWbsLevelMappingAndRollup,
  LevelMapConfig,
  ParsedScheduleResult,
  parseScheduleFileContent,
} from "@/lib/scheduleImport";
import { getSuggestedLevelType, MAX_WBS_DEPTH, WBS_LEVEL_PRESETS } from "@/lib/wbs";
import { ScheduleActivityRecord } from "@/lib/modules/types";
import { WbsExecutionMode, WbsNode } from "@/lib/types";

interface WbsMspP6ImportModalProps {
  projectId: string;
  onClose: () => void;
  onImport: (params: {
    projectId: string;
    nodes: WbsNode[];
    activities: Omit<ScheduleActivityRecord, "id">[];
    replaceExistingWbs: boolean;
  }) => { addedNodes: number; addedActivities: number };
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const SAMPLE_P6_XER = `ERMHDR\t20.12\t2026-12-01
%T\tPROJWBS
%F\twbs_id\tparent_wbs_id\tproj_node_flag\twbs_short_name\twbs_name
%R\t100\t\tY\tPRJ\tMetro Package Root
%R\t101\t100\tN\t1\tElevated Viaduct
%R\t102\t101\tN\t1.1\tSubstructure P1-P10
%R\t103\t101\tN\t1.2\tSuperstructure Segments
%R\t104\t100\tN\t2\tStation Box East
%T\tTASK
%F\ttask_id\twbs_id\ttask_code\ttask_name\ttask_type\tdriving_path_flag\tphys_complete_pct\ttarget_start_date\ttarget_end_date
%R\t201\t102\tACT-P01\tPile Foundation & Cap P1-P5\tTT_Task\tY\t75\t2026-12-01\t2026-12-20
%R\t202\t102\tACT-P02\tPier Shaft P1-P5 Concrete\tTT_Task\tY\t40\t2026-12-15\t2027-01-10
%R\t203\t103\tACT-S01\tPrecast Segment Erection Span 1\tTT_Task\tN\t10\t2027-01-05\t2027-01-28
%R\t204\t104\tACT-ST1\tStation Concourse Slab Pour\tTT_Mile\tY\t0\t2026-12-22\t2026-12-22
%T\tTASKRSRC
%F\ttask_id\ttarget_qty
%R\t201\t320
%R\t202\t185
%R\t203\t48
%R\t204\t640`;

export function WbsMspP6ImportModal({
  projectId,
  onClose,
  onImport,
}: WbsMspP6ImportModalProps) {
  const [parsed, setParsed] = useState<ParsedScheduleResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [replaceExistingWbs, setReplaceExistingWbs] = useState(false);
  const [rollUpDepthThreshold, setRollUpDepthThreshold] = useState<number>(MAX_WBS_DEPTH);
  const [levelConfigs, setLevelConfigs] = useState<Record<number, LevelMapConfig>>(() => {
    const init: Record<number, LevelMapConfig> = {};
    for (let d = 1; d <= MAX_WBS_DEPTH; d += 1) {
      init[d] = {
        levelType: getSuggestedLevelType(d),
        executionMode: d === 1 ? "parallel" : "sequential",
        allowRfi: d >= 3,
      };
    }
    return init;
  });

  const processRawContent = (fileName: string, content: string) => {
    setErrorMsg("");
    const res = parseScheduleFileContent({ fileName, content });
    if (!res.ok) {
      setParsed(null);
      setErrorMsg(res.message);
      return;
    }
    if (res.parsed.items.length === 0) {
      setParsed(null);
      setErrorMsg(res.parsed.warnings[0] ?? "No WBS/Task rows found in file.");
      return;
    }
    setParsed(res.parsed);
    setRollUpDepthThreshold(Math.min(MAX_WBS_DEPTH, Math.max(2, res.parsed.maxDepth)));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith(".mpp")) {
      processRawContent(file.name, "");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        processRawContent(file.name, reader.result);
      }
    };
    reader.readAsText(file);
  };

  const preview = useMemo(() => {
    if (!parsed) return null;
    let seq = 0;
    return applyWbsLevelMappingAndRollup({
      parsed,
      projectId,
      levelConfigs,
      rollUpDepthThreshold,
      newId: () => `preview-${++seq}`,
    });
  }, [parsed, projectId, levelConfigs, rollUpDepthThreshold]);

  const handleConfirmImport = () => {
    if (!parsed) return;
    const finalMapped = applyWbsLevelMappingAndRollup({
      parsed,
      projectId,
      levelConfigs,
      rollUpDepthThreshold,
      newId: makeUuid,
    });
    onImport({
      projectId,
      nodes: finalMapped.wbsNodes,
      activities: finalMapped.scheduleActivities,
      replaceExistingWbs,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-3xl w-full p-6 space-y-5 my-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-[#ECEEF0] pb-3">
          <div>
            <h2 className="font-headline font-bold text-lg text-[#191C1E]">
              Import Schedule &amp; WBS (MS Project / Primavera P6)
            </h2>
            <p className="text-xs text-[#434655]">
              Supports MS Project <strong>.xml</strong>, Primavera P6 <strong>.xer</strong>, and{" "}
              <strong>.csv</strong> schedules with interactive WBS level mapping and quantity roll-up.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#747686] hover:text-[#191C1E]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload Zone */}
        <div className="border-2 border-dashed border-[#C4C5D7] rounded-[8px] p-5 bg-[#F7F9FB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold text-[#191C1E] flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-[#0037B0]" />
              Upload Schedule Export (.xml, .xer, .csv)
            </div>
            <p className="text-[11px] text-[#434655]">
              Have a binary <code>.mpp</code> file? In MS Project click{" "}
              <strong>File → Save As → XML Format (*.xml)</strong> first.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => processRawContent("Sample_Metro_P6.xer", SAMPLE_P6_XER)}
              className="px-3 py-1.5 rounded-[6px] border border-[#006A63] text-[#006A63] hover:bg-[#99EFE5]/30 text-xs font-bold"
            >
              Load Sample P6 .xer
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Choose File
              <input
                type="file"
                accept=".xml,.xer,.csv,.mpp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs text-[#93000A] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {parsed && preview && (
          <div className="space-y-4">
            {/* Parsed Summary & Roll-Up Selector */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#EEF2FF]/60 border border-[#C7D2FE] rounded-[8px] p-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#0037B0]">
                  Parsed: {parsed.fileName} ({parsed.format.toUpperCase()})
                </div>
                <div className="text-[11px] text-[#434655]">
                  Raw items: <strong>{parsed.items.length}</strong> (depths L1–L{parsed.maxDepth})
                  {" · "}Target WBS Nodes: <strong>{preview.stats.createdNodes}</strong>
                  {" · "}Rolled-up sub-steps: <strong>{preview.stats.rolledUpCount}</strong>
                  {" · "}Schedule tasks: <strong>{preview.stats.activitiesCount}</strong>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2">
                <label className="text-[11px] font-bold text-[#191C1E] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#0037B0]" />
                  Roll up steps deeper than:
                </label>
                <select
                  value={rollUpDepthThreshold}
                  onChange={(e) => setRollUpDepthThreshold(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold"
                >
                  {[2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {d === 6 ? "No Roll-Up (Keep up to L6)" : `Level ${d} (Roll L${d + 1}+ into L${d})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Level Mapping Grid */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#191C1E]">
                WBS Depth Level Mapper
              </div>
              <div className="border border-[#E2E4EC] rounded-[6px] overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#F2F4F6] text-[11px] text-[#434655] uppercase">
                    <tr>
                      <th className="text-left px-3 py-2">Source Depth</th>
                      <th className="text-left px-3 py-2">Anuman Level Type</th>
                      <th className="text-left px-3 py-2">Execution Mode</th>
                      <th className="text-left px-3 py-2">RFI Eligibility</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEF0]">
                    {Array.from(
                      { length: Math.min(MAX_WBS_DEPTH, Math.max(2, rollUpDepthThreshold, parsed.maxDepth)) },
                      (_, i) => i + 1
                    ).map((depth) => {
                      const cfg = levelConfigs[depth] ?? {
                        levelType: getSuggestedLevelType(depth),
                        executionMode: "sequential" as WbsExecutionMode,
                        allowRfi: false,
                      };
                      const isRolledUp = depth > rollUpDepthThreshold;
                      return (
                        <tr key={depth} className={isRolledUp ? "bg-[#F7F9FB] opacity-60" : ""}>
                          <td className="px-3 py-2 font-mono-tabular font-bold text-[#191C1E]">
                            Level {depth} {isRolledUp && "(Rolled Up)"}
                          </td>
                          <td className="px-3 py-2">
                            <select
                              disabled={isRolledUp}
                              value={cfg.levelType}
                              onChange={(e) =>
                                setLevelConfigs((prev) => ({
                                  ...prev,
                                  [depth]: { ...cfg, levelType: e.target.value },
                                }))
                              }
                              className="px-2 py-1 rounded border border-[#C4C5D7] bg-white text-xs"
                            >
                              {(WBS_LEVEL_PRESETS[depth] ?? [getSuggestedLevelType(depth)]).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              disabled={isRolledUp}
                              value={cfg.executionMode}
                              onChange={(e) =>
                                setLevelConfigs((prev) => ({
                                  ...prev,
                                  [depth]: {
                                    ...cfg,
                                    executionMode: e.target.value as WbsExecutionMode,
                                  },
                                }))
                              }
                              className="px-2 py-1 rounded border border-[#C4C5D7] bg-white text-xs"
                            >
                              <option value="parallel">⇄ Parallel (Sync)</option>
                              <option value="sequential">→ Sequential</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <label className="inline-flex items-center gap-1.5 text-xs text-[#434655]">
                              <input
                                type="checkbox"
                                disabled={isRolledUp}
                                checked={cfg.allowRfi}
                                onChange={(e) =>
                                  setLevelConfigs((prev) => ({
                                    ...prev,
                                    [depth]: { ...cfg, allowRfi: e.target.checked },
                                  }))
                                }
                              />
                              Allow IR/RFI
                            </label>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Preview First 8 Mapped Nodes */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#434655]">
                Tree Preview (first 8 of {preview.wbsNodes.length} WBS nodes)
              </div>
              <div className="bg-[#F7F9FB] border border-[#E2E4EC] rounded-[6px] p-2.5 space-y-1 max-h-44 overflow-y-auto text-xs">
                {preview.wbsNodes.slice(0, 8).map((n) => (
                  <div
                    key={n.id}
                    style={{ paddingLeft: `${(n.depth - 1) * 16}px` }}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-[#E2E4EC]">
                        {n.code}
                      </span>
                      <span className="text-[10px] font-bold text-[#0037B0]">
                        L{n.depth} · {n.levelType}
                      </span>
                      <span className="font-semibold text-[#191C1E]">{n.name}</span>
                    </div>
                    <div className="text-[10px] text-[#434655] flex items-center gap-2">
                      {n.rolledUpActivityCount ? (
                        <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#78350F] font-bold">
                          +{n.rolledUpActivityCount} rolled steps
                        </span>
                      ) : null}
                      {n.plannedQty ? (
                        <span className="font-mono-tabular font-bold text-[#006A63]">
                          Qty: {n.plannedQty} {n.qtyUnit ?? ""}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECEEF0]">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#191C1E]">
                <input
                  type="checkbox"
                  checked={replaceExistingWbs}
                  onChange={(e) => setReplaceExistingWbs(e.target.checked)}
                />
                Replace existing project WBS nodes
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#434655]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="px-4 py-2 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold"
                >
                  Import {preview.stats.createdNodes} Nodes &amp; {preview.stats.activitiesCount} Tasks
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
