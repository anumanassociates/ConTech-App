"use client";

import { useEffect, useState } from "react";
import { WbsNode } from "../types";
import {
  MasterCatalogItem,
  ModuleFieldDefinition,
  ModuleNo,
  ProjectType,
} from "./types";
import {
  buildWbsNodesFromItemList,
  hydrateFieldRows,
  hydrateItemRows,
} from "./sectors/catalogTypes";

const fieldCache = new Map<string, ModuleFieldDefinition[]>();
const itemsCache = new Map<ProjectType, MasterCatalogItem[]>();

async function importCommonFields(): Promise<ModuleFieldDefinition[]> {
  const cached = fieldCache.get("common");
  if (cached) return cached;
  const mod = await import("./sectors/fieldsCommon");
  const hydrated = hydrateFieldRows("common", mod.FIELDS_COMMON);
  fieldCache.set("common", hydrated);
  return hydrated;
}

async function importSectorFields(pt: ProjectType): Promise<ModuleFieldDefinition[]> {
  const cached = fieldCache.get(pt);
  if (cached) return cached;
  let rows;
  if (pt === "industrial") rows = (await import("./sectors/fieldsIndustrial")).FIELDS_INDUSTRIAL;
  else if (pt === "water") rows = (await import("./sectors/fieldsWater")).FIELDS_WATER;
  else if (pt === "metro") rows = (await import("./sectors/fieldsMetro")).FIELDS_METRO;
  else if (pt === "infrastructure") rows = (await import("./sectors/fieldsInfrastructure")).FIELDS_INFRASTRUCTURE;
  else rows = (await import("./sectors/fieldsCommercial")).FIELDS_COMMERCIAL;

  const hydrated = hydrateFieldRows(pt, rows);
  fieldCache.set(pt, hydrated);
  return hydrated;
}

export async function loadFieldCatalogForProjectType(
  moduleNo: ModuleNo,
  projectType: ProjectType,
  includeCommon = true
): Promise<{ all: ModuleFieldDefinition[]; sectorOnly: ModuleFieldDefinition[] }> {
  const [common, sector] = await Promise.all([
    includeCommon ? importCommonFields() : Promise.resolve([]),
    importSectorFields(projectType),
  ]);
  const sectorOnly = sector.filter((f) => f.moduleNo === moduleNo);
  const all = includeCommon
    ? [...common.filter((f) => f.moduleNo === moduleNo), ...sectorOnly]
    : sectorOnly;
  return { all, sectorOnly };
}

export async function loadItemsCatalogForProjectType(
  projectType: ProjectType
): Promise<MasterCatalogItem[]> {
  const cached = itemsCache.get(projectType);
  if (cached) return cached;
  let rows;
  if (projectType === "industrial") rows = (await import("./sectors/itemsIndustrial")).ITEMS_INDUSTRIAL;
  else if (projectType === "water") rows = (await import("./sectors/itemsWater")).ITEMS_WATER;
  else if (projectType === "metro") rows = (await import("./sectors/itemsMetro")).ITEMS_METRO;
  else if (projectType === "infrastructure") rows = (await import("./sectors/itemsInfrastructure")).ITEMS_INFRASTRUCTURE;
  else rows = (await import("./sectors/itemsCommercial")).ITEMS_COMMERCIAL;

  const hydrated = hydrateItemRows(rows);
  itemsCache.set(projectType, hydrated);
  return hydrated;
}

export async function buildLazyWbsNodesFromCatalog(
  projectId: string,
  projectType: ProjectType,
  newId: () => string
): Promise<WbsNode[]> {
  const items = await loadItemsCatalogForProjectType(projectType);
  return buildWbsNodesFromItemList(projectId, projectType, items, newId);
}

/**
 * React hook for UI components (`ModuleHeader`, `DynamicModuleFields`, `Dashboard`):
 * dynamically downloads only `fieldsCommon` + the active `projectType` sector file.
 */
export function useModuleFieldCatalog(
  moduleNo: ModuleNo,
  projectType: ProjectType
) {
  const [data, setData] = useState<{
    all: ModuleFieldDefinition[];
    sectorOnly: ModuleFieldDefinition[];
  }>({ all: [], sectorOnly: [] });

  useEffect(() => {
    let active = true;
    void loadFieldCatalogForProjectType(moduleNo, projectType, true).then((res) => {
      if (active) setData(res);
    });
    return () => {
      active = false;
    };
  }, [moduleNo, projectType]);

  return data;
}
