"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CloudOff, Plus } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { PointBadge, SlaBadge, StatusBadge } from "@/components/Badges";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";
import { canUserSeeRfi } from "@/lib/workflow";
import { RfiRecord } from "@/lib/types";

function MobileMyRfisInner() {
  const searchParams = useSearchParams();
  const catParam = searchParams.get("cat");
  const { projects, rfis, currentUser, currentOrg } = useApp();
  const projectId = searchParams.get("projectId") ?? projects[0]?.id ?? "";
  const project = projects.find((p) => p.id === projectId) ?? projects[0];
  const [catTab, setCatTab] = useState<"all" | "inspection" | "information">(
    catParam === "information" ? "information" : catParam === "inspection" ? "inspection" : "all"
  );
  const [filter, setFilter] = useState("All");

  if (!project || !currentUser) {
    return (
      <MobileShell title="My RFIs" backHref="/m">
        <div className="text-sm text-[#434655]">Please sign in first.</div>
      </MobileShell>
    );
  }

  const getPrevDecisionRev = (rfi: RfiRecord) => {
    if (rfi.currentRevision <= 1) return undefined;
    return rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision - 1);
  };

  const isAdminOrManagement =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.department === "Management" ||
    currentUser.department === "CXO" ||
    currentUser.department === "PM";

  const scoped = rfis.filter(
    (r) =>
      r.projectId === project.id &&
      canUserSeeRfi(r, currentUser, currentUser.role)
  );

  const visible = scoped.filter((r) => {
    const cur = r.revisions.find((x) => x.revisionNo === r.currentRevision);
    const cat = cur?.rfiCategory ?? "Request for Inspection";
    if (catTab === "inspection" && cat !== "Request for Inspection") return false;
    if (catTab === "information" && cat !== "Request for Information") return false;

    if (filter === "All") return true;
    if (filter === "Approved") {
      return r.status === "Approved" || r.status === "Approved with comments";
    }
    if (filter === "Assigned") {
      if (r.status !== "Assigned") return false;
      return isAdminOrManagement ? true : r.assignedToPersonId === currentUser.id;
    }
    if (filter === "Returned") {
      const prev = getPrevDecisionRev(r);
      return (
        r.status === "Returned" ||
        (r.status === "Draft" && prev?.decision === "Returned")
      );
    }
    if (filter === "Rejected") {
      return r.status === "Rejected";
    }
    return r.status === filter;
  });

  return (
    <MobileShell
      title={
        catTab === "information"
          ? "Information RFIs"
          : catTab === "inspection"
          ? "Inspection IRs"
          : "IR & RFI List"
      }
      subtitle={`${currentOrg?.name ?? ""} · ${project.name}`}
      backHref="/m"
      projectId={project.id}
      rightBadge={
        <Link
          href={`/m/raise?projectId=${project.id}&cat=${
            catTab === "information" ? "information" : "inspection"
          }`}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
        >
          <Plus className="w-3.5 h-3.5" />
          {catTab === "information" ? "New RFI" : "New IR"}
        </Link>
      }
    >
      <div className="space-y-3">
        {/* Inspection vs Information Category Tabs */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { key: "all", label: "All" },
            { key: "inspection", label: "Inspection (IR)" },
            { key: "information", label: "Info (RFI)" },
          ].map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCatTab(c.key as "all" | "inspection" | "information")}
              className={`py-1.5 rounded-[6px] text-[11px] font-bold border ${
                catTab === c.key
                  ? "bg-[#191C1E] text-white border-[#191C1E]"
                  : "bg-white text-[#434655] border-[#C4C5D7]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {/* Filter Chips */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            "All",
            "Submitted",
            "Assigned",
            "Approved",
            "Returned",
            "Rejected",
            "Draft",
          ].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`shrink-0 px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                filter === tab
                  ? "bg-[#0037B0] text-white border-[#0037B0]"
                  : "bg-[#FFFFFF] text-[#434655] border-[#C4C5D7]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* RFI Cards */}
        <div className="space-y-3">
          {visible.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 text-center text-xs text-[#434655]">
              No RFIs in this view.
            </div>
          ) : (
            visible.map((rfi) => {
              const rev = rfi.revisions.find(
                (r) => r.revisionNo === rfi.currentRevision
              );
              if (!rev) return null;
              const prevRev = getPrevDecisionRev(rfi);
              const sla = computeRfiSla(rfi, project.slaConfig);

              const href =
                rfi.status === "Draft"
                  ? `/m/raise?projectId=${project.id}&rfiId=${rfi.id}`
                  : `/m/rfi/${rfi.id}`;

              return (
                <Link
                  key={rfi.id}
                  href={href}
                  className="block bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                        {rfi.rfiNumber} · R{rfi.currentRevision}
                      </span>
                      <PointBadge point={rev.pointType} />
                    </div>
                    <div className="flex items-center gap-1">
                      {rfi.status === "Draft" && (
                        <CloudOff className="w-3.5 h-3.5 text-[#747686]" />
                      )}
                      {rfi.status === "Draft" && prevRev?.decision === "Returned" ? (
                        <StatusBadge status="Returned" />
                      ) : (
                        <StatusBadge status={rfi.status} />
                      )}
                    </div>
                  </div>

                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    {rev.activityName}
                  </div>
                  <div className="text-xs text-[#434655]">
                    {getRfiLocationDisplay(rev)}
                  </div>

                  {rfi.status === "Draft" && prevRev?.officialRemarks && (
                    <div className="p-2 rounded-[4px] bg-[#FEF3C7] text-[11px] font-bold text-[#78350F]">
                      QC Returned: {prevRev.officialRemarks} Tap to resubmit R
                      {rfi.currentRevision}.
                    </div>
                  )}

                  {rfi.status === "Rejected" && rev.officialRemarks && (
                    <div className="p-2 rounded-[4px] bg-[#FFDAD6] text-[11px] font-bold text-[#93000A]">
                      Rejected (Final): {rev.officialRemarks} — Raise a new RFI after rectification.
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 border-t border-[#ECEEF0] text-[11px]">
                    <span className="text-[#434655]">
                      {rfi.status === "Draft"
                        ? "Owner: Your court"
                        : rfi.assignedToName
                        ? `QC: ${rfi.assignedToName}`
                        : "Owner: QC queue"}
                    </span>
                    <SlaBadge sla={sla} />
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </MobileShell>
  );
}

export default function MobileMyRfisPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs">Loading...</div>}>
      <MobileMyRfisInner />
    </Suspense>
  );
}
