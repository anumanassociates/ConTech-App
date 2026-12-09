"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { PointBadge } from "@/components/Badges";
import { useApp } from "@/lib/store/AppContext";
import { ChecklistTemplateItem, PointType } from "@/lib/types";

export default function EngineFormsPage() {
  const { templates, addTemplate } = useApp();
  const [showAdd, setShowAdd] = useState(false);
  const [discipline, setDiscipline] = useState("Structural");
  const [activityName, setActivityName] = useState("");
  const [pointType, setPointType] = useState<PointType>("Hold");
  const [draftItems, setDraftItems] = useState<ChecklistTemplateItem[]>([
    {
      id: "i-1",
      text: "",
      mandatoryPhoto: true,
      dataType: "number",
      unit: "mm",
      standardRef: "IS 456",
      acceptanceCriteria: "+/- 5 mm",
      required: true,
    },
  ]);

  const addDraftRow = () => {
    setDraftItems((prev) => [
      ...prev,
      {
        id: `i-${prev.length + 1}`,
        text: "",
        mandatoryPhoto: false,
        dataType: "check",
        required: true,
      },
    ]);
  };

  const updateRow = (idx: number, patch: Partial<ChecklistTemplateItem>) => {
    setDraftItems((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftItems.filter((i) => i.text.trim());
    if (!activityName.trim() || cleaned.length === 0) return;
    addTemplate({
      discipline,
      activityName: activityName.trim(),
      pointType,
      mandatoryAttachments: [],
      items: cleaned.map((item, idx) => ({
        ...item,
        id: `i-${idx + 1}`,
        text: item.text.trim(),
      })),
    });
    setActivityName("");
    setDraftItems([
      {
        id: "i-1",
        text: "",
        mandatoryPhoto: true,
        dataType: "check",
        required: true,
      },
    ]);
    setShowAdd(false);
  };

  return (
    <WebShell>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href="/engine" className="hover:text-[#0037B0]">
            Engine
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">Forms, Measurements &amp; Checklist Parameter Builder</span>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-headline font-bold text-[24px] text-[#191C1E]">
              Checklist Templates &amp; Measurement Parameters
            </h1>
            <p className="text-sm text-[#434655]">
              Configure ITP checklists with typed measurements (unit, standard reference, acceptance criteria) &amp; mandatory photo rules.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            New Template
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                <option value="Structural">Structural</option>
                <option value="MEP">MEP</option>
                <option value="Civil">Civil</option>
                <option value="Masonry">Masonry</option>
                <option value="Finishing">Finishing</option>
              </select>
              <input
                required
                placeholder="Activity name (e.g. Column Rebar / Hydrotest)"
                value={activityName}
                onChange={(e) => setActivityName(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <select
                value={pointType}
                onChange={(e) => setPointType(e.target.value as PointType)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                <option value="Hold">Hold point</option>
                <option value="Witness">Witness point</option>
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#191C1E]">
                  Inspection Items &amp; Measurement Parameters
                </span>
                <button
                  type="button"
                  onClick={addDraftRow}
                  className="text-xs font-bold text-[#0037B0] hover:underline"
                >
                  + Add Row
                </button>
              </div>
              {draftItems.map((row, idx) => (
                <div
                  key={row.id}
                  className="p-3 rounded-[6px] bg-[#F7F9FB] border border-[#E0E2EC] grid grid-cols-1 md:grid-cols-6 gap-2 items-center"
                >
                  <input
                    required
                    placeholder={`Item ${idx + 1} label (e.g. Cover block thickness)`}
                    value={row.text}
                    onChange={(e) => updateRow(idx, { text: e.target.value })}
                    className="md:col-span-2 px-2.5 py-1.5 rounded border border-[#C4C5D7] text-xs bg-white"
                  />
                  <select
                    value={row.dataType ?? "check"}
                    onChange={(e) =>
                      updateRow(idx, {
                        dataType: e.target.value as ChecklistTemplateItem["dataType"],
                      })
                    }
                    className="px-2 py-1.5 rounded border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="check">Pass / Fail Check</option>
                    <option value="number">Numeric Measurement</option>
                    <option value="text">Text Value</option>
                    <option value="boolean">Yes / No</option>
                  </select>
                  <input
                    placeholder="Unit (mm, bar, °C)"
                    value={row.unit ?? ""}
                    onChange={(e) => updateRow(idx, { unit: e.target.value })}
                    className="px-2 py-1.5 rounded border border-[#C4C5D7] text-xs bg-white"
                  />
                  <input
                    placeholder="Tolerance (e.g. >= 98% MDD)"
                    value={row.acceptanceCriteria ?? ""}
                    onChange={(e) =>
                      updateRow(idx, { acceptanceCriteria: e.target.value })
                    }
                    className="px-2 py-1.5 rounded border border-[#C4C5D7] text-xs bg-white"
                  />
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <label className="flex items-center gap-1 font-bold text-[#434655]">
                      <input
                        type="checkbox"
                        checked={row.mandatoryPhoto}
                        onChange={(e) =>
                          updateRow(idx, { mandatoryPhoto: e.target.checked })
                        }
                      />
                      Photo
                    </label>
                    <label className="flex items-center gap-1 font-bold text-[#434655]">
                      <input
                        type="checkbox"
                        checked={Boolean(row.required)}
                        onChange={(e) => updateRow(idx, { required: e.target.checked })}
                      />
                      Req
                    </label>
                    {draftItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[#BA1A1A]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    placeholder="Standard Ref (e.g. IS 456 Cl. 13.3 / ASTM C39)"
                    value={row.standardRef ?? ""}
                    onChange={(e) => updateRow(idx, { standardRef: e.target.value })}
                    className="md:col-span-6 px-2.5 py-1 rounded border border-[#E0E2EC] text-[11px] bg-white"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save Template
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((t) => (
            <div
              key={t.id}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#006A63] uppercase tracking-wider">
                  {t.discipline}
                </span>
                <PointBadge point={t.pointType} />
              </div>
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                {t.activityName}
              </h2>
              <ul className="space-y-2 text-xs text-[#434655]">
                {t.items.map((item, idx) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-1 pb-1.5 border-b border-[#F2F4F6] last:border-b-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[#191C1E] font-medium">
                        {idx + 1}. {item.text}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {item.unit && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[10px] font-mono-tabular font-bold">
                            {item.unit}
                          </span>
                        )}
                        {item.mandatoryPhoto && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0C4A6E] text-[10px] font-bold">
                            Photo req.
                          </span>
                        )}
                      </div>
                    </div>
                    {(item.standardRef || item.acceptanceCriteria) && (
                      <div className="text-[11px] text-[#747686] font-mono-tabular">
                        {item.standardRef ? `Ref: ${item.standardRef}` : ""}{" "}
                        {item.acceptanceCriteria ? `· Target: ${item.acceptanceCriteria}` : ""}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </WebShell>
  );
}
