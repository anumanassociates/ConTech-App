"use client";

import React from "react";
import { PointType, RfiStatus } from "@/lib/types";
import { SlaStatus } from "@/lib/sla";

export function StatusBadge({ status }: { status: RfiStatus }) {
  const styles: Record<RfiStatus, string> = {
    Draft: "bg-[#ECEEF0] text-[#434655] border-[#C4C5D7]",
    Submitted: "bg-[#E0F2FE] text-[#0C4A6E] border-[#BAE6FD]",
    Assigned: "bg-[#E0E1F4] text-[#0037B0] border-[#C4C5D7]",
    "In Review": "bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]",
    Approved: "bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]",
    "Approved with comments": "bg-[#99EFE5] text-[#006F67] border-[#5EEAD4]",
    Returned: "bg-[#FEF3C7] text-[#B45309] border-[#FCD34D]",
    Rejected: "bg-[#FFDAD6] text-[#93000A] border-[#FCA5A5]",
    Withdrawn: "bg-[#E6E8EA] text-[#434655] border-[#C4C5D7]",
    Revoked: "bg-[#FFDAD6] text-[#93000A] border-[#FCA5A5]",
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-bold tracking-[0.3px] border ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function PointBadge({ point }: { point: PointType }) {
  return point === "Hold" ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-bold bg-[#FFDAD6] text-[#93000A] border border-[#FCA5A5]">
      Hold point
    </span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-bold bg-[#E0F2FE] text-[#0C4A6E] border border-[#BAE6FD]">
      Witness point
    </span>
  );
}

export function SlaBadge({ sla }: { sla: SlaStatus }) {
  if (sla.state === "none") {
    return <span className="font-mono-tabular text-xs text-[#747686]">{sla.label}</span>;
  }
  const cls =
    sla.state === "breached"
      ? "bg-[#FFDAD6] text-[#93000A] border-[#FCA5A5]"
      : sla.state === "near_breach"
      ? "bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]"
      : "bg-[#E0F2FE] text-[#0C4A6E] border-[#BAE6FD]";
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-[4px] font-mono-tabular text-[11px] font-semibold border ${cls}`}
      >
        {sla.label}
      </span>
      <span className="text-[11px] text-[#747686]">{sla.clockType}</span>
    </div>
  );
}
