"use client";

import React, { use, useState } from "react";
import { Camera } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { useApp } from "@/lib/store/AppContext";
import {
  computeCubeStrengthMpa,
  evaluateThreeCubeSpecimens,
  getSampleDueSummary,
} from "@/lib/cubeRules";
import { CubeAgeDays, CubeFinalDecision, RfiAttachment } from "@/lib/types";

export default function MobileCubeDetailPage({
  params,
}: {
  params: Promise<{ sampleId: string }>;
}) {
  const { sampleId } = use(params);
  const {
    projects,
    cubeSamples,
    currentUser,
    hasProjectAccess,
    isProjectContractorMember,
    getProjectCubeSettings,
    enterCubeTestResult,
    orderCubeInvestigation,
    enterCoreResults,
    recordCubeFinalDecision,
  } = useApp();

  const sample = cubeSamples.find((s) => s.id === sampleId);
  const project = sample
    ? projects.find((p) => p.id === sample.projectId)
    : undefined;

  const [ageDays, setAgeDays] = useState<CubeAgeDays>(7);
  const [labType, setLabType] = useState("Site Lab");
  const [loads, setLoads] = useState<[string, string, string]>(["", "", ""]);
  const [strengths, setStrengths] = useState<[string, string, string]>(["", "", ""]);
  const [photo, setPhoto] = useState<RfiAttachment | undefined>(undefined);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const [invReason, setInvReason] = useState("");
  const [coreVals, setCoreVals] = useState(["", "", ""]);
  const [coreReport, setCoreReport] = useState<RfiAttachment | undefined>(undefined);
  const [finalDecision, setFinalDecision] = useState<CubeFinalDecision>("Keep");
  const [finalReason, setFinalReason] = useState("");
  const [adviceFile, setAdviceFile] = useState<RfiAttachment | undefined>(undefined);

  if (!sample || !project || !currentUser) {
    return (
      <MobileShell title="Cube Detail" backHref="/m/cubes" hideBottomNav>
        <div className="text-sm text-[#434655]">Sample not found or signed out.</div>
      </MobileShell>
    );
  }

  const isContractor = isProjectContractorMember(project.id);
  if (isContractor && sample.contractorOrgId !== currentUser.orgId) {
    return (
      <MobileShell title="Access Denied" backHref="/m/cubes" hideBottomNav>
        <div className="p-3 rounded-[6px] bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
          Contractor isolation prevents viewing another contractor&apos;s sample.
        </div>
      </MobileShell>
    );
  }

  const settings = getProjectCubeSettings(project.id);
  const due = getSampleDueSummary(sample);
  const canEnter = hasProjectAccess(project.id, "cube", "edit") && !isContractor;
  const isHeadOrAdmin =
    hasProjectAccess(project.id, "cube", "admin") ||
    hasProjectAccess(project.id, "qcQueue", "admin") ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "admin";

  const preview = evaluateThreeCubeSpecimens(
    ([0, 1, 2] as const).map((i) => ({
      cubeNo: (i + 1) as 1 | 2 | 3,
      sizeMm: settings.cubeSizeMm,
      strengthMpa:
        labType === "Site Lab"
          ? computeCubeStrengthMpa(Number(loads[i]) || 0, settings.cubeSizeMm)
          : Number(strengths[i]) || 0,
    }))
  );

  const readAttachment = (file: File, cb: (a: RfiAttachment) => void) => {
    const r = new FileReader();
    r.onload = () =>
      cb({
        id: `att-${Date.now()}`,
        name: file.name,
        type: file.type || "image/jpeg",
        dataUrl: typeof r.result === "string" ? r.result : undefined,
        uploadedAt: new Date().toISOString(),
        uploadedBy: `${currentUser.firstName} ${currentUser.lastName}`,
      });
    r.readAsDataURL(file);
  };

  return (
    <MobileShell
      title={`${sample.cubeId} · ${sample.grade}`}
      subtitle={sample.element}
      backHref={`/m/cubes?projectId=${project.id}`}
      projectId={project.id}
      hideBottomNav
    >
      <div className="space-y-4 pb-8">
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#191C1E]">
              {sample.wbsPath} {sample.subLocation}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] font-bold">
              {due.displayStatus}
            </span>
          </div>
          <div className="text-[#434655]">
            {sample.pourVolumeM3} m³ · {sample.supplierName} ·{" "}
            {sample.noRfiFlag ? "No RFI" : sample.rfiNumber}
          </div>
          <div className="font-mono-tabular text-[11px] text-[#747686]">
            7d: {sample.due7d.slice(0, 10)} · 28d: {sample.due28d.slice(0, 10)}
          </div>
        </div>

        {/* Recorded Results */}
        {sample.results.map((r) => (
          <div
            key={r.id}
            className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-1.5 text-xs"
          >
            <div className="flex justify-between font-bold">
              <span>{r.ageDays}-Day Test</span>
              <span className="font-mono-tabular text-[#0037B0]">
                Avg: {r.averageMpa} MPa ({r.isValid ? "Valid" : "Invalid"})
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 font-mono-tabular">
              {r.specimens.map((sp) => {
                const lbl = sample.cubeLabels?.[sp.cubeNo - 1];
                return (
                  <div key={sp.cubeNo} className="p-2 rounded bg-[#F7F9FB] text-center">
                    C{sp.cubeNo}
                    {lbl ? ` (${lbl})` : ""}: {sp.strengthMpa} MPa
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {err && (
          <div className="p-3 rounded bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
            {err}
          </div>
        )}
        {msg && (
          <div className="p-3 rounded bg-[#DCFCE7] text-xs font-bold text-[#14532D]">
            {msg}
          </div>
        )}

        {/* High-Contrast Mobile Test Entry (3 large numeric inputs + camera) */}
        {canEnter && sample.status !== "Passed" && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <select
                value={labType}
                onChange={(e) => setLabType(e.target.value)}
                className="px-2 py-1 rounded border border-[#C4C5D7] text-xs font-bold bg-white"
              >
                {settings.labs.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <select
                value={ageDays}
                onChange={(e) => setAgeDays(Number(e.target.value) as CubeAgeDays)}
                className="px-2.5 py-1 rounded border border-[#C4C5D7] text-xs font-bold bg-white"
              >
                <option value={7}>7 Days</option>
                <option value={14}>14 Days</option>
                <option value={28}>28 Days</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => {
                const lbl = sample.cubeLabels?.[i];
                const isSite = labType === "Site Lab";
                return (
                  <div key={i}>
                    <label className="block text-[11px] font-bold text-[#434655] mb-1">
                      Cube {i + 1}
                      {lbl ? ` (${lbl})` : ""} ({isSite ? "kN" : "MPa"})
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      placeholder={isSite ? "kN" : "MPa"}
                      value={isSite ? loads[i] : strengths[i]}
                      onChange={(e) => {
                        if (isSite) {
                          const next: [string, string, string] = [...loads] as [
                            string,
                            string,
                            string
                          ];
                          next[i] = e.target.value;
                          setLoads(next);
                        } else {
                          const next: [string, string, string] = [...strengths] as [
                            string,
                            string,
                            string
                          ];
                          next[i] = e.target.value;
                          setStrengths(next);
                        }
                      }}
                      className="w-full px-2 py-3 rounded-[6px] border-2 border-[#C4C5D7] font-mono-tabular text-base font-bold text-center"
                    />
                  </div>
                );
              })}
            </div>

            <div className="p-2.5 rounded bg-[#F2F4F6] text-xs flex justify-between font-bold">
              <span>Auto Avg: {preview.averageMpa} MPa</span>
              <span className={preview.isValid ? "text-[#15803D]" : "text-[#BA1A1A]"}>
                {preview.isValid ? "Valid" : ">15% Invalid"}
              </span>
            </div>

            <label className="w-full py-3 rounded-[6px] bg-[#006A63] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
              <Camera className="w-4 h-4" />
              {photo
                ? photo.name
                : labType === "Site Lab"
                  ? "Capture Machine Photo *"
                  : "Upload Lab Report *"}
              <input
                type="file"
                accept={labType === "Site Lab" ? "image/*" : "*/*"}
                capture={labType === "Site Lab" ? "environment" : undefined}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readAttachment(f, setPhoto);
                }}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={async () => {
                setErr("");
                setMsg("");
                const isSite = labType === "Site Lab";
                const res = await enterCubeTestResult({
                  sampleId: sample.id,
                  ageDays,
                  testDate: new Date().toISOString(),
                  labType,
                  loadsKn: isSite
                    ? [Number(loads[0]), Number(loads[1]), Number(loads[2])]
                    : undefined,
                  strengthsMpa: !isSite
                    ? [
                        Number(strengths[0]),
                        Number(strengths[1]),
                        Number(strengths[2]),
                      ]
                    : undefined,
                  attachments: photo ? [photo] : [],
                });
                if (!res.ok) setErr(res.error ?? "Failed");
                else {
                  setLoads(["", "", ""]);
                  setStrengths(["", "", ""]);
                  setPhoto(undefined);
                  setMsg(`${ageDays}-day result submitted!`);
                }
              }}
              className="w-full py-3 rounded-[6px] bg-[#0037B0] text-white text-sm font-bold"
            >
              Submit {ageDays}-Day Result
            </button>
          </div>
        )}

        {/* Head Review & Core / Final Decision */}
        {sample.status === "Failed / Invalid" && isHeadOrAdmin && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-2.5">
            <div className="text-xs font-bold text-[#93000A]">
              Head Review Required
            </div>
            <textarea
              rows={2}
              value={invReason}
              onChange={(e) => setInvReason(e.target.value)}
              placeholder="Reason for ordering core test..."
              className="w-full px-3 py-2 rounded border border-[#C4C5D7] text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                const r = await orderCubeInvestigation(sample.id, "Core test", invReason);
                if (!r.ok) setErr(r.error ?? "Error");
              }}
              className="w-full py-2.5 rounded bg-[#B45309] text-white text-xs font-bold"
            >
              Order Core Test
            </button>
          </div>
        )}

        {sample.status === "Core test" && canEnter && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-2.5">
            <div className="text-xs font-bold">Enter Core Results (MPa)</div>
            <div className="grid grid-cols-3 gap-2">
              {coreVals.map((v, i) => (
                <input
                  key={i}
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={v}
                  onChange={(e) =>
                    setCoreVals((prev) =>
                      prev.map((x, j) => (j === i ? e.target.value : x))
                    )
                  }
                  className="px-2 py-2 rounded border border-[#C4C5D7] font-mono-tabular text-xs"
                />
              ))}
            </div>
            <label className="block p-2.5 rounded border border-[#C4C5D7] text-xs text-center font-bold cursor-pointer">
              {coreReport ? coreReport.name : "Upload Core Report *"}
              <input
                type="file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readAttachment(f, setCoreReport);
                }}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={async () => {
                const r = await enterCoreResults(
                  sample.id,
                  coreVals.map(Number).filter((n) => n > 0),
                  coreReport
                );
                if (!r.ok) setErr(r.error ?? "Error");
              }}
              className="w-full py-2.5 rounded bg-[#0037B0] text-white text-xs font-bold"
            >
              Submit Core Results
            </button>
          </div>
        )}

        {sample.status === "Final review" && isHeadOrAdmin && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-2.5">
            <div className="text-xs font-bold text-[#93000A]">
              Final Head Decision
            </div>
            <select
              value={finalDecision}
              onChange={(e) => setFinalDecision(e.target.value as CubeFinalDecision)}
              className="w-full px-3 py-2 rounded border border-[#C4C5D7] text-xs font-bold bg-white"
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
              className="w-full px-3 py-2 rounded border border-[#C4C5D7] text-xs"
            />
            <label className="block p-2.5 rounded border border-[#C4C5D7] text-xs text-center font-bold cursor-pointer">
              {adviceFile ? adviceFile.name : "Upload Consultant Advice *"}
              <input
                type="file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readAttachment(f, setAdviceFile);
                }}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={async () => {
                const r = await recordCubeFinalDecision(
                  sample.id,
                  finalDecision,
                  finalReason,
                  adviceFile
                );
                if (!r.ok) setErr(r.error ?? "Error");
              }}
              className="w-full py-2.5 rounded bg-[#BA1A1A] text-white text-xs font-bold"
            >
              Lock Final Decision
            </button>
          </div>
        )}
      </div>
    </MobileShell>
  );
}
