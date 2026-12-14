"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Camera } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import {
  buildSelectionFromNode,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { useApp } from "@/lib/store/AppContext";
import { CONCRETE_GRADES } from "@/lib/cubeRules";
import { RfiAttachment } from "@/lib/types";

const DRAFT_KEY = "anuman_cube_reg_draft_v1";

function MobileRegisterCubeInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    projects,
    rfis,
    wbsNodes,
    currentUser,
    hasProjectAccess,
    isProjectContractorMember,
    getProjectCubeSettings,
    registerCubeSample,
  } = useApp();
  const projectId = searchParams.get("projectId") ?? projects[0]?.id ?? "";
  const project = projects.find((p) => p.id === projectId) ?? projects[0];

  const [linkedRfiId, setLinkedRfiId] = useState("");
  const [wbsSelection, setWbsSelection] = useState<WbsSelectionValue>({
    wbsNodeId: undefined,
    wbsPath: "",
    tower: "",
    floor: "",
  });
  const [element, setElement] = useState("");
  const [subLocation, setSubLocation] = useState("");
  const [grade, setGrade] = useState("M30");
  const [pourVolume, setPourVolume] = useState("30");
  const [mixSource, setMixSource] = useState<"RMC Supplier" | "Site Mix">("RMC Supplier");
  const [supplierName, setSupplierName] = useState("");
  const [challanNo, setChallanNo] = useState("");
  const [labType, setLabType] = useState("Site Lab");
  const [castingAt, setCastingAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [cubeLabels, setCubeLabels] = useState<[string, string, string]>(["", "", ""]);
  const [castingPhoto, setCastingPhoto] = useState<RfiAttachment | undefined>(undefined);
  const [error, setError] = useState("");
  const [draftMsg, setDraftMsg] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d.element) setElement(d.element);
        if (d.subLocation) setSubLocation(d.subLocation);
        if (d.grade) setGrade(d.grade);
        if (d.pourVolume) setPourVolume(d.pourVolume);
      }
    } catch {
      // ignore
    }
  }, []);

  if (!project || !currentUser) {
    return (
      <MobileShell title="Register Sample" backHref="/m/cubes" hideBottomNav>
        <div className="text-sm text-[#434655]">Please sign in first.</div>
      </MobileShell>
    );
  }

  if (!hasProjectAccess(project.id, "cube", "create") || isProjectContractorMember(project.id)) {
    return (
      <MobileShell title="Access Restricted" backHref={`/m/cubes?projectId=${project.id}`} hideBottomNav>
        <div className="p-3 rounded-[6px] bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
          Your group does not have permission to register cube samples.
        </div>
      </MobileShell>
    );
  }

  const cubeSettings = getProjectCubeSettings(project.id);
  const projectRfis = rfis.filter((r) => r.projectId === project.id);

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ element, subLocation, grade, pourVolume })
      );
      setDraftMsg("Draft saved locally");
      setTimeout(() => setDraftMsg(""), 2000);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const wbsPath = wbsSelection.wbsPath || "Project Location";
    const res = await registerCubeSample({
      projectId: project.id,
      rfiId: linkedRfiId || undefined,
      wbsNodeId: wbsSelection.wbsNodeId,
      wbsPath,
      element,
      subLocation,
      grade,
      pourVolumeM3: Number(pourVolume),
      mixSource,
      supplierName,
      challanNo,
      cementType: "OPC 53",
      castingAt,
      labType,
      cubeLabels,
      castingPhoto,
    });
    if (!res.ok) {
      setError(res.error ?? "Failed to register.");
      return;
    }
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
    router.push(`/m/cubes?projectId=${project.id}`);
  };

  return (
    <MobileShell
      title="Register Cube Sample"
      subtitle={project.name}
      backHref={`/m/cubes?projectId=${project.id}`}
      projectId={project.id}
      hideBottomNav
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-2.5 rounded bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
            {error}
          </div>
        )}
        {draftMsg && (
          <div className="p-2.5 rounded bg-[#DCFCE7] text-xs font-bold text-[#14532D]">
            {draftMsg}
          </div>
        )}

        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-3">
          <div>
            <label className="block text-xs font-bold text-[#434655] mb-1">
              Pour RFI (Optional)
            </label>
            <select
              value={linkedRfiId}
              onChange={(e) => {
                setLinkedRfiId(e.target.value);
                const r = projectRfis.find((x) => x.id === e.target.value);
                const rev = r?.revisions.find(
                  (x) => x.revisionNo === r.currentRevision
                );
                if (rev) {
                  if (rev.wbsNodeId) {
                    const node = wbsNodes.find((n) => n.id === rev.wbsNodeId);
                    setWbsSelection(buildSelectionFromNode(wbsNodes, node));
                  }
                  setElement(rev.element || "");
                  setSubLocation(rev.subLocation || "");
                }
              }}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
            >
              <option value="">No RFI (Flagged &ldquo;No RFI&rdquo;)</option>
              {projectRfis.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.rfiNumber}
                </option>
              ))}
            </select>
          </div>

          <WbsCascadingSelector
            wbsNodes={wbsNodes}
            projectId={project.id}
            value={wbsSelection}
            onChange={setWbsSelection}
            layout="stack"
          />

          <input
            required
            placeholder="Element (e.g. Slab S-402) *"
            value={element}
            onChange={(e) => setElement(e.target.value)}
            className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
          />
          <input
            placeholder="Sub-location / Grid"
            value={subLocation}
            onChange={(e) => setSubLocation(e.target.value)}
            className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
            >
              {CONCRETE_GRADES.map((g) => (
                <option key={g.grade} value={g.grade}>
                  {g.grade}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.5"
              required
              placeholder="Volume (m³) *"
              value={pourVolume}
              onChange={(e) => setPourVolume(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={mixSource}
              onChange={(e) => setMixSource(e.target.value as "RMC Supplier" | "Site Mix")}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
            >
              <option value="RMC Supplier">RMC Supplier</option>
              <option value="Site Mix">Site Mix</option>
            </select>
            <select
              value={labType}
              onChange={(e) => setLabType(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
            >
              {cubeSettings.labs.map((lab) => (
                <option key={lab} value={lab}>
                  {lab}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="Supplier / Mix Plant"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
            <input
              placeholder="Challan No."
              value={challanNo}
              onChange={(e) => setChallanNo(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
          </div>
          <input
            type="datetime-local"
            required
            value={castingAt}
            onChange={(e) => setCastingAt(e.target.value)}
            className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
          />

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-[#434655]">
              Cube Numbers / Labels (Optional, e.g. PL78, PL 79, PL 80)
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {[0, 1, 2].map((i) => (
                <input
                  key={i}
                  placeholder={`Cube ${i + 1}`}
                  value={cubeLabels[i]}
                  onChange={(e) => {
                    const next: [string, string, string] = [...cubeLabels] as [
                      string,
                      string,
                      string
                    ];
                    next[i] = e.target.value;
                    setCubeLabels(next);
                  }}
                  className="px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                />
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] text-xs font-bold cursor-pointer">
            <span>{castingPhoto ? castingPhoto.name : "Capture Casting Photo"}</span>
            <Camera className="w-4 h-4 text-[#006A63]" />
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const reader = new FileReader();
                reader.onload = () => {
                  setCastingPhoto({
                    id: `cast-${Date.now()}`,
                    name: f.name,
                    type: f.type || "image/jpeg",
                    dataUrl:
                      typeof reader.result === "string" ? reader.result : undefined,
                    uploadedAt: new Date().toISOString(),
                    uploadedBy: `${currentUser.firstName} ${currentUser.lastName}`,
                  });
                };
                reader.readAsDataURL(f);
              }}
              className="hidden"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="py-2.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold"
          >
            Save Draft
          </button>
          <button
            type="submit"
            className="py-2.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
          >
            Register Sample
          </button>
        </div>
      </form>
    </MobileShell>
  );
}

export default function MobileRegisterCubePage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs">Loading...</div>}>
      <MobileRegisterCubeInner />
    </Suspense>
  );
}
