"use client";

import React from "react";
import Link from "next/link";
import { Building2, FileText, FolderTree, Users } from "lucide-react";
import { WebShell } from "@/components/WebShell";

import { useApp } from "@/lib/store/AppContext";

export default function EnginePage() {
  const { projects } = useApp();
  const firstProjectId = projects[0]?.id;
  const cards = [
    {
      title: "WBS",
      desc: "Work breakdown structure and standard activity templates.",
      href: firstProjectId ? `/projects/${firstProjectId}/setup?tab=wbs` : "/projects",
      icon: FolderTree,
    },
    {
      title: "Company People",
      desc: "Manage employees, designations, invite codes, and active user access.",
      href: "/engine/people",
      icon: Users,
    },
    {
      title: "Company Details",
      desc: "Configure client company logo, name, address, and contact shown across the app.",
      href: "/engine/company",
      icon: Building2,
    },
    {
      title: "Forms",
      desc: "Configure RFI, quality checklist, and safety form schemas.",
      href: "/engine/forms",
      icon: FileText,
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
            Organization-wide master templates, people directory, and form schemas.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
