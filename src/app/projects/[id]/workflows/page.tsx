"use client";

import React, { Suspense, use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  FolderTree,
  Layers,
  Milestone,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import {
  useAuth,
  useProjectStore,
  useRfiStore,
  useSuiteModules,
} from "@/lib/store/AppContext";
import {
  CDE_STATE_META,
  filterCompositeFoldersByModules,
  SUITABILITY_CODE_LABELS,
} from "@/lib/global/workflowDirectory";
import {
  CdeState,
  StageGateStatus,
  SuitabilityCode,
} from "@/lib/modules/types";
import { computeLpsConstraints } from "@/lib/modules/calculations";

type ExplorerTab = "folders" | "cde" | "gates";

function ProjectWorkflowsInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as ExplorerTab | null;

  const { currentUser } = useAuth();
  const { projects, wbsNodes } = useProjectStore();
  const { rfis } = useRfiStore();
  const {
    sitePhotos,
    projectDocuments,
    safetyRecords,
    contractsBoq,
    qualityChecks,
    ipcBills,
    dprEntries,
    mprReports,
    hindrances,
    manpowerLogs,
    scheduleActivities,
    momMeetings,
    submittals,
    permitsNoc,
    stageGates,
    projectMail,
    changeEvents,
    gatePasses,
    inventoryLedger,
    projectAssets,
    punchListItems,
    handoverRecords,
    promoteCdeState,
    addStageGate,
    updateStageGateStatus,
  } = useSuiteModules();

  const [tab, setTab] = useState<ExplorerTab>(
    urlTab === "cde" || urlTab === "gates" ? urlTab : "folders"
  );
  const [cdeFilter, setCdeFilter] = useState<"All" | CdeState>("All");
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    "00": true,
    "01": true,
    "03": true,
    "08": true,
    "09": true,
  });
  const [showAddGate, setShowAddGate] = useState(false);
  const [stageNo, setStageNo] = useState(5);
  const [stageName, setStageName] = useState("");
  const [deliverablesSummary, setDeliverablesSummary] = useState("");
  const [riskNotes, setRiskNotes] = useState("");

  useEffect(() => {
    if (urlTab === "cde" || urlTab === "gates" || urlTab === "folders") {
      setTab(urlTab);
    }
  }, [urlTab]);

  const project = projects.find((p) => p.id === id);

  const lpsStats = useMemo(
    () =>
      computeLpsConstraints({
        activities: scheduleActivities.filter((a) => a.projectId === id),
        rfis: rfis.filter((r) => r.projectId === id),
        submittals: submittals.filter((s) => s.projectId === id),
        permitsNoc: permitsNoc.filter((p) => p.projectId === id),
      }),
    [scheduleActivities, rfis, submittals, permitsNoc, id]
  );

  const countMap = useMemo<Record<string, number>>(() => {
    return {
      wbs: wbsNodes.filter((n) => n.projectId === id).length,
      stageGates: stageGates.filter((g) => g.projectId === id).length,
      permits: permitsNoc.filter((p) => p.projectId === id).length,
      documents: projectDocuments.filter((d) => d.projectId === id).length,
      submittals: submittals.filter((s) => s.projectId === id).length,
      mail: projectMail.filter((m) => m.projectId === id).length,
      rfis: rfis.filter((r) => r.projectId === id).length,
      photos: sitePhotos.filter((p) => p.projectId === id).length,
      schedule: scheduleActivities.filter((a) => a.projectId === id).length,
      lpsConstraints: lpsStats.blockedCount,
      dpr: dprEntries.filter((d) => d.projectId === id).length,
      manpower: manpowerLogs.filter((m) => m.projectId === id).length,
      hindrances: hindrances.filter((h) => h.projectId === id).length,
      quality: qualityChecks.filter((q) => q.projectId === id).length,
      safety: safetyRecords.filter((s) => s.projectId === id).length,
      logistics:
        gatePasses.filter((g) => g.projectId === id).length +
        inventoryLedger.filter((i) => i.projectId === id).length,
      contracts: contractsBoq.filter((c) => c.projectId === id).length,
      changeEvents: changeEvents.filter((c) => c.projectId === id).length,
      ipc: ipcBills.filter((b) => b.projectId === id).length,
      closeout:
        projectAssets.filter((a) => a.projectId === id).length +
        punchListItems.filter((p) => p.projectId === id).length +
        handoverRecords.filter((h) => h.projectId === id).length,
      mpr: mprReports.filter((m) => m.projectId === id).length,
      mom: momMeetings.filter((m) => m.projectId === id).length,
      dashboards: 1,
    };
  }, [
    id,
    wbsNodes,
    stageGates,
    permitsNoc,
    projectDocuments,
    submittals,
    projectMail,
    rfis,
    sitePhotos,
    scheduleActivities,
    lpsStats.blockedCount,
    dprEntries,
    manpowerLogs,
    hindrances,
    qualityChecks,
    safetyRecords,
    gatePasses,
    inventoryLedger,
    contractsBoq,
    changeEvents,
    ipcBills,
    projectAssets,
    punchListItems,
    handoverRecords,
    mprReports,
    momMeetings,
  ]);

  const cdeContainerItems = useMemo(() => {
    const list: Array<{
      id: string;
      entityType: "document" | "submittal" | "rfi";
      code: string;
      title: string;
      kindLabel: string;
      cdeState: CdeState;
      suitabilityCode: SuitabilityCode;
      href: string;
    }> = [];

    projectDocuments
      .filter((d) => d.projectId === id)
      .forEach((d) => {
        list.push({
          id: d.id,
          entityType: "document",
          code: `${d.docNo} (${d.revisionNo})`,
          title: d.title,
          kindLabel: `Doc · ${d.category}`,
          cdeState: d.cdeState ?? (d.status === "Approved for construction" ? "Published" : "Shared"),
          suitabilityCode: d.suitabilityCode ?? (d.status === "Approved for construction" ? "A1" : "S3"),
          href: `/projects/${id}/documents`,
        });
      });

    submittals
      .filter((s) => s.projectId === id)
      .forEach((s) => {
        list.push({
          id: s.id,
          entityType: "submittal",
          code: `${s.submittalNumber} · R${s.revision}`,
          title: s.title,
          kindLabel: `MAR · ${s.category}`,
          cdeState: s.cdeState ?? (s.status.startsWith("Approved") ? "Published" : "Shared"),
          suitabilityCode: s.suitabilityCode ?? (s.status.startsWith("Approved") ? "A2" : "S3"),
          href: `/projects/${id}/submittals`,
        });
      });

    rfis
      .filter((r) => r.projectId === id)
      .forEach((r) => {
        const rev = r.revisions.find((x) => x.revisionNo === r.currentRevision);
        list.push({
          id: r.id,
          entityType: "rfi",
          code: `${r.rfiNumber} · R${r.currentRevision}`,
          title: rev?.activityName ?? "Inspection / Information Request",
          kindLabel: rev?.rfiCategory === "Request for Information" ? "RFI" : "IR",
          cdeState:
            rev?.cdeState ??
            (r.status === "Approved" || r.status === "Approved with comments"
              ? "Published"
              : "WIP"),
          suitabilityCode: rev?.suitabilityCode ?? (r.status === "Approved" ? "A4" : "S1"),
          href: `/projects/${id}/quality/rfi/${r.id}`,
        });
      });

    return list;
  }, [projectDocuments, submittals, rfis, id]);

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const isSingleModule =
    (project.enabledModules ?? []).length === 1 && project.enabledModules?.[0] === "rfi";

  if (isSingleModule) {
    return (
      <WebShell projectId={id}>
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-6 max-w-xl space-y-3">
          <h1 className="font-headline font-bold text-lg text-[#191C1E]">
            Single-Module Workspace Active
          </h1>
          <p className="text-xs text-[#434655]">
            This project is configured with the flat IR / RFI Only preset, so the Composite Structured Folder Explorer (00–10) is hidden to keep navigation focused.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <Link
              href={`/projects/${id}/quality/rfi`}
              className="px-3.5 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
            >
              Open Inspection &amp; RFIs
            </Link>
            <Link
              href={`/projects/${id}/setup?tab=subscription`}
              className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#191C1E]"
            >
              Manage Subscription Preset
            </Link>
          </div>
        </div>
      </WebShell>
    );
  }

  const isPmcOrAdmin =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "qc_lead" ||
    currentUser.role === "client";

  const folders = filterCompositeFoldersByModules(project.enabledModules);
  const projectGates = stageGates
    .filter((g) => g.projectId === id)
    .sort((a, b) => a.stageNo - b.stageNo);
  const filteredCdeItems =
    cdeFilter === "All"
      ? cdeContainerItems
      : cdeContainerItems.filter((item) => item.cdeState === cdeFilter);

  const publishedCount = cdeContainerItems.filter((c) => c.cdeState === "Published").length;
  const publishedPct =
    cdeContainerItems.length > 0
      ? Math.round((publishedCount / cdeContainerItems.length) * 100)
      : 0;

  const handleCreateGate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageName.trim()) return;
    addStageGate({
      projectId: id,
      stageNo,
      stageName: stageName.trim(),
      gateStatus: "Not Started",
      leadReviewer: `${currentUser.firstName} ${currentUser.lastName}`,
      deliverablesSummary: deliverablesSummary.trim(),
      riskNotes: riskNotes.trim() || undefined,
      extraData: {},
    });
    setStageName("");
    setDeliverablesSummary("");
    setRiskNotes("");
    setShowAddGate(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0037B0] uppercase tracking-wider">
              <FolderTree className="w-3.5 h-3.5" />
              ISO 19650 · RIBA Stages · AIA / FIDIC / LPS Composite Taxonomy
            </div>
            <h1 className="font-headline font-bold text-[26px] text-[#191C1E] mt-0.5">
              Composite Workflows (Folders 00–10)
            </h1>
            <p className="text-sm text-[#434655]">
              Structured end-to-end project directory linking Governance, RIBA Stage Gates, Design CDE, LPS Constraints, Logistics &amp; Closeout.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const allExpanded = folders.every((f) => expandedFolders[f.folderNo]);
                const next: Record<string, boolean> = {};
                folders.forEach((f) => {
                  next[f.folderNo] = !allExpanded;
                });
                setExpandedFolders(next);
              }}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold text-[#191C1E]"
            >
              Toggle All Folders
            </button>
            <Link
              href={`/projects/${id}/site-data`}
              className="px-3.5 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <FolderKanban className="w-3.5 h-3.5" />
              Module Cards ({project.enabledModules?.length ?? 18})
            </Link>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">Active Folder Tree</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E] mt-0.5">
              {folders.length} Folders
            </div>
            <div className="text-[11px] text-[#747686]">
              {folders.reduce((s, f) => s + f.subWorkflows.length, 0)} active sub-workflows
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">CDE Published Rate (A1–A4)</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D] mt-0.5">
              {publishedPct}%
            </div>
            <div className="text-[11px] text-[#747686]">
              {publishedCount} / {cdeContainerItems.length} containers Published
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">RIBA Stage Gates Approved</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0] mt-0.5">
              {projectGates.filter((g) => g.gateStatus === "Approved").length} / {projectGates.length}
            </div>
            <div className="text-[11px] text-[#747686]">Formal client/PMC stage exits</div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">LPS Make-Ready Blockers</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#B45309] mt-0.5">
              {lpsStats.blockedCount}
            </div>
            <div className="text-[11px] text-[#747686]">
              Activities constrained by open RFIs/MARs/Permits
            </div>
          </div>
        </div>

        {/* Explorer View Switcher Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#C4C5D7] pb-2">
          <button
            type="button"
            onClick={() => setTab("folders")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "folders"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <FolderTree className="w-3.5 h-3.5" />
            Folder Tree (00–10)
          </button>
          <button
            type="button"
            onClick={() => setTab("cde")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "cde"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            ISO 19650 CDE Matrix ({cdeContainerItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("gates")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "gates"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Milestone className="w-3.5 h-3.5" />
            RIBA Stage Gates 01_01 ({projectGates.length})
          </button>
        </div>

        {/* Tab 1: Folder Tree */}
        {tab === "folders" && (
          <div className="space-y-3">
            {folders.map((folder) => {
              const isOpen = Boolean(expandedFolders[folder.folderNo]);
              return (
                <div
                  key={folder.folderNo}
                  className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedFolders((prev) => ({
                        ...prev,
                        [folder.folderNo]: !prev[folder.folderNo],
                      }))
                    }
                    className="w-full px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F7F9FB] text-left"
                  >
                    <div className="flex items-center gap-3">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-[#0037B0]" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#434655]" />
                      )}
                      <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
                        {folder.code}
                      </span>
                      <div>
                        <div className="font-headline font-bold text-sm text-[#191C1E]">
                          {folder.title}
                        </div>
                        <div className="text-[11px] text-[#434655]">
                          {folder.lifecyclePhase} · {folder.standardsSummary}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono-tabular font-bold text-[#747686]">
                      {folder.subWorkflows.length} workflows
                    </span>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#ECEEF0] bg-[#FAFBFD] p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {folder.subWorkflows.map((sw) => {
                        const cnt = sw.countKey ? countMap[sw.countKey] ?? 0 : null;
                        const href = sw.queryTab
                          ? `/projects/${id}/${sw.routeSegment}?tab=${sw.queryTab}`
                          : `/projects/${id}/${sw.routeSegment}`;
                        return (
                          <Link
                            key={sw.folderCode}
                            href={href}
                            className="bg-white border border-[#C4C5D7] hover:border-[#0037B0] rounded-[6px] p-3.5 flex flex-col justify-between gap-2 transition-colors"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono-tabular text-[11px] font-bold text-[#0037B0]">
                                  {sw.folderCode}
                                </span>
                                {cnt !== null && (
                                  <span className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#F2F4F6] text-[#191C1E]">
                                    {cnt}
                                  </span>
                                )}
                              </div>
                              <div className="font-bold text-xs text-[#191C1E] mt-1">
                                {sw.title}
                              </div>
                              <p className="text-[11px] text-[#434655] mt-1">
                                {sw.description}
                              </p>
                            </div>
                            <div className="pt-2 border-t border-[#ECEEF0] flex items-center justify-between text-[10px]">
                              <span className="text-[#747686] font-medium truncate">
                                {sw.standardsRef}
                              </span>
                              <span className="font-bold text-[#0037B0] inline-flex items-center gap-0.5 shrink-0">
                                Open <ArrowRight className="w-3 h-3" />
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Tab 2: ISO 19650 CDE Matrix */}
        {tab === "cde" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(["All", "WIP", "Shared", "Published", "Archived"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCdeFilter(st)}
                    className={`px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                      cdeFilter === st
                        ? "bg-[#0037B0] text-white border-[#0037B0]"
                        : "bg-white text-[#434655] border-[#C4C5D7]"
                    }`}
                  >
                    {st === "All"
                      ? `All (${cdeContainerItems.length})`
                      : `${CDE_STATE_META[st].code} (${
                          cdeContainerItems.filter((c) => c.cdeState === st).length
                        })`}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-[#434655]">
                Only <strong>03_PUBLISHED (A1–A4)</strong> containers represent IFC construction or handover records.
              </div>
            </div>

            <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                    <th className="py-2.5 px-3">Container Code</th>
                    <th className="py-2.5 px-3">Deliverable Title</th>
                    <th className="py-2.5 px-3">CDE State</th>
                    <th className="py-2.5 px-3">Suitability</th>
                    {isPmcOrAdmin && <th className="py-2.5 px-3 text-right">Promote CDE Container</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF0]">
                  {filteredCdeItems.map((item) => {
                    const meta = CDE_STATE_META[item.cdeState];
                    return (
                      <tr key={`${item.entityType}-${item.id}`} className="hover:bg-[#F7F9FB]">
                        <td className="py-2.5 px-3">
                          <Link
                            href={item.href}
                            className="font-mono-tabular font-bold text-[#0037B0] hover:underline"
                          >
                            {item.code}
                          </Link>
                          <div className="text-[10px] text-[#747686]">{item.kindLabel}</div>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#191C1E]">
                          {item.title}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.code}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-[11px] text-[#434655]">
                          {SUITABILITY_CODE_LABELS[item.suitabilityCode] ?? item.suitabilityCode}
                        </td>
                        {isPmcOrAdmin && (
                          <td className="py-2.5 px-3 text-right space-x-1">
                            {item.cdeState !== "Shared" && (
                              <button
                                type="button"
                                onClick={() =>
                                  promoteCdeState(item.entityType, item.id, "Shared", "S3")
                                }
                                className="px-2 py-1 rounded bg-amber-100 text-amber-900 font-bold text-[10px]"
                              >
                                Move to Shared (S3)
                              </button>
                            )}
                            {item.cdeState !== "Published" && (
                              <button
                                type="button"
                                onClick={() =>
                                  promoteCdeState(item.entityType, item.id, "Published", "A1")
                                }
                                className="px-2 py-1 rounded bg-emerald-100 text-emerald-900 font-bold text-[10px]"
                              >
                                Publish (A1)
                              </button>
                            )}
                            {item.cdeState !== "Archived" && (
                              <button
                                type="button"
                                onClick={() =>
                                  promoteCdeState(item.entityType, item.id, "Archived", "A4")
                                }
                                className="px-2 py-1 rounded bg-zinc-200 text-zinc-800 font-bold text-[10px]"
                              >
                                Archive (A4)
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: RIBA Stage Gates */}
        {tab === "gates" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  RIBA Plan of Work Stage Gate Reviews (01_01)
                </h2>
                <p className="text-xs text-[#434655]">
                  Formal stage-by-stage client and PMC sign-offs before advancing downstream packages.
                </p>
              </div>
              {isPmcOrAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddGate(true)}
                  className="px-3 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Stage Gate
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {projectGates.map((gate) => (
                <div
                  key={gate.id}
                  className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
                        Stage {gate.stageNo}
                      </span>
                      <h3 className="font-headline font-bold text-sm text-[#191C1E] mt-1">
                        {gate.stageName}
                      </h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        gate.gateStatus === "Approved"
                          ? "bg-[#DCFCE7] text-[#15803D]"
                          : gate.gateStatus === "Conditional"
                            ? "bg-[#FEF3C7] text-[#B45309]"
                            : gate.gateStatus === "In Review"
                              ? "bg-[#E0F2FE] text-[#0369A1]"
                              : "bg-[#ECEEF0] text-[#434655]"
                      }`}
                    >
                      {gate.gateStatus}
                    </span>
                  </div>

                  <p className="text-xs text-[#434655]">{gate.deliverablesSummary}</p>
                  {gate.riskNotes && (
                    <div className="text-[11px] text-[#78350F] bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-1.5 rounded">
                      Gate Note: {gate.riskNotes}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#ECEEF0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#747686]">
                    <span>
                      Lead: <strong>{gate.leadReviewer ?? "PMC"}</strong>
                      {gate.signedOffBy ? ` · Signed by ${gate.signedOffBy} (${gate.signedOffAt})` : ""}
                    </span>
                    {isPmcOrAdmin && gate.gateStatus !== "Approved" && (
                      <div className="flex items-center gap-1.5">
                        {(["In Review", "Conditional", "Approved"] as StageGateStatus[]).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => updateStageGateStatus(gate.id, st)}
                              className={`px-2 py-1 rounded text-[10px] font-bold ${
                                st === "Approved"
                                  ? "bg-[#15803D] text-white"
                                  : st === "Conditional"
                                    ? "bg-[#FEF3C7] text-[#92400E]"
                                    : "bg-[#E0E1F4] text-[#0037B0]"
                              }`}
                            >
                              {st === "Approved" && <CheckCircle2 className="w-3 h-3 inline mr-0.5" />}
                              {st}
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showAddGate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleCreateGate}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-base flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0037B0]" /> Add RIBA Stage Gate (01_01)
              </h2>
              <button type="button" onClick={() => setShowAddGate(false)}>
                <X className="w-4 h-4 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <select
                value={stageNo}
                onChange={(e) => setStageNo(Number(e.target.value))}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    RIBA Stage {n}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Stage Name (e.g. Technical Design Sign-Off)"
                value={stageName}
                onChange={(e) => setStageName(e.target.value)}
                className="col-span-2 px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Required Stage Exit Deliverables Summary"
              value={deliverablesSummary}
              onChange={(e) => setDeliverablesSummary(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <input
              placeholder="Risk / Gate Hold Notes (optional)"
              value={riskNotes}
              onChange={(e) => setRiskNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddGate(false)}
                className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save Stage Gate
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}

export default function ProjectWorkflowsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#434655]">Loading Composite Workflows...</div>}>
      <ProjectWorkflowsInner id={id} />
    </Suspense>
  );
}
