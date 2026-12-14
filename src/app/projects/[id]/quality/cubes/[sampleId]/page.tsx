"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Camera, FileDown, Lock, ShieldAlert, Upload } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import {
  computeCubeStrengthMpa,
  evaluateThreeCubeSpecimens,
  getSampleDueSummary,
} from "@/lib/cubeRules";
import { formatShortDateTime } from "@/lib/sla";
import { CubeAgeDays, CubeFinalDecision, RfiAttachment } from "@/lib/types";

export default function CubeSampleDetailPage({
  params,
}: {
  params: Promise<{ id: string; sampleId: string }>;
}) {
  const { id, sampleId } = use(params);
  const {
    projects,
    cubeSamples,
    currentUser,
    hasProjectAccess,
    isProjectContractorMember,
    getProjectCubeSettings,
    enterCubeTestResult,
    approveCubeCorrection,
    orderCubeInvestigation,
    enterCoreResults,
    recordCubeFinalDecision,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const sample = cubeSamples.find((s) => s.id === sampleId && s.projectId === id);

  const [ageDays, setAgeDays] = useState<CubeAgeDays>(7);
  const [testDate, setTestDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [labType, setLabType] = useState("Site Lab");
  const [loads, setLoads] = useState<[string, string, string]>(["", "", ""]);
  const [strengths, setStrengths] = useState<[string, string, string]>(["", "", ""]);
  const [evidence, setEvidence] = useState<RfiAttachment[]>([]);
  const [entryError, setEntryError] = useState("");
  const [entryMsg, setEntryMsg] = useState("");

  // Correction modal
  const [correctAge, setCorrectAge] = useState<CubeAgeDays | null>(null);
  const [correctLabType, setCorrectLabType] = useState("Site Lab");
  const [correctReason, setCorrectReason] = useState("");
  const [correctLoads, setCorrectLoads] = useState<[string, string, string]>(["", "", ""]);
  const [correctStrengths, setCorrectStrengths] = useState<[string, string, string]>(["", "", ""]);

  // Head review & Core state
  const [invType, setInvType] = useState<"Core test" | "Non-destructive / Other">("Core test");
  const [invReason, setInvReason] = useState("");
  const [coreInputs, setCoreInputs] = useState<string[]>(["", "", ""]);
  const [coreReport, setCoreReport] = useState<RfiAttachment | undefined>(undefined);
  const [finalDecision, setFinalDecision] = useState<CubeFinalDecision>("Keep");
  const [finalReason, setFinalReason] = useState("");
  const [adviceFile, setAdviceFile] = useState<RfiAttachment | undefined>(undefined);
  const [headError, setHeadError] = useState("");

  if (!project || !sample || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Sample not found or not signed in.</div>
      </WebShell>
    );
  }

  const isContractor = isProjectContractorMember(id);
  if (isContractor && sample.contractorOrgId !== currentUser.orgId) {
    return (
      <WebShell projectId={id}>
        <div className="p-4 rounded-[8px] bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
          Access denied: Contractor isolation prevents viewing another contractor&apos;s sample.
        </div>
      </WebShell>
    );
  }

  const settings = getProjectCubeSettings(id);
  const dueSummary = getSampleDueSummary(sample);
  const canEnterTest =
    (hasProjectAccess(id, "cube", "edit") && !isContractor) ||
    currentUser.role === "admin";
  const isHeadOrAdmin =
    hasProjectAccess(id, "cube", "admin") ||
    hasProjectAccess(id, "qcQueue", "admin") ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "admin";

  const previewSpecimens = ([0, 1, 2] as const).map((i) => {
    const val =
      labType === "Site Lab"
        ? computeCubeStrengthMpa(Number(loads[i]) || 0, settings.cubeSizeMm)
        : Number(strengths[i]) || 0;
    return {
      cubeNo: (i + 1) as 1 | 2 | 3,
      sizeMm: settings.cubeSizeMm,
      strengthMpa: val,
    };
  });
  const previewEval = evaluateThreeCubeSpecimens(previewSpecimens);

  const readFileAsAttachment = (
    file: File,
    cb: (att: RfiAttachment) => void
  ) => {
    const reader = new FileReader();
    reader.onload = () => {
      cb({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        type: file.type || "application/octet-stream",
        dataUrl: typeof reader.result === "string" ? reader.result : undefined,
        uploadedAt: new Date().toISOString(),
        uploadedBy: `${currentUser.firstName} ${currentUser.lastName}`,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleTestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEntryError("");
    setEntryMsg("");
    const res = await enterCubeTestResult({
      sampleId: sample.id,
      ageDays,
      testDate: `${testDate}T12:00:00.000Z`,
      labType,
      loadsKn:
        labType === "Site Lab"
          ? [Number(loads[0]), Number(loads[1]), Number(loads[2])]
          : undefined,
      strengthsMpa:
        labType !== "Site Lab"
          ? [Number(strengths[0]), Number(strengths[1]), Number(strengths[2])]
          : undefined,
      attachments: evidence,
    });
    if (!res.ok) {
      setEntryError(res.error ?? "Failed to submit test result.");
      return;
    }
    setLoads(["", "", ""]);
    setStrengths(["", "", ""]);
    setEvidence([]);
    setEntryMsg(`${ageDays}-day test submitted and locked.`);
  };

  const latestInv = sample.investigations[sample.investigations.length - 1];

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div className="no-print flex items-center justify-between">
          <Link
            href={`/projects/${id}/quality/cubes`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#434655] hover:text-[#0037B0]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Cube Board
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold"
          >
            <FileDown className="w-4 h-4" />
            Export PDF
          </button>
        </div>

        {/* Header */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tabular text-base font-bold text-[#0037B0]">
                  {sample.cubeId}
                </span>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#E0E1F4] text-[#0037B0] font-mono-tabular text-xs font-bold">
                  {sample.grade} (fck {sample.fck} MPa)
                </span>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#F2F4F6] border border-[#C4C5D7] text-xs font-bold">
                  {dueSummary.displayStatus}
                </span>
                {sample.noRfiFlag ? (
                  <span className="px-2 py-0.5 rounded-[4px] bg-[#ECEEF0] text-xs font-bold text-[#434655]">
                    No RFI
                  </span>
                ) : (
                  <Link
                    href={`/projects/${id}/quality/rfi/${sample.rfiId}`}
                    className="px-2 py-0.5 rounded-[4px] bg-[#DCFCE7] text-[#14532D] font-mono-tabular text-xs font-bold"
                  >
                    {sample.rfiNumber}
                  </Link>
                )}
              </div>
              <h1 className="font-headline font-bold text-2xl text-[#191C1E]">
                {sample.element} — {sample.wbsPath} {sample.subLocation}
              </h1>
            </div>
            <div className="text-xs font-mono-tabular text-[#434655] space-y-0.5">
              <div>7d due: {sample.due7d.slice(0, 10)}</div>
              <div>14d due: {sample.due14d.slice(0, 10)}</div>
              <div>28d due: {sample.due28d.slice(0, 10)}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-3 border-t border-[#ECEEF0] text-xs">
            <div>
              <span className="text-[#747686] font-bold block">Pour Volume</span>
              <span className="font-mono-tabular font-bold">{sample.pourVolumeM3} m³</span>
            </div>
            <div>
              <span className="text-[#747686] font-bold block">Mix / Supplier</span>
              <span className="font-bold">{sample.supplierName}</span>
            </div>
            <div>
              <span className="text-[#747686] font-bold block">Challan / Cement</span>
              <span className="font-bold">
                {sample.challanNo || "—"} · {sample.cementType}
              </span>
            </div>
            <div>
              <span className="text-[#747686] font-bold block">Casting Time</span>
              <span className="font-mono-tabular font-bold">
                {formatShortDateTime(sample.castingAt)}
              </span>
            </div>
            <div>
              <span className="text-[#747686] font-bold block">Slump / Lab</span>
              <span className="font-bold">
                {sample.slumpMm ?? "—"} mm · {sample.labType}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 cols: Submitted Results, Enter Test, Evaluations, Audit */}
          <div className="lg:col-span-2 space-y-6">
            {/* Submitted Results */}
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                Recorded Test Results ({sample.results.length})
              </h2>
              {sample.results.length === 0 ? (
                <div className="text-xs text-[#747686]">No test results entered yet.</div>
              ) : (
                <div className="space-y-4">
                  {sample.results.map((res) => (
                    <div
                      key={res.id}
                      className="p-4 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-headline font-bold text-sm">
                            {res.ageDays}-Day Test
                          </span>
                          <span className="font-mono-tabular text-sm font-bold text-[#0037B0]">
                            Avg: {res.averageMpa} MPa
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              res.isValid
                                ? "bg-[#DCFCE7] text-[#14532D]"
                                : "bg-[#FFDAD6] text-[#93000A]"
                            }`}
                          >
                            {res.isValid ? "Valid" : "Invalid (>15% variance)"}
                          </span>
                          {res.isLate && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FEF3C7] text-[#B45309]">
                              Late Entry
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#747686]">
                            <Lock className="w-3 h-3" /> Locked
                          </span>
                          {isHeadOrAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setCorrectAge(res.ageDays);
                                setCorrectLabType(res.labType || "Site Lab");
                                setCorrectLoads([
                                  String(res.specimens[0]?.loadKn ?? ""),
                                  String(res.specimens[1]?.loadKn ?? ""),
                                  String(res.specimens[2]?.loadKn ?? ""),
                                ]);
                                setCorrectStrengths([
                                  String(res.specimens[0]?.strengthMpa ?? ""),
                                  String(res.specimens[1]?.strengthMpa ?? ""),
                                  String(res.specimens[2]?.strengthMpa ?? ""),
                                ]);
                              }}
                              className="text-xs font-bold text-[#0037B0] underline"
                            >
                              Approve Correction
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {res.specimens.map((sp) => {
                          const lbl = sample.cubeLabels?.[sp.cubeNo - 1];
                          return (
                            <div
                              key={sp.cubeNo}
                              className="p-2 rounded bg-white border border-[#ECEEF0]"
                            >
                              <div className="text-[#747686] font-bold">
                                Cube {sp.cubeNo}
                                {lbl ? ` (${lbl})` : ""}
                              </div>
                              <div className="font-mono-tabular font-bold text-[#191C1E]">
                                {sp.strengthMpa} MPa
                              </div>
                              {sp.loadKn != null && (
                                <div className="font-mono-tabular text-[11px] text-[#434655]">
                                  {sp.loadKn} kN
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Enter Test Form */}
            {canEnterTest && sample.status !== "Passed" && (
              <form
                onSubmit={handleTestSubmit}
                className="no-print bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-headline font-bold text-base text-[#191C1E]">
                    Enter Cube Test Result
                  </h2>
                  <span className="text-xs text-[#434655]">
                    Cube size: {settings.cubeSizeMm} mm
                  </span>
                </div>

                {entryError && (
                  <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
                    {entryError}
                  </div>
                )}
                {entryMsg && (
                  <div className="p-3 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D]">
                    {entryMsg}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#434655] mb-1">
                      Test Age
                    </label>
                    <select
                      value={ageDays}
                      onChange={(e) => setAgeDays(Number(e.target.value) as CubeAgeDays)}
                      className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                    >
                      <option value={7}>7 Days</option>
                      <option value={14}>14 Days (Optional)</option>
                      <option value={28}>28 Days</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#434655] mb-1">
                      Test Date
                    </label>
                    <input
                      type="date"
                      value={testDate}
                      onChange={(e) => setTestDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#434655] mb-1">
                      Lab
                    </label>
                    <select
                      value={labType}
                      onChange={(e) => setLabType(e.target.value)}
                      className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                    >
                      {settings.labs.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {[0, 1, 2].map((i) => {
                    const lbl = sample.cubeLabels?.[i];
                    return (
                      <div key={i}>
                        <label className="block text-xs font-bold text-[#434655] mb-1">
                          Cube {i + 1}
                          {lbl ? ` (${lbl})` : ""} (
                          {labType === "Site Lab" ? "Load kN" : "MPa"})
                        </label>
                      <input
                        type="number"
                        step="0.1"
                        required
                        value={labType === "Site Lab" ? loads[i] : strengths[i]}
                        onChange={(e) => {
                          if (labType === "Site Lab") {
                            const next: [string, string, string] = [...loads] as [
                              string,
                              string,
                              string
                            ];
                            next[i] = e.target.value;
                            setLoads(next);
                          } else {
                            const next: [string, string, string] = [
                              ...strengths,
                            ] as [string, string, string];
                            next[i] = e.target.value;
                            setStrengths(next);
                          }
                        }}
                        className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                      />
                    </div>
                    );
                  })}
                </div>

                <div className="p-3 rounded-[6px] bg-[#F2F4F6] border border-[#C4C5D7] flex items-center justify-between text-xs">
                  <span>
                    Auto-calculated Average (read-only):{" "}
                    <strong className="font-mono-tabular text-[#0037B0]">
                      {previewEval.averageMpa} MPa
                    </strong>
                  </span>
                  <span
                    className={`font-bold ${
                      previewEval.isValid ? "text-[#15803D]" : "text-[#BA1A1A]"
                    }`}
                  >
                    Max variance: {previewEval.maxDeviationPct}% (
                    {previewEval.isValid ? "Valid" : ">15% Invalid"})
                  </span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB]">
                  <span className="text-xs font-bold text-[#191C1E]">
                    {labType === "Site Lab"
                      ? "Machine Photo (Mandatory) *"
                      : "Lab Report File (Mandatory) *"}
                    {evidence.length > 0 && ` — ${evidence[0].name}`}
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#006A63] text-white text-xs font-bold cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    Upload
                    <input
                      type="file"
                      accept={labType === "Site Lab" ? "image/*" : "*/*"}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) readFileAsAttachment(f, (att) => setEvidence([att]));
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                >
                  Submit &amp; Lock {ageDays}-Day Result
                </button>
              </form>
            )}

            {/* Evaluations & Audit Log */}
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                IS 456 Evaluations &amp; Audit Trail
              </h2>
              {sample.evaluations.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-[6px] bg-[#E0F2FE]/50 border border-[#BAE6FD] text-xs flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-[#0C4A6E]">
                      [{ev.evalScope}] {ev.outcome}
                    </div>
                    <div className="text-[#434655]">{ev.notes}</div>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[#747686]">
                    {ev.ruleVersion}
                  </span>
                </div>
              ))}
              <div className="space-y-2 pt-2">
                {[...sample.auditLog].reverse().map((evt) => (
                  <div
                    key={evt.id}
                    className="p-2.5 rounded-[6px] bg-[#F7F9FB] border border-[#ECEEF0] text-xs flex justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold">{evt.eventType}</span> —{" "}
                      {evt.actorName} ({evt.actorRole})
                      {evt.details && (
                        <div className="text-[#434655]">{evt.details}</div>
                      )}
                      {evt.reason && (
                        <div className="text-[#B45309]">Reason: {evt.reason}</div>
                      )}
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#747686] shrink-0">
                      {formatShortDateTime(evt.serverTime)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Col: Head Review, Core Testing & Final Decision */}
          <div className="space-y-4">
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#BA1A1A]" />
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Head Review &amp; Core Test
                </h2>
              </div>

              {headError && (
                <div className="p-2.5 rounded bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
                  {headError}
                </div>
              )}

              {sample.status === "Failed / Invalid" && isHeadOrAdmin && (
                <div className="space-y-3">
                  <select
                    value={invType}
                    onChange={(e) =>
                      setInvType(
                        e.target.value as "Core test" | "Non-destructive / Other"
                      )
                    }
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold bg-white"
                  >
                    <option value="Core test">Order Core Test (R12)</option>
                    <option value="Non-destructive / Other">
                      Order Other Investigation / Final Review
                    </option>
                  </select>
                  <textarea
                    rows={2}
                    value={invReason}
                    onChange={(e) => setInvReason(e.target.value)}
                    placeholder="Reason for investigation (mandatory)..."
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      setHeadError("");
                      const r = await orderCubeInvestigation(sample.id, invType, invReason);
                      if (!r.ok) setHeadError(r.error ?? "Error");
                      else setInvReason("");
                    }}
                    className="w-full py-2 rounded-[6px] bg-[#B45309] text-white text-xs font-bold"
                  >
                    Submit Head Order
                  </button>
                </div>
              )}

              {sample.status === "Core test" && canEnterTest && (
                <div className="space-y-3">
                  <div className="text-xs font-bold text-[#191C1E]">
                    Enter Core Test Strengths (MPa, min 3 cores)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {coreInputs.map((val, idx) => (
                      <input
                        key={idx}
                        type="number"
                        step="0.1"
                        placeholder={`Core ${idx + 1}`}
                        value={val}
                        onChange={(e) =>
                          setCoreInputs((prev) =>
                            prev.map((x, j) => (j === idx ? e.target.value : x))
                          )
                        }
                        className="px-2 py-1.5 rounded border border-[#C4C5D7] font-mono-tabular text-xs"
                      />
                    ))}
                  </div>
                  <label className="flex items-center justify-between p-2.5 rounded border border-[#C4C5D7] bg-[#F7F9FB] text-xs cursor-pointer">
                    <span>{coreReport ? coreReport.name : "Upload Core Report *"}</span>
                    <Upload className="w-3.5 h-3.5 text-[#0037B0]" />
                    <input
                      type="file"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) readFileAsAttachment(f, setCoreReport);
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      setHeadError("");
                      const nums = coreInputs.map(Number).filter((n) => n > 0);
                      const r = await enterCoreResults(sample.id, nums, coreReport);
                      if (!r.ok) setHeadError(r.error ?? "Error");
                    }}
                    className="w-full py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                  >
                    Evaluate Cores (R12)
                  </button>
                </div>
              )}

              {sample.status === "Final review" &&
                isHeadOrAdmin &&
                !latestInv?.isLocked && (
                  <div className="space-y-3">
                    <div className="text-xs font-bold text-[#93000A]">
                      Record Final Decision (Locks Sample)
                    </div>
                    <select
                      value={finalDecision}
                      onChange={(e) =>
                        setFinalDecision(e.target.value as CubeFinalDecision)
                      }
                      className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold bg-white"
                    >
                      <option value="Keep">Keep</option>
                      <option value="Strengthen">Strengthen</option>
                      <option value="Demolish">Demolish</option>
                    </select>
                    <textarea
                      rows={2}
                      value={finalReason}
                      onChange={(e) => setFinalReason(e.target.value)}
                      placeholder="Mandatory reason..."
                      className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                    />
                    <label className="flex items-center justify-between p-2.5 rounded border border-[#C4C5D7] bg-[#F7F9FB] text-xs cursor-pointer">
                      <span>
                        {adviceFile ? adviceFile.name : "Consultant Advice File *"}
                      </span>
                      <Upload className="w-3.5 h-3.5 text-[#0037B0]" />
                      <input
                        type="file"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) readFileAsAttachment(f, setAdviceFile);
                        }}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        setHeadError("");
                        const r = await recordCubeFinalDecision(
                          sample.id,
                          finalDecision,
                          finalReason,
                          adviceFile
                        );
                        if (!r.ok) setHeadError(r.error ?? "Error");
                      }}
                      className="w-full py-2 rounded-[6px] bg-[#BA1A1A] text-white text-xs font-bold"
                    >
                      Lock Final Decision
                    </button>
                  </div>
                )}

              {latestInv?.finalDecision && (
                <div className="p-3 rounded-[6px] bg-[#F2F4F6] border border-[#C4C5D7] text-xs space-y-1">
                  <div className="font-bold text-[#191C1E]">
                    Final Decision: {latestInv.finalDecision} (Locked)
                  </div>
                  <div className="text-[#434655]">{latestInv.finalReason}</div>
                  <div className="text-[11px] text-[#747686]">
                    By {latestInv.decidedByName}
                  </div>
                </div>
              )}

              {sample.status === "Passed" && !latestInv?.finalDecision && (
                <div className="p-3 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D]">
                  Acceptance criteria met. Sample closed.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Head Correction Modal */}
      {correctAge !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-3">
            <h3 className="font-headline font-bold text-base">
              Approve Correction — {correctAge}-Day Result ({correctLabType})
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => {
                const isSite = correctLabType === "Site Lab";
                return (
                  <input
                    key={i}
                    type="number"
                    step="0.1"
                    placeholder={`Cube ${i + 1} ${isSite ? "kN" : "MPa"}`}
                    value={isSite ? correctLoads[i] : correctStrengths[i]}
                    onChange={(e) => {
                      if (isSite) {
                        setCorrectLoads((prev) => {
                          const next: [string, string, string] = [...prev] as [
                            string,
                            string,
                            string
                          ];
                          next[i] = e.target.value;
                          return next;
                        });
                      } else {
                        setCorrectStrengths((prev) => {
                          const next: [string, string, string] = [...prev] as [
                            string,
                            string,
                            string
                          ];
                          next[i] = e.target.value;
                          return next;
                        });
                      }
                    }}
                    className="px-2 py-1.5 rounded border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                );
              })}
            </div>
            <textarea
              rows={2}
              value={correctReason}
              onChange={(e) => setCorrectReason(e.target.value)}
              placeholder="Mandatory reason for correction..."
              className="w-full px-3 py-2 rounded border border-[#C4C5D7] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCorrectAge(null)}
                className="px-3 py-1.5 rounded border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const isSite = correctLabType === "Site Lab";
                  const res = await approveCubeCorrection({
                    sampleId: sample.id,
                    ageDays: correctAge,
                    reason: correctReason,
                    loadsKn: isSite
                      ? [
                          Number(correctLoads[0]),
                          Number(correctLoads[1]),
                          Number(correctLoads[2]),
                        ]
                      : undefined,
                    strengthsMpa: !isSite
                      ? [
                          Number(correctStrengths[0]),
                          Number(correctStrengths[1]),
                          Number(correctStrengths[2]),
                        ]
                      : undefined,
                  });
                  if (!res.ok) {
                    setEntryError(res.error ?? "Failed to apply correction.");
                    return;
                  }
                  setCorrectAge(null);
                  setCorrectReason("");
                  setEntryMsg(`${correctAge}-day correction saved.`);
                }}
                className="px-3 py-1.5 rounded bg-[#0037B0] text-white text-xs font-bold"
              >
                Save Correction
              </button>
            </div>
          </div>
        </div>
      )}
    </WebShell>
  );
}
