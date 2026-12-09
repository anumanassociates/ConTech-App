"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileDown,
  RotateCcw,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { PointBadge, SlaBadge, StatusBadge } from "@/components/Badges";
import { ByolClauseModal } from "@/components/ByolClauseModal";
import DrawingPinViewer from "@/components/DrawingPinViewer";
import { prepareRfiAttachment } from "@/lib/media/uploadMedia";
import { useApp } from "@/lib/store/AppContext";
import { computeRfiSla, formatShortDateTime } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";
import { resolveCrosswalkForWbs } from "@/lib/global/codesCatalog";
import { getInspectionTerm } from "@/lib/global/regions";
import { getRfiHookContext } from "@/lib/modules/suiteHooks";
import {
  canUserRevoke,
  canUserSeeRfi,
  canUserWithdraw,
  decisionRequiresComment,
  resolveDelegatedAuthority,
} from "@/lib/workflow";
import { DecisionOutcome, RfiAttachment } from "@/lib/types";
import { JurisdictionalCodeClause } from "@/lib/modules/types";

export default function InspectorReviewPage({
  params,
}: {
  params: Promise<{ id: string; rfiId: string }>;
}) {
  const { id, rfiId } = use(params);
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
    projectDocuments,
    changeEvents,
    currentUser,
    isCloudConnected,
    startReview,
    recordDecision,
    withdrawRfi,
    revokeRfi,
    recordAuthorityClearance,
    raiseLinkedNcrFromRfi,
    addChangeEvent,
    registerRfiModuleLink,
    updateRfiPinCoords,
    loadRfiAttachments,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const rfi = rfis.find((r) => r.id === rfiId && r.projectId === id);

  const [selectedDecision, setSelectedDecision] =
    useState<DecisionOutcome>("Approved");
  const [remarks, setRemarks] = useState("");
  const [qcPhotos, setQcPhotos] = useState<RfiAttachment[]>([]);
  const [error, setError] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");
  const [authClearanceRef, setAuthClearanceRef] = useState("");
  const [authClearanceNotes, setAuthClearanceNotes] = useState("");
  const [activeClause, setActiveClause] = useState<JurisdictionalCodeClause | null>(null);
  const [showNcrForm, setShowNcrForm] = useState(false);
  const [ncrResultVal, setNcrResultVal] = useState("Failed acceptance check");
  const [ncrCriteria, setNcrCriteria] = useState("Per Project Specification / Code Clause");
  const [ncrRootCause, setNcrRootCause] = useState("");
  const [ncrAction, setNcrAction] = useState("");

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

  if (!project || !rfi || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">
          RFI not found or you are not signed in.
        </div>
        <ByolClauseModal
        clause={activeClause}
        projectId={id}
        onClose={() => setActiveClause(null)}
      />
    </WebShell>
    );
  }

  if (!canUserSeeRfi(rfi, currentUser, currentUser.role)) {
    return (
      <WebShell projectId={id}>
        <div className="p-6 bg-[#FFDAD6] border border-[#FCA5A5] rounded-[8px] text-sm font-bold text-[#93000A]">
          Access denied: Contractor isolation prevents viewing another contractor&apos;s RFI.
        </div>
        <ByolClauseModal
        clause={activeClause}
        projectId={id}
        onClose={() => setActiveClause(null)}
      />
    </WebShell>
    );
  }

  const rev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision);
  if (!rev) return null;

  const sla = computeRfiSla(rfi, project.slaConfig);
  const inspTerm = getInspectionTerm(project.regionProfile);
  const delegated = resolveDelegatedAuthority({
    delegations,
    people,
    currentUser,
    projectId: id,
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
          projectId: id,
          uploadedBy: uploader,
          isCloudConnected,
        })
      )
    ).then((list) => {
      setQcPhotos((prev) => [...prev, ...list]);
    });
    e.target.value = "";
  };

  const handleDecision = () => {
    setError("");
    const res = recordDecision(rfi.id, selectedDecision, remarks, qcPhotos);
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
            {canUserWithdraw(rfi, currentUser) && (
              <button
                type="button"
                onClick={() => setShowWithdrawModal(true)}
                className="px-3 py-1.5 rounded-[6px] border border-[#BA1A1A] text-[#BA1A1A] text-xs font-bold hover:bg-[#FFDAD6]"
              >
                Withdraw RFI
              </button>
            )}
            {canUserRevoke(rfi, currentUser.role, delegated.actingRoles) && (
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
                <span className="px-2 py-0.5 rounded bg-[#ECEEF0] text-[#191C1E] text-[10px] font-bold">
                  {rev.rfiCategory === "Request for Information" ? "RFI" : inspTerm}
                </span>
                <PointBadge point={rev.pointType} />
                <StatusBadge status={rfi.status} />
                <span className="text-xs font-bold text-[#006A63]">
                  {rev.discipline}
                </span>
                {rev.rfiType && (
                  <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#E0F2FE] text-[#0369A1]">
                    {rev.rfiType}
                  </span>
                )}
                {rev.costOrTimeImpact && (
                  <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#FEF3C7] text-[#B45309]">
                    Cost / Time Impact
                  </span>
                )}
                {hookCtx.linkedNcrs.map((q) => (
                  <Link
                    key={q.id}
                    href={`/projects/${id}/quality/checks`}
                    className="px-2 py-0.5 rounded bg-[#FFDAD6] text-[#93000A] font-mono-tabular text-[10px] font-bold hover:underline"
                  >
                    {q.ncrNo ?? q.testId}
                  </Link>
                ))}
                {hookCtx.linkedHindrances.map((h) => (
                  <Link
                    key={h.id}
                    href={`/projects/${id}/hindrances`}
                    className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#78350F] font-mono-tabular text-[10px] font-bold hover:underline"
                  >
                    {h.hindranceNo}
                  </Link>
                ))}
                {hookCtx.linkedSubmittal && (
                  <Link
                    href={`/projects/${id}/submittals`}
                    className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-mono-tabular text-[10px] font-bold hover:underline"
                  >
                    {hookCtx.linkedSubmittal.submittalNumber}
                  </Link>
                )}
              </div>
              {crosswalk.clauses.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-bold text-[#434655]">Code Citations (BYOL):</span>
                  {crosswalk.clauses.map((cl) => (
                    <button
                      key={cl.id}
                      type="button"
                      onClick={() => setActiveClause(cl)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E0E1F4] hover:bg-[#C7D2FE] text-[#0037B0] font-mono-tabular text-[11px] font-bold"
                    >
                      <BookOpen className="w-3 h-3" />
                      {cl.codeFamily} {cl.clauseNumber}
                    </button>
                  ))}
                </div>
              )}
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
          {rev.extraData && Object.keys(rev.extraData).length > 0 && (
            <div className="pt-3 border-t border-[#ECEEF0] flex flex-wrap gap-2">
              {Object.entries(rev.extraData)
                .filter(([, v]) => v !== "" && v !== false)
                .map(([k, v]) => (
                  <span
                    key={k}
                    className="px-2.5 py-1 rounded bg-[#F7F9FB] border border-[#E2E4EC] text-[11px] text-[#191C1E]"
                  >
                    <strong className="text-[#006A63]">{k.split("_").slice(3).join(" ")}:</strong>{" "}
                    {String(v)}
                  </span>
                ))}
            </div>
          )}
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
            {/* 2D Drawing Coordinate Pin-Drop */}
            {projectDocuments.some((d) => d.projectId === id) && (
              <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-headline font-bold text-sm text-[#191C1E]">
                    2D Blueprint Coordinate Location
                  </span>
                  <span className="font-mono-tabular text-[#0037B0] font-bold">
                    {rev.pinCoords
                      ? `${rev.pinCoords.docNo || "Sheet"} · Pg ${rev.pinCoords.pageNo} (${rev.pinCoords.xPct}%, ${rev.pinCoords.yPct}%)`
                      : "Click on sheet to drop or update pin"}
                  </span>
                </div>
                <DrawingPinViewer
                  documents={projectDocuments.filter((d) => d.projectId === id)}
                  pins={
                    rev.pinCoords
                      ? [
                          {
                            id: rfi.id,
                            kind: "RFI",
                            code: rfi.rfiNumber,
                            title: rev.activityName,
                            status: rfi.status,
                            coords: rev.pinCoords,
                          },
                        ]
                      : []
                  }
                  selectedCoords={rev.pinCoords}
                  initialDocumentId={rev.pinCoords?.documentId}
                  onSelectCoords={
                    currentUser.role !== "client"
                      ? (coords) => {
                          updateRfiPinCoords(rfi.id, coords);
                          setActionMsg(
                            `Pinned ${rfi.rfiNumber} at (${coords.xPct}%, ${coords.yPct}%) on ${coords.docNo || "Drawing"}.`
                          );
                        }
                      : undefined
                  }
                  compact
                />
              </div>
            )}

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
                          {att.caption || att.name}
                        </span>
                        <span className="text-[#0037B0] font-bold shrink-0">
                          {att.stage ?? "Verified"}
                        </span>
                      </div>
                      {(att.category || att.gpsLatLng) && (
                        <div className="text-[10px] font-mono-tabular text-[#747686]">
                          {att.category ?? "Evidence"}
                          {att.gpsLatLng ? ` · GPS: ${att.gpsLatLng}` : ""}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Measurement Parameters & Acceptance Tolerances Table (also renders in Export PDF) */}
            {rev.checklistAnswers.length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline font-bold text-base text-[#191C1E]">
                    ITP Checklist &amp; Measurement Tolerances {rev.isLocked ? "(Locked)" : "(Draft)"}
                  </h2>
                  <span className="text-xs font-bold text-[#15803D]">
                    {rev.checklistAnswers.filter((a) => a.result === "Pass").length} of{" "}
                    {rev.checklistAnswers.length} items passed
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                        <th className="py-2 px-2.5">Parameter / Check Item</th>
                        <th className="py-2 px-2.5">Measured Value</th>
                        <th className="py-2 px-2.5">Acceptance Criteria</th>
                        <th className="py-2 px-2.5">Standard Ref</th>
                        <th className="py-2 px-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEF0]">
                      {rev.checklistAnswers.map((item, idx) => {
                        const tplItem = matchedTemplate?.items.find((i) => i.id === item.itemId);
                        return (
                          <tr key={item.itemId}>
                            <td className="py-2.5 px-2.5 font-bold text-[#191C1E]">
                              {idx + 1}. {item.text}
                              {item.remarks && (
                                <div className="text-[11px] font-normal text-[#434655]">{item.remarks}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono-tabular font-bold text-[#0037B0]">
                              {item.measuredValue ? `${item.measuredValue} ${tplItem?.unit ?? ""}` : "—"}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono-tabular text-[#434655]">
                              {tplItem?.acceptanceCriteria ?? "—"}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono-tabular text-[#006A63]">
                              {tplItem?.standardRef ?? "—"}
                            </td>
                            <td className="py-2.5 px-2.5 text-right">
                              <span
                                className={`px-2 py-0.5 rounded-[4px] text-[11px] font-bold ${
                                  item.result === "Pass"
                                    ? "bg-[#DCFCE7] text-[#14532D]"
                                    : item.result === "Fail"
                                    ? "bg-[#FFDAD6] text-[#93000A]"
                                    : "bg-[#ECEEF0] text-[#434655]"
                                }`}
                              >
                                {item.result || "Pending"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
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
                      {evt.onBehalfOfName && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] font-bold text-[10px]">
                          on behalf of {evt.onBehalfOfName}
                        </span>
                      )}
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

              {rev.authorityHoldStatus === "Pending Authority Witness" && (
                <div className="p-3.5 rounded-[6px] bg-[#FEF3C7] border border-[#F59E0B] space-y-2.5 text-xs">
                  <div className="font-bold text-[#78350F] flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Pending Authority Witness Hold Sign-Off
                  </div>
                  {canClearAuthority ? (
                    <div className="space-y-2">
                      <input
                        placeholder="Authority Clearance / Permit Ref #"
                        value={authClearanceRef}
                        onChange={(e) => setAuthClearanceRef(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-[#C4C5D7] bg-white text-xs font-mono-tabular"
                      />
                      <input
                        placeholder="Authority Witness remarks (optional)"
                        value={authClearanceNotes}
                        onChange={(e) => setAuthClearanceNotes(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-[#C4C5D7] bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const res = recordAuthorityClearance(
                            rfi.id,
                            authClearanceRef,
                            authClearanceNotes
                          );
                          if (res.ok) {
                            setActionMsg("Authority Hold Point cleared for next activity.");
                            setAuthClearanceRef("");
                            setAuthClearanceNotes("");
                          } else if (res.error) setError(res.error);
                        }}
                        className="w-full py-2 rounded-[6px] bg-[#006A63] text-white text-xs font-bold flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Record Authority Hold Clearance
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#78350F]">
                      Waiting for Client / Authority Representative or QC PM witness sign-off.
                    </div>
                  )}
                </div>
              )}

              {rev.authorityHoldStatus === "Authority Cleared" && (
                <div className="p-2.5 rounded-[6px] bg-[#DCFCE7] border border-[#86EFAC] text-xs text-[#14532D] font-bold">
                  Authority Hold Cleared by {rev.authoritySignedByName}
                  {rev.authorityClearanceRef ? ` · Ref ${rev.authorityClearanceRef}` : ""}
                </div>
              )}

              {(rfi.status === "Rejected" || rfi.status === "Approved with comments") &&
                hookCtx.linkedNcrs.length === 0 && (
                  <div className="p-3 rounded-[6px] border border-[#FCA5A5] bg-[#FFDAD6]/40 space-y-2 text-xs">
                    <div className="font-bold text-[#93000A] flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" />
                      Cross-Module Hook · Quality Check (Module 6)
                    </div>
                    {!showNcrForm ? (
                      <button
                        type="button"
                        onClick={() => {
                          setNcrRootCause(rev.officialRemarks ?? "");
                          setShowNcrForm(true);
                        }}
                        className="w-full py-2 rounded-[6px] bg-[#BA1A1A] text-white text-xs font-bold"
                      >
                        Raise Linked NCR
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <input
                          placeholder="Measured / Failed Result"
                          value={ncrResultVal}
                          onChange={(e) => setNcrResultVal(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-[#C4C5D7] bg-white text-xs"
                        />
                        <input
                          placeholder="Acceptance Criteria"
                          value={ncrCriteria}
                          onChange={(e) => setNcrCriteria(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-[#C4C5D7] bg-white text-xs"
                        />
                        <input
                          placeholder="Root Cause"
                          value={ncrRootCause}
                          onChange={(e) => setNcrRootCause(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-[#C4C5D7] bg-white text-xs"
                        />
                        <input
                          placeholder="Corrective Action Required"
                          value={ncrAction}
                          onChange={(e) => setNcrAction(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-[#C4C5D7] bg-white text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setShowNcrForm(false)}
                            className="flex-1 py-1.5 rounded border border-[#C4C5D7] bg-white text-xs font-bold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ncr = raiseLinkedNcrFromRfi({
                                rfiId: rfi.id,
                                resultValue: ncrResultVal,
                                acceptanceCriteria: ncrCriteria,
                                ncrRootCause: ncrRootCause || "Site defect",
                                ncrCorrectiveAction: ncrAction || "Rectify and re-inspect",
                              });
                              if (ncr) {
                                setActionMsg(`Created linked ${ncr.ncrNo} in Quality Check.`);
                                setShowNcrForm(false);
                              }
                            }}
                            className="flex-1 py-1.5 rounded bg-[#BA1A1A] text-white text-xs font-bold"
                          >
                            Create NCR
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {(rev.costOrTimeImpact || rev.affectsQuantity) &&
                currentUser.role !== "client" && (
                  <div className="p-3 rounded-[6px] border border-[#C4C5D7] bg-[#EEF2FF]/60 space-y-2 text-xs">
                    <div className="font-bold text-[#0037B0]">
                      Commercial Hook · Contracts &amp; Variations (Module 5 / 08_02)
                    </div>
                    {changeEvents.some((c) => c.linkedRfiId === rfi.id) ? (
                      <Link
                        href={`/projects/${id}/contracts?tab=changes`}
                        className="inline-block font-bold text-[#006A63] hover:underline"
                      >
                        Linked Change Event active → View in Contracts (PCO/VO)
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const qty = rev.qtyDelta ?? 1;
                          const estCost = rev.costImpactEstimate ?? qty * 5000;
                          const ev = addChangeEvent({
                            projectId: id,
                            contractorOrgId: rfi.contractorOrgId,
                            changeNo: `PCO-${String(
                              changeEvents.filter((c) => c.projectId === id).length + 10
                            ).padStart(3, "0")}`,
                            eventType: "PCO",
                            title: `${rfi.rfiNumber} · ${rev.activityName}`,
                            wbsPath: rev.wbsPath,
                            linkedRfiId: rfi.id,
                            linkedHindranceId: rev.linkedHindranceId,
                            boqItemId: rev.boqItemId,
                            qtyDelta: qty,
                            unit: rev.qtyUnit || "LS",
                            rate: qty > 0 ? estCost / qty : estCost,
                            costDelta: estCost,
                            timeImpactDays: 0,
                            status: "Potential",
                            raisedBy: `${currentUser.firstName} ${currentUser.lastName}`,
                            raisedDate: new Date().toISOString().slice(0, 10),
                            justification: `Escalated from ${rfi.rfiNumber}: ${rev.workDescription}`,
                            cdeState: "WIP",
                            extraData: {},
                          });
                          registerRfiModuleLink({
                            projectId: id,
                            contractorOrgId: rfi.contractorOrgId,
                            rfiId: rfi.id,
                            rfiRevisionNo: rev.revisionNo,
                            rfiNumber: rfi.rfiNumber,
                            wbsNodeId: rev.wbsNodeId,
                            discipline: rev.discipline,
                            targetModule: "change_event",
                            targetRecordId: ev.id,
                            targetRecordRef: ev.changeNo,
                            linkReason: `Commercial impact escalated to ${ev.changeNo}`,
                            createdBy: `${currentUser.firstName} ${currentUser.lastName}`,
                          });
                          setActionMsg(`Escalated ${rfi.rfiNumber} -> Change Event ${ev.changeNo}.`);
                        }}
                        className="w-full py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                      >
                        Escalate to Change Event (PCO)
                      </button>
                    )}
                  </div>
                )}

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
                onClick={() => {
                  const res = withdrawRfi(rfi.id, withdrawReason);
                  if (res.ok) setShowWithdrawModal(false);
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
                onClick={() => {
                  const res = revokeRfi(rfi.id, revokeReason);
                  if (res.ok) setShowRevokeModal(false);
                }}
                className="px-4 py-2 rounded-[6px] bg-[#BA1A1A] text-white text-xs font-bold"
              >
                Confirm Revoke
              </button>
            </div>
          </div>
        </div>
      )}
      <ByolClauseModal
        clause={activeClause}
        projectId={id}
        onClose={() => setActiveClause(null)}
      />
    </WebShell>
  );
}
