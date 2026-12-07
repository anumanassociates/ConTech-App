"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import {
  getCatalogItemsByProjectType,
  getItemsCatalogCounts,
} from "@/lib/modules/itemsCatalog";
import {
  ALL_MODULE_FIELDS,
  getFieldCatalogCounts,
  getModuleFields,
} from "@/lib/modules/fieldCatalog";
import {
  MODULE_DEFINITIONS,
  ModuleNo,
  PROJECT_TYPE_LABELS,
  ProjectType,
} from "@/lib/modules/types";

export default function EngineItemsCatalogPage() {
  const [tab, setTab] = useState<"items" | "fields">("items");
  const [projectType, setProjectType] = useState<ProjectType>("commercial");
  const [moduleNo, setModuleNo] = useState<ModuleNo | 0>(0);
  const [search, setSearch] = useState("");

  const itemCounts = getItemsCatalogCounts();
  const fieldCounts = getFieldCatalogCounts();

  const items = getCatalogItemsByProjectType(projectType).filter((i) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      i.itemName.toLowerCase().includes(q) ||
      i.subItemName.toLowerCase().includes(q) ||
      i.subItemNo.includes(q)
    );
  });

  const fields = (
    moduleNo === 0
      ? ALL_MODULE_FIELDS.filter(
          (f) => f.scope === "common" || f.scope === projectType
        )
      : getModuleFields(moduleNo, projectType)
  ).filter((f) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      f.label.toLowerCase().includes(q) ||
      f.moduleName.toLowerCase().includes(q) ||
      f.exampleValue.toLowerCase().includes(q)
    );
  });

  return (
    <WebShell>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href="/engine" className="hover:text-[#0037B0]">
            Engine
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">Items &amp; Module Key Points Catalog</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
              Master Project Catalogs
            </h1>
            <p className="text-sm text-[#434655]">
              {itemCounts.total} clean Items &amp; Sub-Items · {fieldCounts.total} Module Key Points across 14 modules &amp; 5 project types.
            </p>
          </div>

          <div className="inline-flex rounded-[6px] border border-[#C4C5D7] overflow-hidden">
            <button
              type="button"
              onClick={() => setTab("items")}
              className={`px-3.5 py-2 text-xs font-bold ${
                tab === "items" ? "bg-[#0037B0] text-white" : "bg-white text-[#434655]"
              }`}
            >
              Items &amp; Sub-Items ({itemCounts.total})
            </button>
            <button
              type="button"
              onClick={() => setTab("fields")}
              className={`px-3.5 py-2 text-xs font-bold ${
                tab === "fields" ? "bg-[#0037B0] text-white" : "bg-white text-[#434655]"
              }`}
            >
              Module Key Points ({fieldCounts.total})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={projectType}
            onChange={(e) => setProjectType(e.target.value as ProjectType)}
            className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold"
          >
            {(Object.keys(PROJECT_TYPE_LABELS) as ProjectType[]).map((pt) => (
              <option key={pt} value={pt}>
                {PROJECT_TYPE_LABELS[pt]} ({itemCounts.byType[pt]} items · {fieldCounts.byScope[pt]} extra fields)
              </option>
            ))}
          </select>

          {tab === "fields" && (
            <select
              value={moduleNo}
              onChange={(e) => setModuleNo(Number(e.target.value) as ModuleNo | 0)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold"
            >
              <option value={0}>All 14 Modules</option>
              {MODULE_DEFINITIONS.map((m) => (
                <option key={m.moduleNo} value={m.moduleNo}>
                  {m.moduleNo}. {m.name}
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items or key points..."
              className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
            />
          </div>
        </div>

        {tab === "items" ? (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                  <th className="py-2.5 px-3">Item No</th>
                  <th className="py-2.5 px-3">Parent Item</th>
                  <th className="py-2.5 px-3">Sub-Item No</th>
                  <th className="py-2.5 px-3">Sub-Item</th>
                  <th className="py-2.5 px-3">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF0]">
                {items.map((row) => (
                  <tr key={`${row.projectType}-${row.subItemNo}-${row.subItemName}`} className="hover:bg-[#F7F9FB]">
                    <td className="py-2 px-3 font-mono-tabular font-bold">{row.itemNo}</td>
                    <td className="py-2 px-3 font-bold text-[#191C1E]">{row.itemName}</td>
                    <td className="py-2 px-3 font-mono-tabular text-[#0037B0] font-bold">
                      {row.subItemNo}
                    </td>
                    <td className="py-2 px-3 text-[#191C1E]">{row.subItemName}</td>
                    <td className="py-2 px-3 text-[#747686]">{row.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                  <th className="py-2.5 px-3">Module</th>
                  <th className="py-2.5 px-3">Scope</th>
                  <th className="py-2.5 px-3">Key Point / Data Field</th>
                  <th className="py-2.5 px-3">Example Value</th>
                  <th className="py-2.5 px-3">Entered By</th>
                  <th className="py-2.5 px-3">Verified By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF0]">
                {fields.map((f) => (
                  <tr key={f.id} className="hover:bg-[#F7F9FB]">
                    <td className="py-2 px-3 font-bold text-[#0037B0]">
                      {f.moduleNo}. {f.moduleName}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          f.scope === "common"
                            ? "bg-[#ECEEF0] text-[#434655]"
                            : "bg-[#99EFE5]/50 text-[#006A63]"
                        }`}
                      >
                        {f.scope === "common" ? "Common" : PROJECT_TYPE_LABELS[f.scope]}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-bold text-[#191C1E]">{f.label}</td>
                    <td className="py-2 px-3 text-[#434655]">{f.exampleValue}</td>
                    <td className="py-2 px-3 text-[#434655]">{f.enteredBy}</td>
                    <td className="py-2 px-3 text-[#434655]">{f.verifiedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </WebShell>
  );
}
