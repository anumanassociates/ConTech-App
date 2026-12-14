"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { useApp } from "@/lib/store/AppContext";
import { getSampleDueSummary } from "@/lib/cubeRules";

function MobileCubesInner() {
  const searchParams = useSearchParams();
  const {
    projects,
    cubeSamples,
    currentUser,
    hasProjectAccess,
    isProjectContractorMember,
  } = useApp();
  const projectId = searchParams.get("projectId") ?? projects[0]?.id ?? "";
  const project = projects.find((p) => p.id === projectId) ?? projects[0];
  const [tab, setTab] = useState<"due" | "7" | "14" | "28" | "core">("due");

  if (!project || !currentUser) {
    return (
      <MobileShell title="Cube Tests" backHref="/m">
        <div className="text-sm text-[#434655]">Please sign in first.</div>
      </MobileShell>
    );
  }

  if (!hasProjectAccess(project.id, "cube", "view")) {
    return (
      <MobileShell title="Cube Tests" backHref="/m" projectId={project.id}>
        <div className="p-3 rounded-[6px] bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
          Access restricted: Your project group does not include Cube Testing access.
        </div>
      </MobileShell>
    );
  }

  const isContractor = isProjectContractorMember(project.id);
  const canRegister = hasProjectAccess(project.id, "cube", "create") && !isContractor;

  const scoped = cubeSamples
    .filter((s) => s.projectId === project.id)
    .filter((s) =>
      isContractor ? s.contractorOrgId === currentUser.orgId : true
    );

  const dueList = scoped
    .filter((s) => {
      const d = getSampleDueSummary(s);
      return d.isOverdue || d.isDueToday;
    })
    .sort((a, b) => {
      const da = getSampleDueSummary(a);
      const db = getSampleDueSummary(b);
      if (da.isOverdue !== db.isOverdue) return da.isOverdue ? -1 : 1;
      return (da.dueDateIso ?? "").localeCompare(db.dueDateIso ?? "");
    });

  const list7 = scoped.filter((s) => !s.results.some((r) => r.ageDays === 7));
  const list14 = scoped.filter(
    (s) =>
      s.results.some((r) => r.ageDays === 7) &&
      !s.results.some((r) => r.ageDays === 14) &&
      !s.results.some((r) => r.ageDays === 28)
  );
  const list28 = scoped.filter(
    (s) =>
      s.results.some((r) => r.ageDays === 7) &&
      !s.results.some((r) => r.ageDays === 28)
  );
  const listCore = scoped.filter(
    (s) =>
      s.status === "Core test" ||
      s.status === "Failed / Invalid" ||
      s.status === "Final review"
  );

  const activeList =
    tab === "due"
      ? dueList
      : tab === "7"
      ? list7
      : tab === "14"
      ? list14
      : tab === "28"
      ? list28
      : listCore;

  return (
    <MobileShell
      title="Cube Tests"
      subtitle={project.name}
      backHref="/m"
      projectId={project.id}
      rightBadge={
        canRegister ? (
          <Link
            href={`/m/cubes/register?projectId=${project.id}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" />
            Sample
          </Link>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {/* Tabs with Counts */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            { k: "due" as const, label: `Due (${dueList.length})` },
            { k: "7" as const, label: `7 (${list7.length})` },
            { k: "14" as const, label: `14 (${list14.length})` },
            { k: "28" as const, label: `28 (${list28.length})` },
            { k: "core" as const, label: `Core (${listCore.length})` },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k)}
              className={`shrink-0 px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                tab === t.k
                  ? "bg-[#0037B0] text-white border-[#0037B0]"
                  : "bg-[#FFFFFF] text-[#434655] border-[#C4C5D7]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {activeList.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 text-center text-xs text-[#434655]">
              No samples in this tab.
            </div>
          ) : (
            activeList.map((s) => {
              const due = getSampleDueSummary(s);
              return (
                <Link
                  key={s.id}
                  href={`/m/cubes/${s.id}`}
                  className="block bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                      {s.cubeId} · {s.grade}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold ${
                        due.isOverdue || due.displayStatus === "Failed / Invalid"
                          ? "bg-[#FFDAD6] text-[#93000A]"
                          : due.isDueToday
                          ? "bg-[#FEF3C7] text-[#78350F]"
                          : "bg-[#E0F2FE] text-[#0C4A6E]"
                      }`}
                    >
                      {due.displayStatus}
                      {due.nextAge ? ` · ${due.nextAge}d` : ""}
                    </span>
                  </div>
                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    {s.element}
                  </div>
                  <div className="text-xs text-[#434655]">
                    {s.wbsPath} {s.subLocation}
                  </div>
                  {s.noRfiFlag && (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[#ECEEF0] text-[10px] font-bold text-[#434655]">
                      No RFI
                    </span>
                  )}
                </Link>
              );
            })
          )}
        </div>
      </div>
    </MobileShell>
  );
}

export default function MobileCubesPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs">Loading...</div>}>
      <MobileCubesInner />
    </Suspense>
  );
}
