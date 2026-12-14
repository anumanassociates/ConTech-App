"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileDown,
  MessageSquarePlus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { PointBadge, SlaBadge, StatusBadge } from "@/components/Badges";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla, formatShortDateTime } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";
import {
  canUserRevoke,
  canUserSeeRfi,
  canUserWithdraw,
  decisionRequiresComment,
} from "@/lib/workflow";
import { DecisionOutcome, RfiAttachment } from "@/lib/types";

export default function InspectorReviewPage({
  params,
}: {
  params: Promise<{ id: string; rfiId: string }>;
}) {
  const { id, rfiId } = use(params);
  const router = useRouter();
  const {
    projects,
    rfis,
    currentUser,
    isProjectContractorMember,
    startReview,
    recordDecision,
    addRfiComment,
    deleteRfi,
    hasProjectAccess,
    hasProjectNodeAccess,
    withdrawRfi,
    revokeRfi,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const rfi = rfis.find((r) => r.id === rfiId && r.projectId === id);

  const [selectedDecision, setSelectedDecision] =
    useState<DecisionOutcome>("Approved");
  const [remarks, setRemarks] = useState("");
  const [directComment, setDirectComment] = useState("");
  const [qcPhotos, setQcPhotos] = useState<RfiAttachment[]>([]);
  const [error, setError] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");

  useEffect(() => {
    if (
      rfi &&
      currentUser &&
      rfi.status === "Assigned" &&
      (rfi.assignedToPersonId === currentUser.id ||
        currentUser.role === "qc_lead" ||
        hasProjectAccess(id, "qcQueue", "admin"))
    ) {
      void startReview(rfi.id);
    }
  }, [rfi?.id, rfi?.status, currentUser?.id, id]);

  if (!project || !rfi || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">
          RFI not found or you are not signed in.
        </div>
      </WebShell>
    );
  }

  const isContractor = isProjectContractorMember(id);
  if (!canUserSeeRfi(rfi, currentUser, currentUser.role, isContractor)) {
    return (
      <WebShell projectId={id}>
        <div className="p-6 bg-[#FFDAD6] border border-[#FCA5A5] rounded-[8px] text-sm font-bold text-[#93000A]">
          Access denied: Contractor isolation prevents viewing another contractor&apos;s RFI.
        </div>
      </WebShell>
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
      (rfi.assignedToPersonId === currentUser.id && hasProjectAccess(id, "rfi", "edit")) ||
      hasProjectAccess(id, "qcQueue", "admin"));

  const canDirectComment =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "qc_lead" ||
    hasProjectAccess(id, "qcQueue", "admin") ||
    hasProjectAccess(id, "rfi", "admin");

  const canDeleteRfi =
    currentUser.role === "admin" || hasProjectAccess(id, "rfi", "delete");

  const hasAdminRevokePerm =
    hasProjectNodeAccess(id, "quality.qcQueue", "admin") ||
    hasProjectNodeAccess(id, "quality.rfi", "admin");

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

  const handleDecision = async () => {
    setError("");
    const res = await recordDecision(rfi.id, selectedDecision, remarks, qcPhotos);
    if (!res.ok) {
      setError(res.error ?? "Unable to record decision");
      return;
    }
    setRemarks("");
    setQcPhotos([]);
    setActionMsg(`Decision "${selectedDecision}" recorded.`);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        {/* Top Navigation & Actions */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/projects/${id}/quality/rfi`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#434655] hover:text-[#0037B0]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to RFIs
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {canDeleteRfi && (
              <button
                type="button"
                onClick={async () => {
                  const res = await deleteRfi(rfi.id);
                  if (res.ok) {
                    router.push(`/projects/${id}/quality/rfi`);
                  } else if (res.error) {
                    setError(res.error);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#BA1A1A] text-[#BA1A1A] hover:bg-[#FFDAD6] text-xs font-bold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete RFI
              </button>
            )}
            {canUserWithdraw(rfi, currentUser) && (
              <button
                type="button"
                onClick={() => setShowWithdrawModal(true)}
                className="px-3 py-1.5 rounded-[6px] border border-[#BA1A1A] text-[#BA1A1A] text-xs font-bold hover:bg-[#FFDAD6]"
              >
                Withdraw RFI
              </button>
            )}
            {canUserRevoke(rfi, currentUser.role, hasAdminRevokePerm) && (
              <button
                type="button"
                onClick={() => setShowRevokeModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#BA1A1A] bg-[#FFDAD6] text-[#93000A] text-xs font-bold"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Revoke Approval (PM)
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] hover:bg-[#F2F4F6] text-xs font-bold text-[#191C1E]"
            >
              <FileDown className="w-4 h-4" />
              Export PDF
            </button>
          </div>
        </div>

        {/* Header Card */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tabular text-sm font-bold text-[#0037B0]">
                  {rfi.rfiNumber} · R{rfi.currentRevision}
                </span>
                <PointBadge point={rev.pointType} />
                <StatusBadge status={rfi.status} />
                <span className="text-xs font-bold text-[#006A63]">
                  {rev.discipline}
                </span>
              </div>
              <h1 className="font-headline font-bold text-2xl text-[#191C1E]">
                {rev.activityName}
              </h1>
              <p className="text-sm text-[#434655]">{rev.workDescription}</p>
            </div>
            <div className="shrink-0 bg-[#F2F4F6] border border-[#C4C5D7] rounded-[6px] px-4 py-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#434655] mb-1">
                Review SLA clock
              </div>
              <SlaBadge sla={sla} />
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-[#ECEEF0] text-xs">
            <div>
              <div className="text-[#747686] font-bold">Location (WBS)</div>
              <div className="font-bold text-[#191C1E] mt-0.5">
                {getRfiLocationDisplay(rev)}
              </div>
            </div>
            <div>
              <div className="text-[#747686] font-bold">Element</div>
              <div className="font-bold text-[#191C1E] mt-0.5">{rev.element}</div>
            </div>
            <div>
              <div className="text-[#747686] font-bold">Drawing &amp; Rev</div>
              <div className="font-mono-tabular font-bold text-[#191C1E] mt-0.5">
                {rev.drawingNumber}
              </div>
            </div>
            <div>
              <div className="text-[#747686] font-bold">Requested Inspection</div>
              <div className="font-mono-tabular font-bold text-[#191C1E] mt-0.5">
                {formatShortDateTime(rev.requestedInspectionAt)}
              </div>
            </div>
            <div>
              <div className="text-[#747686] font-bold">Self-checked by</div>
              <div className="font-bold text-[#191C1E] mt-0.5">{rev.selfCheckedBy}</div>
            </div>
            <div>
              <div className="text-[#747686] font-bold">Prerequisite RFI</div>
              <div className="font-mono-tabular font-bold text-[#15803D] mt-0.5">
                {rev.prerequisiteRfiNumber
                  ? `${rev.prerequisiteRfiNumber} · Approved`
                  : "None"}
              </div>
            </div>
          </div>
        </div>

        {/* Resubmission Callout */}
        {rev.revisionNo > 1 && rev.resubmissionResponse && (
          <div className="bg-[#E0F2FE] border border-[#BAE6FD] rounded-[8px] p-4 space-y-1">
            <div className="text-xs font-bold text-[#0C4A6E]">
              R{rev.revisionNo} Resubmission response (from R{rev.revisionNo - 1})
            </div>
            <p className="text-sm text-[#0C4A6E]">{rev.resubmissionResponse}</p>
          </div>
        )}

        {actionMsg && (
          <div className="p-3 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D]">
            {actionMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns: Checklist, Attachments, Audit Log */}
          <div className="lg:col-span-2 space-y-6">
            {/* Site Verification Photos & Attachments */}
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Site Verification Photos &amp; Attachments ({rev.attachments.length})
                </h2>
                <span className="text-xs font-bold text-[#006A63]">
                  Mandatory visual verification
                </span>
              </div>
              {rev.attachments.length === 0 ? (
                <div className="text-xs text-[#747686]">
                  No verification photos or attachments uploaded.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {rev.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] p-2.5 space-y-2"
                    >
                      {att.dataUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="w-full h-40 object-cover rounded-[4px] border border-[#ECEEF0]"
                        />
                      )}
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono-tabular font-semibold text-[#191C1E] truncate">
                          {att.name}
                        </span>
                        <span className="text-[#0037B0] font-bold shrink-0">
                          Verified
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Legacy Checklist (only shown if items exist) */}
            {rev.checklistAnswers.length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline font-bold text-base text-[#191C1E]">
                    Checklist {rev.isLocked ? "(Locked)" : "(Draft)"}
                  </h2>
                  <span className="text-xs font-bold text-[#15803D]">
                    {rev.checklistAnswers.filter((a) => a.result === "Pass").length} of{" "}
                    {rev.checklistAnswers.length} items passed
                  </span>
                </div>
                <div className="divide-y divide-[#ECEEF0]">
                  {rev.checklistAnswers.map((item, idx) => (
                    <div
                      key={item.itemId}
                      className="py-3 flex items-start justify-between gap-4"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#191C1E]">
                          {idx + 1}. {item.text}
                        </div>
                        {item.remarks && (
                          <div className="text-xs text-[#434655] mt-0.5">
                            {item.remarks}
                          </div>
                        )}
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-[4px] text-[11px] font-bold ${
                          item.result === "Pass"
                            ? "bg-[#DCFCE7] text-[#14532D]"
                            : item.result === "Fail"
                            ? "bg-[#FFDAD6] text-[#93000A]"
                            : "bg-[#ECEEF0] text-[#434655]"
                        }`}
                      >
                        {item.result || "Pending"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* QC Inspector Photos (if recorded) */}
            {(rev.qcAttachments?.length ?? 0) > 0 && (
              <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  QC Inspector Verification Photos ({rev.qcAttachments?.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {rev.qcAttachments?.map((att) => (
                    <div
                      key={att.id}
                      className="rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] p-2.5 space-y-2"
                    >
                      {att.dataUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="w-full h-40 object-cover rounded-[4px] border border-[#ECEEF0]"
                        />
                      )}
                      <div className="text-xs font-mono-tabular font-semibold text-[#191C1E] truncate">
                        {att.name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Direct Senior Comments (Admin & QC PM — no queue self-assignment needed) */}
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Review Comments ({rfi.comments?.length ?? 0})
                </h2>
                {canDirectComment && (
                  <span className="text-[11px] font-bold text-[#0037B0] bg-[#EEF2FF] px-2 py-0.5 rounded-[4px]">
                    Direct Comment Enabled
                  </span>
                )}
              </div>

              {(rfi.comments?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  {rfi.comments!.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-[6px] bg-[#F7F9FB] border border-[#ECEEF0] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#191C1E]">
                          {c.authorName}{" "}
                          <span className="font-normal text-[#434655]">
                            ({c.authorRole.replace("_", " ")})
                          </span>
                        </span>
                        <span className="font-mono-tabular text-[#747686]">
                          {formatShortDateTime(c.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#191C1E]">{c.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {canDirectComment && (
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={directComment}
                    onChange={(e) => setDirectComment(e.target.value)}
                    placeholder="Add an official Admin / QC PM comment directly..."
                    className="flex-1 px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white focus:outline-none focus:border-[#0037B0]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await addRfiComment(rfi.id, directComment);
                      if (!res.ok) {
                        setError(res.error ?? "Unable to add comment");
                        return;
                      }
                      setDirectComment("");
                      setActionMsg("Comment posted.");
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    Post Comment
                  </button>
                </div>
              )}
            </div>

            {/* Revision & Audit Log */}
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
              <h2 className="font-headline font-bold text-base text-[#191C1E]">
                Revision &amp; Audit Log
              </h2>
              <div className="space-y-3">
                {[...rfi.auditLog].reverse().map((evt) => (
                  <div
                    key={evt.id}
                    className="p-3 rounded-[6px] bg-[#F7F9FB] border border-[#ECEEF0] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#191C1E]">
                        R{evt.revisionNo} · {evt.eventType}
                        {evt.reason ? ` (${evt.reason})` : ""}
                      </span>
                      <span className="font-mono-tabular text-[#747686]">
                        {formatShortDateTime(evt.serverTime)}
                      </span>
                    </div>
                    <div className="text-[#434655]">
                      {evt.actorName} ({evt.actorRole.replace("_", " ")} ·{" "}
                      {evt.actorCompany})
                    </div>
                    {evt.details && (
                      <div className="text-[#191C1E] italic">&ldquo;{evt.details}&rdquo;</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Decision Panel */}
          <div className="space-y-4">
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4 sticky top-20">
              <div>
                <h2 className="font-headline font-bold text-base text-[#191C1E]">
                  Record inspection decision
                </h2>
                <p className="text-xs text-[#434655] mt-0.5">
                  One outcome per RFI. Comments are visible to the contractor.
                </p>
              </div>

              {!canDecide ? (
                <div className="p-3 rounded-[6px] bg-[#F2F4F6] border border-[#C4C5D7] text-xs text-[#434655]">
                  {rfi.status === "Approved" || rfi.status === "Approved with comments"
                    ? `Final decision recorded by ${rev.decidedBy ?? "QC"}.`
                    : rfi.status === "Rejected"
                    ? `Rejected (Final) by ${rev.decidedBy ?? "QC"}: "${rev.officialRemarks}". Rejected RFIs cannot be resubmitted — please raise a new RFI after rectification.`
                    : currentUser.role === "qc_inspector" &&
                      rfi.assignedToPersonId !== currentUser.id
                    ? "Read-only: This RFI is assigned to another inspector."
                    : `Current status: ${rfi.status}.`}
                </div>
              ) : (
                <>
                  {error && (
                    <div className="p-2.5 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
                      {error}
                    </div>
                  )}

                  <div className="space-y-2">
                    {(
                      [
                        {
                          value: "Approved" as DecisionOutcome,
                          desc: "Work accepted; final. Next activity may proceed.",
                          icon: CheckCircle2,
                          activeCls: "border-[#15803D] bg-[#DCFCE7]",
                        },
                        {
                          value: "Approved with comments" as DecisionOutcome,
                          desc: "Work accepted with remarks recorded; final.",
                          icon: FileCheck2,
                          activeCls: "border-[#006A63] bg-[#99EFE5]/40",
                        },
                        {
                          value: "Returned" as DecisionOutcome,
                          desc: "Incomplete paperwork or photos; opens next revision.",
                          icon: RotateCcw,
                          activeCls: "border-[#B45309] bg-[#FEF3C7]",
                        },
                        {
                          value: "Rejected" as DecisionOutcome,
                          desc: "Site work failed; final (cannot resubmit, start a new RFI after rectification).",
                          icon: XCircle,
                          activeCls: "border-[#BA1A1A] bg-[#FFDAD6]",
                        },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const selected = selectedDecision === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSelectedDecision(opt.value)}
                          className={`w-full text-left p-3 rounded-[6px] border transition-colors ${
                            selected
                              ? opt.activeCls
                              : "border-[#C4C5D7] bg-[#FFFFFF] hover:bg-[#F7F9FB]"
                          }`}
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[#191C1E]">
                            <Icon className="w-4 h-4" />
                            {opt.value}
                          </div>
                          <div className="text-[11px] text-[#434655] mt-0.5 pl-6">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#434655] mb-1">
                      Official remarks{" "}
                      {decisionRequiresComment(selectedDecision)
                        ? "(Required)"
                        : "(Optional for Approved)"}
                    </label>
                    <textarea
                      rows={3}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Enter inspection findings, item numbers, or rectification notes..."
                      className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                    />
                  </div>

                  {/* QC Inspector Photo Attachment */}
                  <div className="p-3 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#191C1E]">
                        QC Inspection Photo(s)
                      </span>
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#006A63] text-white text-[11px] font-bold cursor-pointer">
                        <Camera className="w-3 h-3" />
                        Add Photo
                        <input
                          type="file"
                          accept="image/*"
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
                                setQcPhotos((prev) =>
                                  prev.filter((a) => a.id !== att.id)
                                )
                              }
                              className="absolute top-0.5 right-0.5 bg-white/90 rounded p-0.5 text-[#BA1A1A]"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleDecision}
                    className="w-full py-2.5 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-sm font-bold transition-colors"
                  >
                    Record decision: {selectedDecision}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Withdraw Modal */}
      {showWithdrawModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
            <h3 className="font-headline font-bold text-lg text-[#191C1E]">
              Withdraw {rfi.rfiNumber}
            </h3>
            <p className="text-xs text-[#434655]">
              Withdrawal stops the running SLA clock and keeps this record in history.
            </p>
            <textarea
              rows={3}
              value={withdrawReason}
              onChange={(e) => setWithdrawReason(e.target.value)}
              placeholder="Reason for withdrawal (required)..."
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await withdrawRfi(rfi.id, withdrawReason);
                  if (!res.ok && res.error) {
                    setError(res.error);
                  } else if (res.ok) {
                    setShowWithdrawModal(false);
                  }
                }}
                className="px-4 py-2 rounded-[6px] bg-[#BA1A1A] text-white text-xs font-bold"
              >
                Confirm Withdraw
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PM Revoke Modal */}
      {showRevokeModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
            <h3 className="font-headline font-bold text-lg text-[#93000A]">
              Revoke Approval — {rfi.rfiNumber}
            </h3>
            <p className="text-xs text-[#434655]">
              Original approval stays in the audit log and a new revision opens as Draft.
            </p>
            <textarea
              rows={3}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Mandatory reason for revocation..."
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRevokeModal(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await revokeRfi(rfi.id, revokeReason);
                  if (!res.ok && res.error) {
                    setError(res.error);
                  } else if (res.ok) {
                    setShowRevokeModal(false);
                  }
                }}
                className="px-4 py-2 rounded-[6px] bg-[#BA1A1A] text-white text-xs font-bold"
              >
                Confirm Revoke
              </button>
            </div>
          </div>
        </div>
      )}
    </WebShell>
  );
}
