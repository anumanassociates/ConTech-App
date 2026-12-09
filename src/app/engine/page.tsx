"use client";

import React from "react";
import Link from "next/link";
import { BookMarked, FileText, FolderTree, Globe2, Layers3, Users } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import { getFieldCatalogCounts } from "@/lib/modules/fieldCatalog";
import { getItemsCatalogCounts } from "@/lib/modules/itemsCatalog";

export default function EnginePage() {
  const { projects } = useApp();
  const firstProjectId = projects[0]?.id;
  const fieldCounts = getFieldCatalogCounts();
  const itemCounts = getItemsCatalogCounts();

  const cards = [
    {
      title: "WBS",
      desc: "Synchronous & Asynchronous Work Breakdown Structures (L1–L6).",
      href: firstProjectId ? `/projects/${firstProjectId}/setup?tab=wbs` : "/projects",
      icon: FolderTree,
    },
    {
      title: "Items & Field Catalogs",
      desc: `${itemCounts.total} Items & Sub-Items and ${fieldCounts.total} Module Key Points across 5 project types.`,
      href: "/engine/items",
      icon: Layers3,
    },
    {
      title: "Company People",
      desc: "Manage employees, designations, invite codes, and active user access.",
      href: "/engine/people",
      icon: Users,
    },
    {
      title: "Forms & Parameter Builder",
      desc: "Configure RFI/WIR/IR ITP checklists, typed measurements, tolerances & mandatory photos.",
      href: "/engine/forms",
      icon: FileText,
    },
    {
      title: "Classifications & WBS Mapper",
      desc: "Decoupled CSI MasterFormat, Uniclass 2015, CAWS/NRM & CPWD/IS taxonomies mapped to WBS.",
      href: "/engine/classifications",
      icon: Globe2,
    },
    {
      title: "Jurisdictional Codes & Crosswalk",
      desc: "IBC/ACI, Eurocodes, Dubai/SBC, IS/NBC & BNBC clause rules + Authority Hold & MAR gating.",
      href: "/engine/codes",
      icon: BookMarked,
    },
  ];

  return (
    <WebShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-headline font-bold text-[28px] leading-9 text-[#191C1E]">
            Engine
          </h1>
          <p className="text-sm text-[#434655]">
            Organization-wide master templates, 386 Items &amp; Sub-Items, 535 Key Points, people directory, and form schemas.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.title}
                href={c.href}
                className="bg-[#FFFFFF] border border-[#C4C5D7] hover:border-[#0037B0] rounded-[8px] p-6 space-y-3 transition-colors"
              >
                <div className="w-10 h-10 rounded-[6px] bg-[#E0E1F4] text-[#0037B0] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-headline font-bold text-lg text-[#191C1E]">
                  {c.title}
                </h2>
                <p className="text-sm text-[#434655]">{c.desc}</p>
              </Link>
            );
          })}
        </div>
      </div>
    </WebShell>
  );
}
