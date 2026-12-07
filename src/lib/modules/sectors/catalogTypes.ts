import { WbsNode } from "../../types";
import {
  FieldInputType,
  FieldScope,
  MasterCatalogItem,
  ModuleFieldDefinition,
  ModuleNo,
  MODULE_DEFINITIONS,
  ProjectType,
} from "../types";

export type CompactFieldRow = [
  sr: number,
  moduleNo: ModuleNo,
  label: string,
  exampleValue: string,
  enteredBy: string,
  verifiedBy: string,
  inputType?: FieldInputType,
  options?: string[]
];

export type CompactItemRow = [
  projectType: ProjectType,
  itemNo: number,
  itemName: string,
  subItemNo: string,
  subItemName: string,
  source: "Standard Catalog" | "Sample Catalog"
];

const MODULE_NAME_BY_NO = new Map<ModuleNo, string>(
  MODULE_DEFINITIONS.map((m) => [m.moduleNo, m.name])
);

export function slugKey(
  scope: FieldScope,
  moduleNo: ModuleNo,
  sr: number,
  label: string
): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return `${scope}_m${moduleNo}_${sr}_${slug}`;
}

export function hydrateFieldRows(
  scope: FieldScope,
  rows: CompactFieldRow[]
): ModuleFieldDefinition[] {
  return rows.map(
    ([
      sr,
      moduleNo,
      label,
      exampleValue,
      enteredBy,
      verifiedBy,
      inputType = "text",
      options,
    ]) => ({
      id: `${scope}-${moduleNo}-${sr}`,
      sr,
      moduleNo,
      moduleName: MODULE_NAME_BY_NO.get(moduleNo) ?? `Module ${moduleNo}`,
      scope,
      key: slugKey(scope, moduleNo, sr, label),
      label,
      exampleValue,
      enteredBy,
      verifiedBy,
      inputType,
      options,
    })
  );
}

export function hydrateItemRows(rows: CompactItemRow[]): MasterCatalogItem[] {
  return rows.map(
    ([projectType, itemNo, itemName, subItemNo, subItemName, source]) => ({
      projectType,
      itemNo,
      itemName,
      subItemNo,
      subItemName,
      source,
    })
  );
}

export function buildWbsNodesFromItemList(
  projectId: string,
  projectType: ProjectType,
  items: MasterCatalogItem[],
  newId: () => string
): WbsNode[] {
  const byItemNo = new Map<
    number,
    { itemName: string; subs: MasterCatalogItem[] }
  >();
  items.forEach((entry) => {
    const bucket = byItemNo.get(entry.itemNo) ?? {
      itemName: entry.itemName,
      subs: [],
    };
    bucket.subs.push(entry);
    byItemNo.set(entry.itemNo, bucket);
  });

  const nodes: WbsNode[] = [];
  let rootOrder = 0;
  byItemNo.forEach((group, itemNo) => {
    rootOrder += 1;
    const parentId = newId();
    nodes.push({
      id: parentId,
      projectId,
      parentId: null,
      levelType: "Package",
      name: group.itemName,
      code: String(itemNo),
      depth: 1,
      executionMode: "parallel",
      streamGroup: projectType.toUpperCase(),
      allowRfi: true,
      sortOrder: rootOrder,
    });

    group.subs.forEach((sub, sIdx) => {
      nodes.push({
        id: newId(),
        projectId,
        parentId,
        levelType: "Element",
        name: sub.subItemName,
        code: sub.subItemNo,
        depth: 2,
        executionMode: "sequential",
        allowRfi: false,
        sortOrder: sIdx + 1,
      });
    });
  });

  return nodes;
}
