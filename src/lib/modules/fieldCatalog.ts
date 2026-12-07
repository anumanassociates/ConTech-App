import { FieldScope, ModuleFieldDefinition, ModuleNo, ProjectType } from "./types";
import { hydrateFieldRows } from "./sectors/catalogTypes";
import { FIELDS_COMMON } from "./sectors/fieldsCommon";
import { FIELDS_INDUSTRIAL } from "./sectors/fieldsIndustrial";
import { FIELDS_WATER } from "./sectors/fieldsWater";
import { FIELDS_METRO } from "./sectors/fieldsMetro";
import { FIELDS_INFRASTRUCTURE } from "./sectors/fieldsInfrastructure";
import { FIELDS_COMMERCIAL } from "./sectors/fieldsCommercial";

export const ALL_MODULE_FIELDS: ModuleFieldDefinition[] = [
  ...hydrateFieldRows("common", FIELDS_COMMON),
  ...hydrateFieldRows("industrial", FIELDS_INDUSTRIAL),
  ...hydrateFieldRows("water", FIELDS_WATER),
  ...hydrateFieldRows("metro", FIELDS_METRO),
  ...hydrateFieldRows("infrastructure", FIELDS_INFRASTRUCTURE),
  ...hydrateFieldRows("commercial", FIELDS_COMMERCIAL),
];

export function getModuleFields(
  moduleNo: ModuleNo,
  projectType: ProjectType,
  includeCommon = true
): ModuleFieldDefinition[] {
  return ALL_MODULE_FIELDS.filter(
    (f) =>
      f.moduleNo === moduleNo &&
      ((includeCommon && f.scope === "common") || f.scope === projectType)
  );
}

export function getProjectTypeSpecificFields(
  moduleNo: ModuleNo,
  projectType: ProjectType
): ModuleFieldDefinition[] {
  return ALL_MODULE_FIELDS.filter(
    (f) => f.moduleNo === moduleNo && f.scope === projectType
  );
}

export function getFieldCatalogCounts() {
  const byScope: Record<FieldScope, number> = {
    common: 0,
    industrial: 0,
    water: 0,
    metro: 0,
    infrastructure: 0,
    commercial: 0,
  };
  ALL_MODULE_FIELDS.forEach((f) => {
    byScope[f.scope] += 1;
  });
  return {
    total: ALL_MODULE_FIELDS.length,
    byScope,
  };
}
