"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronRight, Info, Plus } from "lucide-react";
import { useModuleFieldCatalog } from "@/lib/modules/catalogLoader";
import {
  MODULE_DEFINITIONS,
  ModuleNo,
  PROJECT_TYPE_LABELS,
  ProjectType,
} from "@/lib/modules/types";
import { GlossaryTooltip } from "./GlossaryTooltip";

interface ModuleHeaderProps {
  projectId: string;
  projectType: ProjectType;
  moduleNo: ModuleNo;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  extraActions?: React.ReactNode;
}

export function ModuleHeader({
  projectId,
  projectType,
  moduleNo,
  subtitle,
  actionLabel,
  onAction,
  extraActions,
}: ModuleHeaderProps) {
  const [showSchema, setShowSchema] = useState(false);
  const mod = MODULE_DEFINITIONS.find((m) => m.moduleNo === moduleNo);
  const { all: fields } = useModuleFieldCatalog(moduleNo, projectType);
  const glossaryMap: Partial<Record<ModuleNo, string>> = {
    1: "IR",
    3: "ITP",
    4: "PTW",
    5: "BOQ",
    6: "NCR",
    7: "IPC",
    8: "DPR",
    9: "MPR",
    10: "ROW",
    12: "SPI",
    13: "MOM",
    14: "CPI",
  };
  const glossaryKey = glossaryMap[moduleNo];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
        <Link href={`/projects/${projectId}/site-data`} className="hover:text-[#0037B0]">
          Site Data
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-[#191C1E]">
          Module {moduleNo}: {mod?.name}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
              {glossaryKey ? (
                <GlossaryTooltip term={glossaryKey} label={mod?.name} />
              ) : (
                mod?.name
              )}
            </h1>
            <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-bold bg-[#99EFE5]/40 text-[#006A63]">
              {PROJECT_TYPE_LABELS[projectType]}
            </span>
          </div>
          <p className="text-xs text-[#434655] mt-0.5">
            {subtitle ?? mod?.description} · Entered by{" "}
            <strong>{mod?.enteredBy}</strong> · Verified by{" "}
            <strong>{mod?.verifiedBy}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSchema((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-white hover:bg-[#F2F4F6] text-xs font-bold text-[#434655]"
          >
            <Info className="w-3.5 h-3.5 text-[#0037B0]" />
            Key Points ({fields.length})
          </button>
          {extraActions}
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              {actionLabel}
            </button>
          )}
        </div>
      </div>

      {showSchema && (
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#191C1E]">
              Module {moduleNo} Key Points Schema ({fields.length} total: Common + {PROJECT_TYPE_LABELS[projectType]})
            </span>
            <button
              type="button"
              onClick={() => setShowSchema(false)}
              className="text-xs font-bold text-[#0037B0]"
            >
              Hide
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
            {fields.map((f) => (
              <div
                key={f.id}
                className="p-2 rounded bg-[#F7F9FB] border border-[#ECEEF0] text-[11px]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[#191C1E]">{f.label}</span>
                  <span
                    className={`px-1 rounded text-[9px] font-bold ${
                      f.scope === "common"
                        ? "bg-[#ECEEF0] text-[#434655]"
                        : "bg-[#99EFE5]/50 text-[#006A63]"
                    }`}
                  >
                    {f.scope === "common" ? "Common" : "Type"}
                  </span>
                </div>
                <div className="text-[#747686] mt-0.5 truncate">
                  e.g. {f.exampleValue}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
