import { ScheduleActivityRecord } from "./modules/types";
import { WbsExecutionMode, WbsNode } from "./types";
import { getSuggestedLevelType, MAX_WBS_DEPTH } from "./wbs";

export type ScheduleImportSourceFormat = "msp_xml" | "p6_xer" | "csv";

export interface RawScheduleNodeItem {
  externalId: string;
  parentExternalId: string | null;
  code: string;
  name: string;
  depth: number;
  isSummary: boolean;
  isMilestone: boolean;
  isCriticalPath: boolean;
  startDate: string;
  finishDate: string;
  plannedPct: number;
  actualPct: number;
  plannedQty?: number;
  qtyUnit?: string;
}

export interface ParsedScheduleResult {
  format: ScheduleImportSourceFormat;
  fileName: string;
  items: RawScheduleNodeItem[];
  maxDepth: number;
  warnings: string[];
}

export interface LevelMapConfig {
  levelType: string;
  executionMode: WbsExecutionMode;
  allowRfi: boolean;
}

function isoDateOnly(raw?: string | null, fallback = "2026-12-01"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const m = trimmed.match(/(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return fallback;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function getTagValue(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodeXmlEntities(m[1].trim()) : "";
}

function parseIsoDurationHours(raw: string): number | undefined {
  if (!raw) return undefined;
  const ptMatch = raw.match(/PT(\d+(?:\.\d+)?)H/i);
  if (ptMatch) return Number(ptMatch[1]);
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

/**
 * Parses MS Project XML (`<Task>` elements with `<OutlineLevel>` + `<OutlineNumber>`/`<WBS>`)
 * without external dependencies and safely in both Browser and Node.js.
 */
export function parseMspXmlSchedule(
  xmlText: string,
  fileName: string
): ParsedScheduleResult {
  const taskBlocks = xmlText.match(/<Task\b[^>]*>[\s\S]*?<\/Task>/gi) ?? [];
  const rawTasks: RawScheduleNodeItem[] = [];
  const stack: { depth: number; id: string }[] = [];

  taskBlocks.forEach((block, idx) => {
    const uid = getTagValue(block, "UID") || String(idx + 1);
    const name = getTagValue(block, "Name");
    const outlineLevel = Math.max(
      0,
      Number(getTagValue(block, "OutlineLevel") || "0")
    );
    // Skip project root summary row (OutlineLevel === 0)
    if (!name || outlineLevel === 0) return;

    const wbsCode =
      getTagValue(block, "WBS") ||
      getTagValue(block, "OutlineNumber") ||
      String(idx + 1);
    const isSummary = getTagValue(block, "Summary") === "1";
    const isMilestone = getTagValue(block, "Milestone") === "1";
    const isCriticalPath = getTagValue(block, "Critical") === "1";
    const actualPct = Math.min(
      100,
      Math.max(0, Number(getTagValue(block, "PercentComplete") || "0"))
    );
    const startDate = isoDateOnly(getTagValue(block, "Start"));
    const finishDate = isoDateOnly(getTagValue(block, "Finish"), startDate);
    const workQty = parseIsoDurationHours(getTagValue(block, "Work"));

    while (stack.length > 0 && stack[stack.length - 1].depth >= outlineLevel) {
      stack.pop();
    }
    const parentExternalId =
      stack.length > 0 ? stack[stack.length - 1].id : null;

    rawTasks.push({
      externalId: uid,
      parentExternalId,
      code: wbsCode,
      name,
      depth: outlineLevel,
      isSummary,
      isMilestone,
      isCriticalPath,
      startDate,
      finishDate,
      plannedPct: actualPct,
      actualPct,
      plannedQty: workQty,
      qtyUnit: workQty ? "Hrs" : undefined,
    });

    stack.push({ depth: outlineLevel, id: uid });
  });

  const maxDepth = rawTasks.reduce((m, t) => Math.max(m, t.depth), 1);
  return {
    format: "msp_xml",
    fileName,
    items: rawTasks,
    maxDepth,
    warnings:
      rawTasks.length === 0
        ? ["No <Task> entries with OutlineLevel >= 1 were found in the XML."]
        : [],
  };
}

/**
 * Parses Primavera P6 native `.xer` ASCII export (`%T PROJWBS`, `%T TASK`, `%T TASKRSRC`).
 */
export function parsePrimaveraXerSchedule(
  xerText: string,
  fileName: string
): ParsedScheduleResult {
  const lines = xerText.split(/\r?\n/);
  let activeTable = "";
  let headers: string[] = [];

  const wbsRows: Record<string, string>[] = [];
  const taskRows: Record<string, string>[] = [];
  const rsrcRows: Record<string, string>[] = [];

  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split("\t");
    const recType = parts[0];
    if (recType === "%T") {
      activeTable = (parts[1] ?? "").trim().toUpperCase();
      headers = [];
    } else if (recType === "%F") {
      headers = parts.slice(1).map((h) => h.trim());
    } else if (recType === "%R") {
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = (parts[i + 1] ?? "").trim();
      });
      if (activeTable === "PROJWBS") wbsRows.push(obj);
      else if (activeTable === "TASK") taskRows.push(obj);
      else if (activeTable === "TASKRSRC") rsrcRows.push(obj);
    }
  }

  const rsrcQtyByTask = new Map<string, number>();
  rsrcRows.forEach((r) => {
    const tid = r.task_id;
    const q = Number(r.target_qty || r.remain_qty || "0");
    if (tid && Number.isFinite(q) && q > 0) {
      rsrcQtyByTask.set(tid, (rsrcQtyByTask.get(tid) ?? 0) + q);
    }
  });

  // Build PROJWBS depth hierarchy
  const wbsById = new Map(wbsRows.map((w) => [w.wbs_id, w]));
  // Skip root EPS/project node if top node is proj_node_flag = Y
  const rootProjectIds = new Set(
    wbsRows.filter((w) => w.proj_node_flag === "Y").map((w) => w.wbs_id)
  );

  const depthCache = new Map<string, number>();
  const computeWbsDepth = (wbsId: string): number => {
    if (depthCache.has(wbsId)) return depthCache.get(wbsId)!;
    let d = 1;
    let cur = wbsById.get(wbsId);
    const seen = new Set<string>([wbsId]);
    while (cur?.parent_wbs_id && wbsById.has(cur.parent_wbs_id) && !rootProjectIds.has(cur.parent_wbs_id)) {
      if (seen.has(cur.parent_wbs_id)) break;
      seen.add(cur.parent_wbs_id);
      d += 1;
      cur = wbsById.get(cur.parent_wbs_id);
    }
    depthCache.set(wbsId, d);
    return d;
  };

  const items: RawScheduleNodeItem[] = [];

  wbsRows.forEach((w, idx) => {
    if (w.proj_node_flag === "Y") return;
    const parentId =
      w.parent_wbs_id &&
      wbsById.has(w.parent_wbs_id) &&
      !rootProjectIds.has(w.parent_wbs_id)
        ? `wbs-${w.parent_wbs_id}`
        : null;
    items.push({
      externalId: `wbs-${w.wbs_id}`,
      parentExternalId: parentId,
      code: w.wbs_short_name || String(idx + 1),
      name: w.wbs_name || w.wbs_short_name || `WBS ${idx + 1}`,
      depth: computeWbsDepth(w.wbs_id),
      isSummary: true,
      isMilestone: false,
      isCriticalPath: false,
      startDate: "2026-12-01",
      finishDate: "2027-01-31",
      plannedPct: 0,
      actualPct: 0,
    });
  });

  taskRows.forEach((t, idx) => {
    const parentWbsId =
      t.wbs_id && wbsById.has(t.wbs_id) && !rootProjectIds.has(t.wbs_id)
        ? `wbs-${t.wbs_id}`
        : null;
    const parentDepth = t.wbs_id && wbsById.has(t.wbs_id) && !rootProjectIds.has(t.wbs_id)
      ? computeWbsDepth(t.wbs_id)
      : 0;
    const pct = Math.min(100, Math.max(0, Number(t.phys_complete_pct || "0")));
    const start = isoDateOnly(t.act_start_date || t.target_start_date);
    const finish = isoDateOnly(t.act_end_date || t.target_end_date, start);
    const qty = rsrcQtyByTask.get(t.task_id);

    items.push({
      externalId: `task-${t.task_id || idx + 1}`,
      parentExternalId: parentWbsId,
      code: t.task_code || `A-${idx + 1}`,
      name: t.task_name || t.task_code || `Activity ${idx + 1}`,
      depth: parentDepth + 1,
      isSummary: false,
      isMilestone: t.task_type === "TT_Mile" || t.task_type === "TT_FinMile",
      isCriticalPath: t.driving_path_flag === "Y",
      startDate: start,
      finishDate: finish,
      plannedPct: pct,
      actualPct: pct,
      plannedQty: qty,
      qtyUnit: qty ? "Units" : undefined,
    });
  });

  const maxDepth = items.reduce((m, it) => Math.max(m, it.depth), 1);
  return {
    format: "p6_xer",
    fileName,
    items,
    maxDepth,
    warnings:
      items.length === 0
        ? ["No PROJWBS or TASK rows detected inside the uploaded XER file."]
        : [],
  };
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parses CSV schedule sheets exported from MS Project or Primavera P6.
 */
export function parseCsvSchedule(
  csvText: string,
  fileName: string
): ParsedScheduleResult {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      format: "csv",
      fileName,
      items: [],
      maxDepth: 1,
      warnings: ["CSV must have a header row and at least one task/WBS row."],
    };
  }

  const headerCols = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (...patterns: string[]) =>
    headerCols.findIndex((h) => patterns.some((p) => h.includes(p)));

  const colCode = findCol("wbs code", "activity id", "id", "code");
  const colName = findCol("task name", "activity name", "wbs name", "name", "description");
  const colLevel = findCol("outline level", "depth", "level");
  const colStart = findCol("start");
  const colFinish = findCol("finish", "end");
  const colPct = findCol("percent", "%", "complete");
  const colQty = findCol("qty", "quantity", "work");
  const colUnit = findCol("unit", "uom");

  const items: RawScheduleNodeItem[] = [];
  const stack: { depth: number; id: string }[] = [];

  lines.slice(1).forEach((line, idx) => {
    const cells = splitCsvLine(line);
    const name = colName >= 0 ? cells[colName] : cells[1] ?? cells[0];
    if (!name) return;

    const code = (colCode >= 0 ? cells[colCode] : "") || String(idx + 1);
    let depth =
      colLevel >= 0 && cells[colLevel]
        ? Number(String(cells[colLevel]).replace(/[^0-9]/g, ""))
        : 0;
    if (!depth || depth < 1) {
      depth = Math.max(1, code.split(".").filter(Boolean).length);
    }

    while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
      stack.pop();
    }
    const parentExternalId =
      stack.length > 0 ? stack[stack.length - 1].id : null;
    const extId = `csv-${idx + 1}`;
    const pct =
      colPct >= 0
        ? Math.min(100, Math.max(0, Number(String(cells[colPct] || "0").replace(/%/g, "")) || 0))
        : 0;
    const qtyRaw = colQty >= 0 ? Number(cells[colQty]) : NaN;
    const plannedQty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : undefined;
    const qtyUnit = colUnit >= 0 && cells[colUnit] ? cells[colUnit] : plannedQty ? "Units" : undefined;

    items.push({
      externalId: extId,
      parentExternalId,
      code,
      name,
      depth,
      isSummary: false,
      isMilestone: false,
      isCriticalPath: false,
      startDate: isoDateOnly(colStart >= 0 ? cells[colStart] : undefined),
      finishDate: isoDateOnly(colFinish >= 0 ? cells[colFinish] : undefined),
      plannedPct: pct,
      actualPct: pct,
      plannedQty,
      qtyUnit,
    });
    stack.push({ depth, id: extId });
  });

  // Mark summary rows where another row references them as parent
  const parentSet = new Set(items.map((i) => i.parentExternalId).filter(Boolean));
  items.forEach((it) => {
    if (parentSet.has(it.externalId)) it.isSummary = true;
  });

  const maxDepth = items.reduce((m, i) => Math.max(m, i.depth), 1);
  return {
    format: "csv",
    fileName,
    items,
    maxDepth,
    warnings: items.length === 0 ? ["No valid WBS rows extracted from CSV."] : [],
  };
}

/** Detects format from extension/content and returns parsed structure or `.mpp` guidance error */
export function parseScheduleFileContent(params: {
  fileName: string;
  content: string;
}): { ok: true; parsed: ParsedScheduleResult } | { ok: false; isMppBinary: boolean; message: string } {
  const lower = params.fileName.toLowerCase();
  if (lower.endsWith(".mpp") || params.content.startsWith("\uFFFD") || params.content.includes("Root Entry")) {
    return {
      ok: false,
      isMppBinary: true,
      message:
        "Native binary .mpp files require exporting from Microsoft Project first: open the schedule in MS Project -> File -> Save As -> XML Format (*.xml) or CSV, then upload that file here.",
    };
  }
  if (lower.endsWith(".xer") || params.content.includes("%T\tPROJWBS") || params.content.includes("ERMHDR")) {
    return { ok: true, parsed: parsePrimaveraXerSchedule(params.content, params.fileName) };
  }
  if (lower.endsWith(".xml") || params.content.trimStart().startsWith("<")) {
    return { ok: true, parsed: parseMspXmlSchedule(params.content, params.fileName) };
  }
  return { ok: true, parsed: parseCsvSchedule(params.content, params.fileName) };
}

/**
 * Applies WBS depth level mapping and optional Activity Roll-Up (rolling sub-steps
 * deeper than `rollUpDepthThreshold` into their ancestor WBS node while summing planned
 * quantities and tracking `rolledUpActivityCount`), returning normalized `WbsNode[]`
 * and Module 12 `ScheduleActivityRecord` drafts.
 */
export function applyWbsLevelMappingAndRollup(params: {
  parsed: ParsedScheduleResult;
  projectId: string;
  levelConfigs: Record<number, LevelMapConfig>;
  rollUpDepthThreshold?: number | null;
  newId: () => string;
}): {
  wbsNodes: WbsNode[];
  scheduleActivities: Omit<ScheduleActivityRecord, "id">[];
  stats: { createdNodes: number; rolledUpCount: number; activitiesCount: number };
} {
  const { parsed, projectId, levelConfigs, rollUpDepthThreshold, newId } = params;
  const maxAllowed = Math.min(MAX_WBS_DEPTH, rollUpDepthThreshold ?? MAX_WBS_DEPTH);

  const itemByExtId = new Map(parsed.items.map((i) => [i.externalId, i]));
  const keptWbsItems: RawScheduleNodeItem[] = [];
  const rolledChildrenByAncestor = new Map<string, RawScheduleNodeItem[]>();

  const findKeptAncestorExtId = (item: RawScheduleNodeItem): string | null => {
    let curParentId = item.parentExternalId;
    const visited = new Set<string>();
    while (curParentId && !visited.has(curParentId)) {
      visited.add(curParentId);
      const p = itemByExtId.get(curParentId);
      if (!p) return null;
      if (p.depth <= maxAllowed) return p.externalId;
      curParentId = p.parentExternalId;
    }
    return null;
  };

  parsed.items.forEach((item) => {
    if (item.depth <= maxAllowed) {
      keptWbsItems.push(item);
    } else {
      const targetAncestorId = findKeptAncestorExtId(item);
      if (targetAncestorId) {
        const bucket = rolledChildrenByAncestor.get(targetAncestorId) ?? [];
        bucket.push(item);
        rolledChildrenByAncestor.set(targetAncestorId, bucket);
      }
    }
  });

  const extToUuid = new Map<string, string>();
  keptWbsItems.forEach((it) => extToUuid.set(it.externalId, newId()));

  const sortCounterByParent = new Map<string, number>();
  const wbsNodes: WbsNode[] = [];
  const leafItemsForSchedule: { node: WbsNode; raw: RawScheduleNodeItem }[] = [];

  keptWbsItems.forEach((raw) => {
    const id = extToUuid.get(raw.externalId)!;
    const parentUuid = raw.parentExternalId
      ? extToUuid.get(raw.parentExternalId) ?? null
      : null;
    const pKey = parentUuid ?? "ROOT";
    const order = (sortCounterByParent.get(pKey) ?? 0) + 1;
    sortCounterByParent.set(pKey, order);

    const cfg = levelConfigs[raw.depth] ?? {
      levelType: getSuggestedLevelType(raw.depth),
      executionMode: raw.depth === 1 ? "parallel" : "sequential",
      allowRfi: false,
    };

    const rolledChildren = rolledChildrenByAncestor.get(raw.externalId) ?? [];
    const rolledQtySum = rolledChildren.reduce(
      (s, c) => s + (c.plannedQty ?? 0),
      raw.plannedQty ?? 0
    );
    const rolledUnit =
      raw.qtyUnit ?? rolledChildren.find((c) => c.qtyUnit)?.qtyUnit;

    const node: WbsNode = {
      id,
      projectId,
      parentId: parentUuid,
      levelType: cfg.levelType,
      name: raw.name,
      code: raw.code,
      depth: raw.depth,
      executionMode: cfg.executionMode,
      allowRfi: cfg.allowRfi,
      sortOrder: order,
      sourceExternalId: raw.externalId,
      rolledUpActivityCount: rolledChildren.length,
      plannedQty: rolledQtySum > 0 ? rolledQtySum : undefined,
      qtyUnit: rolledUnit,
    };
    wbsNodes.push(node);

    const hasKeptChildren = keptWbsItems.some(
      (other) => other.parentExternalId === raw.externalId
    );
    if (!hasKeptChildren || rolledChildren.length > 0) {
      leafItemsForSchedule.push({ node, raw });
    }
  });

  const weightPerTask =
    leafItemsForSchedule.length > 0
      ? Math.round((100 / leafItemsForSchedule.length) * 100) / 100
      : 0;

  const scheduleActivities: Omit<ScheduleActivityRecord, "id">[] =
    leafItemsForSchedule.map(({ node, raw }, idx) => {
      const sMs = new Date(raw.startDate).getTime();
      const fMs = new Date(raw.finishDate).getTime();
      const dur =
        Number.isFinite(sMs) && Number.isFinite(fMs) && fMs >= sMs
          ? Math.max(1, Math.round((fMs - sMs) / 86400000) + 1)
          : 5;
      return {
        projectId,
        baselineVersion: `Imported (${parsed.format.toUpperCase()})`,
        wbsCode: node.code,
        activityId: raw.code || `IMP-${String(idx + 1).padStart(3, "0")}`,
        activityName: node.name,
        durationDays: dur,
        plannedStart: raw.startDate,
        plannedFinish: raw.finishDate,
        plannedPct: raw.plannedPct,
        actualPct: raw.actualPct,
        weightagePct: weightPerTask,
        isMilestone: raw.isMilestone,
        isCriticalPath: raw.isCriticalPath,
        totalFloatDays: raw.isCriticalPath ? 0 : 5,
        resourceLoading: node.plannedQty
          ? `${node.plannedQty} ${node.qtyUnit ?? "Units"}`
          : undefined,
        extraData: {},
      };
    });

  let rolledUpCount = 0;
  rolledChildrenByAncestor.forEach((list) => {
    rolledUpCount += list.length;
  });

  return {
    wbsNodes,
    scheduleActivities,
    stats: {
      createdNodes: wbsNodes.length,
      rolledUpCount,
      activitiesCount: scheduleActivities.length,
    },
  };
}
