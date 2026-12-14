"use client";

import React, { use, useEffect, useState } from "react";
import { Camera, FileDown, Trash2 } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { PointBadge, SlaBadge, StatusBadge } from "@/components/Badges";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla, formatShortDateTime } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";
import {
  canUserSeeRfi,
  canUserWithdraw,
  decisionRequiresComment,
} from "@/lib/workflow";
import { DecisionOutcome, RfiAttachment } from "@/lib/types";

export default function MobileRfiDecisionPage({
  params,
}: {
  params: Promise<{ rfiId: string }>;
}) {
  const { rfiId } = use(params);
  const {
    projects,
    rfis,
    currentUser,
    isProjectContractorMember,
    startReview,
    recordDecision,
    addRfiComment,
    hasProjectAccess,
    withdrawRfi,
  } = useApp();

  const rfi = rfis.find((r) => r.id === rfiId);
  const project = rfi ? projects.find((p) => p.id === rfi.projectId) : undefined;

  const [decision, setDecision] = useState<DecisionOutcome>("Approved");
  const [remarks, setRemarks] = useState("");
  const [directComment, setDirectComment] = useState("");
  const [qcPhotos, setQcPhotos] = useState<RfiAttachment[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (
      rfi &&
      currentUser &&
      rfi.status === "Assigned" &&
      (rfi.assignedToPersonId === currentUser.id ||
        currentUser.role === "qc_lead" ||
        hasProjectAccess(rfi.projectId, "qcQueue", "admin"))
    ) {
      void startReview(rfi.id);
    }
  }, [rfi?.id, rfi?.status, currentUser?.id]);

  if (!rfi || !project || !currentUser) {
    return (
      <MobileShell title="RFI Detail" backHref="/m" hideBottomNav>
        <div className="text-sm text-[#434655]">RFI not found or signed out.</div>
      </MobileShell>
    );
  }

  const isContractor = isProjectContractorMember(project.id);
  if (!canUserSeeRfi(rfi, currentUser, currentUser.role, isContractor)) {
    return (
      <MobileShell title="Access Denied" backHref="/m" hideBottomNav>
        <div className="p-3 rounded-[6px] bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
          Contractor isolation prevents viewing another contractor&apos;s RFI.
        </div>
      </MobileShell>
    );
  }

  const rev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision);
  if (!rev) return null;
  const sla = computeRfiSla(rfi, project.slaConfig);

  const canDecide =
    (rfi.status === "Assigned" || rfi.status === "In Review") &&
    (currentUser.role === "admin" ||
      currentUser.role === "qc_lead" ||
      currentUser.role === "pm_qc" ||
      (rfi.assignedToPersonId === currentUser.id && hasProjectAccess(rfi.projectId, "rfi", "edit")) ||
      hasProjectAccess(rfi.projectId, "qcQueue", "admin"));

  const canDirectComment =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "qc_lead" ||
    hasProjectAccess(rfi.projectId, "qcQueue", "admin") ||
    hasProjectAccess(rfi.projectId, "rfi", "admin");

  const handleQcPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (file.size > 5 * 1024 * 1024) {
        setError(`${file.name} exceeds 5 MB upload limit.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const att: RfiAttachment = {
          id: `qc-att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          type: file.type || "image/jpeg",
          dataUrl: typeof reader.result === "string" ? reader.result : undefined,
          uploadedAt: new Date().toISOString(),
          uploadedBy: `${currentUser.firstName} ${currentUser.lastName}`,
        };
        setQcPhotos((prev) => [...prev, att]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  const handleRecord = async () => {
    setError("");
    const res = await recordDecision(rfi.id, decision, remarks, qcPhotos);
    if (!res.ok) {
      setError(res.error ?? "Unable to record decision");
      return;
    }
    setRemarks("");
    setQcPhotos([]);
    setMsg(`Recorded: ${decision}`);
  };

  return (
    <MobileShell
      title={`${rfi.rfiNumber} · R${rfi.currentRevision}`}
      subtitle={rev.activityName}
      backHref={
        currentUser.role === "qc_inspector"
          ? `/m/assigned?projectId=${project.id}`
          : `/m/rfis?projectId=${project.id}`
      }
      projectId={project.id}
      hideBottomNav={!canDecide}
      rightBadge={
        <button
          type="button"
          onClick={() => window.print()}
          className="p-1.5 rounded-[6px] text-[#434655] hover:bg-[#F2F4F6]"
          title="Export PDF"
        >
          <FileDown className="w-4 h-4" />
        </button>
      }
    >
      <div className="space-y-4 pb-6">
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <PointBadge point={rev.pointType} />
              <StatusBadge status={rfi.status} />
            </div>
            <SlaBadge sla={sla} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#ECEEF0]">
            <div>
              <span className="text-[#747686] block">Location</span>
              <span className="font-bold">
                {getRfiLocationDisplay(rev)}
              </span>
            </div>
            <div>
              <span className="text-[#747686] block">Drawing</span>
              <span className="font-mono-tabular font-bold">{rev.drawingNumber}</span>
            </div>
            <div>
              <span className="text-[#747686] block">Requested</span>
              <span className="font-mono-tabular font-bold">
                {formatShortDateTime(rev.requestedInspectionAt)}
              </span>
            </div>
            <div>
              <span className="text-[#747686] block">Self-checked by</span>
              <span className="font-bold">{rev.selfCheckedBy}</span>
            </div>
          </div>
        </div>

        {/* Site Verification Photos */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-2">
          <div className="text-xs font-bold text-[#191C1E]">
            Site Verification Photos ({rev.attachments.length})
          </div>
          {rev.attachments.length === 0 ? (
            <div className="text-xs text-[#747686]">No photos attached.</div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {rev.attachments.map((att) => (
                <div key={att.id} className="space-y-1">
                  {att.dataUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="w-full h-28 object-cover rounded-[4px] border border-[#ECEEF0]"
                    />
                  )}
                  <div className="text-[10px] font-mono-tabular truncate text-[#434655]">
                    {att.name}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* QC Inspection Photos (if recorded) */}
        {(rev.qcAttachments?.length ?? 0) > 0 && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-2">
            <div className="text-xs font-bold text-[#006A63]">
              QC Inspector Photos ({rev.qcAttachments?.length})
            </div>
            <div className="grid grid-cols-2 gap-2">
              {rev.qcAttachments?.map((att) => (
                <div key={att.id} className="space-y-1">
                  {att.dataUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="w-full h-28 object-cover rounded-[4px] border border-[#ECEEF0]"
                    />
                  )}
                  <div className="text-[10px] font-mono-tabular truncate text-[#434655]">
                    {att.name}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {msg && (
          <div className="p-3 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D]">
            {msg}
          </div>
        )}

        {rfi.status === "Rejected" && (
          <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
            Rejected (Final) by {rev.decidedBy ?? "QC"}: &ldquo;{rev.officialRemarks}&rdquo;. Cannot be resubmitted — raise a new RFI after rectification.
          </div>
        )}

        {canUserWithdraw(rfi, currentUser) && (
          <button
            type="button"
            onClick={async () => {
              const res = await withdrawRfi(rfi.id, "Withdrawn on mobile");
              if (!res.ok && res.error) setError(res.error);
            }}
            className="w-full py-2 rounded-[6px] border border-[#BA1A1A] text-[#BA1A1A] text-xs font-bold"
          >
            Withdraw RFI
          </button>
        )}

        {/* QC Decision Panel */}
        {canDecide && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#191C1E]">
              QC Decision
            </div>
            {error && (
              <div className="p-2 rounded bg-[#FFDAD6] text-xs font-bold text-[#93000A]">
                {error}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { v: "Approved" as DecisionOutcome, sub: "Final sign-off" },
                  {
                    v: "Approved with comments" as DecisionOutcome,
                    sub: "Final + remarks",
                  },
                  { v: "Returned" as DecisionOutcome, sub: "Paperwork fix (R2)" },
                  { v: "Rejected" as DecisionOutcome, sub: "Work failed (Final)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() => setDecision(opt.v)}
                  className={`p-2.5 rounded-[6px] border text-left ${
                    decision === opt.v
                      ? "border-[#0037B0] bg-[#E0E1F4]"
                      : "border-[#C4C5D7] bg-[#F7F9FB]"
                  }`}
                >
                  <div className="text-xs font-bold text-[#191C1E]">{opt.v}</div>
                  <div className="text-[10px] text-[#434655]">{opt.sub}</div>
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={
                decisionRequiresComment(decision)
                  ? "Official remarks (Required)..."
                  : "Official remarks (Optional for Approved)..."
              }
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#191C1E]">
                QC Inspection Photo(s)
              </span>
              <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#006A63] text-white text-xs font-bold cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                Add Photo
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  onChange={handleQcPhotoUpload}
                  className="hidden"
                />
              </label>
            </div>
            {qcPhotos.length > 0 && (
              <div className="grid grid-cols-3 gap-1.5">
                {qcPhotos.map((att) => (
                  <div key={att.id} className="relative">
                    {att.dataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={att.dataUrl}
                        alt={att.name}
                        className="w-full h-14 object-cover rounded-[4px] border border-[#C4C5D7]"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setQcPhotos((prev) => prev.filter((a) => a.id !== att.id))
                      }
                      className="absolute top-0.5 right-0.5 bg-white/90 rounded p-0.5 text-[#BA1A1A]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleRecord}
              className="w-full py-2.5 rounded-[6px] bg-[#0037B0] text-white text-sm font-bold"
            >
              Record decision: {decision}
            </button>
          </div>
        )}

        {/* Direct Senior Comments */}
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-2.5">
          <div className="text-xs font-bold text-[#191C1E]">
            Review Comments ({rfi.comments?.length ?? 0})
          </div>
          {(rfi.comments?.length ?? 0) > 0 && (
            <div className="space-y-2">
              {rfi.comments!.map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 rounded-[6px] bg-[#F7F9FB] border border-[#ECEEF0] text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#191C1E]">{c.authorName}</span>
                    <span className="font-mono-tabular text-[10px] text-[#747686]">
                      {formatShortDateTime(c.createdAt)}
                    </span>
                  </div>
                  <p className="text-[#191C1E]">{c.text}</p>
                </div>
              ))}
            </div>
          )}
          {canDirectComment && (
            <div className="flex gap-2">
              <input
                type="text"
                value={directComment}
                onChange={(e) => setDirectComment(e.target.value)}
                placeholder="Add official comment..."
                className="flex-1 px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await addRfiComment(rfi.id, directComment);
                  if (!res.ok) {
                    setError(res.error ?? "Failed to post comment");
                    return;
                  }
                  setDirectComment("");
                  setMsg("Comment posted.");
                }}
                className="px-3 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Post
              </button>
            </div>
          )}
        </div>
      </div>
    </MobileShell>
  );
}
