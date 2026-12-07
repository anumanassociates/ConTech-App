"use client";

import React, { use, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Columns,
  Copy,
  FolderTree,
  GitBranch,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import { PROJECT_TYPE_LABELS } from "@/lib/modules/types";
import { WbsExecutionMode, WbsMode, WbsNode } from "@/lib/types";
import {
  buildParallelLevelMatrix,
  getProjectWbsStats,
  getSuggestedLevelType,
  getWbsChildren,
  isWbsLeaf,
  MAX_WBS_DEPTH,
  WBS_LEVEL_PRESETS,
} from "@/lib/wbs";

export default function ProjectSetupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    wbsNodes,
    people,
    projectMembers,
    addWbsNode,
    updateWbsNode,
    deleteWbsNode,
    cloneWbsSubtreeToSiblings,
    updateProjectWbsMode,
    seedProjectWbsFromCatalog,
    toggleProjectMember,
    updateProjectSla,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const [tab, setTab] = useState<"wbs" | "people" | "quality" | "safety">("wbs");
  const [wbsSearch, setWbsSearch] = useState("");
  const [wbsView, setWbsView] = useState<"tree" | "matrix">("tree");
  const [peopleSearch, setPeopleSearch] = useState("");

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [newRootName, setNewRootName] = useState("");
  const [newRootLevelType, setNewRootLevelType] = useState("Workstream");
  const [newRootExecMode, setNewRootExecMode] = useState<WbsExecutionMode>("parallel");
  const [newRootStreamGroup, setNewRootStreamGroup] = useState("");

  const [addingChildOfId, setAddingChildOfId] = useState<string | null>(null);
  const [childName, setChildName] = useState("");
  const [childLevelType, setChildLevelType] = useState("");
  const [childExecMode, setChildExecMode] = useState<WbsExecutionMode>("sequential");
  const [childAllowRfi, setChildAllowRfi] = useState(false);

  const [syncSourceId, setSyncSourceId] = useState<string>("");
  const [syncNotice, setSyncNotice] = useState<string>("");

  const [slaAssign, setSlaAssign] = useState(project?.slaConfig.assignmentHours ?? 4);
  const [slaReview, setSlaReview] = useState(project?.slaConfig.reviewHours ?? 24);
  const [slaWarn, setSlaWarn] = useState(project?.slaConfig.nearBreachHours ?? 2);
  const [slaNotice, setSlaNotice] = useState(project?.slaConfig.noticePeriodHours ?? 24);
  const [slaSaved, setSlaSaved] = useState(false);

  if (!project) {
    return (
      <WebShell>
        <div className="text-sm text-[#434655]">Project not found.</div>
      </WebShell>
    );
  }

  const projectNodes = wbsNodes.filter((n) => n.projectId === id);
  const rootNodes = getWbsChildren(wbsNodes, id, null);
  const wbsStats = getProjectWbsStats(wbsNodes, id);
  const parallelMatrix = buildParallelLevelMatrix(wbsNodes, id);
  const activeSyncSourceId =
    rootNodes.find((r) => r.id === syncSourceId)?.id ?? rootNodes[0]?.id ?? "";

  const searchLower = wbsSearch.trim().toLowerCase();
  const nodeMatchesSearch = (node: WbsNode): boolean => {
    if (!searchLower) return true;
    if (
      node.name.toLowerCase().includes(searchLower) ||
      node.code.toLowerCase().includes(searchLower) ||
      node.levelType.toLowerCase().includes(searchLower)
    ) {
      return true;
    }
    return getWbsChildren(wbsNodes, id, node.id).some(nodeMatchesSearch);
  };

  const toggleCollapse = (nodeId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const openAddChild = (parent: WbsNode) => {
    setAddingChildOfId(parent.id);
    setChildName("");
    setChildLevelType(getSuggestedLevelType(parent.depth + 1));
    setChildExecMode(parent.depth === 1 ? "sequential" : "parallel");
    setChildAllowRfi(false);
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      next.delete(parent.id);
      return next;
    });
  };

  const renderTreeNode = (node: WbsNode): React.ReactNode => {
    if (!nodeMatchesSearch(node)) return null;
    const children = getWbsChildren(wbsNodes, id, node.id);
    const leaf = isWbsLeaf(projectNodes, node.id);
    const isCollapsed = collapsedIds.has(node.id) && !searchLower;
    const canAddChild = node.depth < MAX_WBS_DEPTH;
    const presets = WBS_LEVEL_PRESETS[node.depth + 1] ?? ["Sub-Level"];

    return (
      <div key={node.id} className="space-y-1">
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[6px] bg-[#FFFFFF] border border-[#E2E4EC] hover:border-[#0037B0]/50 transition-colors"
          style={{ marginLeft: `${(node.depth - 1) * 20}px` }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {children.length > 0 ? (
              <button
                type="button"
                onClick={() => toggleCollapse(node.id)}
                className="p-0.5 rounded text-[#434655] hover:bg-[#ECEEF0]"
                aria-label="Toggle branch"
              >
                {isCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            ) : (
              <span className="w-5 inline-block text-center text-[10px] text-[#747686]">•</span>
            )}
            <span className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#F2F4F6] text-[#191C1E]">
              {node.code || `L${node.depth}`}
            </span>
            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
              L{node.depth} · {node.levelType}
            </span>
            <span className="text-sm font-bold text-[#191C1E] truncate">{node.name}</span>
            {node.streamGroup && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F2F4F6] text-[#434655]">
                {node.streamGroup}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                updateWbsNode(node.id, {
                  executionMode:
                    node.executionMode === "parallel" ? "sequential" : "parallel",
                })
              }
              title="Toggle Parallel (Synchronous) vs Sequential execution"
              className={`text-[10px] font-bold px-2 py-0.5 rounded-[4px] border transition-colors ${
                node.executionMode === "parallel"
                  ? "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]"
                  : "bg-[#F2F4F6] text-[#434655] border-[#C4C5D7]"
              }`}
            >
              {node.executionMode === "parallel" ? "⇄ Parallel" : "→ Sequential"}
            </button>

            {leaf ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-[4px] bg-[#DCFCE7] text-[#14532D]">
                RFI Leaf
              </span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  updateWbsNode(node.id, { allowRfi: !Boolean(node.allowRfi) })
                }
                title="Optional: allow raising RFIs directly on this parent node"
                className={`text-[10px] font-bold px-2 py-0.5 rounded-[4px] border ${
                  node.allowRfi
                    ? "bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]"
                    : "bg-[#FFFFFF] text-[#747686] border-[#E2E4EC]"
                }`}
              >
                {node.allowRfi ? "RFI Enabled" : "Allow RFI"}
              </button>
            )}

            {canAddChild && (
              <button
                type="button"
                onClick={() => openAddChild(node)}
                className="text-[11px] font-bold px-2 py-0.5 rounded-[4px] bg-[#0037B0] text-white inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                L{node.depth + 1}
              </button>
            )}
            <button
              type="button"
              onClick={() => deleteWbsNode(node.id)}
              title="Delete node and descendants"
              className="p-1 rounded text-[#747686] hover:text-[#BA1A1A] hover:bg-[#FFDAD6]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {addingChildOfId === node.id && (
          <div
            className="p-3 rounded-[6px] bg-[#F7F9FB] border border-[#0037B0] flex flex-wrap items-center gap-2"
            style={{ marginLeft: `${node.depth * 20}px` }}
          >
            <input
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              placeholder={`Add Level ${node.depth + 1} child under ${node.name}...`}
              className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
            />
            <input
              list={`presets-l${node.depth + 1}`}
              value={childLevelType}
              onChange={(e) => setChildLevelType(e.target.value)}
              placeholder="Level label"
              className="w-32 px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
            />
            <datalist id={`presets-l${node.depth + 1}`}>
              {presets.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <select
              value={childExecMode}
              onChange={(e) => setChildExecMode(e.target.value as WbsExecutionMode)}
              className="px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
            >
              <option value="parallel">Parallel</option>
              <option value="sequential">Sequential</option>
            </select>
            <label className="inline-flex items-center gap-1 text-[11px] text-[#434655]">
              <input
                type="checkbox"
                checked={childAllowRfi}
                onChange={(e) => setChildAllowRfi(e.target.checked)}
              />
              Allow RFI
            </label>
            <button
              type="button"
              onClick={() => {
                if (!childName.trim()) return;
                addWbsNode({
                  projectId: id,
                  parentId: node.id,
                  levelType: childLevelType.trim() || getSuggestedLevelType(node.depth + 1),
                  name: childName.trim(),
                  executionMode: childExecMode,
                  allowRfi: childAllowRfi,
                });
                setAddingChildOfId(null);
                setChildName("");
              }}
              className="px-3 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setAddingChildOfId(null)}
              className="px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#434655]"
            >
              Cancel
            </button>
          </div>
        )}

        {!isCollapsed && children.map((child) => renderTreeNode(child))}
      </div>
    );
  };

  const filteredPeople = people.filter((p) =>
    `${p.firstName} ${p.lastName} ${p.designation}`
      .toLowerCase()
      .includes(peopleSearch.toLowerCase())
  );

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div>
          <div className="text-xs font-bold text-[#747686] uppercase tracking-wider">
            {project.name}
          </div>
          <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
            Project Setup
          </h1>
        </div>

        {/* Sub-tabs */}
        <div className="flex border-b border-[#C4C5D7] gap-6">
          {(["wbs", "people", "quality", "safety"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`pb-2.5 text-sm font-bold capitalize border-b-2 transition-colors ${
                tab === t
                  ? "border-[#0037B0] text-[#0037B0]"
                  : "border-transparent text-[#434655] hover:text-[#191C1E]"
              }`}
            >
              {t === "wbs" ? "WBS" : t}
            </button>
          ))}
        </div>

        {tab === "wbs" && (
          <div className="space-y-4">
            {/* WBS Architecture Controls */}
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#434655] flex items-center gap-1.5">
                    <FolderTree className="w-4 h-4 text-[#0037B0]" />
                    WBS Mode:
                  </span>
                  <select
                    value={project.wbsMode ?? "hybrid"}
                    onChange={(e) =>
                      updateProjectWbsMode(id, e.target.value as WbsMode)
                    }
                    className="px-2.5 py-1 rounded-[6px] border border-[#C4C5D7] text-xs font-bold bg-[#F7F9FB] text-[#191C1E]"
                  >
                    <option value="hybrid">Hybrid (Synchronous + Asymmetric)</option>
                    <option value="synchronous">Synchronous (Parallel Uniform Levels)</option>
                    <option value="asynchronous">Asynchronous (Asymmetric Variable Depth)</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#434655]">
                  <span className="font-mono-tabular font-bold">
                    {wbsStats.rootCount} root streams ({wbsStats.parallelRootCount} parallel)
                  </span>
                  <span>·</span>
                  <span className="font-mono-tabular font-bold">
                    {wbsStats.leafCount} RFI-ready leaves
                  </span>
                  <span>·</span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-bold ${
                      wbsStats.isAsymmetric
                        ? "bg-[#FEF3C7] text-[#78350F]"
                        : "bg-[#DCFCE7] text-[#14532D]"
                    }`}
                  >
                    {wbsStats.totalNodes === 0
                      ? "Empty WBS"
                      : wbsStats.isAsymmetric
                      ? `Asymmetric Depths L${wbsStats.minLeafDepth}–L${wbsStats.maxLeafDepth}`
                      : `Uniform Depth L${wbsStats.maxLeafDepth}`}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#747686] absolute left-2.5 top-2" />
                  <input
                    type="search"
                    value={wbsSearch}
                    onChange={(e) => setWbsSearch(e.target.value)}
                    placeholder="Search WBS..."
                    className="pl-8 pr-3 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs w-48"
                  />
                </div>
                <div className="inline-flex rounded-[6px] border border-[#C4C5D7] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      const added = seedProjectWbsFromCatalog(id);
                      setSyncNotice(
                        added > 0
                          ? `Added ${added} WBS nodes from ${PROJECT_TYPE_LABELS[project.projectType ?? "commercial"]} Master Catalog.`
                          : "Catalog WBS items are already seeded in this project."
                      );
                      setTimeout(() => setSyncNotice(""), 3500);
                    }}
                    className="px-3 py-1.5 rounded-[6px] border border-[#006A63] text-[#006A63] hover:bg-[#99EFE5]/30 text-xs font-bold"
                  >
                    + Seed {PROJECT_TYPE_LABELS[project.projectType ?? "commercial"]} Catalog
                  </button>
                  <button
                    type="button"
                    onClick={() => setWbsView("tree")}
                    className={`px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 ${
                      wbsView === "tree"
                        ? "bg-[#0037B0] text-white"
                        : "bg-[#FFFFFF] text-[#434655]"
                    }`}
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    Asymmetric Tree (L1–L6)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWbsView("matrix")}
                    className={`px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 ${
                      wbsView === "matrix"
                        ? "bg-[#0037B0] text-white"
                        : "bg-[#FFFFFF] text-[#434655]"
                    }`}
                  >
                    <Columns className="w-3.5 h-3.5" />
                    Synchronous Matrix
                  </button>
                </div>
              </div>
            </div>

            {wbsView === "tree" ? (
              <div className="space-y-3">
                {/* Add Root Workstream */}
                <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 flex flex-wrap items-center gap-2">
                  <input
                    placeholder="Add root workstream / deliverable (e.g. Tower D, Site Utilities)..."
                    value={newRootName}
                    onChange={(e) => setNewRootName(e.target.value)}
                    className="flex-1 min-w-[220px] px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                  <input
                    list="presets-l1"
                    value={newRootLevelType}
                    onChange={(e) => setNewRootLevelType(e.target.value)}
                    placeholder="Level 1 type"
                    className="w-32 px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                  <datalist id="presets-l1">
                    {WBS_LEVEL_PRESETS[1].map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                  <input
                    value={newRootStreamGroup}
                    onChange={(e) => setNewRootStreamGroup(e.target.value)}
                    placeholder="Stream group (optional)"
                    className="w-36 px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                  <select
                    value={newRootExecMode}
                    onChange={(e) =>
                      setNewRootExecMode(e.target.value as WbsExecutionMode)
                    }
                    className="px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="parallel">⇄ Parallel (Sync)</option>
                    <option value="sequential">→ Sequential</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newRootName.trim()) return;
                      addWbsNode({
                        projectId: id,
                        parentId: null,
                        levelType: newRootLevelType.trim() || "Workstream",
                        name: newRootName.trim(),
                        executionMode: newRootExecMode,
                        streamGroup: newRootStreamGroup.trim() || undefined,
                      });
                      setNewRootName("");
                      setNewRootStreamGroup("");
                    }}
                    className="px-3.5 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Root
                  </button>
                </div>

                {/* Multi-depth Tree */}
                <div className="space-y-2">
                  {rootNodes.length === 0 ? (
                    <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-8 text-center text-xs text-[#747686]">
                      No WBS nodes defined yet. Add a root workstream above to begin building synchronous parallel streams or variable-depth branches (up to Level {MAX_WBS_DEPTH}).
                    </div>
                  ) : (
                    rootNodes.map((root) => renderTreeNode(root))
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Synchronous Parallel Sibling Sync Bar */}
                <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#434655]">
                    <span className="font-bold text-[#191C1E]">
                      Synchronous Parallel Alignment:
                    </span>{" "}
                    Compare parallel deliverables side-by-side across matching levels, or clone a source branch&apos;s child structure to all parallel siblings.
                  </div>
                  {rootNodes.filter((r) => r.executionMode === "parallel").length >= 2 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={activeSyncSourceId}
                        onChange={(e) => setSyncSourceId(e.target.value)}
                        className="px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs bg-white font-bold"
                      >
                        {rootNodes
                          .filter((r) => r.executionMode === "parallel")
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              Source: {r.name}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const targetIds = rootNodes
                            .filter(
                              (r) =>
                                r.executionMode === "parallel" &&
                                r.id !== activeSyncSourceId
                            )
                            .map((r) => r.id);
                          const count = cloneWbsSubtreeToSiblings(
                            activeSyncSourceId,
                            targetIds
                          );
                          setSyncNotice(
                            count > 0
                              ? `Synced ${count} missing child WBS node(s) across parallel siblings.`
                              : "Parallel siblings already share the same child structure."
                          );
                          setTimeout(() => setSyncNotice(""), 3500);
                        }}
                        className="px-3 py-1.5 rounded-[6px] bg-[#006A63] text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Sync Structure to Parallel Siblings
                      </button>
                    </div>
                  )}
                </div>

                {syncNotice && (
                  <div className="p-3 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D]">
                    {syncNotice}
                  </div>
                )}

                <div className="overflow-x-auto bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7]">
                        <th className="py-2.5 px-3 font-bold text-[#434655] w-24">
                          Level
                        </th>
                        {parallelMatrix.columns.map((col) => (
                          <th key={col.root.id} className="py-2.5 px-3 min-w-[200px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#191C1E]">
                                {col.root.code} · {col.root.name}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  col.root.executionMode === "parallel"
                                    ? "bg-[#E0F2FE] text-[#0369A1]"
                                    : "bg-[#ECEEF0] text-[#434655]"
                                }`}
                              >
                                {col.root.executionMode === "parallel" ? "Parallel" : "Seq"} · L{col.maxDepth}
                              </span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEF0]">
                      {Array.from({ length: parallelMatrix.maxDepth }, (_, i) => i + 1).map(
                        (lvl) => (
                          <tr key={lvl} className="align-top">
                            <td className="py-3 px-3 font-mono-tabular font-bold text-[#0037B0] bg-[#F7F9FB]">
                              Level {lvl}
                            </td>
                            {parallelMatrix.columns.map((col) => {
                              const lvlNodes = col.levels.get(lvl) ?? [];
                              return (
                                <td key={col.root.id} className="py-2.5 px-3">
                                  {lvlNodes.length === 0 ? (
                                    <span className="text-[11px] text-[#747686] italic">
                                      Stops at L{col.maxDepth}
                                    </span>
                                  ) : (
                                    <div className="space-y-1">
                                      {lvlNodes.map((n) => (
                                        <div
                                          key={n.id}
                                          className="px-2 py-1 rounded bg-[#F7F9FB] border border-[#E2E4EC] flex items-center justify-between gap-1.5"
                                        >
                                          <span className="font-bold text-[#191C1E] truncate">
                                            {n.code} {n.name}
                                          </span>
                                          <span className="text-[10px] text-[#434655] shrink-0">
                                            {n.levelType}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "people" && (
          <div className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
              <input
                type="search"
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
                placeholder="Search people"
                className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm"
              />
            </div>

            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] divide-y divide-[#ECEEF0]">
              {filteredPeople.map((person) => {
                const member = projectMembers.find(
                  (m) => m.projectId === id && m.personId === person.id
                );
                const isActive = Boolean(member?.active);
                return (
                  <label
                    key={person.id}
                    className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-[#F7F9FB]"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={() => toggleProjectMember(id, person.id)}
                        className="rounded border-[#747686] text-[#0037B0]"
                      />
                      <div>
                        <div className="text-sm font-bold text-[#191C1E]">
                          {person.firstName} {person.lastName}
                        </div>
                        <div className="text-xs text-[#434655]">
                          {person.designation} · {person.role.replace("_", " ")}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-[4px] ${
                        isActive
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : "bg-[#ECEEF0] text-[#434655]"
                      }`}
                    >
                      {isActive ? "Active" : "Unassigned"}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {tab === "quality" && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 max-w-xl space-y-4">
            <h2 className="font-headline font-bold text-lg text-[#191C1E]">
              Quality &amp; SLA Configuration
            </h2>
            <p className="text-xs text-[#434655]">
              Configure clock-hour SLA targets and notice period for this project.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Assignment SLA (hours)
                </label>
                <input
                  type="number"
                  value={slaAssign}
                  onChange={(e) => setSlaAssign(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Review SLA (hours)
                </label>
                <input
                  type="number"
                  value={slaReview}
                  onChange={(e) => setSlaReview(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Near-breach warning (hours left)
                </label>
                <input
                  type="number"
                  value={slaWarn}
                  onChange={(e) => setSlaWarn(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Inspection notice period (hours)
                </label>
                <input
                  type="number"
                  value={slaNotice}
                  onChange={(e) => setSlaNotice(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  updateProjectSla(id, {
                    assignmentHours: slaAssign,
                    reviewHours: slaReview,
                    nearBreachHours: slaWarn,
                    noticePeriodHours: slaNotice,
                  });
                  setSlaSaved(true);
                  setTimeout(() => setSlaSaved(false), 2000);
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save SLA Settings
              </button>
              {slaSaved && (
                <span className="text-xs font-bold text-[#15803D]">
                  SLA configuration saved
                </span>
              )}
            </div>
          </div>
        )}

        {tab === "safety" && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 text-sm text-[#434655]">
            Safety module configuration is scheduled after the SiteCheck RFI MVP.
          </div>
        )}
      </div>
    </WebShell>
  );
}
