import { RfiRevision, ScheduleTemplateType, WbsNode } from "./types";

export const MAX_WBS_DEPTH = 6;

export const WBS_LEVEL_PRESETS: Record<number, string[]> = {
  1: ["Workstream", "Tower", "Phase", "Package", "Zone"],
  2: ["Floor", "Package", "Zone", "Span", "Building"],
  3: ["Zone", "Pier", "Sub-Package", "Grid", "Trade"],
  4: ["Sub-Package", "Wing", "Pour", "Element", "System"],
  5: ["Element", "Anchor Zone", "Segment", "Detail Scope"],
  6: ["Sub-Element", "Work Package", "Lot", "Unit"],
};

export function getSuggestedLevelType(depth: number): string {
  return WBS_LEVEL_PRESETS[depth]?.[0] ?? `Level ${depth}`;
}

export interface WbsIndex {
  projectNodes: WbsNode[];
  byId: Map<string, WbsNode>;
  childrenByParent: Map<string | null, WbsNode[]>;
  leafSet: Set<string>;
  ancestorsById: Map<string, WbsNode[]>;
}

/**
 * Single-pass O(N) WBS tree index so UI trees, search filtering, and cascading
 * pickers never repeat O(N^2) recursive scans per keystroke.
 */
export function buildWbsIndex(nodes: WbsNode[], projectId: string): WbsIndex {
  const projectNodes = sortWbsNodes(nodes.filter((n) => n.projectId === projectId));
  const byId = new Map<string, WbsNode>();
  const childrenByParent = new Map<string | null, WbsNode[]>();

  projectNodes.forEach((n) => {
    byId.set(n.id, n);
    const parentKey = n.parentId ?? null;
    const list = childrenByParent.get(parentKey);
    if (list) list.push(n);
    else childrenByParent.set(parentKey, [n]);
  });

  const leafSet = new Set<string>();
  const ancestorsById = new Map<string, WbsNode[]>();

  const walk = (parentId: string | null, prefix: WbsNode[]) => {
    const kids = childrenByParent.get(parentId) ?? [];
    kids.forEach((child) => {
      const chain = [...prefix, child];
      ancestorsById.set(child.id, chain);
      const childKids = childrenByParent.get(child.id);
      if (!childKids || childKids.length === 0) {
        leafSet.add(child.id);
      } else {
        walk(child.id, chain);
      }
    });
  };
  walk(null, []);

  // Safeguard for disconnected orphans
  projectNodes.forEach((n) => {
    if (!ancestorsById.has(n.id)) {
      ancestorsById.set(n.id, getWbsAncestors(projectNodes, n.id));
      if (!childrenByParent.has(n.id)) leafSet.add(n.id);
    }
  });

  return { projectNodes, byId, childrenByParent, leafSet, ancestorsById };
}

export function filterWbsMatchingIds(index: WbsIndex, searchQuery: string): Set<string> {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return new Set(index.projectNodes.map((n) => n.id));

  const matched = new Set<string>();
  index.projectNodes.forEach((n) => {
    const selfHit =
      n.name.toLowerCase().includes(q) ||
      n.code.toLowerCase().includes(q) ||
      n.levelType.toLowerCase().includes(q);
    if (selfHit) {
      const chain = index.ancestorsById.get(n.id) ?? [n];
      chain.forEach((anc) => matched.add(anc.id));
    }
  });
  return matched;
}

export function sortWbsNodes(nodes: WbsNode[]): WbsNode[] {
  return [...nodes].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.code.localeCompare(b.code, undefined, { numeric: true }) || a.name.localeCompare(b.name);
  });
}

export function getWbsChildren(
  nodes: WbsNode[],
  projectId: string,
  parentId: string | null
): WbsNode[] {
  return sortWbsNodes(
    nodes.filter((n) => n.projectId === projectId && n.parentId === parentId)
  );
}

export function getWbsNodeById(
  nodes: WbsNode[],
  nodeId?: string
): WbsNode | undefined {
  if (!nodeId) return undefined;
  return nodes.find((n) => n.id === nodeId);
}

export function getWbsAncestors(nodes: WbsNode[], nodeId?: string): WbsNode[] {
  if (!nodeId) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: WbsNode[] = [];
  const visited = new Set<string>();
  let cur = byId.get(nodeId);
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return chain;
}

export function getWbsDescendantIds(nodes: WbsNode[], rootId: string): string[] {
  const result: string[] = [];
  const visited = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    result.push(id);
    nodes.filter((n) => n.parentId === id).forEach((child) => queue.push(child.id));
  }
  return result;
}

export function isWbsLeaf(nodes: WbsNode[], nodeId: string): boolean {
  return !nodes.some((n) => n.parentId === nodeId);
}

export function isWbsNodeRfiEligible(nodes: WbsNode[], node: WbsNode): boolean {
  return isWbsLeaf(nodes, node.id) || Boolean(node.allowRfi);
}

export function formatWbsPath(nodes: WbsNode[], nodeId?: string): string {
  const ancestors = getWbsAncestors(nodes, nodeId);
  return ancestors.map((n) => n.name).join(" › ");
}

export function computeNextWbsMetadata(
  nodes: WbsNode[],
  projectId: string,
  parentId: string | null
): { code: string; depth: number; sortOrder: number } {
  const siblings = getWbsChildren(nodes, projectId, parentId);
  const nextOrder =
    siblings.length > 0
      ? Math.max(...siblings.map((s) => s.sortOrder || 0)) + 1
      : 1;

  if (!parentId) {
    return {
      code: String(nextOrder),
      depth: 1,
      sortOrder: nextOrder,
    };
  }

  const parent = nodes.find((n) => n.id === parentId);
  const parentDepth = parent?.depth ?? getWbsAncestors(nodes, parentId).length;
  const parentCode = parent?.code || String(nextOrder);
  return {
    code: `${parentCode}.${nextOrder}`,
    depth: Math.min(MAX_WBS_DEPTH, parentDepth + 1),
    sortOrder: nextOrder,
  };
}

export interface ProjectWbsStats {
  totalNodes: number;
  rootCount: number;
  parallelRootCount: number;
  sequentialRootCount: number;
  leafCount: number;
  minLeafDepth: number;
  maxLeafDepth: number;
  isAsymmetric: boolean;
}

export function getProjectWbsStats(
  nodes: WbsNode[],
  projectId: string
): ProjectWbsStats {
  const projectNodes = nodes.filter((n) => n.projectId === projectId);
  const roots = projectNodes.filter((n) => n.parentId === null);
  const leaves = projectNodes.filter((n) => isWbsLeaf(projectNodes, n.id));
  const depths = leaves.map((l) => l.depth || getWbsAncestors(projectNodes, l.id).length || 1);
  const minLeafDepth = depths.length > 0 ? Math.min(...depths) : 0;
  const maxLeafDepth = depths.length > 0 ? Math.max(...depths) : 0;

  return {
    totalNodes: projectNodes.length,
    rootCount: roots.length,
    parallelRootCount: roots.filter((r) => r.executionMode === "parallel").length,
    sequentialRootCount: roots.filter((r) => r.executionMode === "sequential").length,
    leafCount: leaves.length,
    minLeafDepth,
    maxLeafDepth,
    isAsymmetric: leaves.length > 1 && minLeafDepth !== maxLeafDepth,
  };
}

export interface ParallelBranchColumn {
  root: WbsNode;
  levels: Map<number, WbsNode[]>;
  maxDepth: number;
}

/**
 * Organizes parallel sibling workstreams (Synchronous WBS) into aligned columns
 * grouped by hierarchical depth (Level 1..N) so users can view/sync simultaneous streams.
 */
export function buildParallelLevelMatrix(
  nodes: WbsNode[],
  projectId: string
): { columns: ParallelBranchColumn[]; maxDepth: number } {
  const projectNodes = nodes.filter((n) => n.projectId === projectId);
  const roots = sortWbsNodes(projectNodes.filter((n) => n.parentId === null));

  let globalMax = 1;
  const columns: ParallelBranchColumn[] = roots.map((root) => {
    const levels = new Map<number, WbsNode[]>();
    const descIds = new Set(getWbsDescendantIds(projectNodes, root.id));
    let branchMax = 1;

    projectNodes
      .filter((n) => descIds.has(n.id))
      .forEach((n) => {
        const d = n.depth || getWbsAncestors(projectNodes, n.id).length || 1;
        if (d > branchMax) branchMax = d;
        if (d > globalMax) globalMax = d;
        const arr = levels.get(d) ?? [];
        arr.push(n);
        levels.set(d, sortWbsNodes(arr));
      });

    return { root, levels, maxDepth: branchMax };
  });

  return { columns, maxDepth: globalMax };
}

export function resolveWbsNodeFromLegacy(
  nodes: WbsNode[],
  projectId: string,
  tower?: string,
  floor?: string
): WbsNode | undefined {
  const projectNodes = nodes.filter((n) => n.projectId === projectId);
  if (!tower) return undefined;
  const root = projectNodes.find(
    (n) => n.parentId === null && n.name.toLowerCase() === tower.toLowerCase()
  );
  if (!root) return undefined;
  if (!floor) return root;
  const child = projectNodes.find(
    (n) => n.parentId === root.id && n.name.toLowerCase() === floor.toLowerCase()
  );
  return child ?? root;
}

export function getRfiLocationDisplay(
  rev: Pick<RfiRevision, "wbsPath" | "tower" | "floor" | "subLocation">
): string {
  const wbsPart =
    rev.wbsPath?.trim() ||
    [rev.tower, rev.floor].filter((s) => Boolean(s && s.trim() && s !== "—")).join(" › ");
  return [wbsPart, rev.subLocation].filter((s) => Boolean(s && s.trim())).join(" · ");
}

/**
 * Resolves a dashboard roll-up label at a chosen WBS depth (1, 2, 3, or leaf),
 * gracefully falling back to a branch's leaf node when an asymmetric branch is shallower.
 */
export function getRfiRollupBucket(
  rev: Pick<RfiRevision, "wbsNodeId" | "wbsPath" | "tower" | "floor">,
  nodes: WbsNode[],
  projectId: string,
  targetDepth: number | "leaf"
): string {
  const targetNode = rev.wbsNodeId
    ? getWbsNodeById(nodes, rev.wbsNodeId)
    : resolveWbsNodeFromLegacy(nodes, projectId, rev.tower, rev.floor);

  if (targetNode) {
    const chain = getWbsAncestors(nodes, targetNode.id);
    if (chain.length > 0) {
      if (targetDepth === "leaf") {
        return chain.map((n) => n.name).join(" › ");
      }
      const idx = Math.min(targetDepth - 1, chain.length - 1);
      return chain[idx].name;
    }
  }

  if (targetDepth === 1) return rev.tower || "Unassigned";
  if (targetDepth === 2) return rev.floor ? `${rev.tower} › ${rev.floor}` : rev.tower || "Unassigned";
  return rev.wbsPath || [rev.tower, rev.floor].filter(Boolean).join(" › ") || "Unassigned";
}

export function buildTemplateWbsNodes(
  projectId: string,
  scheduleType: ScheduleTemplateType,
  newId: () => string
): WbsNode[] {
  if (scheduleType === "Blank WBS") return [];

  if (scheduleType === "Standard Residential") {
    const nodes: WbsNode[] = [];
    ["Tower A", "Tower B", "Tower C"].forEach((tName, tIdx) => {
      const tId = newId();
      const tCode = String(tIdx + 1);
      nodes.push({
        id: tId,
        projectId,
        parentId: null,
        levelType: "Tower",
        name: tName,
        code: tCode,
        depth: 1,
        executionMode: "parallel",
        streamGroup: "Residential Towers",
        allowRfi: false,
        sortOrder: tIdx + 1,
      });

      ["Level 01", "Level 02", "Level 03"].forEach((fName, fIdx) => {
        const fId = newId();
        const fCode = `${tCode}.${fIdx + 1}`;
        nodes.push({
          id: fId,
          projectId,
          parentId: tId,
          levelType: "Floor",
          name: fName,
          code: fCode,
          depth: 2,
          executionMode: "sequential",
          allowRfi: true,
          sortOrder: fIdx + 1,
        });

        ["Zone North", "Zone South"].forEach((zName, zIdx) => {
          nodes.push({
            id: newId(),
            projectId,
            parentId: fId,
            levelType: "Zone",
            name: zName,
            code: `${fCode}.${zIdx + 1}`,
            depth: 3,
            executionMode: "parallel",
            allowRfi: false,
            sortOrder: zIdx + 1,
          });
        });
      });
    });
    return nodes;
  }

  // Asymmetric Infrastructure: shallow L2 Utilities + L3 Station + deep L5 Viaduct
  const utilId = newId();
  const utilDrainId = newId();
  const stnId = newId();
  const stnConcId = newId();
  const stnConcMepId = newId();
  const viaId = newId();
  const pierId = newId();
  const capId = newId();
  const cantId = newId();
  const ptId = newId();

  return [
    { id: utilId, projectId, parentId: null, levelType: "Workstream", name: "Site Utilities", code: "1", depth: 1, executionMode: "parallel", streamGroup: "Enabling Works", sortOrder: 1 },
    { id: utilDrainId, projectId, parentId: utilId, levelType: "Package", name: "Stormwater Drainage", code: "1.1", depth: 2, executionMode: "sequential", sortOrder: 1 },
    { id: stnId, projectId, parentId: null, levelType: "Workstream", name: "Station Box", code: "2", depth: 1, executionMode: "parallel", streamGroup: "Stations", sortOrder: 2 },
    { id: stnConcId, projectId, parentId: stnId, levelType: "Floor", name: "Concourse Level", code: "2.1", depth: 2, executionMode: "sequential", sortOrder: 1 },
    { id: stnConcMepId, projectId, parentId: stnConcId, levelType: "Zone", name: "MEP Plant Room", code: "2.1.1", depth: 3, executionMode: "parallel", sortOrder: 1 },
    { id: viaId, projectId, parentId: null, levelType: "Workstream", name: "Viaduct Span 14", code: "3", depth: 1, executionMode: "parallel", streamGroup: "Mainline Viaduct", sortOrder: 3 },
    { id: pierId, projectId, parentId: viaId, levelType: "Zone", name: "Pier P-14", code: "3.1", depth: 2, executionMode: "sequential", sortOrder: 1 },
    { id: capId, projectId, parentId: pierId, levelType: "Package", name: "Pier Cap", code: "3.1.1", depth: 3, executionMode: "sequential", sortOrder: 1 },
    { id: cantId, projectId, parentId: capId, levelType: "Sub-Package", name: "East Cantilever Wing", code: "3.1.1.1", depth: 4, executionMode: "parallel", sortOrder: 1 },
    { id: ptId, projectId, parentId: cantId, levelType: "Element", name: "PT Anchor Zone", code: "3.1.1.1.1", depth: 5, executionMode: "sequential", sortOrder: 1 },
  ];
}
