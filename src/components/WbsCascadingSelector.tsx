"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { WbsNode } from "@/lib/types";
import {
  buildWbsIndex,
  formatWbsPath,
  getWbsAncestors,
  getWbsChildren,
  isWbsLeaf,
  MAX_WBS_DEPTH,
  resolveWbsNodeFromLegacy,
} from "@/lib/wbs";

export interface WbsSelectionValue {
  wbsNodeId?: string;
  wbsPath: string;
  tower: string;
  floor: string;
}

export function buildSelectionFromNode(
  wbsNodes: WbsNode[],
  node?: WbsNode
): WbsSelectionValue {
  if (!node) {
    return { wbsNodeId: undefined, wbsPath: "", tower: "", floor: "" };
  }
  const chain = getWbsAncestors(wbsNodes, node.id);
  const tower = chain[0]?.name ?? node.name;
  const floor = chain[1]?.name ?? "";
  const wbsPath = formatWbsPath(wbsNodes, node.id);
  return {
    wbsNodeId: node.id,
    wbsPath,
    tower,
    floor,
  };
}

export function drillToFirstEligibleNode(
  wbsNodes: WbsNode[],
  projectId: string,
  startNode?: WbsNode
): WbsNode | undefined {
  let cur = startNode ?? getWbsChildren(wbsNodes, projectId, null)[0];
  if (!cur) return undefined;
  let steps = 0;
  while (steps < MAX_WBS_DEPTH) {
    const children = getWbsChildren(wbsNodes, projectId, cur.id);
    if (children.length === 0) break;
    cur = children[0];
    steps += 1;
  }
  return cur;
}

export function resolveInitialWbsSelection(
  wbsNodes: WbsNode[],
  projectId: string,
  existingNodeId?: string,
  legacyTower?: string,
  legacyFloor?: string
): WbsSelectionValue {
  if (existingNodeId) {
    const found = wbsNodes.find((n) => n.id === existingNodeId);
    if (found) return buildSelectionFromNode(wbsNodes, found);
  }
  if (legacyTower) {
    const found = resolveWbsNodeFromLegacy(wbsNodes, projectId, legacyTower, legacyFloor);
    if (found) return buildSelectionFromNode(wbsNodes, found);
    return {
      wbsNodeId: undefined,
      wbsPath: [legacyTower, legacyFloor].filter(Boolean).join(" › "),
      tower: legacyTower,
      floor: legacyFloor ?? "",
    };
  }
  const firstEligible = drillToFirstEligibleNode(wbsNodes, projectId);
  return buildSelectionFromNode(wbsNodes, firstEligible);
}

interface WbsCascadingSelectorProps {
  projectId: string;
  wbsNodes: WbsNode[];
  value: WbsSelectionValue;
  onChange: (next: WbsSelectionValue) => void;
  layout?: "grid" | "stack";
}

export function WbsCascadingSelector({
  projectId,
  wbsNodes,
  value,
  onChange,
  layout = "grid",
}: WbsCascadingSelectorProps) {
  const wbsIndex = useMemo(
    () => buildWbsIndex(wbsNodes, projectId),
    [wbsNodes, projectId]
  );
  const roots = wbsIndex.childrenByParent.get(null) ?? [];

  if (roots.length === 0) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-[#434655]">
            Location / WBS Area (No WBS tree configured)
          </label>
          <Link
            href={`/projects/${projectId}/setup`}
            className="text-[11px] font-bold text-[#0037B0] hover:underline"
          >
            Configure WBS →
          </Link>
        </div>
        <input
          value={value.tower}
          onChange={(e) =>
            onChange({
              wbsNodeId: undefined,
              wbsPath: e.target.value,
              tower: e.target.value,
              floor: "",
            })
          }
          placeholder="e.g. Tower A — Level 04"
          className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
        />
      </div>
    );
  }

  const selectedChain = value.wbsNodeId
    ? wbsIndex.ancestorsById.get(value.wbsNodeId) ?? []
    : [];
  const activeRoot =
    selectedChain[0] ??
    roots.find((r) => r.name === value.tower) ??
    roots[0];

  const displayChain = selectedChain.length > 0 ? selectedChain : activeRoot ? [activeRoot] : [];
  const selectedLeafNode = displayChain[displayChain.length - 1];

  // Build dropdown levels dynamically: L1 + each selected node's children up to MAX_WBS_DEPTH
  const levels: {
    depth: number;
    parentNode: WbsNode | null;
    options: WbsNode[];
    selectedId: string;
    labelType: string;
    allowDirectParentRfi: boolean;
  }[] = [
    {
      depth: 1,
      parentNode: null,
      options: roots,
      selectedId: displayChain[0]?.id ?? "",
      labelType: roots[0]?.levelType || "Workstream",
      allowDirectParentRfi: false,
    },
  ];

  for (let i = 0; i < displayChain.length; i++) {
    const parent = displayChain[i];
    if (parent.depth >= MAX_WBS_DEPTH) break;
    const children = wbsIndex.childrenByParent.get(parent.id) ?? [];
    if (children.length === 0) break;

    const nextSelected = displayChain[i + 1];
    const isDirectParentSelected =
      value.wbsNodeId === parent.id && Boolean(parent.allowRfi);

    levels.push({
      depth: parent.depth + 1,
      parentNode: parent,
      options: children,
      selectedId: isDirectParentSelected ? "__PARENT__" : nextSelected?.id ?? "",
      labelType: children[0]?.levelType || `Level ${parent.depth + 1}`,
      allowDirectParentRfi: Boolean(parent.allowRfi),
    });

    if (isDirectParentSelected || !nextSelected) break;
  }

  const handleSelectAtLevel = (
    parentNode: WbsNode | null,
    selectedValue: string
  ) => {
    if (selectedValue === "__PARENT__" && parentNode) {
      onChange(buildSelectionFromNode(wbsNodes, parentNode));
      return;
    }
    const picked = wbsNodes.find((n) => n.id === selectedValue);
    if (!picked) return;
    const target = drillToFirstEligibleNode(wbsNodes, projectId, picked);
    onChange(buildSelectionFromNode(wbsNodes, target ?? picked));
  };

  const leafFlag = selectedLeafNode ? isWbsLeaf(wbsNodes, selectedLeafNode.id) : false;

  return (
    <div className="space-y-2.5">
      <div
        className={
          layout === "grid"
            ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3"
            : "space-y-2.5"
        }
      >
        {levels.map((lvl) => (
          <div key={`wbs-lvl-${lvl.depth}-${lvl.parentNode?.id ?? "root"}`}>
            <label className="block text-xs font-bold text-[#434655] mb-1">
              L{lvl.depth} · {lvl.labelType}
            </label>
            <select
              value={lvl.selectedId}
              onChange={(e) => handleSelectAtLevel(lvl.parentNode, e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
            >
              {lvl.allowDirectParentRfi && lvl.parentNode && (
                <option value="__PARENT__">
                  — Inspect {lvl.parentNode.name} directly (RFI Enabled) —
                </option>
              )}
              {lvl.options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.code ? `${opt.code} · ` : ""}
                  {opt.name}
                  {opt.executionMode === "parallel" ? " ⇄" : ""}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {selectedLeafNode && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[6px] bg-[#F2F4F6] border border-[#E2E4EC] text-[11px]">
          <div className="text-[#191C1E] font-bold truncate">
            <span className="font-mono-tabular text-[#0037B0] mr-1.5">
              {selectedLeafNode.code}
            </span>
            {value.wbsPath || selectedLeafNode.name}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] font-bold">
              {selectedLeafNode.executionMode === "parallel" ? "Parallel" : "Sequential"}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded font-bold ${
                leafFlag
                  ? "bg-[#DCFCE7] text-[#14532D]"
                  : "bg-[#FEF3C7] text-[#78350F]"
              }`}
            >
              L{selectedLeafNode.depth} {leafFlag ? "Leaf" : "Parent · RFI Enabled"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
