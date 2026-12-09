"use client";

import React, { use, useEffect, useState } from "react";
import { AlertTriangle, BookOpen, Camera, CheckCircle2, FileDown, ShieldAlert, Trash2 } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { PointBadge, SlaBadge, StatusBadge } from "@/components/Badges";
import { ByolClauseModal } from "@/components/ByolClauseModal";
import { prepareRfiAttachment } from "@/lib/media/uploadMedia";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla, formatShortDateTime } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";
import { resolveCrosswalkForWbs } from "@/lib/global/codesCatalog";
import { getRfiHookContext } from "@/lib/modules/suiteHooks";
import {
  canUserSeeRfi,
  canUserWithdraw,
  decisionRequiresComment,
  resolveDelegatedAuthority,
} from "@/lib/workflow";
import { DecisionOutcome, RfiAttachment } from "@/lib/types";
import { JurisdictionalCodeClause } from "@/lib/modules/types";

export default function MobileRfiDecisionPage({
  params,
}: {
  params: Promise<{ rfiId: string }>;
}) {
  const { rfiId } = use(params);
  const {
    projects,
    rfis,
    templates,
    delegations,
    people,
    wbsClassificationMaps,
    classificationNodes,
    crosswalkRules,
    codeClauses,
    rfiModuleLinks,
    qualityChecks,
    hindrances,
    submittals,
    currentUser,
    isCloudConnected,
    startReview,
    recordDecision,
    withdrawRfi,
    recordAuthorityClearance,
    raiseLinkedNcrFromRfi,
    loadRfiAttachments,
  } = useApp();

  const rfi = rfis.find((r) => r.id === rfiId);
  const project = rfi ? projects.find((p) => p.id === rfi.projectId) : undefined;

  const [decision, setDecision] = useState<DecisionOutcome>("Approved");
  const [remarks, setRemarks] = useState("");
  const [qcPhotos, setQcPhotos] = useState<RfiAttachment[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [authRef, setAuthRef] = useState("");
  const [activeClause, setActiveClause] = useState<JurisdictionalCodeClause | null>(null);

  useEffect(() => {
    if (rfi?.id) {
      void loadRfiAttachments(rfi.id);
    }
  }, [rfi?.id, loadRfiAttachments]);

  useEffect(() => {
    if (
      rfi &&
      currentUser &&
      rfi.status === "Assigned" &&
      (rfi.assignedToPersonId === currentUser.id ||
        currentUser.role === "qc_lead")
    ) {
      startReview(rfi.id);
    }
  }, [rfi?.id, rfi?.status, currentUser?.id]);

  if (!rfi || !project || !currentUser) {
    return (
      <MobileShell title="RFI Detail" backHref="/m" hideBottomNav>
        <div className="text-sm text-[#434655]">RFI not found or signed out.</div>
      </MobileShell>
    );
  }

  if (!canUserSeeRfi(rfi, currentUser, currentUser.role)) {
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

  const delegated = resolveDelegatedAuthority({
    delegations,
    people,
    currentUser,
    projectId: project.id,
  });
  const canDecide =
    (rfi.status === "Assigned" || rfi.status === "In Review") &&
    ((currentUser.role === "qc_inspector" &&
      rfi.assignedToPersonId === currentUser.id) ||
      currentUser.role === "qc_lead" ||
      delegated.actingRoles.includes("qc_lead"));
  const canClearAuthority =
    rev.authorityHoldStatus === "Pending Authority Witness" &&
    (currentUser.role === "pm_qc" ||
      currentUser.role === "client" ||
      currentUser.role === "admin" ||
      delegated.actingRoles.includes("pm_qc"));
  const crosswalk = resolveCrosswalkForWbs({
    wbsNodeId: rev.wbsNodeId,
    regionProfile: project.regionProfile,
    wbsMaps: wbsClassificationMaps,
    classificationNodes,
    crosswalkRules,
    codeClauses,
  });
  const hookCtx = getRfiHookContext({
    rfi,
    rfiModuleLinks,
    qualityChecks,
    hindrances,
    submittals,
  });
  const matchedTemplate = templates.find((t) => t.id === rev.templateId);

  const handleQcPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const uploader = `${currentUser.firstName} ${currentUser.lastName}`;
    void Promise.all(
      Array.from(files).map((file) =>
        prepareRfiAttachment({
          file,
          projectId: project.id,
          uploadedBy: uploader,
          isCloudConnected,
        })
      )
    ).then((list) => {
      setQcPhotos((prev) => [...prev, ...list]);
    });
    e.target.value = "";
  };

  const handleRecord = () => {
    setError("");
    const res = recordDecision(rfi.id, decision, remarks, qcPhotos);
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

          {(crosswalk.clauses.length > 0 ||
            hookCtx.linkedNcrs.length > 0 ||
            hookCtx.linkedHindrances.length > 0 ||
            hookCtx.linkedSubmittal) && (
            <div className="pt-2 border-t border-[#ECEEF0] flex flex-wrap gap-1.5">
              {crosswalk.clauses.map((cl) => (
                <button
                  key={cl.id}
                  type="button"
                  onClick={() => setActiveClause(cl)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[10px] font-mono-tabular font-bold"
                >
                  <BookOpen className="w-3 h-3" />
                  {cl.codeFamily} {cl.clauseNumber}
                </button>
              ))}
              {hookCtx.linkedNcrs.map((q) => (
                <span
                  key={q.id}
                  className="px-2 py-0.5 rounded bg-[#FFDAD6] text-[#93000A] text-[10px] font-mono-tabular font-bold"
                >
                  {q.ncrNo ?? q.testId}
                </span>
              ))}
              {hookCtx.linkedHindrances.map((h) => (
                <span
                  key={h.id}
                  className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#78350F] text-[10px] font-mono-tabular font-bold"
                >
                  {h.hindranceNo}
                </span>
              ))}
              {hookCtx.linkedSubmittal && (
                <span className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[10px] font-mono-tabular font-bold">
                  {hookCtx.linkedSubmittal.submittalNumber}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Checklist & Tolerances */}
        {rev.checklistAnswers.length > 0 && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-3.5 space-y-2">
            <div className="text-xs font-bold text-[#191C1E]">
              Measurements &amp; Checklist vs Tolerances
            </div>
            <div className="divide-y divide-[#ECEEF0] text-xs">
              {rev.checklistAnswers.map((ans) => {
                const tplItem = matchedTemplate?.items.find((i) => i.id === ans.itemId);
                return (
                  <div key={ans.itemId} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#191C1E]">{ans.text}</div>
                      {(ans.measuredValue || tplItem?.acceptanceCriteria) && (
                        <div className="text-[10px] font-mono-tabular text-[#006A63]">
                          Measured: <strong>{ans.measuredValue || "—"}</strong>{" "}
                          {tplItem?.unit ?? ""} · Target: {tplItem?.acceptanceCriteria ?? "—"}
                        </div>
                      )}
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[10px] font-bold">
                      {ans.result}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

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
                    {att.stage ? `[${att.stage}] ` : ""}
                    {att.caption || att.name}
                  </div>
                  {att.gpsLatLng && (
                    <div className="text-[9px] font-mono-tabular text-[#747686] truncate">
                      GPS: {att.gpsLatLng}
                    </div>
                  )}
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
                    {att.stage ? `[${att.stage}] ` : ""}
                    {att.caption || att.name}
                  </div>
                  {att.gpsLatLng && (
                    <div className="text-[9px] font-mono-tabular text-[#747686] truncate">
                      GPS: {att.gpsLatLng}
                    </div>
                  )}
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
          <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A] space-y-2">
            <div>
              Rejected (Final) by {rev.decidedBy ?? "QC"}: &ldquo;{rev.officialRemarks}&rdquo;. Cannot be resubmitted — raise a new RFI after rectification.
            </div>
            {hookCtx.linkedNcrs.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  const ncr = raiseLinkedNcrFromRfi({
                    rfiId: rfi.id,
                    resultValue: "Rejected on field inspection",
                    acceptanceCriteria: "Project Spec / Code Clause",
                    ncrRootCause: rev.officialRemarks ?? "Workmanship non-conformance",
                    ncrCorrectiveAction: "Rectify defect and raise new inspection",
                  });
                  if (ncr) setMsg(`Linked ${ncr.ncrNo} created in Quality Check.`);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#BA1A1A] text-white text-[11px] font-bold"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Raise Linked NCR
              </button>
            )}
          </div>
        )}

        {rev.authorityHoldStatus === "Pending Authority Witness" && (
          <div className="p-3 rounded-[6px] bg-[#FEF3C7] border border-[#F59E0B] space-y-2 text-xs">
            <div className="font-bold text-[#78350F] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Pending Authority Witness Sign-Off Hold
            </div>
            {canClearAuthority ? (
              <div className="space-y-2">
                <input
                  placeholder="Authority Clearance / Permit Ref #"
                  value={authRef}
                  onChange={(e) => setAuthRef(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-[#C4C5D7] bg-white text-xs font-mono-tabular"
                />
                <button
                  type="button"
                  onClick={() => {
                    const res = recordAuthorityClearance(rfi.id, authRef);
                    if (res.ok) setMsg("Authority Hold Point cleared.");
                    else if (res.error) setError(res.error);
                  }}
                  className="w-full py-1.5 rounded bg-[#006A63] text-white text-xs font-bold flex items-center justify-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Clear Authority Hold Point
                </button>
              </div>
            ) : (
              <div className="text-[11px] text-[#78350F]">
                Awaiting Client / Authority Witness or QC PM clearance.
              </div>
            )}
          </div>
        )}

        {canUserWithdraw(rfi, currentUser) && (
          <button
            type="button"
            onClick={() => withdrawRfi(rfi.id, "Withdrawn on mobile")}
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
      </div>

      <ByolClauseModal
        clause={activeClause}
        projectId={project.id}
        onClose={() => setActiveClause(null)}
      />
    </MobileShell>
  );
}
