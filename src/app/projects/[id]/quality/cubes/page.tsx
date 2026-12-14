"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import {
  Camera,
  ChevronRight,
  Download,
  FileDown,
  Plus,
  Settings,
  X,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import {
  buildSelectionFromNode,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { useApp } from "@/lib/store/AppContext";
import { CONCRETE_GRADES, getSampleDueSummary } from "@/lib/cubeRules";
import { CubeSample, RfiAttachment } from "@/lib/types";

const KANBAN_COLUMNS: { key: string; label: string; desc: string }[] = [
  { key: "7d", label: "7 Days", desc: "Awaiting 7-day test" },
  { key: "14d", label: "14 Days", desc: "Optional 14-day check" },
  { key: "28d", label: "28 Days", desc: "Awaiting 28d / Provisional" },
  { key: "head", label: "Head Review", desc: "Failed / Invalid / Final review" },
  { key: "core", label: "Core Test", desc: "Core testing ordered" },
  { key: "closed", label: "Closed", desc: "Passed / Decided" },
];

function getSampleColumn(s: CubeSample): string {
  if (s.status === "Passed") return "closed";
  if (s.status === "Core test") return "core";
  if (s.status === "Failed / Invalid" || s.status === "Final review") return "head";
  const has7 = s.results.some((r) => r.ageDays === 7);
  const has14 = s.results.some((r) => r.ageDays === 14);
  const has28 = s.results.some((r) => r.ageDays === 28);
  if (!has7) return "7d";
  if (has28) return "28d";
  if (!has14 && s.tags.includes("Strength not yet achieved")) return "14d";
  return "28d";
}

export default function ProjectCubeBoardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    rfis,
    wbsNodes,
    cubeSamples,
    currentUser,
    hasProjectAccess,
    isProjectContractorMember,
    getProjectCubeSettings,
    updateCubeSettings,
    registerCubeSample,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const [gradeFilter, setGradeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchLoc, setSearchLoc] = useState("");
  const [activeTab, setActiveTab] = useState<"board" | "is456">("board");
  const [showRegister, setShowRegister] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Register Sample Form State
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
  const [cementType, setCementType] = useState("OPC 53");
  const [castingAt, setCastingAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [slumpMm, setSlumpMm] = useState("110");
  const [labType, setLabType] = useState("Site Lab");
  const [cubeLabels, setCubeLabels] = useState<[string, string, string]>(["", "", ""]);
  const [castingPhoto, setCastingPhoto] = useState<RfiAttachment | undefined>(undefined);
  const [regError, setRegError] = useState("");

  // Settings State
  const settings = getProjectCubeSettings(id);
  const [cubeSize, setCubeSize] = useState<100 | 150>(settings.cubeSizeMm);
  const [target7d, setTarget7d] = useState(settings.target7dPct);
  const [target14d, setTarget14d] = useState(settings.target14dPct);
  const [labsText, setLabsText] = useState(settings.labs.join(", "));

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">
          {!project ? "Project not found." : "Please sign in."}
        </div>
      </WebShell>
    );
  }

  if (!hasProjectAccess(id, "cube", "view")) {
    return (
      <WebShell projectId={id}>
        <div className="p-4 rounded-[8px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
          Access restricted: Your project group does not include Cube Testing access.
        </div>
      </WebShell>
    );
  }

  const isContractor = isProjectContractorMember(id);
  const canRegister = hasProjectAccess(id, "cube", "create") && !isContractor;
  const canEditSettings =
    hasProjectAccess(id, "cube", "admin") ||
    hasProjectAccess(id, "projectSetup", "admin") ||
    currentUser.role === "admin" ||
    currentUser.role === "qc_lead";

  const scopedSamples = cubeSamples
    .filter((s) => s.projectId === id)
    .filter((s) =>
      isContractor ? s.contractorOrgId === currentUser.orgId : true
    )
    .filter((s) => (gradeFilter === "All" ? true : s.grade === gradeFilter))
    .filter((s) => {
      if (statusFilter === "All") return true;
      return getSampleDueSummary(s).displayStatus === statusFilter;
    })
    .filter((s) => {
      if (!searchLoc.trim()) return true;
      const q = searchLoc.toLowerCase();
      return `${s.cubeId} ${s.wbsPath} ${s.element} ${s.subLocation} ${s.rfiNumber ?? ""}`
        .toLowerCase()
        .includes(q);
    });

  const projectRfis = rfis.filter((r) => r.projectId === id);

  const handleRfiSelect = (rfiIdVal: string) => {
    setLinkedRfiId(rfiIdVal);
    if (!rfiIdVal) return;
    const rfi = projectRfis.find((r) => r.id === rfiIdVal);
    const rev = rfi?.revisions.find((x) => x.revisionNo === rfi.currentRevision);
    if (rev) {
      if (rev.wbsNodeId) {
        const node = wbsNodes.find((n) => n.id === rev.wbsNodeId);
        setWbsSelection(buildSelectionFromNode(wbsNodes, node));
      }
      setElement(rev.element || "");
      setSubLocation(rev.subLocation || "");
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCastingPhoto({
        id: `cast-${Date.now()}`,
        name: file.name,
        type: file.type || "image/jpeg",
        dataUrl: typeof reader.result === "string" ? reader.result : undefined,
        uploadedAt: new Date().toISOString(),
        uploadedBy: `${currentUser.firstName} ${currentUser.lastName}`,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError("");
    const wbsPath = wbsSelection.wbsPath || "Project Location";
    const res = await registerCubeSample({
      projectId: id,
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
      cementType,
      castingAt,
      slumpMm: slumpMm ? Number(slumpMm) : undefined,
      labType,
      cubeLabels,
      castingPhoto,
    });
    if (!res.ok) {
      setRegError(res.error ?? "Unable to register sample.");
      return;
    }
    setShowRegister(false);
    setLinkedRfiId("");
    setElement("");
    setSubLocation("");
    setSupplierName("");
    setChallanNo("");
    setCubeLabels(["", "", ""]);
    setCastingPhoto(undefined);
  };

  const handleExportCsv = () => {
    const headers = [
      "Cube ID",
      "RFI",
      "Location",
      "Element",
      "Grade",
      "Volume (m3)",
      "Supplier",
      "Casting Date",
      "7d Avg (MPa)",
      "14d Avg (MPa)",
      "28d Avg (MPa)",
      "Status",
      "Tags",
    ];
    const rows = scopedSamples.map((s) => {
      const r7 = s.results.find((r) => r.ageDays === 7)?.averageMpa ?? "";
      const r14 = s.results.find((r) => r.ageDays === 14)?.averageMpa ?? "";
      const r28 = s.results.find((r) => r.ageDays === 28)?.averageMpa ?? "";
      const due = getSampleDueSummary(s);
      return [
        s.cubeId,
        s.rfiNumber ?? "No RFI",
        `${s.wbsPath} ${s.subLocation}`.trim(),
        s.element,
        s.grade,
        s.pourVolumeM3,
        s.supplierName,
        s.castingAt.slice(0, 10),
        r7,
        r14,
        r28,
        due.displayStatus,
        s.tags.join("; "),
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.code}-cube-register.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div className="no-print flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href={`/projects/${id}/site-data`} className="hover:text-[#0037B0]">
            Site Data
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span>Quality</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">Cube Tests</span>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
              Concrete Cube Testing Board
            </h1>
            <p className="text-xs text-[#434655]">
              IS 456:2000 tracking · {scopedSamples.length} sample(s) · Rule{" "}
              {settings.ruleVersion}
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            {canEditSettings && (
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold text-[#191C1E]"
              >
                <Settings className="w-3.5 h-3.5" />
                Cube Settings
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold text-[#191C1E]"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold text-[#191C1E]"
            >
              <FileDown className="w-3.5 h-3.5" />
              Export PDF
            </button>
            {canRegister && (
              <button
                type="button"
                onClick={() => setShowRegister(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold"
              >
                <Plus className="w-4 h-4" />
                Register Sample
              </button>
            )}
          </div>
        </div>

        {/* Board / IS 456 Provisions Tabs */}
        <div className="no-print flex border-b border-[#C4C5D7] gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("board")}
            className={`pb-2.5 text-sm font-bold border-b-2 transition-colors ${
              activeTab === "board"
                ? "border-[#0037B0] text-[#0037B0]"
                : "border-transparent text-[#434655] hover:text-[#191C1E]"
            }`}
          >
            Cube Board ({scopedSamples.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("is456")}
            className={`pb-2.5 text-sm font-bold border-b-2 transition-colors ${
              activeTab === "is456"
                ? "border-[#0037B0] text-[#0037B0]"
                : "border-transparent text-[#434655] hover:text-[#191C1E]"
            }`}
          >
            IS 456:2000 Provisions
          </button>
        </div>

        {activeTab === "is456" ? (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 space-y-5">
            <div>
              <h2 className="font-headline font-bold text-lg text-[#191C1E]">
                IS 456:2000 Cube Strength &amp; Acceptance Provisions ({settings.ruleVersion})
              </h2>
              <p className="text-xs text-[#434655] mt-0.5">
                Reference formulas and thresholds used automatically by SiteCheck for sample evaluation.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-[6px] bg-[#F7F9FB] border border-[#C4C5D7] space-y-1">
                <div className="font-bold text-[#0037B0]">R1 &amp; R2 · Cube Strength Formula</div>
                <p className="text-[#191C1E]">
                  3 cubes per test age (7, optional 14, 28 days).{" "}
                  <strong>Strength (MPa) = Load (kN) × 1000 ÷ Loaded Area (mm²)</strong>, rounded to nearest 0.5 MPa.
                </p>
                <p className="font-mono-tabular text-[#434655]">
                  Example (150 mm cube): 697.5 kN × 1000 ÷ 22,500 mm² = 31.0 MPa
                </p>
              </div>
              <div className="p-4 rounded-[6px] bg-[#F7F9FB] border border-[#C4C5D7] space-y-1">
                <div className="font-bold text-[#0037B0]">R3 · Individual Cube Variation</div>
                <p className="text-[#191C1E]">
                  Sample result = average of 3 cubes. If any individual cube differs from the sample average by{" "}
                  <strong>more than ±15%</strong>, the sample is marked <strong>Invalid</strong> and sent to Head Review.
                </p>
              </div>
              <div className="p-4 rounded-[6px] bg-[#F7F9FB] border border-[#C4C5D7] space-y-1">
                <div className="font-bold text-[#0037B0]">R4 &amp; R5 · 7-Day &amp; 14-Day Targets</div>
                <p className="text-[#191C1E]">
                  Due dates = Casting Date + 7 / 14 / 28 days. Current project targets:{" "}
                  <strong>{settings.target7dPct}% of fck at 7d</strong> and{" "}
                  <strong>{settings.target14dPct}% of fck at 14d</strong>. Below target adds tag &ldquo;Strength not yet achieved&rdquo; (removed once 28d passes).
                </p>
              </div>
              <div className="p-4 rounded-[6px] bg-[#F7F9FB] border border-[#C4C5D7] space-y-1">
                <div className="font-bold text-[#0037B0]">R6 · 28-Day Individual Check</div>
                <p className="text-[#191C1E]">
                  Every 28-day sample average must be <strong>≥ fck − 3 MPa</strong>. Any sample below{" "}
                  <strong>fck − 3</strong> is marked <strong>Failed</strong> immediately for Head Review.
                </p>
              </div>
              <div className="p-4 rounded-[6px] bg-[#F7F9FB] border border-[#C4C5D7] space-y-1">
                <div className="font-bold text-[#0037B0]">R7, R8, R10, R11 · 4-Sample Group Acceptance</div>
                <p className="text-[#191C1E]">
                  4 consecutive non-overlapping samples (by project, grade &amp; supplier in casting order):{" "}
                  <strong>Mean ≥ max(fck + 3, fck + 0.825σ)</strong> rounded to 0.5 MPa.
                </p>
                <p className="font-mono-tabular text-[#434655]">
                  Assumed σ: 3.5 (M10–M15) · 4.0 (M20–M25) · 5.0 (M30–M60)
                </p>
              </div>
              <div className="p-4 rounded-[6px] bg-[#F7F9FB] border border-[#C4C5D7] space-y-1">
                <div className="font-bold text-[#0037B0]">R9 &amp; R12 · Small Pour &amp; Core Testing</div>
                <p className="text-[#191C1E]">
                  <strong>Small Pour (≤ 30 m³, &lt; 4 samples):</strong> Mean ≥ fck + 4 and each ≥ fck − 2.
                  <br />
                  <strong>Core Test (≥ 3 cores):</strong> Average ≥ 85% of fck and each core ≥ 75% of fck.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
        {/* Filters */}
        <div className="no-print flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={searchLoc}
            onChange={(e) => setSearchLoc(e.target.value)}
            placeholder="Search Cube ID, location, RFI..."
            className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs w-60"
          />
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold"
          >
            <option value="All">All Grades</option>
            {CONCRETE_GRADES.map((g) => (
              <option key={g.grade} value={g.grade}>
                {g.grade}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs font-bold"
          >
            <option value="All">All Statuses</option>
            {[
              "Curing",
              "Due",
              "Overdue",
              "Provisional",
              "Passed",
              "Failed / Invalid",
              "Core test",
              "Final review",
            ].map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {/* Read-Only Kanban Board */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
          {KANBAN_COLUMNS.map((col) => {
            const colSamples = scopedSamples.filter(
              (s) => getSampleColumn(s) === col.key
            );
            return (
              <div
                key={col.key}
                className="bg-[#F2F4F6] border border-[#C4C5D7] rounded-[8px] p-3 flex flex-col gap-2.5 min-h-[260px]"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#C4C5D7]">
                  <div>
                    <div className="font-headline font-bold text-xs text-[#191C1E]">
                      {col.label}
                    </div>
                    <div className="text-[10px] text-[#434655]">{col.desc}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-[4px] bg-[#FFFFFF] border border-[#C4C5D7] font-mono-tabular text-[11px] font-bold">
                    {colSamples.length}
                  </span>
                </div>

                <div className="space-y-2">
                  {colSamples.map((s) => {
                    const due = getSampleDueSummary(s);
                    const badgeCls =
                      due.displayStatus === "Overdue" ||
                      due.displayStatus === "Failed / Invalid"
                        ? "bg-[#FFDAD6] text-[#93000A] border-[#FCA5A5]"
                        : due.displayStatus === "Due" ||
                          due.displayStatus === "Core test" ||
                          due.displayStatus === "Final review"
                        ? "bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]"
                        : due.displayStatus === "Passed"
                        ? "bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]"
                        : "bg-[#E0F2FE] text-[#0C4A6E] border-[#BAE6FD]";
                    return (
                      <Link
                        key={s.id}
                        href={`/projects/${id}/quality/cubes/${s.id}`}
                        className="block bg-[#FFFFFF] border border-[#C4C5D7] hover:border-[#0037B0] rounded-[6px] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                            {s.cubeId}
                          </span>
                          <span className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
                            {s.grade}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#191C1E] truncate">
                          {s.element}
                        </div>
                        <div className="text-[11px] text-[#434655] truncate">
                          {s.wbsPath} {s.subLocation}
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          <span
                            className={`px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold border ${badgeCls}`}
                          >
                            {due.displayStatus}
                          </span>
                          {s.noRfiFlag && (
                            <span className="px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#ECEEF0] text-[#434655] border border-[#C4C5D7]">
                              No RFI
                            </span>
                          )}
                          {s.status !== "Passed" &&
                            s.tags.map((tag) => (
                              <span
                                key={tag}
                                className="px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#FEF3C7] text-[#B45309]"
                              >
                                {tag}
                              </span>
                            ))}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
          </>
        )}
      </div>

      {/* Register Sample Side Panel */}
      {showRegister && (
        <div className="fixed inset-0 bg-black/40 flex justify-end z-50">
          <div className="bg-[#FFFFFF] w-full max-w-lg h-full overflow-y-auto p-6 space-y-4 border-l border-[#C4C5D7]">
            <div className="flex items-center justify-between border-b border-[#ECEEF0] pb-3">
              <div>
                <h2 className="font-headline font-bold text-lg text-[#191C1E]">
                  Register Concrete Cube Sample
                </h2>
                <p className="text-xs text-[#434655]">
                  Auto-generates Cube ID and 7 / 14 / 28-day due dates
                </p>
              </div>
              <button type="button" onClick={() => setShowRegister(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>

            {regError && (
              <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
                {regError}
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Link Pour RFI (Optional — flagged &ldquo;No RFI&rdquo; if blank)
                </label>
                <select
                  value={linkedRfiId}
                  onChange={(e) => handleRfiSelect(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  <option value="">No RFI (Flagged &ldquo;No RFI&rdquo;)</option>
                  {projectRfis.map((r) => {
                    const rev = r.revisions.find(
                      (x) => x.revisionNo === r.currentRevision
                    );
                    return (
                      <option key={r.id} value={r.id}>
                        {r.rfiNumber} · {rev?.element ?? rev?.activityName}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  WBS Location
                </label>
                <WbsCascadingSelector
                  wbsNodes={wbsNodes}
                  projectId={id}
                  value={wbsSelection}
                  onChange={setWbsSelection}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Element *
                  </label>
                  <input
                    required
                    value={element}
                    onChange={(e) => setElement(e.target.value)}
                    placeholder="e.g. Slab S-402"
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Sub-location / Grid
                  </label>
                  <input
                    value={subLocation}
                    onChange={(e) => setSubLocation(e.target.value)}
                    placeholder="e.g. Grid B4–C4"
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Concrete Grade *
                  </label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                  >
                    {CONCRETE_GRADES.map((g) => (
                      <option key={g.grade} value={g.grade}>
                        {g.grade} (fck = {g.fck} MPa)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Pour Volume (m³) *
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={pourVolume}
                    onChange={(e) => setPourVolume(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Mix Source
                  </label>
                  <select
                    value={mixSource}
                    onChange={(e) =>
                      setMixSource(e.target.value as "RMC Supplier" | "Site Mix")
                    }
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                  >
                    <option value="RMC Supplier">RMC Supplier</option>
                    <option value="Site Mix">Site Mix</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Supplier Name
                  </label>
                  <input
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="e.g. UltraTech RMC"
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Challan No.
                  </label>
                  <input
                    value={challanNo}
                    onChange={(e) => setChallanNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Cement Type
                  </label>
                  <input
                    value={cementType}
                    onChange={(e) => setCementType(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Slump (mm)
                  </label>
                  <input
                    type="number"
                    value={slumpMm}
                    onChange={(e) => setSlumpMm(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Casting Date &amp; Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={castingAt}
                    onChange={(e) => setCastingAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Testing Lab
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

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#434655]">
                  Cube Numbers / Labels (Optional, e.g. PL78, PL 79, PL 80)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((i) => (
                    <input
                      key={i}
                      placeholder={`Cube ${i + 1} ID`}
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
                      className="px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                    />
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#191C1E]">
                    Casting Photo (with timestamp)
                  </div>
                  <div className="text-[11px] text-[#434655]">
                    {castingPhoto ? castingPhoto.name : "Upload photo of cube casting"}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#006A63] text-white text-xs font-bold cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#ECEEF0]">
                <button
                  type="button"
                  onClick={() => setShowRegister(false)}
                  className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                >
                  Register Sample
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cube Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
            <h3 className="font-headline font-bold text-lg text-[#191C1E]">
              Project Cube Testing Settings
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Standard Cube Size (mm)
                </label>
                <select
                  value={cubeSize}
                  onChange={(e) => setCubeSize(Number(e.target.value) as 100 | 150)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  <option value={150}>150 mm (22,500 mm²)</option>
                  <option value={100}>100 mm (10,000 mm²)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    7-Day Target (% of fck)
                  </label>
                  <input
                    type="number"
                    value={target7d}
                    onChange={(e) => setTarget7d(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    14-Day Target (% of fck)
                  </label>
                  <input
                    type="number"
                    value={target14d}
                    onChange={(e) => setTarget14d(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Lab List (comma-separated)
                </label>
                <input
                  value={labsText}
                  onChange={(e) => setLabsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await updateCubeSettings(id, {
                    cubeSizeMm: cubeSize,
                    target7dPct: target7d,
                    target14dPct: target14d,
                    labs: labsText
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  });
                  if (!res.ok && res.error) {
                    setRegError(res.error);
                  }
                  setShowSettings(false);
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </WebShell>
  );
}
