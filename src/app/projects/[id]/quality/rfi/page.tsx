"use client";

import React, { Suspense, use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Camera, ChevronRight, Plus, Trash2, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { PointBadge, SlaBadge, StatusBadge } from "@/components/Badges";
import { GlossaryTooltip } from "@/components/GlossaryTooltip";
import {
  resolveInitialWbsSelection,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { prepareRfiAttachment } from "@/lib/media/uploadMedia";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeRfi } from "@/lib/workflow";
import { computeRfiSla, formatShortDateTime } from "@/lib/sla";
import { getRfiLocationDisplay } from "@/lib/wbs";
import { PointType, RfiAttachment, RfiCategory, RfiRecord, RfiType } from "@/lib/types";

const IR_TYPES: RfiType[] = ["Inspection", "Material approval"];
const INFO_TYPES: RfiType[] = ["Technical query", "Drawing clarification", "Change"];

const ACTIVITY_OPTIONS = [
  "Structure",
  "Architecture",
  "Electrical",
  "Plumbing",
  "HVAC",
  "Masonry",
  "Finishing",
  "External",
  "Other",
] as const;

function ProjectQualityRfiInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const urlCat = searchParams.get("cat");

  const {
    projects,
    rfis,
    wbsNodes,
    projectItems,
    hindrances,
    contractsBoq,
    currentUser,
    isCloudConnected,
    createOrUpdateDraftRfi,
    loadRfiAttachments,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const [categoryTab, setCategoryTab] = useState<"all" | "inspection" | "information">(
    urlCat === "information" ? "information" : urlCat === "inspection" ? "inspection" : "all"
  );
  useEffect(() => {
    if (urlCat === "information" || urlCat === "inspection") {
      setCategoryTab(urlCat);
    }
  }, [urlCat]);

  const [statusFilter, setStatusFilter] = useState("All");
  const [pageLimit, setPageLimit] = useState(40);
  const [showModal, setShowModal] = useState(false);
  const [editingRfiId, setEditingRfiId] = useState<string | undefined>(undefined);

  const [wbsSel, setWbsSel] = useState<WbsSelectionValue>(() =>
    resolveInitialWbsSelection(wbsNodes, id)
  );
  const [subLocation, setSubLocation] = useState("");
  const [element, setElement] = useState("");
  const [activity, setActivity] = useState<string>("Structure");
  const [otherActivity, setOtherActivity] = useState("");
  const [pointType, setPointType] = useState<PointType>("Hold");
  const [rfiCategory, setRfiCategory] = useState<RfiCategory>("Request for Inspection");
  const [rfiType, setRfiType] = useState<RfiType>("Inspection");
  const [costOrTimeImpact, setCostOrTimeImpact] = useState(false);
  const [affectsQuantity, setAffectsQuantity] = useState(false);
  const [boqItemId, setBoqItemId] = useState("");
  const [qtyDelta, setQtyDelta] = useState("");
  const [qtyUnit, setQtyUnit] = useState("");
  const [costImpactEstimate, setCostImpactEstimate] = useState("");
  const [linkedHindranceId, setLinkedHindranceId] = useState("");
  const [linkedItemId, setLinkedItemId] = useState("");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});
  const [workDescription, setWorkDescription] = useState("");
  const [drawingNumber, setDrawingNumber] = useState("STR-TA-L04-102 Rev C");
  const [requestedAt, setRequestedAt] = useState(() => {
    const d = new Date(Date.now() + 26 * 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [declaration, setDeclaration] = useState(true);
  const [resubmissionResponse, setResubmissionResponse] = useState("");
  const [attachments, setAttachments] = useState<RfiAttachment[]>([]);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const projectBoq = useMemo(
    () => contractsBoq.filter((b) => b.projectId === id),
    [contractsBoq, id]
  );

  const getPrevDecisionRev = (rfi: RfiRecord) => {
    if (rfi.currentRevision <= 1) return undefined;
    return rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision - 1);
  };

  const scopedRfis = useMemo(() => {
    if (!currentUser) return [];
    return rfis.filter(
      (r) => r.projectId === id && canUserSeeRfi(r, currentUser, currentUser.role)
    );
  }, [rfis, id, currentUser]);

  const irCount = useMemo(
    () =>
      scopedRfis.filter((r) => {
        const cur = r.revisions.find((x) => x.revisionNo === r.currentRevision);
        return (cur?.rfiCategory ?? "Request for Inspection") === "Request for Inspection";
      }).length,
    [scopedRfis]
  );

  const infoCount = scopedRfis.length - irCount;

  const isAdminOrManagement =
    currentUser?.role === "admin" ||
    currentUser?.role === "pm_qc" ||
    currentUser?.department === "Management" ||
    currentUser?.department === "CXO" ||
    currentUser?.department === "PM";

  const visibleRfis = useMemo(() => {
    if (!currentUser) return [];
    return scopedRfis.filter((r) => {
      const cur = r.revisions.find((x) => x.revisionNo === r.currentRevision);
      const cat = cur?.rfiCategory ?? "Request for Inspection";
      if (categoryTab === "inspection" && cat !== "Request for Inspection") return false;
      if (categoryTab === "information" && cat !== "Request for Information") return false;

      if (statusFilter === "All") return true;
      if (statusFilter === "Approved") {
        return r.status === "Approved" || r.status === "Approved with comments";
      }
      if (statusFilter === "Assigned") {
        if (r.status !== "Assigned") return false;
        return isAdminOrManagement ? true : r.assignedToPersonId === currentUser.id;
      }
      if (statusFilter === "Returned") {
        const prevRev = getPrevDecisionRev(r);
        return (
          r.status === "Returned" ||
          (r.status === "Draft" && prevRev?.decision === "Returned")
        );
      }
      if (statusFilter === "Rejected") return r.status === "Rejected";
      return r.status === statusFilter;
    });
  }, [scopedRfis, categoryTab, statusFilter, isAdminOrManagement, currentUser]);

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">
          {!project ? "Project not found." : "Please sign in to view Requests."}
        </div>
      </WebShell>
    );
  }

  const returnedAlerts = scopedRfis.filter((r) => {
    const prev = getPrevDecisionRev(r);
    return r.status === "Draft" && prev?.decision === "Returned";
  });

  const openNewModal = (targetCat: RfiCategory) => {
    setEditingRfiId(undefined);
    setWbsSel(resolveInitialWbsSelection(wbsNodes, id));
    setSubLocation("");
    setElement("");
    setActivity("Structure");
    setOtherActivity("");
    setPointType("Hold");
    setRfiCategory(targetCat);
    setRfiType(
      targetCat === "Request for Information" ? "Technical query" : "Inspection"
    );
    setCostOrTimeImpact(false);
    setAffectsQuantity(false);
    setBoqItemId(projectBoq[0]?.id ?? "");
    setQtyDelta("");
    setQtyUnit(projectBoq[0]?.unit ?? "");
    setCostImpactEstimate("");
    setLinkedHindranceId("");
    setLinkedItemId("");
    setExtraData({});
    setWorkDescription("");
    setResubmissionResponse("");
    setAttachments([]);
    setFormErrors([]);
    setShowModal(true);
  };

  const openEditDraft = (rfi: RfiRecord) => {
    void loadRfiAttachments(rfi.id);
    const rev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision);
    if (!rev) return;
    setEditingRfiId(rfi.id);
    setWbsSel(
      resolveInitialWbsSelection(wbsNodes, id, rev.wbsNodeId, rev.tower, rev.floor)
    );
    setSubLocation(rev.subLocation);
    setElement(rev.element);
    const isStandard = ACTIVITY_OPTIONS.includes(
      rev.discipline as (typeof ACTIVITY_OPTIONS)[number]
    );
    if (isStandard && rev.discipline !== "Other") {
      setActivity(rev.discipline);
      setOtherActivity("");
    } else {
      setActivity("Other");
      setOtherActivity(rev.activityName || rev.discipline);
    }
    const inferredCat: RfiCategory =
      rev.rfiCategory ??
      (rev.rfiType === "Technical query" ||
      rev.rfiType === "Drawing clarification" ||
      rev.rfiType === "Change"
        ? "Request for Information"
        : "Request for Inspection");
    setPointType(rev.pointType);
    setRfiCategory(inferredCat);
    setRfiType(
      rev.rfiType ??
        (inferredCat === "Request for Information" ? "Technical query" : "Inspection")
    );
    setCostOrTimeImpact(Boolean(rev.costOrTimeImpact));
    setAffectsQuantity(Boolean(rev.affectsQuantity));
    setBoqItemId(rev.boqItemId ?? "");
    setQtyDelta(rev.qtyDelta != null ? String(rev.qtyDelta) : "");
    setQtyUnit(rev.qtyUnit ?? "");
    setCostImpactEstimate(
      rev.costImpactEstimate != null ? String(rev.costImpactEstimate) : ""
    );
    setLinkedHindranceId(rev.linkedHindranceId ?? "");
    setLinkedItemId(rev.linkedItemId ?? "");
    setExtraData(rev.extraData ?? {});
    setWorkDescription(rev.workDescription);
    setDrawingNumber(rev.drawingNumber);
    setRequestedAt(rev.requestedInspectionAt.slice(0, 16));
    setDeclaration(rev.declarationAccepted);
    setResubmissionResponse(rev.resubmissionResponse ?? "");
    setAttachments(rev.attachments ?? []);
    setFormErrors([]);
    setShowModal(true);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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
    ).then((uploadedList) => {
      setAttachments((prev) => [...prev, ...uploadedList]);
    });
    e.target.value = "";
  };

  const handleSave = (submitNow: boolean) => {
    if (activity === "Other" && !otherActivity.trim()) {
      setFormErrors(["Please specify the activity details in the 'Other' text box."]);
      return;
    }

    const resolvedDiscipline = activity === "Other" ? "Other" : activity;
    const resolvedActivityName =
      activity === "Other"
        ? otherActivity.trim()
        : rfiCategory === "Request for Information"
        ? `${activity} — ${rfiType}`
        : `${activity} Inspection`;

    const res = createOrUpdateDraftRfi({
      projectId: id,
      rfiId: editingRfiId,
      submitNow,
      revision: {
        rfiCategory,
        rfiType,
        costOrTimeImpact,
        affectsQuantity: rfiCategory === "Request for Information" ? affectsQuantity : false,
        boqItemId:
          rfiCategory === "Request for Information" && affectsQuantity
            ? boqItemId || undefined
            : undefined,
        qtyDelta:
          rfiCategory === "Request for Information" && affectsQuantity && qtyDelta !== ""
            ? Number(qtyDelta)
            : undefined,
        qtyUnit:
          rfiCategory === "Request for Information" && affectsQuantity
            ? qtyUnit.trim() || undefined
            : undefined,
        costImpactEstimate:
          rfiCategory === "Request for Information" &&
          affectsQuantity &&
          costImpactEstimate !== ""
            ? Number(costImpactEstimate)
            : undefined,
        linkedHindranceId: linkedHindranceId || undefined,
        linkedItemId: linkedItemId || undefined,
        extraData,
        wbsNodeId: wbsSel.wbsNodeId,
        wbsPath: wbsSel.wbsPath,
        tower: wbsSel.tower,
        floor: wbsSel.floor,
        subLocation:
          rfiCategory === "Request for Information" && !subLocation.trim()
            ? "General"
            : subLocation,
        element: element || subLocation || "General",
        discipline: resolvedDiscipline,
        templateId: `tpl-${resolvedDiscipline.toLowerCase()}`,
        activityName: resolvedActivityName,
        pointType,
        workDescription,
        drawingNumber,
        requestedInspectionAt: new Date(requestedAt).toISOString(),
        siteContactName: `${currentUser.firstName} ${currentUser.lastName}`,
        siteContactPhone: currentUser.phone,
        selfCheckedBy: `${currentUser.firstName} ${currentUser.lastName}`,
        declarationAccepted:
          rfiCategory === "Request for Information" ? true : declaration,
        resubmissionResponse,
        checklistAnswers: [],
        attachments,
      },
    });
    if (!res.ok) {
      setFormErrors(res.errors ?? ["Failed to save request"]);
      return;
    }
    setShowModal(false);
  };

  const editingRfi = editingRfiId ? rfis.find((r) => r.id === editingRfiId) : undefined;
  const editingPrevRev = editingRfi ? getPrevDecisionRev(editingRfi) : undefined;
  const activeTypeOptions = rfiCategory === "Request for Information" ? INFO_TYPES : IR_TYPES;
  const shownRfis = visibleRfis.slice(0, pageLimit);

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href={`/projects/${id}/site-data`} className="hover:text-[#0037B0]">
            Site Data
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span>Quality &amp; Engineering</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">IR &amp; RFI</span>
        </div>

        {/* Returned Notification Banner */}
        {returnedAlerts.length > 0 && (
          <div className="bg-[#FEF3C7] border border-[#FCD34D] rounded-[8px] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#78350F]">
              <AlertTriangle className="w-4 h-4 text-[#B45309]" />
              Action Needed: {returnedAlerts.length} request(s) returned for resubmission
            </div>
            <div className="space-y-1.5">
              {returnedAlerts.map((r) => {
                const prev = getPrevDecisionRev(r);
                return (
                  <div
                    key={r.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FFFFFF]/80 rounded-[6px] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono-tabular font-bold text-[#B45309]">
                        {r.rfiNumber} · R{prev?.revisionNo} Returned:
                      </span>{" "}
                      <span className="text-[#191C1E]">
                        {prev?.officialRemarks || "No remarks provided"}
                      </span>{" "}
                      <span className="text-[#747686]">
                        (by {prev?.decidedBy ?? "QC"})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditDraft(r)}
                      className="shrink-0 px-3 py-1 rounded-[4px] bg-[#0037B0] text-white font-bold"
                    >
                      Resubmit R{r.currentRevision}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline font-bold text-[26px] text-[#191C1E] flex flex-wrap items-center gap-2">
              <GlossaryTooltip term="IR" label="Inspection Requests (IR)" />
              <span className="text-[#747686] font-normal">&amp;</span>
              <GlossaryTooltip term="RFI" label="Information Requests (RFI)" />
            </h1>
            <p className="text-xs text-[#434655]">
              Separated quantity-free <strong>Inspection Requests (PRJ-DISC-IR-XXXX)</strong> and BOQ/quantity-aware <strong>Information Requests (PRJ-DISC-RFI-XXXX)</strong> ({visibleRfis.length} visible).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(currentUser.role === "qc_lead" ||
              currentUser.role === "pm_qc" ||
              currentUser.role === "admin") && (
              <Link
                href={`/projects/${id}/quality/queue`}
                className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] hover:bg-[#F2F4F6] text-xs font-bold text-[#191C1E]"
              >
                QC Lead Queue
              </Link>
            )}
            <button
              type="button"
              onClick={() => openNewModal("Request for Inspection")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Inspection (IR)
            </button>
            <button
              type="button"
              onClick={() => openNewModal("Request for Information")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#006A63] hover:bg-[#005750] text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Information (RFI)
            </button>
          </div>
        </div>

        {/* Category Split Switcher */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#C4C5D7] pb-3">
          {[
            { key: "all", label: `All (${scopedRfis.length})` },
            { key: "inspection", label: `Inspection Requests · IR (${irCount})` },
            { key: "information", label: `Information Requests · RFI (${infoCount})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setCategoryTab(t.key as "all" | "inspection" | "information")}
              className={`px-3.5 py-1.5 rounded-[6px] text-xs font-bold transition-colors ${
                categoryTab === t.key
                  ? "bg-[#191C1E] text-white"
                  : "bg-[#FFFFFF] border border-[#C4C5D7] text-[#434655] hover:bg-[#F2F4F6]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Status Filters */}
        <div className="flex flex-wrap gap-2">
          {["All", "Draft", "Submitted", "Assigned", "In Review", "Approved", "Returned", "Rejected"].map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-bold border transition-colors ${
                  statusFilter === st
                    ? "bg-[#0037B0] text-white border-[#0037B0]"
                    : "bg-[#FFFFFF] text-[#434655] border-[#C4C5D7] hover:bg-[#F2F4F6]"
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>

        {/* Cards/List (windowed to 40 initially for crisp performance) */}
        <div className="space-y-3">
          {shownRfis.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-8 text-center text-sm text-[#434655]">
              No requests match this filter for your organization.
            </div>
          ) : (
            shownRfis.map((rfi) => {
              const rev = rfi.revisions.find(
                (r) => r.revisionNo === rfi.currentRevision
              );
              if (!rev) return null;
              const prevRev = getPrevDecisionRev(rfi);
              const sla = computeRfiSla(rfi, project.slaConfig);
              const isInfo = rev.rfiCategory === "Request for Information";

              return (
                <div
                  key={rfi.id}
                  className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-sm font-bold text-[#0037B0]">
                        {rfi.rfiNumber} · R{rfi.currentRevision}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold ${
                          isInfo
                            ? "bg-[#99EFE5]/50 text-[#006A63]"
                            : "bg-[#EEF2FF] text-[#0037B0]"
                        }`}
                      >
                        {isInfo ? "Information RFI" : "Inspection IR"}
                      </span>
                      {!isInfo && <PointBadge point={rev.pointType} />}
                      {rfi.status === "Draft" && prevRev?.decision ? (
                        <>
                          <StatusBadge status={prevRev.decision} />
                          <StatusBadge status="Draft" />
                        </>
                      ) : (
                        <StatusBadge status={rfi.status} />
                      )}
                      <span className="text-xs font-bold text-[#006A63]">
                        {rev.discipline}
                      </span>
                      {rev.rfiType && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#E0F2FE] text-[#0369A1]">
                          {rev.rfiType}
                        </span>
                      )}
                      {rev.affectsQuantity && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FEF3C7] text-[#92400E]">
                          Qty Impact: {rev.qtyDelta != null && rev.qtyDelta > 0 ? `+${rev.qtyDelta}` : rev.qtyDelta ?? 0} {rev.qtyUnit ?? ""}
                        </span>
                      )}
                      {rev.costOrTimeImpact && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FFDAD6] text-[#93000A]">
                          Cost/Time Flag
                        </span>
                      )}
                    </div>
                    <div className="font-headline font-bold text-base text-[#191C1E]">
                      {rev.activityName}
                    </div>
                    {rfi.status === "Rejected" && rev.officialRemarks && (
                      <div className="text-xs font-bold text-[#93000A] bg-[#FFDAD6] px-2.5 py-1 rounded-[4px] inline-block">
                        Rejected reason ({rev.decidedBy}): {rev.officialRemarks} · Start a new RFI after rectification
                      </div>
                    )}
                    {rfi.status === "Draft" && prevRev?.officialRemarks && (
                      <div className="text-xs font-bold text-[#B45309] bg-[#FEF3C7] px-2.5 py-1 rounded-[4px] inline-block">
                        {prevRev.decision} reason ({prevRev.decidedBy}): {prevRev.officialRemarks}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#434655]">
                      <span>
                        <strong>Location:</strong> {getRfiLocationDisplay(rev)}
                      </span>
                      <span>
                        <strong>Raised By:</strong> {rfi.createdByName} (
                        {rfi.contractorOrgName})
                      </span>
                      <span className="font-mono-tabular">
                        <strong>Raised on:</strong>{" "}
                        {formatShortDateTime(rev.submittedAt ?? rfi.createdAt)}
                      </span>
                      <span>
                        <strong>Check By:</strong> {rfi.assignedToName ?? "—"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <SlaBadge sla={sla} />
                    {rfi.status === "Draft" ? (
                      <button
                        type="button"
                        onClick={() => openEditDraft(rfi)}
                        className="px-3.5 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                      >
                        {rfi.currentRevision > 1 ? `Resubmit R${rfi.currentRevision}` : "Edit Draft"}
                      </button>
                    ) : (
                      <Link
                        href={`/projects/${id}/quality/rfi/${rfi.id}`}
                        className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6] hover:bg-[#E0E1F4] text-xs font-bold text-[#191C1E]"
                      >
                        Open RFI
                      </Link>
                    )}
                  </div>
                </div>
              );
            })
          )}
          {visibleRfis.length > pageLimit && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setPageLimit((n) => n + 40)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs font-bold text-[#0037B0] hover:bg-[#F2F4F6]"
              >
                Load more ({visibleRfis.length - pageLimit} remaining)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit / Resubmit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#ECEEF0] pb-3">
              <div>
                <h2 className="font-headline font-bold text-lg text-[#191C1E]">
                  {editingRfi
                    ? `${editingRfi.rfiNumber} · R${editingRfi.currentRevision} Draft`
                    : rfiCategory === "Request for Information"
                    ? "Raise Information Request (RFI)"
                    : "Raise Inspection Request (IR)"}
                </h2>
                <p className="text-xs text-[#434655]">
                  {project.name} ·{" "}
                  {rfiCategory === "Request for Information"
                    ? "Technical / Commercial Query · Supports BOQ Quantity Impact"
                    : `Quantity-free QC Inspection · Notice period: ${project.slaConfig.noticePeriodHours}h`}{" "}
                  · Logged in as{" "}
                  <strong>
                    {currentUser.firstName} {currentUser.lastName}
                  </strong>
                </p>
              </div>
              <button type="button" onClick={() => setShowModal(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>

            {/* Category Split Switcher inside Form (disabled once RFI number is minted) */}
            {!editingRfi && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-[8px] bg-[#F2F4F6] border border-[#C4C5D7]">
                <button
                  type="button"
                  onClick={() => {
                    setRfiCategory("Request for Inspection");
                    setRfiType("Inspection");
                    setAffectsQuantity(false);
                  }}
                  className={`py-2 px-3 rounded-[6px] text-xs font-bold transition-colors ${
                    rfiCategory === "Request for Inspection"
                      ? "bg-[#0037B0] text-white"
                      : "text-[#434655]"
                  }`}
                >
                  Inspection Request (IR · No Qty)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRfiCategory("Request for Information");
                    setRfiType("Technical query");
                  }}
                  className={`py-2 px-3 rounded-[6px] text-xs font-bold transition-colors ${
                    rfiCategory === "Request for Information"
                      ? "bg-[#006A63] text-white"
                      : "text-[#434655]"
                  }`}
                >
                  Information Request (RFI · Qty Optional)
                </button>
              </div>
            )}

            {editingPrevRev?.officialRemarks && (
              <div className="p-3 rounded-[6px] bg-[#FEF3C7] border border-[#FCD34D] text-xs text-[#78350F] space-y-1">
                <div className="font-bold">
                  Previous Revision (R{editingPrevRev.revisionNo}) {editingPrevRev.decision} by{" "}
                  {editingPrevRev.decidedBy ?? "QC"}:
                </div>
                <div>{editingPrevRev.officialRemarks}</div>
              </div>
            )}

            {formErrors.length > 0 && (
              <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs text-[#93000A] space-y-1">
                {formErrors.map((err) => (
                  <div key={err}>• {err}</div>
                ))}
              </div>
            )}

            {/* 1. Location (Dynamic Synchronous / Asynchronous WBS) */}
            <div className="space-y-3">
              <WbsCascadingSelector
                projectId={id}
                wbsNodes={wbsNodes}
                value={wbsSel}
                onChange={setWbsSel}
                layout="grid"
              />
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Sub Location / Grid
                </label>
                <input
                  value={subLocation}
                  onChange={(e) => setSubLocation(e.target.value)}
                  placeholder="e.g. Grid B4–C4"
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
            </div>

            {/* 2. Activity & RFI Metadata */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Sub-Type
                </label>
                <select
                  value={rfiType}
                  onChange={(e) => setRfiType(e.target.value as RfiType)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  {activeTypeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Linked Master Item (Optional)
                </label>
                <select
                  value={linkedItemId}
                  onChange={(e) => setLinkedItemId(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  <option value="">None</option>
                  {projectItems
                    .filter((pi) => pi.projectId === id)
                    .map((pi) => (
                      <option key={pi.id} value={pi.id}>
                        {pi.subItemNo} · {pi.subItemName}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex flex-col justify-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#191C1E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={costOrTimeImpact}
                    onChange={(e) => setCostOrTimeImpact(e.target.checked)}
                  />
                  Cost or Time Impact Flag
                </label>
                {costOrTimeImpact && (
                  <select
                    value={linkedHindranceId}
                    onChange={(e) => setLinkedHindranceId(e.target.value)}
                    className="mt-1.5 w-full px-2.5 py-1.5 rounded-[6px] border border-[#FCD34D] bg-[#FEF3C7]/40 text-xs"
                  >
                    <option value="">Link Hindrance (optional)...</option>
                    {hindrances
                      .filter((h) => h.projectId === id)
                      .map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.hindranceNo} · {h.category}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Activity
                </label>
                <select
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  {ACTIVITY_OPTIONS.map((act) => (
                    <option key={act} value={act}>
                      {act}
                    </option>
                  ))}
                </select>
              </div>
              {rfiCategory === "Request for Inspection" ? (
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    <GlossaryTooltip term="Hold Point" label="Point Type" />
                  </label>
                  <select
                    value={pointType}
                    onChange={(e) => setPointType(e.target.value as PointType)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                  >
                    <option value="Hold">Hold point</option>
                    <option value="Witness">Witness point</option>
                  </select>
                </div>
              ) : (
                <div className="flex flex-col justify-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#006A63] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={affectsQuantity}
                      onChange={(e) => setAffectsQuantity(e.target.checked)}
                    />
                    <GlossaryTooltip term="BOQ" label="Impacts BOQ Quantity?" />
                  </label>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Drawing number &amp; revision
                </label>
                <input
                  value={drawingNumber}
                  onChange={(e) => setDrawingNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
            </div>

            {activity === "Other" && (
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Specify Other Activity *
                </label>
                <input
                  value={otherActivity}
                  onChange={(e) => setOtherActivity(e.target.value)}
                  placeholder="Enter custom activity name or scope..."
                  className="w-full px-3 py-2 rounded-[6px] border border-[#0037B0] text-sm"
                />
              </div>
            )}

            {rfiCategory === "Request for Information" && affectsQuantity && (
              <div className="p-3.5 rounded-[6px] border border-[#006A63] bg-[#99EFE5]/20 grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-[#006A63] mb-1">
                    Impacted BOQ Line Item *
                  </label>
                  <select
                    value={boqItemId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setBoqItemId(nextId);
                      const found = projectBoq.find((b) => b.id === nextId);
                      if (found && !qtyUnit) setQtyUnit(found.unit);
                    }}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                  >
                    <option value="">Select BOQ Item...</option>
                    {projectBoq.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.boqItemNo} · {b.description} ({b.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#006A63] mb-1">
                    Qty Variance (+/-) *
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step="any"
                      value={qtyDelta}
                      onChange={(e) => setQtyDelta(e.target.value)}
                      placeholder="+25"
                      className="w-2/3 px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                    />
                    <input
                      value={qtyUnit}
                      onChange={(e) => setQtyUnit(e.target.value)}
                      placeholder="Unit"
                      className="w-1/3 px-2 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#006A63] mb-1">
                    Est. Cost Impact (Rs.)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={costImpactEstimate}
                    onChange={(e) => setCostImpactEstimate(e.target.value)}
                    placeholder="150000"
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Requested inspection date &amp; time
                </label>
                <input
                  type="datetime-local"
                  value={requestedAt}
                  onChange={(e) => setRequestedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Element / Member
                </label>
                <input
                  value={element}
                  onChange={(e) => setElement(e.target.value)}
                  placeholder="e.g. Slab S-402, Column C1"
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">
                Activity details
              </label>
              <textarea
                rows={2}
                value={workDescription}
                onChange={(e) => setWorkDescription(e.target.value)}
                placeholder="Describe work ready for inspection..."
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
            </div>

            <DynamicModuleFields
              moduleNo={1}
              projectType={project.projectType ?? "commercial"}
              values={extraData}
              onChange={setExtraData}
            />

            {/* Mandatory Verification Image Upload */}
            <div className="p-3.5 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#191C1E]">
                    {rfiCategory === "Request for Information"
                      ? "Supporting Markup / Photo(s) (Optional)"
                      : "Site Verification Photo(s) *"}
                  </div>
                  <div className="text-[11px] text-[#434655]">
                    {rfiCategory === "Request for Information"
                      ? "Attach sketch, marked drawing, or reference photo (auto-compressed)."
                      : "Mandatory compressed image to verify completed work before QC inspection."}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#006A63] text-white text-xs font-bold cursor-pointer hover:bg-[#005750]">
                  <Camera className="w-3.5 h-3.5" />
                  Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {attachments.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="relative rounded-[6px] border border-[#C4C5D7] bg-white p-1.5 space-y-1"
                    >
                      {att.dataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="w-full h-20 object-cover rounded-[4px]"
                        />
                      ) : (
                        <div className="w-full h-20 bg-[#ECEEF0] rounded-[4px] flex items-center justify-center text-[10px] text-[#434655]">
                          {att.name}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] truncate text-[#434655]">
                          {att.name}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) =>
                              prev.filter((a) => a.id !== att.id)
                            )
                          }
                          className="text-[#BA1A1A] hover:opacity-80"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {editingRfi && editingRfi.currentRevision > 1 && (
              <div className="p-3 rounded-[6px] bg-[#FEF3C7] border border-[#FCD34D] space-y-1.5">
                <label className="block text-xs font-bold text-[#78350F]">
                  Resubmission response to previous comments (Required for R
                  {editingRfi.currentRevision})
                </label>
                <textarea
                  rows={2}
                  value={resubmissionResponse}
                  onChange={(e) => setResubmissionResponse(e.target.value)}
                  placeholder="Explain how the previous return/rejection comment was resolved..."
                  className="w-full px-3 py-2 rounded-[6px] border border-[#FCD34D] bg-white text-sm"
                />
              </div>
            )}

            <label className="flex items-start gap-2 text-xs text-[#191C1E] cursor-pointer">
              <input
                type="checkbox"
                checked={declaration}
                onChange={(e) => setDeclaration(e.target.checked)}
                className="mt-0.5 rounded border-[#747686] text-[#0037B0]"
              />
              <span>
                Work is complete and self-inspected per drawings and specifications (checked by{" "}
                <strong>
                  {currentUser.firstName} {currentUser.lastName}
                </strong>
                ).
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#ECEEF0]">
              <button
                type="button"
                onClick={() => handleSave(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#191C1E]"
              >
                Save draft
              </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  className="px-4 py-2 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold"
                >
                  {rfiCategory === "Request for Information" ? "Submit RFI" : "Submit IR"}
                </button>
              </div>
            </div>
          </div>
      )}
    </WebShell>
  );
}

export default function ProjectQualityRfiPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense
      fallback={
        <WebShell projectId={id}>
          <div className="text-xs text-[#434655]">Loading Inspection &amp; Information Requests...</div>
        </WebShell>
      }
    >
      <ProjectQualityRfiInner id={id} />
    </Suspense>
  );
}
