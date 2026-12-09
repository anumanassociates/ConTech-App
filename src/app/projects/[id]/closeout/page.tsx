"use client";

import React, { Suspense, use, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Cpu,
  Pin,
  Printer,
  ShieldCheck,
  X,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import DrawingPinViewer, { DrawingPinItem } from "@/components/DrawingPinViewer";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { computeCloseoutReadiness } from "@/lib/modules/calculations";
import {
  AssetCxStage,
  DrawingPinCoords,
  ProjectHandoverRecord,
  PunchListItemRecord,
} from "@/lib/modules/types";
import { prepareSitePhotoMedia } from "@/lib/media/uploadMedia";

type CloseoutTab = "assets" | "punch" | "handover" | "om";

function CloseoutPageInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as CloseoutTab | null;

  const {
    projects,
    projectDocuments,
    projectAssets,
    punchListItems,
    handoverRecords,
    currentUser,
    currentOrg,
    isCloudConnected,
    addProjectAsset,
    updateAssetCxStatus,
    addPunchListItem,
    advancePunchStatus,
    upsertHandoverRecord,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const [tab, setTab] = useState<CloseoutTab>(
    urlTab === "punch" || urlTab === "handover" || urlTab === "om" ? urlTab : "assets"
  );

  // Asset modal
  const [showAddAsset, setShowAddAsset] = useState(false);
  const [assetTag, setAssetTag] = useState("");
  const [assetName, setAssetName] = useState("");
  const [assetDisc, setAssetDisc] = useState("HVAC / MEP");
  const [assetLoc, setAssetLoc] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [omManualRef, setOmManualRef] = useState("");

  // Punch/Snag modal
  const [showAddSnag, setShowAddSnag] = useState(false);
  const [snagTitle, setSnagTitle] = useState("");
  const [snagDisc, setSnagDisc] = useState("Finishing");
  const [snagSeverity, setSnagSeverity] = useState<PunchListItemRecord["severity"]>("Major");
  const [snagLoc, setSnagLoc] = useState("");
  const [snagTrade, setSnagTrade] = useState("Civil Finishing Crew");
  const [snagDueDate, setSnagDueDate] = useState("2026-12-18");
  const [snagPin, setSnagPin] = useState<DrawingPinCoords | undefined>(undefined);
  const [snagBeforeUrl, setSnagBeforeUrl] = useState("");

  // Handover TOC/DNP form
  const [showAddToc, setShowAddToc] = useState(false);
  const [certNo, setCertNo] = useState("");
  const [certType, setCertType] =
    useState<ProjectHandoverRecord["certificateType"]>("TOC / Substantial Completion");
  const [scopeArea, setScopeArea] = useState("Entire Project Works");
  const [dnpStart, setDnpStart] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (urlTab === "assets" || urlTab === "punch" || urlTab === "handover" || urlTab === "om") {
      setTab(urlTab);
    }
  }, [urlTab]);

  const projectDocs = useMemo(
    () => projectDocuments.filter((d) => d.projectId === id),
    [projectDocuments, id]
  );
  const projectSnags = useMemo(
    () =>
      currentUser
        ? punchListItems.filter(
            (p) => p.projectId === id && canUserSeeModuleRecord(p.contractorOrgId, currentUser)
          )
        : [],
    [punchListItems, id, currentUser]
  );

  const snagPins = useMemo<DrawingPinItem[]>(
    () =>
      projectSnags
        .filter((s) => Boolean(s.pinCoords))
        .map((s) => ({
          id: s.id,
          kind: "Punch",
          code: s.snagNo,
          title: s.title,
          status: s.status,
          severityOrType: s.severity,
          coords: s.pinCoords!,
        })),
    [projectSnags]
  );

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const assets = projectAssets.filter(
    (a) => a.projectId === id && canUserSeeModuleRecord(a.contractorOrgId, currentUser)
  );
  const handovers = handoverRecords.filter((h) => h.projectId === id);
  const readiness = computeCloseoutReadiness({
    assets,
    punchItems: projectSnags,
    handoverRecords: handovers,
  });
  const publishedAsBuilts = projectDocs.filter(
    (d) => (d.category === "As-built" || d.cdeState === "Published")
  );
  const fullName = `${currentUser.firstName} ${currentUser.lastName}`;
  const isPmcOrClient =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "qc_lead" ||
    currentUser.role === "client";

  const handleBeforePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prep = await prepareSitePhotoMedia({
      file,
      projectId: id,
      isCloudConnected,
    });
    setSnagBeforeUrl(prep.dataUrl);
  };

  const handleAfterPhotoVerify = async (snagId: string, file?: File) => {
    let url = "";
    if (file) {
      const prep = await prepareSitePhotoMedia({
        file,
        projectId: id,
        isCloudConnected,
      });
      url = prep.dataUrl;
    }
    advancePunchStatus(snagId, "Rectified", url || undefined);
  };

  const handleSaveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    addProjectAsset({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      assetTag: assetTag.trim(),
      assetName: assetName.trim(),
      discipline: assetDisc,
      locationText: assetLoc.trim(),
      manufacturer: manufacturer.trim() || undefined,
      omManualRef: omManualRef.trim() || undefined,
      cxStage: "Installed",
      extraData: {},
    });
    setAssetTag("");
    setAssetName("");
    setAssetLoc("");
    setShowAddAsset(false);
  };

  const handleSaveSnag = (e: React.FormEvent) => {
    e.preventDefault();
    addPunchListItem({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      snagNo: `SNAG-${String(projectSnags.length + 21).padStart(3, "0")}`,
      title: snagTitle.trim(),
      discipline: snagDisc,
      severity: snagSeverity,
      locationText: snagLoc.trim(),
      assignedTrade: snagTrade.trim(),
      dueDate: snagDueDate || undefined,
      status: "Open",
      raisedBy: fullName,
      pinCoords: snagPin,
      beforePhotoUrl: snagBeforeUrl || undefined,
      extraData: {},
    });
    setSnagTitle("");
    setSnagLoc("");
    setSnagPin(undefined);
    setSnagBeforeUrl("");
    setShowAddSnag(false);
  };

  const handleSaveToc = (e: React.FormEvent) => {
    e.preventDefault();
    const dnpStartMs = Date.parse(dnpStart) || Date.now();
    const dnpEndIso = new Date(dnpStartMs + 365 * 86400000).toISOString().slice(0, 10);
    upsertHandoverRecord({
      projectId: id,
      certificateNo: certNo.trim() || `TOC-${String(handovers.length + 1).padStart(2, "0")}`,
      certificateType: certType,
      scopeArea: scopeArea.trim(),
      issuedDate: dnpStart,
      dnpStartDate: dnpStart,
      dnpEndDate: dnpEndIso,
      omManualsComplete: publishedAsBuilts.length > 0,
      asBuiltsComplete: publishedAsBuilts.length > 0,
      sparesHandedOver: false,
      trainingCompleted: false,
      finalAccountSettled: false,
      status: "In DNP",
      signedBy: fullName,
      remarks: "365-Day Defects Notification Period initiated.",
      extraData: {},
    });
    setCertNo("");
    setShowAddToc(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={18}
          actionLabel={
            tab === "assets"
              ? "Register MEP Asset"
              : tab === "punch"
                ? "Log 2D Snag / Punch Item"
                : "Issue TOC / Handover Cert"
          }
          onAction={() => {
            if (tab === "assets") setShowAddAsset(true);
            else if (tab === "punch") setShowAddSnag(true);
            else setShowAddToc(true);
          }}
          extraActions={
            <button
              type="button"
              onClick={() => setTab("punch")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#0037B0] text-[#0037B0] text-xs font-bold hover:bg-[#E0E1F4]/40"
            >
              <Pin className="w-3.5 h-3.5" /> Drop Snag on Drawing ({snagPins.length})
            </button>
          }
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">Asset Commissioning %</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0]">
              {readiness.cxCompletionPct}%
            </div>
            <div className="text-[11px] text-[#747686]">
              {readiness.commissionedAssets} / {readiness.totalAssets} assets Commissioned
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">Snag Closure Rate</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D]">
              {readiness.snagClosurePct}%
            </div>
            <div className="text-[11px] text-[#BA1A1A] font-semibold">
              {readiness.openSnags} open ({readiness.criticalOpenSnags} critical)
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">Active 365-Day DNP</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#006A63]">
              {readiness.dnpDaysRemaining !== null
                ? `${readiness.dnpDaysRemaining}d left`
                : "Pending TOC"}
            </div>
            <div className="text-[11px] text-[#747686]">FIDIC Cl. 11 / AIA G704 warranty</div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">CDE Published As-Builts</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E]">
              {publishedAsBuilts.length}
            </div>
            <div className="text-[11px] text-[#747686]">Ready for O&amp;M binder pack</div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#C4C5D7] pb-2">
          <button
            type="button"
            onClick={() => setTab("assets")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "assets"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Cpu className="w-3.5 h-3.5" /> Asset Registry &amp; Cx ({assets.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("punch")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "punch"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Pin className="w-3.5 h-3.5" /> 2D Pin Snag / Punch List ({projectSnags.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("handover")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "handover"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Award className="w-3.5 h-3.5" /> TOC (G704) &amp; 365d DNP ({handovers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("om")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "om"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <BookOpenCheck className="w-3.5 h-3.5" /> O&amp;M Handover Pack
          </button>
        </div>

        {/* Tab 1: Asset Cx */}
        {tab === "assets" && (
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                  <th className="py-2.5 px-3">Asset Tag</th>
                  <th className="py-2.5 px-3">Equipment Name &amp; Location</th>
                  <th className="py-2.5 px-3">O&amp;M / OEM</th>
                  <th className="py-2.5 px-3">Cx Stage (ASHRAE)</th>
                  <th className="py-2.5 px-3 text-right">Advance Cx Gate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF0]">
                {assets.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F7F9FB]">
                    <td className="py-3 px-3 font-mono-tabular font-bold text-[#0037B0]">
                      {a.assetTag}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#191C1E]">{a.assetName}</div>
                      <div className="text-[11px] text-[#434655]">
                        {a.discipline} · {a.locationText}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-[#434655]">
                      <div>{a.manufacturer ?? "—"}</div>
                      <div className="font-mono-tabular">{a.omManualRef ?? "No O&M ref"}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          a.cxStage === "Commissioned"
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : a.cxStage === "FPT Witnessed"
                              ? "bg-[#E0F2FE] text-[#0369A1]"
                              : "bg-[#FEF3C7] text-[#B45309]"
                        }`}
                      >
                        {a.cxStage}
                      </span>
                      {a.witnessBy && (
                        <div className="text-[10px] text-[#747686] mt-0.5">
                          Witnessed: {a.witnessBy}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {currentUser.role !== "client" && (
                        <select
                          value={a.cxStage}
                          onChange={(e) =>
                            updateAssetCxStatus(a.id, e.target.value as AssetCxStage)
                          }
                          className="px-2 py-1 rounded border border-[#C4C5D7] text-[11px] font-bold bg-white"
                        >
                          {(
                            [
                              "Installed",
                              "Pre-Functional",
                              "FPT Ready",
                              "FPT Witnessed",
                              "Commissioned",
                            ] as AssetCxStage[]
                          ).map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Interactive 2D Snag/Punch List */}
        {tab === "punch" && (
          <div className="space-y-4">
            {projectDocs.length > 0 && (
              <DrawingPinViewer
                documents={projectDocs}
                pins={snagPins}
                selectedCoords={snagPin}
                onSelectCoords={(c) => {
                  setSnagPin(c);
                  setShowAddSnag(true);
                }}
                title="2D Drawing Snag & Punch Pinning Board (Click Drawing to Log Snag)"
              />
            )}

            <div className="space-y-3">
              {projectSnags.map((snag) => (
                <div
                  key={snag.id}
                  className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                        {snag.snagNo}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          snag.severity === "Critical"
                            ? "bg-[#FFDAD6] text-[#93000A]"
                            : snag.severity === "Major"
                              ? "bg-[#FEF3C7] text-[#B45309]"
                              : "bg-[#ECEEF0] text-[#434655]"
                        }`}
                      >
                        {snag.severity}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          snag.status === "Closed" || snag.status === "QC Verified"
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : snag.status === "Rectified"
                              ? "bg-[#E0F2FE] text-[#0369A1]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                        }`}
                      >
                        {snag.status}
                      </span>
                      {snag.pinCoords && (
                        <span className="font-mono-tabular px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[10px] font-bold">
                          Pin: {snag.pinCoords.docNo} ({snag.pinCoords.xPct}%, {snag.pinCoords.yPct}%)
                        </span>
                      )}
                    </div>
                    <h3 className="font-headline font-bold text-sm text-[#191C1E]">{snag.title}</h3>
                    <div className="text-xs text-[#434655]">
                      <strong>Location:</strong> {snag.locationText} ·{" "}
                      <strong>Trade:</strong> {snag.assignedTrade}
                      {snag.dueDate ? ` · Due ${snag.dueDate}` : ""}
                    </div>
                    {snag.remarks && (
                      <div className="text-[11px] text-[#747686]">{snag.remarks}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {snag.beforePhotoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={snag.beforePhotoUrl}
                        alt="Before"
                        className="w-10 h-10 rounded object-cover border border-[#C4C5D7]"
                      />
                    )}
                    {snag.afterPhotoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={snag.afterPhotoUrl}
                        alt="After"
                        className="w-10 h-10 rounded object-cover border border-[#15803D]"
                      />
                    )}
                    {snag.status === "Open" && currentUser.role !== "client" && (
                      <label className="px-2.5 py-1.5 rounded bg-[#E0F2FE] text-[#0369A1] text-[11px] font-bold cursor-pointer">
                        Upload After &amp; Rectify
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            void handleAfterPhotoVerify(snag.id, e.target.files?.[0])
                          }
                        />
                      </label>
                    )}
                    {isPmcOrClient &&
                      (snag.status === "Open" || snag.status === "Rectified") && (
                        <button
                          type="button"
                          onClick={() => advancePunchStatus(snag.id, "QC Verified")}
                          className="px-2.5 py-1.5 rounded bg-[#15803D] text-white text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> QC Verify &amp; Close
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: TOC & 365-Day DNP */}
        {tab === "handover" && (
          <div className="space-y-4">
            {handovers.map((h) => (
              <div
                key={h.id}
                className="bg-white border border-[#C4C5D7] rounded-[8px] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular font-bold text-sm text-[#0037B0]">
                        {h.certificateNo}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[11px] font-bold">
                        {h.certificateType}
                      </span>
                    </div>
                    <h3 className="font-headline font-bold text-base text-[#191C1E] mt-1">
                      {h.scopeArea}
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-[#DCFCE7] text-[#15803D] text-xs font-bold">
                    {h.status} · Ends {h.dnpEndDate ?? "TBD"}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                  {[
                    { k: "omManualsComplete", label: "O&M Manuals" },
                    { k: "asBuiltsComplete", label: "As-Built CDE (A3/A4)" },
                    { k: "sparesHandedOver", label: "Attic Spares" },
                    { k: "trainingCompleted", label: "FM Training" },
                    { k: "finalAccountSettled", label: "Final Account" },
                  ].map((chk) => {
                    const checked = Boolean(h[chk.k as keyof ProjectHandoverRecord]);
                    return (
                      <button
                        key={chk.k}
                        type="button"
                        onClick={() =>
                          upsertHandoverRecord({
                            ...h,
                            [chk.k]: !checked,
                          })
                        }
                        className={`p-2 rounded border text-left font-bold ${
                          checked
                            ? "bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]"
                            : "bg-[#F7F9FB] border-[#C4C5D7] text-[#434655]"
                        }`}
                      >
                        {checked ? "✓ " : "○ "}
                        {chk.label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs text-[#434655]">
                  Signed By: <strong>{h.signedBy ?? "Pending"}</strong> · Issued: {h.issuedDate ?? "—"} · {h.remarks}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tab 4: Printable O&M Handover Pack */}
        {tab === "om" && (
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline font-bold text-lg text-[#191C1E] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#006A63]" />
                  Digital O&amp;M &amp; As-Built Handover Pack ({project.code})
                </h2>
                <p className="text-xs text-[#434655]">
                  Aggregates ISO 19650 Published (A1–A4) documents, Commissioned Assets, Verified Snags, and TOC warranty gates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="px-3.5 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save Binder PDF
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-[6px] border border-[#E0E2EC] bg-[#FAFBFD] space-y-1.5">
                <div className="font-bold text-[#0037B0]">
                  1. Published Drawings &amp; As-Builts ({publishedAsBuilts.length})
                </div>
                {publishedAsBuilts.map((d) => (
                  <div key={d.id} className="font-mono-tabular text-[11px] text-[#191C1E]">
                    • {d.docNo} ({d.revisionNo}) — {d.title} [{d.suitabilityCode ?? "A1"}]
                  </div>
                ))}
              </div>
              <div className="p-3.5 rounded-[6px] border border-[#E0E2EC] bg-[#FAFBFD] space-y-1.5">
                <div className="font-bold text-[#006A63]">
                  2. Commissioned &amp; Witnessed Assets ({assets.length})
                </div>
                {assets.map((a) => (
                  <div key={a.id} className="text-[11px] text-[#191C1E]">
                    • <strong>{a.assetTag}</strong> {a.assetName} — <em>{a.cxStage}</em> (
                    {a.omManualRef ?? "No manual ref"})
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add Asset Modal */}
      {showAddAsset && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveAsset}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-base">Register MEP / Facility Asset</h2>
              <button type="button" onClick={() => setShowAddAsset(false)}>
                <X className="w-4 h-4 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Asset Tag (e.g. AHU-TA-L05-01)"
                value={assetTag}
                onChange={(e) => setAssetTag(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
              />
              <input
                placeholder="Discipline (HVAC / ELV / Fire)"
                value={assetDisc}
                onChange={(e) => setAssetDisc(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              required
              placeholder="Equipment Name / Capacity"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <input
              required
              placeholder="Location / WBS Area"
              value={assetLoc}
              onChange={(e) => setAssetLoc(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="OEM Manufacturer"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="O&M Manual Ref"
                value={omManualRef}
                onChange={(e) => setOmManualRef(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddAsset(false)}
                className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save Asset
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Snag Modal */}
      {showAddSnag && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveSnag}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-lg w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-base">Log Snag / Punch Item</h2>
              <button type="button" onClick={() => setShowAddSnag(false)}>
                <X className="w-4 h-4 text-[#747686]" />
              </button>
            </div>
            {snagPin && (
              <div className="p-2 rounded bg-[#E0E1F4] text-[#0037B0] text-xs font-mono-tabular font-bold">
                Pinned Drawing: {snagPin.docNo} ({snagPin.xPct}%, {snagPin.yPct}%)
              </div>
            )}
            <input
              required
              placeholder="Defect / Snag Description"
              value={snagTitle}
              onChange={(e) => setSnagTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Discipline"
                value={snagDisc}
                onChange={(e) => setSnagDisc(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <select
                value={snagSeverity}
                onChange={(e) => setSnagSeverity(e.target.value as PunchListItemRecord["severity"])}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Critical">Critical</option>
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
              </select>
              <input
                type="date"
                value={snagDueDate}
                onChange={(e) => setSnagDueDate(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Room / Grid Location"
                value={snagLoc}
                onChange={(e) => setSnagLoc(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                required
                placeholder="Assigned Trade"
                value={snagTrade}
                onChange={(e) => setSnagTrade(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={handleBeforePhotoPick}
              className="text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddSnag(false)}
                className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Create Snag Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Issue TOC Modal */}
      {showAddToc && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveToc}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-base">
                Issue TOC (G704) &amp; Start 365-Day DNP
              </h2>
              <button type="button" onClick={() => setShowAddToc(false)}>
                <X className="w-4 h-4 text-[#747686]" />
              </button>
            </div>
            <select
              value={certType}
              onChange={(e) =>
                setCertType(e.target.value as ProjectHandoverRecord["certificateType"])
              }
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
            >
              <option value="TOC / Substantial Completion">TOC / Substantial Completion (G704)</option>
              <option value="Sectional Completion">Sectional Completion</option>
              <option value="Performance Certificate">Performance Certificate (Post-DNP)</option>
              <option value="O&M Handover Pack">O&amp;M Handover Pack</option>
            </select>
            <input
              placeholder="Certificate No. (auto if blank)"
              value={certNo}
              onChange={(e) => setCertNo(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <input
              required
              placeholder="Scope / Wing / Building"
              value={scopeArea}
              onChange={(e) => setScopeArea(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div>
              <label className="text-[11px] font-bold text-[#434655] block mb-1">
                Taking-Over / DNP Start Date (auto +365 days)
              </label>
              <input
                type="date"
                value={dnpStart}
                onChange={(e) => setDnpStart(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddToc(false)}
                className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Issue Certificate
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}

export default function CloseoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#434655]">Loading Closeout &amp; Commissioning...</div>}>
      <CloseoutPageInner id={id} />
    </Suspense>
  );
}
