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
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import {
  PermissionNodeKey,
  ProjectGroup,
  ProjectGroupMatrix,
  ProjectGroupModules,
  ProjectGroupPermissions,
  WbsExecutionMode,
  WbsMode,
  WbsNode,
} from "@/lib/types";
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
    projectGroups,
    addWbsNode,
    updateWbsNode,
    deleteWbsNode,
    cloneWbsSubtreeToSiblings,
    updateProjectWbsMode,
    toggleProjectMember,
    assignMemberGroup,
    toggleMemberGroup,
    createProjectGroup,
    updateProjectGroup,
    deleteProjectGroup,
    fetchTemplateGroups,
    updateProjectSla,
    hasProjectAccess,
    hasProjectNodeAccess,
    isHydrated,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const [tab, setTab] = useState<"wbs" | "people" | "quality" | "safety">("wbs");
  const [peopleSubTab, setPeopleSubTab] = useState<"users" | "groups">("users");
  const [wbsSearch, setWbsSearch] = useState("");
  const [wbsView, setWbsView] = useState<"tree" | "matrix">("tree");
  const [peopleSearch, setPeopleSearch] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  const [peopleNotice, setPeopleNotice] = useState("");
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [permModalGroupId, setPermModalGroupId] = useState<string | null>(null);
  const [usersModalGroupId, setUsersModalGroupId] = useState<string | null>(null);
  const [permSearch, setPermSearch] = useState("");
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    () => new Set(["projectSetup", "quality", "dashboard"])
  );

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

  const allowedTabs = (["wbs", "people", "quality", "safety"] as const).filter((t) => {
    if (t === "wbs") return hasProjectNodeAccess(id, "projectSetup.wbs", "view");
    if (t === "people") return hasProjectNodeAccess(id, "projectSetup.people", "view");
    if (t === "quality") return hasProjectNodeAccess(id, "projectSetup.qualitySla", "view");
    return hasProjectAccess(id, "projectSetup", "view");
  });
  const activeTab = allowedTabs.includes(tab) ? tab : allowedTabs[0] ?? "wbs";

  if (!isHydrated) {
    return (
      <WebShell projectId={id}>
        <div className="h-40 rounded-[8px] border border-[#C4C5D7] bg-[#FFFFFF] animate-pulse" />
      </WebShell>
    );
  }

  if (!hasProjectAccess(id, "projectSetup", "view")) {
    return (
      <WebShell projectId={id}>
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-8 text-center space-y-2">
          <div className="font-headline font-bold text-base text-[#191C1E]">
            Access Restricted
          </div>
          <p className="text-xs text-[#434655]">
            Your project permission group does not include Project Setup access.
          </p>
        </div>
      </WebShell>
    );
  }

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
          {allowedTabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`pb-2.5 text-sm font-bold capitalize border-b-2 transition-colors ${
                activeTab === t
                  ? "border-[#0037B0] text-[#0037B0]"
                  : "border-transparent text-[#434655] hover:text-[#191C1E]"
              }`}
            >
              {t === "wbs" ? "WBS" : t}
            </button>
          ))}
        </div>

        {activeTab === "wbs" && (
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

        {activeTab === "people" && (() => {
          const thisProjectGroups = projectGroups.filter((g) => g.projectId === id);
          const filteredGroups = thisProjectGroups.filter((g) =>
            g.name.toLowerCase().includes(groupSearch.trim().toLowerCase())
          );
          const permGroup = thisProjectGroups.find((g) => g.id === permModalGroupId) ?? null;
          const usersGroup = thisProjectGroups.find((g) => g.id === usersModalGroupId) ?? null;

          const toggleGroupPerm = async (
            grp: ProjectGroup,
            key: keyof ProjectGroupPermissions
          ) => {
            const nextPerms = { ...grp.permissions, [key]: !grp.permissions[key] };
            const res = await updateProjectGroup(grp.id, { permissions: nextPerms });
            if (!res.ok && res.error) setPeopleNotice(`Error saving permission: ${res.error}`);
          };

          const toggleGroupModule = async (
            grp: ProjectGroup,
            key: keyof ProjectGroupModules
          ) => {
            const nextMods = { ...grp.modules, [key]: !grp.modules[key] };
            const res = await updateProjectGroup(grp.id, { modules: nextMods });
            if (!res.ok && res.error) setPeopleNotice(`Error saving module: ${res.error}`);
          };

          return (
            <div className="space-y-4">
              {/* Sub-tabs: Groups Permission | User Permission */}
              <div className="flex items-center gap-6 border-b border-[#ECEEF0]">
                <button
                  type="button"
                  onClick={() => setPeopleSubTab("groups")}
                  className={`pb-2 text-sm font-bold border-b-2 transition-colors ${
                    peopleSubTab === "groups"
                      ? "border-[#D97706] text-[#191C1E]"
                      : "border-transparent text-[#434655] hover:text-[#191C1E]"
                  }`}
                >
                  Groups Permission
                </button>
                <button
                  type="button"
                  onClick={() => setPeopleSubTab("users")}
                  className={`pb-2 text-sm font-bold border-b-2 transition-colors ${
                    peopleSubTab === "users"
                      ? "border-[#D97706] text-[#191C1E]"
                      : "border-transparent text-[#434655] hover:text-[#191C1E]"
                  }`}
                >
                  User Permission
                </button>
              </div>

              {peopleNotice && (
                <div className="p-3 rounded-[6px] bg-[#E0F2FE] border border-[#BAE6FD] text-xs font-bold text-[#0C4A6E] flex items-center justify-between">
                  <span>{peopleNotice}</span>
                  <button
                    type="button"
                    onClick={() => setPeopleNotice("")}
                    className="underline ml-4"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {peopleSubTab === "groups" ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowAddGroup(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#F59E0B] hover:bg-[#D97706] text-[#191C1E] text-xs font-bold"
                    >
                      <Plus className="w-4 h-4" />
                      Add User Group
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const count = await fetchTemplateGroups(id);
                        setPeopleNotice(
                          count > 0
                            ? `Added ${count} template group(s) (QC PM, QC Engineer, Contractor, Management).`
                            : "All template groups are already present in this project."
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] bg-white hover:bg-[#F7F9FB] text-[#191C1E] text-xs font-bold"
                    >
                      <Plus className="w-4 h-4" />
                      Fetch Templates
                    </button>
                    <div className="relative flex-1 min-w-[200px] max-w-xs">
                      <Search className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
                      <input
                        type="search"
                        value={groupSearch}
                        onChange={(e) => setGroupSearch(e.target.value)}
                        placeholder="Search by group name"
                        className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-xs"
                      />
                    </div>
                  </div>

                  {filteredGroups.length === 0 ? (
                    <div className="bg-[#FFFFFF] border border-dashed border-[#C4C5D7] rounded-[8px] p-8 text-center space-y-2">
                      <p className="text-sm font-bold text-[#191C1E]">
                        No project groups yet
                      </p>
                      <p className="text-xs text-[#434655]">
                        Click &ldquo;+ Add User Group&rdquo; or &ldquo;+ Fetch Templates&rdquo; to create QC PM, QC Engineer, and Contractor groups.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {filteredGroups.map((grp) => {
                        const memberCount = projectMembers.filter(
                          (m) =>
                            m.projectId === id &&
                            m.active &&
                            (m.groupIds?.includes(grp.id) || m.groupId === grp.id)
                        ).length;
                        return (
                          <div
                            key={grp.id}
                            className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col justify-between gap-4 hover:border-[#F59E0B] transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-headline font-bold text-sm text-[#191C1E]">
                                  {grp.name}
                                </h3>
                                {grp.description && (
                                  <p className="text-[11px] text-[#434655] mt-1 line-clamp-2">
                                    {grp.description}
                                  </p>
                                )}
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {grp.permissions.admin && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B]">
                                      Admin
                                    </span>
                                  )}
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#F2F4F6] text-[#434655]">
                                    {memberCount} user{memberCount === 1 ? "" : "s"}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await deleteProjectGroup(grp.id);
                                  if (!res.ok && res.error) setPeopleNotice(res.error);
                                }}
                                className="p-1 rounded text-[#747686] hover:text-[#BA1A1A] hover:bg-[#FFDAD6]/40"
                                title="Delete Group"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#ECEEF0]">
                              <button
                                type="button"
                                onClick={() => setPermModalGroupId(grp.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border border-[#C4C5D7] text-[11px] font-bold text-[#191C1E] hover:bg-[#F7F9FB]"
                              >
                                <Shield className="w-3 h-3" />
                                Permissions
                              </button>
                              <button
                                type="button"
                                onClick={() => setUsersModalGroupId(grp.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border border-[#C4C5D7] text-[11px] font-bold text-[#191C1E] hover:bg-[#F7F9FB]"
                              >
                                <Users className="w-3 h-3" />
                                Users
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-sm">
                      <Search className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
                      <input
                        type="search"
                        value={peopleSearch}
                        onChange={(e) => setPeopleSearch(e.target.value)}
                        placeholder="Search company people"
                        className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm"
                      />
                    </div>
                    <p className="text-xs text-[#434655]">
                      Company <strong>Admin</strong> users automatically have full access to every project without needing assignment.
                    </p>
                  </div>

                  <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] divide-y divide-[#ECEEF0]">
                    {filteredPeople.map((person) => {
                      const member = projectMembers.find(
                        (m) => m.projectId === id && m.personId === person.id
                      );
                      const isActive = Boolean(member?.active);
                      const isCompanyAdmin = person.role === "admin";
                      return (
                        <div
                          key={person.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[#F7F9FB]"
                        >
                          <label className="flex items-center gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isActive || isCompanyAdmin}
                              disabled={isCompanyAdmin}
                              onChange={async () => {
                                const res = await toggleProjectMember(id, person.id);
                                if (!res.ok && res.error) {
                                  setPeopleNotice(`Failed to save assignment: ${res.error}`);
                                }
                              }}
                              className="rounded border-[#747686] text-[#0037B0]"
                            />
                            <div>
                              <div className="text-sm font-bold text-[#191C1E]">
                                {person.firstName} {person.lastName}
                              </div>
                              <div className="text-xs text-[#434655]">
                                {person.designation} · {person.department} ·{" "}
                                {person.role === "admin"
                                  ? "Admin"
                                  : person.role === "contractor_engineer" ||
                                      person.role === "pm_contractor"
                                    ? "Contractor"
                                    : "Employee"}
                              </div>
                            </div>
                          </label>

                          <div className="flex flex-wrap items-center gap-2">
                            {!isCompanyAdmin &&
                              (member?.groupIds && member.groupIds.length > 0
                                ? member.groupIds
                                : member?.groupId
                                  ? [member.groupId]
                                  : []
                              ).map((gid) => {
                                const grp = thisProjectGroups.find((g) => g.id === gid);
                                if (!grp) return null;
                                return (
                                  <span
                                    key={gid}
                                    className="text-[11px] font-bold px-2 py-0.5 rounded-[4px] bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]"
                                  >
                                    {grp.name}
                                  </span>
                                );
                              })}
                            <span
                              className={`text-xs font-bold px-2 py-0.5 rounded-[4px] ${
                                isCompanyAdmin
                                  ? "bg-[#E0E7FF] text-[#0037B0]"
                                  : isActive
                                    ? "bg-[#DCFCE7] text-[#14532D]"
                                    : "bg-[#ECEEF0] text-[#434655]"
                              }`}
                            >
                              {isCompanyAdmin
                                ? "Global Admin"
                                : isActive
                                  ? "Active"
                                  : "Unassigned"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Add User Group Modal */}
              {showAddGroup && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                  <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-headline font-bold text-lg">Add User Group</h3>
                      <button type="button" onClick={() => setShowAddGroup(false)}>
                        <X className="w-5 h-5 text-[#747686]" />
                      </button>
                    </div>
                    <div className="space-y-3">
                      <input
                        required
                        placeholder="Group Name (e.g. QC PM, QC Engineer)"
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                      />
                      <input
                        placeholder="Description (optional)"
                        value={newGroupDesc}
                        onChange={(e) => setNewGroupDesc(e.target.value)}
                        className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddGroup(false)}
                        className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newGroupName.trim()) return;
                          const res = await createProjectGroup({
                            projectId: id,
                            name: newGroupName.trim(),
                            description: newGroupDesc.trim() || undefined,
                            permissions: {
                              create: true,
                              view: true,
                              edit: false,
                              delete: false,
                              admin: false,
                            },
                            modules: {
                              projectSetup: false,
                              rfi: true,
                              cube: true,
                              qcQueue: false,
                            },
                          });
                          if (!res.ok && res.error) setPeopleNotice(res.error);
                          setNewGroupName("");
                          setNewGroupDesc("");
                          setShowAddGroup(false);
                        }}
                        className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                      >
                        Create Group
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Group Permissions Matrix Modal */}
              {permGroup && (() => {
                const PERM_TREE: {
                  key: string;
                  label: string;
                  children: { key: PermissionNodeKey; label: string }[];
                }[] = [
                  {
                    key: "projectSetup",
                    label: "Project Setup",
                    children: [
                      { key: "projectSetup.wbs", label: "WBS & Locations" },
                      { key: "projectSetup.people", label: "People & Groups" },
                      { key: "projectSetup.qualitySla", label: "Quality / SLA Settings" },
                    ],
                  },
                  {
                    key: "quality",
                    label: "Quality",
                    children: [
                      { key: "quality.rfi", label: "RFI Management" },
                      { key: "quality.cube", label: "Concrete Cube Testing" },
                      { key: "quality.qcQueue", label: "QC Lead Queue & Assignment" },
                    ],
                  },
                  {
                    key: "dashboard",
                    label: "Dashboard",
                    children: [
                      { key: "dashboard.analytics", label: "Analytics & Insights" },
                    ],
                  },
                ];

                const COLS: { key: keyof ProjectGroupPermissions; label: string }[] = [
                  { key: "view", label: "View" },
                  { key: "create", label: "Create" },
                  { key: "edit", label: "Edit" },
                  { key: "delete", label: "Delete" },
                  { key: "admin", label: "Admin" },
                ];

                const getCell = (nodeKey: PermissionNodeKey, col: keyof ProjectGroupPermissions) => {
                  const m = permGroup.matrix?.[nodeKey];
                  if (m) return Boolean(m[col]);
                  // Fallback to legacy modules + permissions
                  const modActive =
                    nodeKey.startsWith("projectSetup")
                      ? permGroup.modules.projectSetup
                      : nodeKey === "quality.rfi"
                        ? permGroup.modules.rfi
                        : nodeKey === "quality.cube"
                          ? permGroup.modules.cube
                          : nodeKey === "quality.qcQueue"
                            ? permGroup.modules.qcQueue
                            : true;
                  return modActive && Boolean(permGroup.permissions[col]);
                };

                const toggleCell = async (
                  nodeKeys: PermissionNodeKey[],
                  col: keyof ProjectGroupPermissions,
                  nextVal: boolean
                ) => {
                  const nextMatrix: ProjectGroupMatrix = { ...(permGroup.matrix ?? {}) };
                  for (const nk of nodeKeys) {
                    const existingRow = nextMatrix[nk] ?? {
                      view: getCell(nk, "view"),
                      create: getCell(nk, "create"),
                      edit: getCell(nk, "edit"),
                      delete: getCell(nk, "delete"),
                      admin: getCell(nk, "admin"),
                    };
                    nextMatrix[nk] = { ...existingRow, [col]: nextVal };
                  }
                  const res = await updateProjectGroup(permGroup.id, { matrix: nextMatrix });
                  if (!res.ok && res.error) setPeopleNotice(res.error);
                };

                const q = permSearch.trim().toLowerCase();

                return (
                  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-4xl w-full p-5 space-y-4 max-h-[90vh] flex flex-col">
                      <div className="flex items-center justify-between border-b border-[#ECEEF0] pb-3">
                        <div className="flex items-center gap-6">
                          <button
                            type="button"
                            className="pb-1 text-sm font-bold border-b-2 border-[#D97706] text-[#191C1E]"
                          >
                            Permissions
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const gid = permGroup.id;
                              setPermModalGroupId(null);
                              setUsersModalGroupId(gid);
                            }}
                            className="pb-1 text-sm font-bold border-b-2 border-transparent text-[#434655] hover:text-[#191C1E]"
                          >
                            Users
                          </button>
                          <span className="text-xs font-semibold text-[#747686]">
                            ({permGroup.name})
                          </span>
                        </div>
                        <button type="button" onClick={() => setPermModalGroupId(null)}>
                          <X className="w-5 h-5 text-[#747686]" />
                        </button>
                      </div>

                      <div className="overflow-y-auto border border-[#ECEEF0] rounded-[6px] flex-1">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#FFF7ED] border-b border-[#FDE68A] text-xs font-bold text-[#191C1E]">
                              <th className="py-2.5 px-4">
                                <div className="flex items-center gap-3">
                                  <span>Permissions</span>
                                  <input
                                    type="search"
                                    value={permSearch}
                                    onChange={(e) => setPermSearch(e.target.value)}
                                    placeholder="Search by Permission"
                                    className="px-2.5 py-1 rounded-[4px] border border-[#C4C5D7] bg-white text-xs font-normal w-48"
                                  />
                                </div>
                              </th>
                              {COLS.map((c) => (
                                <th key={c.key} className="py-2.5 px-3 text-center w-20">
                                  {c.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ECEEF0] text-xs">
                            {PERM_TREE.map((section) => {
                              const matchingChildren = section.children.filter(
                                (ch) =>
                                  !q ||
                                  section.label.toLowerCase().includes(q) ||
                                  ch.label.toLowerCase().includes(q)
                              );
                              if (matchingChildren.length === 0) return null;
                              const isExpanded = expandedSections.has(section.key) || Boolean(q);
                              const childKeys = section.children.map((c) => c.key);

                              return (
                                <React.Fragment key={section.key}>
                                  <tr className="bg-[#FFFFFF] hover:bg-[#F7F9FB]">
                                    <td className="py-2.5 px-4 font-bold text-[#0037B0]">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setExpandedSections((prev) => {
                                            const next = new Set(prev);
                                            if (next.has(section.key)) next.delete(section.key);
                                            else next.add(section.key);
                                            return next;
                                          });
                                        }}
                                        className="inline-flex items-center gap-2"
                                      >
                                        <span className="w-5 h-5 inline-flex items-center justify-center rounded border border-[#C4C5D7] bg-[#F7F9FB] text-[#191C1E] font-mono-tabular text-xs">
                                          {isExpanded ? "−" : "+"}
                                        </span>
                                        {section.label}
                                      </button>
                                    </td>
                                    {COLS.map((c) => {
                                      const allChecked = childKeys.every((nk) =>
                                        getCell(nk, c.key)
                                      );
                                      return (
                                        <td key={c.key} className="py-2.5 px-3 text-center">
                                          <input
                                            type="checkbox"
                                            checked={allChecked}
                                            onChange={() =>
                                              toggleCell(childKeys, c.key, !allChecked)
                                            }
                                            className="w-4 h-4 rounded accent-[#F59E0B] cursor-pointer"
                                          />
                                        </td>
                                      );
                                    })}
                                  </tr>
                                  {isExpanded &&
                                    matchingChildren.map((child) => (
                                      <tr key={child.key} className="bg-[#FFFFFF] hover:bg-[#F7F9FB]">
                                        <td className="py-2.5 pl-12 pr-4 text-[#191C1E] font-medium">
                                          <span className="text-[#C4C5D7] mr-2">└</span>
                                          {child.label}
                                        </td>
                                        {COLS.map((c) => {
                                          const checked = getCell(child.key, c.key);
                                          return (
                                            <td key={c.key} className="py-2.5 px-3 text-center">
                                              <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() =>
                                                  toggleCell([child.key], c.key, !checked)
                                                }
                                                className="w-4 h-4 rounded accent-[#F59E0B] cursor-pointer"
                                              />
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setPermModalGroupId(null)}
                          className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Group Users Modal (Multi-Group Membership) */}
              {usersGroup && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                  <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-[#ECEEF0] pb-3">
                      <div className="flex items-center gap-6">
                        <button
                          type="button"
                          onClick={() => {
                            const gid = usersGroup.id;
                            setUsersModalGroupId(null);
                            setPermModalGroupId(gid);
                          }}
                          className="pb-1 text-sm font-bold border-b-2 border-transparent text-[#434655] hover:text-[#191C1E]"
                        >
                          Permissions
                        </button>
                        <button
                          type="button"
                          className="pb-1 text-sm font-bold border-b-2 border-[#D97706] text-[#191C1E]"
                        >
                          Users
                        </button>
                        <span className="text-xs font-semibold text-[#747686]">
                          ({usersGroup.name})
                        </span>
                      </div>
                      <button type="button" onClick={() => setUsersModalGroupId(null)}>
                        <X className="w-5 h-5 text-[#747686]" />
                      </button>
                    </div>
                    <p className="text-[11px] text-[#434655]">
                      A person can belong to multiple groups. Checking a person here adds them to <strong>{usersGroup.name}</strong> and grants its permissions in addition to any other groups they belong to.
                    </p>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#ECEEF0] border border-[#C4C5D7] rounded-[6px]">
                      {people
                        .filter((p) => p.role !== "admin")
                        .map((person) => {
                          const member = projectMembers.find(
                            (m) => m.projectId === id && m.personId === person.id
                          );
                          const inGroup = Boolean(
                            member?.active &&
                              (member.groupIds?.includes(usersGroup.id) ||
                                member.groupId === usersGroup.id)
                          );
                          return (
                            <label
                              key={person.id}
                              className="flex items-center justify-between px-3 py-2.5 cursor-pointer hover:bg-[#F7F9FB]"
                            >
                              <div className="flex items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={inGroup}
                                  onChange={async () => {
                                    const res = await toggleMemberGroup(
                                      id,
                                      person.id,
                                      usersGroup.id
                                    );
                                    if (!res.ok && res.error) setPeopleNotice(res.error);
                                  }}
                                  className="rounded text-[#0037B0]"
                                />
                                <div>
                                  <div className="text-xs font-bold text-[#191C1E]">
                                    {person.firstName} {person.lastName}
                                  </div>
                                  <div className="text-[11px] text-[#434655]">
                                    {person.designation} · {person.department}
                                  </div>
                                </div>
                              </div>
                              {!member?.active && (
                                <span className="text-[10px] font-semibold text-[#747686]">
                                  Will activate
                                </span>
                              )}
                            </label>
                          );
                        })}
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setUsersModalGroupId(null)}
                        className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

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
                onClick={async () => {
                  const res = await updateProjectSla(id, {
                    assignmentHours: slaAssign,
                    reviewHours: slaReview,
                    nearBreachHours: slaWarn,
                    noticePeriodHours: slaNotice,
                  });
                  if (res.ok) {
                    setSlaSaved(true);
                    setTimeout(() => setSlaSaved(false), 2000);
                  }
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
