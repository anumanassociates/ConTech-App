"use client";

import React, { useState } from "react";
import { BookOpen, HelpCircle, Search, X } from "lucide-react";
import { GLOSSARY_TERMS, lookupGlossaryTerm } from "@/lib/glossary";

export function GlossaryTooltip({
  term,
  label,
}: {
  term: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const entry = lookupGlossaryTerm(term);
  if (!entry) return <span>{label ?? term}</span>;

  return (
    <span className="relative inline-flex items-center gap-1">
      <span>{label ?? term}</span>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onBlur={() => setOpen(false)}
        title={`${entry.fullName}: ${entry.definition}`}
        aria-label={`Explain ${entry.term}`}
        className="text-[#0037B0]/80 hover:text-[#0037B0] focus:outline-none"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span className="absolute left-0 top-full mt-1.5 z-50 w-64 p-2.5 rounded-[6px] bg-[#191C1E] text-white shadow-lg text-left space-y-1 font-normal normal-case">
          <span className="block text-[11px] font-bold text-[#99EFE5]">
            {entry.term} — {entry.fullName}
          </span>
          <span className="block text-[11px] text-[#E2E4EC] leading-snug">
            {entry.definition}
          </span>
        </span>
      )}
    </span>
  );
}

export function GlossaryDrawer({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const filtered = GLOSSARY_TERMS.filter((g) => {
    const query = q.trim().toLowerCase();
    if (!query) return true;
    return (
      g.term.toLowerCase().includes(query) ||
      g.fullName.toLowerCase().includes(query) ||
      g.definition.toLowerCase().includes(query)
    );
  });

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex justify-end">
      <div className="w-full max-w-md bg-white h-full border-l border-[#C4C5D7] flex flex-col">
        <div className="p-4 border-b border-[#C4C5D7] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#0037B0]" />
            <h2 className="font-headline font-bold text-base text-[#191C1E]">
              Construction &amp; App Acronym Glossary
            </h2>
          </div>
          <button type="button" onClick={onClose} className="text-[#747686] hover:text-[#191C1E]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-3 border-b border-[#ECEEF0]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#747686] absolute left-2.5 top-2.5" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search IR, RFI, WBS, BOQ, IPC, SPI..."
              className="w-full pl-8 pr-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {filtered.map((entry) => (
            <div
              key={entry.term}
              className="p-3 rounded-[6px] bg-[#F7F9FB] border border-[#E2E4EC] space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular font-bold text-xs px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
                  {entry.term}
                </span>
                <span className="text-[10px] font-bold uppercase text-[#747686]">
                  {entry.category}
                </span>
              </div>
              <div className="text-xs font-bold text-[#191C1E]">{entry.fullName}</div>
              <div className="text-[11px] text-[#434655] leading-relaxed">
                {entry.definition}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
