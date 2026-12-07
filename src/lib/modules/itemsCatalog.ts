import { WbsNode } from "../types";
import { MasterCatalogItem, ProjectType } from "./types";
import { buildWbsNodesFromItemList, hydrateItemRows } from "./sectors/catalogTypes";
import { ITEMS_INDUSTRIAL } from "./sectors/itemsIndustrial";
import { ITEMS_WATER } from "./sectors/itemsWater";
import { ITEMS_METRO } from "./sectors/itemsMetro";
import { ITEMS_INFRASTRUCTURE } from "./sectors/itemsInfrastructure";
import { ITEMS_COMMERCIAL } from "./sectors/itemsCommercial";

export const MASTER_ITEMS_CATALOG: MasterCatalogItem[] = [
  ...hydrateItemRows(ITEMS_INDUSTRIAL),
  ...hydrateItemRows(ITEMS_WATER),
  ...hydrateItemRows(ITEMS_METRO),
  ...hydrateItemRows(ITEMS_INFRASTRUCTURE),
  ...hydrateItemRows(ITEMS_COMMERCIAL),
];

export function getCatalogItemsByProjectType(
  projectType: ProjectType
): MasterCatalogItem[] {
  return MASTER_ITEMS_CATALOG.filter((i) => i.projectType === projectType);
}

export function getItemsCatalogCounts() {
  const byType: Record<ProjectType, number> = {
    industrial: 0,
    water: 0,
    metro: 0,
    infrastructure: 0,
    commercial: 0,
  };
  MASTER_ITEMS_CATALOG.forEach((i) => {
    byType[i.projectType] += 1;
  });
  return {
    total: MASTER_ITEMS_CATALOG.length,
    byType,
  };
}

export function buildWbsNodesFromCatalog(
  projectId: string,
  projectType: ProjectType,
  newId: () => string
): WbsNode[] {
  return buildWbsNodesFromItemList(
    projectId,
    projectType,
    getCatalogItemsByProjectType(projectType),
    newId
  );
}
