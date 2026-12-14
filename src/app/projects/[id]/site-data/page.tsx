"use client";

import React, { use } from "react";
import Link from "next/link";
import { Box, ShieldCheck, Verified } from "lucide-react";
import { WebShell } from "@/components/WebShell";

export default function ProjectSiteDataPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div>
          <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
            Site Data
          </h1>
          <p className="text-sm text-[#434655]">Site Data Modules</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            href={`/projects/${id}/quality/rfi`}
            className="bg-[#FFFFFF] border border-[#C4C5D7] hover:border-[#0037B0] rounded-[8px] p-6 space-y-3 transition-colors"
          >
            <div className="w-10 h-10 rounded-[6px] bg-[#E0E1F4] text-[#0037B0] flex items-center justify-center">
              <Verified className="w-5 h-5" />
            </div>
            <h2 className="font-headline font-bold text-lg text-[#191C1E]">
              Quality &gt; RFIs
            </h2>
            <p className="text-sm text-[#434655]">
              RFIs, inspector reviews, and QC lead triage queue.
            </p>
          </Link>

          <Link
            href={`/projects/${id}/quality/cubes`}
            className="bg-[#FFFFFF] border border-[#C4C5D7] hover:border-[#0037B0] rounded-[8px] p-6 space-y-3 transition-colors"
          >
            <div className="w-10 h-10 rounded-[6px] bg-[#99EFE5] text-[#006F67] flex items-center justify-center">
              <Box className="w-5 h-5" />
            </div>
            <h2 className="font-headline font-bold text-lg text-[#191C1E]">
              Quality &gt; Cube Tests
            </h2>
            <p className="text-sm text-[#434655]">
              Concrete cube register, 7/14/28-day tests, IS 456 evaluation &amp; core review.
            </p>
          </Link>

          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 space-y-3 opacity-70">
            <div className="w-10 h-10 rounded-[6px] bg-[#F2F4F6] text-[#434655] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="font-headline font-bold text-lg text-[#191C1E]">
              Safety
            </h2>
            <p className="text-sm text-[#434655]">
              Site permits, toolbox talks, and incident logs (post-MVP).
            </p>
          </div>
        </div>
      </div>
    </WebShell>
  );
}
