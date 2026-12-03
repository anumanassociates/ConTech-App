"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { PointBadge } from "@/components/Badges";
import { useApp } from "@/lib/store/AppContext";
import { PointType } from "@/lib/types";

export default function EngineFormsPage() {
  const { templates, addTemplate } = useApp();
  const [showAdd, setShowAdd] = useState(false);
  const [discipline, setDiscipline] = useState("Structural");
  const [activityName, setActivityName] = useState("");
  const [pointType, setPointType] = useState<PointType>("Hold");
  const [itemsText, setItemsText] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = itemsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!activityName.trim() || lines.length === 0) return;
    addTemplate({
      discipline,
      activityName: activityName.trim(),
      pointType,
      mandatoryAttachments: [],
      items: lines.map((text, idx) => ({
        id: `i-${idx + 1}`,
        text,
        mandatoryPhoto: idx === 0,
      })),
    });
    setActivityName("");
    setItemsText("");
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
          <span className="text-[#191C1E]">Forms &amp; Checklist Templates</span>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-headline font-bold text-[24px] text-[#191C1E]">
              Checklist Templates
            </h1>
            <p className="text-sm text-[#434655]">
              Admin-configured inspection checklists, point types, and mandatory attachments.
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
            className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3"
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
                placeholder="Activity name (e.g. Column Rebar)"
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
            <textarea
              required
              rows={3}
              placeholder="Checklist items (one per line)"
              value={itemsText}
              onChange={(e) => setItemsText(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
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
              <ul className="space-y-1.5 text-xs text-[#434655]">
                {t.items.map((item, idx) => (
                  <li key={item.id} className="flex items-start justify-between gap-2">
                    <span>
                      {idx + 1}. {item.text}
                    </span>
                    {item.mandatoryPhoto && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0C4A6E] text-[10px] font-bold">
                        Photo req.
                      </span>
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
