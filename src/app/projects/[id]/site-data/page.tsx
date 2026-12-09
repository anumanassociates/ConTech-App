"use client";

import React, { use } from "react";
import Link from "next/link";
import { WebShell } from "@/components/WebShell";
import {
  useProjectStore,
  useRfiStore,
  useSuiteModules,
} from "@/lib/store/AppContext";
import { MODULE_DEFINITIONS, ModuleKey, PROJECT_TYPE_LABELS } from "@/lib/modules/types";

export default function ProjectSiteDataPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { projects } = useProjectStore();
  const { rfis } = useRfiStore();
  const {
    sitePhotos,
    projectDocuments,
    safetyRecords,
    contractsBoq,
    qualityChecks,
    ipcBills,
    dprEntries,
    mprReports,
    hindrances,
    manpowerLogs,
    scheduleActivities,
    momMeetings,
    submittals,
    permitsNoc,
    gatePasses,
    inventoryLedger,
    projectAssets,
    punchListItems,
    handoverRecords,
  } = useSuiteModules();

  const project = projects.find((p) => p.id === id);
  const pType = project?.projectType ?? "commercial";
  const enabledSet = new Set<ModuleKey>(
    project?.enabledModules ?? MODULE_DEFINITIONS.map((m) => m.key)
  );

  const countByKey: Record<string, number> = {
    rfi: rfis.filter((x) => x.projectId === id).length,
    submittals: submittals.filter((x) => x.projectId === id).length,
    photos: sitePhotos.filter((x) => x.projectId === id).length,
    documents: projectDocuments.filter((x) => x.projectId === id).length,
    safety: safetyRecords.filter((x) => x.projectId === id).length,
    contracts: contractsBoq.filter((x) => x.projectId === id).length,
    quality: qualityChecks.filter((x) => x.projectId === id).length,
    ipc: ipcBills.filter((x) => x.projectId === id).length,
    dpr: dprEntries.filter((x) => x.projectId === id).length,
    mpr: mprReports.filter((x) => x.projectId === id).length,
    hindrances: hindrances.filter((x) => x.projectId === id).length,
    manpower: manpowerLogs.filter((x) => x.projectId === id).length,
    schedule: scheduleActivities.filter((x) => x.projectId === id).length,
    mom: momMeetings.filter((x) => x.projectId === id).length,
    permits: permitsNoc.filter((x) => x.projectId === id).length,
    logistics:
      gatePasses.filter((x) => x.projectId === id).length +
      inventoryLedger.filter((x) => x.projectId === id).length,
    closeout:
      projectAssets.filter((x) => x.projectId === id).length +
      punchListItems.filter((x) => x.projectId === id).length +
      handoverRecords.filter((x) => x.projectId === id).length,
    dashboards: 1,
  };

  const groups = [
    "Quality & Field",
    "Daily & Site Logs",
    "Commercial & Schedule",
    "Governance & Reporting",
  ] as const;

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
              Site Data — Suite Modules ({MODULE_DEFINITIONS.length})
            </h1>
            <p className="text-sm text-[#434655]">
              Active Project Type:{" "}
              <span className="font-bold text-[#0037B0]">
                {PROJECT_TYPE_LABELS[pType]}
              </span>{" "}
              · Configured with Common + {PROJECT_TYPE_LABELS[pType]}-specific fields.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/projects/${id}/workflows`}
              className="px-3.5 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
            >
              Composite Workflows (00–10)
            </Link>
            <Link
              href={`/projects/${id}/setup`}
              className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold text-[#191C1E] hover:bg-[#F2F4F6]"
            >
              Project Setup &amp; WBS
            </Link>
          </div>
        </div>

        {groups.map((grp) => {
          const grpModules = MODULE_DEFINITIONS.filter(
            (m) => m.group === grp && enabledSet.has(m.key)
          );
          if (grpModules.length === 0) return null;
          return (
            <div key={grp} className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#747686]">
                {grp}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {grpModules.map((mod) => {
                  const recCount = countByKey[mod.key] ?? 0;
                  return (
                    <Link
                      key={mod.key}
                      href={`/projects/${id}/${mod.routeSegment}`}
                      className="bg-[#FFFFFF] border border-[#C4C5D7] hover:border-[#0037B0] rounded-[8px] p-5 flex flex-col justify-between gap-3 transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
                            Module {mod.moduleNo}
                          </span>
                          <span className="font-mono-tabular text-[11px] font-bold text-[#434655]">
                            {mod.key === "dashboards" ? "Live Auto" : `${recCount} records`}
                          </span>
                        </div>
                        <h3 className="font-headline font-bold text-base text-[#191C1E]">
                          {mod.name}
                        </h3>
                        <p className="text-xs text-[#434655]">{mod.description}</p>
                      </div>
                      <div className="pt-2 border-t border-[#ECEEF0] flex items-center justify-between text-[11px] text-[#747686]">
                        <span>
                          In: <strong>{mod.enteredBy}</strong> · Verify:{" "}
                          <strong>{mod.verifiedBy}</strong>
                        </span>
                        <span className="font-mono-tabular text-[#006A63] font-bold">
                          Active →
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </WebShell>
  );
}
