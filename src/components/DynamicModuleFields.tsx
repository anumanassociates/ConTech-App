"use client";

import React from "react";
import { useModuleFieldCatalog } from "@/lib/modules/catalogLoader";
import {
  ModuleNo,
  PROJECT_TYPE_LABELS,
  ProjectType,
} from "@/lib/modules/types";

interface DynamicModuleFieldsProps {
  moduleNo: ModuleNo;
  projectType: ProjectType;
  values: Record<string, string | number | boolean>;
  onChange: (next: Record<string, string | number | boolean>) => void;
  columns?: 1 | 2;
}

export function DynamicModuleFields({
  moduleNo,
  projectType,
  values,
  onChange,
  columns = 2,
}: DynamicModuleFieldsProps) {
  const { sectorOnly: fields } = useModuleFieldCatalog(moduleNo, projectType);
  if (fields.length === 0) return null;

  const updateVal = (key: string, val: string | number | boolean) => {
    onChange({ ...values, [key]: val });
  };

  return (
    <div className="p-3.5 rounded-[6px] bg-[#F7F9FB] border border-[#C4C5D7] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold uppercase tracking-wider text-[#006A63]">
          {PROJECT_TYPE_LABELS[projectType]} — Specific Key Points ({fields.length})
        </div>
        <span className="text-[10px] font-semibold text-[#747686]">
          Stored in extra_data jsonb
        </span>
      </div>

      <div
        className={
          columns === 1
            ? "space-y-2.5"
            : "grid grid-cols-1 md:grid-cols-2 gap-3"
        }
      >
        {fields.map((f) => {
          const val = values[f.key];
          return (
            <div key={f.id}>
              <label className="block text-[11px] font-bold text-[#434655] mb-1">
                {f.label}
              </label>
              {f.inputType === "boolean" ? (
                <label className="inline-flex items-center gap-2 text-xs text-[#191C1E]">
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => updateVal(f.key, e.target.checked)}
                  />
                  <span>{f.exampleValue}</span>
                </label>
              ) : f.inputType === "select" && f.options ? (
                <select
                  value={String(val ?? "")}
                  onChange={(e) => updateVal(f.key, e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                >
                  <option value="">Select...</option>
                  {f.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.inputType === "number" ? "number" : f.inputType === "date" ? "date" : "text"}
                  value={val === undefined ? "" : String(val)}
                  onChange={(e) =>
                    updateVal(
                      f.key,
                      f.inputType === "number" ? Number(e.target.value) : e.target.value
                    )
                  }
                  placeholder={f.exampleValue}
                  className="w-full px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
