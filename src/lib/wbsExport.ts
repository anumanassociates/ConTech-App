import { ScheduleActivityRecord } from "./modules/types";
import { Project, WbsNode } from "./types";
import { buildWbsIndex } from "./wbs";

function escapeCsvCell(raw: string | number | boolean | undefined): string {
  if (raw === undefined || raw === null) return "";
  let s = String(raw);
  // Prevent Excel CSV formula injection on leading =, +, -, @
  if (/^[=+\-@]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Exports a project's Synchronous / Asymmetric WBS hierarchy to a flat,
 * blank-row-free CSV compatible with Excel, MS Project, and Primavera P6.
 * Shallower asymmetric branches (e.g. L2) simply leave deeper level columns empty
 * on that row rather than inserting empty divider rows.
 */
export function buildAsymmetricWbsCsv(params: {
  projectName: string;
  projectCode: string;
  nodes: WbsNode[];
  projectId: string;
  scheduleActivities?: ScheduleActivityRecord[];
}): string {
  const { projectName, projectCode, nodes, projectId, scheduleActivities = [] } = params;
  const index = buildWbsIndex(nodes, projectId);
  const maxDepth = Math.max(
    1,
    index.projectNodes.reduce((mx, n) => Math.max(mx, n.depth), 1)
  );

  const activityCountByWbsCode = new Map<string, number>();
  scheduleActivities
    .filter((a) => a.projectId === projectId)
    .forEach((a) => {
      const code = a.wbsCode.trim();
      if (!code) return;
      activityCountByWbsCode.set(code, (activityCountByWbsCode.get(code) ?? 0) + 1);
    });

  const levelCols = Array.from({ length: maxDepth }, (_, i) => `Level ${i + 1}`);
  const header = [
    "Project Code",
    "Project Name",
    "WBS Code",
    "Depth",
    ...levelCols,
    "Level Type",
    "Execution Mode",
    "Stream Group",
    "RFI Target Node",
    "Planned Qty",
    "Qty Unit",
    "Rolled-Up Activities",
  ];

  const rows: string[] = [header.map(escapeCsvCell).join(",")];

  const emitPreOrder = (parentId: string | null) => {
    const kids = index.childrenByParent.get(parentId) ?? [];
    kids.forEach((node) => {
      const chain = index.ancestorsById.get(node.id) ?? [node];
      const depthCells = Array.from({ length: maxDepth }, (_, idx) => chain[idx]?.name ?? "");
      const isLeaf = index.leafSet.has(node.id);
      const rfiFlag = isLeaf ? "Leaf (Eligible)" : node.allowRfi ? "Parent (Allow RFI)" : "Group";
      const actCount =
        node.rolledUpActivityCount ??
        activityCountByWbsCode.get(node.code) ??
        0;

      const row = [
        projectCode,
        projectName,
        node.code,
        `L${node.depth}`,
        ...depthCells,
        node.levelType,
        node.executionMode,
        node.streamGroup ?? "",
        rfiFlag,
        node.plannedQty ?? "",
        node.qtyUnit ?? "",
        actCount > 0 ? actCount : "",
      ];
      rows.push(row.map(escapeCsvCell).join(","));
      emitPreOrder(node.id);
    });
  };

  emitPreOrder(null);
  return rows.join("\r\n");
}

export function downloadWbsHierarchyCsv(params: {
  project: Project;
  nodes: WbsNode[];
  scheduleActivities?: ScheduleActivityRecord[];
}) {
  const csv = buildAsymmetricWbsCsv({
    projectName: params.project.name,
    projectCode: params.project.code,
    nodes: params.nodes,
    projectId: params.project.id,
    scheduleActivities: params.scheduleActivities,
  });
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${params.project.code.replace(/[^a-zA-Z0-9_-]/g, "_")}_WBS_Hierarchy.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
