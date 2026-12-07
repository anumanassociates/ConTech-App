"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Camera, Trash2, WifiOff } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { GlossaryTooltip } from "@/components/GlossaryTooltip";
import {
  resolveInitialWbsSelection,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { prepareRfiAttachment } from "@/lib/media/uploadMedia";
import { useApp } from "@/lib/store/AppContext";
import { PointType, RfiAttachment, RfiCategory, RfiType } from "@/lib/types";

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

function MobileRaiseRfiInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rfiId = searchParams.get("rfiId") ?? undefined;
  const catParam = searchParams.get("cat");

  const {
    projects,
    rfis,
    wbsNodes,
    contractsBoq,
    currentUser,
    isCloudConnected,
    createOrUpdateDraftRfi,
    loadRfiAttachments,
  } = useApp();
  const projectId = searchParams.get("projectId") ?? projects[0]?.id ?? "";
  const project = projects.find((p) => p.id === projectId) ?? projects[0];
  const existingRfi = rfiId ? rfis.find((r) => r.id === rfiId) : undefined;
  const existingRev = existingRfi?.revisions.find(
    (r) => r.revisionNo === existingRfi.currentRevision
  );
  const prevRev =
    existingRfi && existingRfi.currentRevision > 1
      ? existingRfi.revisions.find(
          (r) => r.revisionNo === existingRfi.currentRevision - 1
        )
      : undefined;

  useEffect(() => {
    if (existingRfi?.id) {
      void loadRfiAttachments(existingRfi.id);
    }
  }, [existingRfi?.id, loadRfiAttachments]);

  const [wbsSel, setWbsSel] = useState<WbsSelectionValue>(() =>
    resolveInitialWbsSelection(
      wbsNodes,
      project?.id ?? "",
      existingRev?.wbsNodeId,
      existingRev?.tower,
      existingRev?.floor
    )
  );
  const [subLocation, setSubLocation] = useState(existingRev?.subLocation ?? "");
  const [element, setElement] = useState(existingRev?.element ?? "");

  const isStd = existingRev
    ? ACTIVITY_OPTIONS.includes(
        existingRev.discipline as (typeof ACTIVITY_OPTIONS)[number]
      ) && existingRev.discipline !== "Other"
    : true;
  const [activity, setActivity] = useState(
    existingRev ? (isStd ? existingRev.discipline : "Other") : "Structure"
  );
  const [otherActivity, setOtherActivity] = useState(
    existingRev && !isStd ? existingRev.activityName : ""
  );
  const [pointType, setPointType] = useState<PointType>(
    existingRev?.pointType ?? "Hold"
  );
  const initialCat: RfiCategory =
    existingRev?.rfiCategory ??
    (catParam === "information"
      ? "Request for Information"
      : "Request for Inspection");
  const [rfiCategory, setRfiCategory] = useState<RfiCategory>(initialCat);
  const [rfiType, setRfiType] = useState<RfiType>(
    existingRev?.rfiType ??
      (initialCat === "Request for Information" ? "Technical query" : "Inspection")
  );
  const [costOrTimeImpact, setCostOrTimeImpact] = useState<boolean>(
    Boolean(existingRev?.costOrTimeImpact)
  );
  const [affectsQuantity, setAffectsQuantity] = useState<boolean>(
    Boolean(existingRev?.affectsQuantity)
  );
  const [boqItemId, setBoqItemId] = useState<string>(existingRev?.boqItemId ?? "");
  const [qtyDelta, setQtyDelta] = useState<string>(
    existingRev?.qtyDelta != null ? String(existingRev.qtyDelta) : ""
  );
  const [qtyUnit, setQtyUnit] = useState<string>(existingRev?.qtyUnit ?? "");
  const [costImpactEstimate, setCostImpactEstimate] = useState<string>(
    existingRev?.costImpactEstimate != null ? String(existingRev.costImpactEstimate) : ""
  );
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>(
    existingRev?.extraData ?? {}
  );
  const [workDescription, setWorkDescription] = useState(
    existingRev?.workDescription ?? ""
  );
  const [drawingNumber, setDrawingNumber] = useState(
    existingRev?.drawingNumber ?? "STR-TA-L04-102 Rev C"
  );
  const [requestedAt, setRequestedAt] = useState(() => {
    if (existingRev?.requestedInspectionAt) {
      return existingRev.requestedInspectionAt.slice(0, 16);
    }
    return new Date(Date.now() + 26 * 3600 * 1000).toISOString().slice(0, 16);
  });
  const [declaration, setDeclaration] = useState(
    existingRev?.declarationAccepted ?? true
  );
  const [resubmissionResponse, setResubmissionResponse] = useState(
    existingRev?.resubmissionResponse ?? ""
  );
  const [attachments, setAttachments] = useState<RfiAttachment[]>(
    existingRev?.attachments ?? []
  );
  const [errors, setErrors] = useState<string[]>([]);

  if (!project || !currentUser) {
    return (
      <MobileShell title="Raise RFI" backHref="/m/rfis" hideBottomNav>
        <div className="text-sm text-[#434655]">Please sign in first.</div>
      </MobileShell>
    );
  }

  const projectBoq = contractsBoq.filter((b) => b.projectId === project.id);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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
      setAttachments((prev) => [...prev, ...list]);
    });
    e.target.value = "";
  };

  const handleSave = (submitNow: boolean) => {
    if (activity === "Other" && !otherActivity.trim()) {
      setErrors(["Please specify the activity details in the 'Other' text box."]);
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
      projectId: project.id,
      rfiId: existingRfi?.id,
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
      setErrors(res.errors ?? ["Unable to save request"]);
      return;
    }
    router.push(
      `/m/rfis?projectId=${project.id}&cat=${
        rfiCategory === "Request for Information" ? "information" : "inspection"
      }`
    );
  };

  return (
    <MobileShell
      title={
        existingRfi
          ? `${existingRfi.rfiNumber} · R${existingRfi.currentRevision}`
          : "New RFI · Draft"
      }
      subtitle="Saved offline ready · Auto-syncs when online"
      backHref={`/m/rfis?projectId=${project.id}`}
      projectId={project.id}
      hideBottomNav
      rightBadge={<WifiOff className="w-4 h-4 text-[#006A63]" />}
    >
      <div className="space-y-4">
        {prevRev?.officialRemarks && (
          <div className="p-3 rounded-[6px] bg-[#FEF3C7] border border-[#FCD34D] text-xs text-[#78350F] space-y-1">
            <div className="font-bold">
              Returned R{prevRev.revisionNo} by {prevRev.decidedBy ?? "QC"}:
            </div>
            <div>{prevRev.officialRemarks}</div>
          </div>
        )}

        {errors.length > 0 && (
          <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs text-[#93000A] space-y-1">
            {errors.map((err) => (
              <div key={err}>• {err}</div>
            ))}
          </div>
        )}

        {/* 1. Location */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#0037B0]">
            1. Location (WBS · Sync &amp; Async)
          </div>
          <WbsCascadingSelector
            projectId={project.id}
            wbsNodes={wbsNodes}
            value={wbsSel}
            onChange={setWbsSel}
            layout="stack"
          />
          <div>
            <label className="block text-xs font-bold text-[#434655] mb-1">
              Sub Location / Grid
            </label>
            <input
              value={subLocation}
              onChange={(e) => setSubLocation(e.target.value)}
              placeholder="e.g. Grid B4–C4, Slab S-402"
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
          </div>
        </div>

        {/* 2. Activity & Timing */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-3">
          {!existingRfi && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[6px] bg-[#F2F4F6] border border-[#C4C5D7]">
              <button
                type="button"
                onClick={() => {
                  setRfiCategory("Request for Inspection");
                  setRfiType("Inspection");
                  setAffectsQuantity(false);
                }}
                className={`py-1.5 rounded text-[11px] font-bold ${
                  rfiCategory === "Request for Inspection"
                    ? "bg-[#0037B0] text-white"
                    : "text-[#434655]"
                }`}
              >
                Inspection (IR)
              </button>
              <button
                type="button"
                onClick={() => {
                  setRfiCategory("Request for Information");
                  setRfiType("Technical query");
                }}
                className={`py-1.5 rounded text-[11px] font-bold ${
                  rfiCategory === "Request for Information"
                    ? "bg-[#006A63] text-white"
                    : "text-[#434655]"
                }`}
              >
                Information (RFI)
              </button>
            </div>
          )}

          <div className="text-xs font-bold uppercase tracking-wider text-[#0037B0]">
            2. {rfiCategory === "Request for Information" ? "Query & Quantity" : "Activity & Timing"}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">
                Sub-Type
              </label>
              <select
                value={rfiType}
                onChange={(e) => setRfiType(e.target.value as RfiType)}
                className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {(rfiCategory === "Request for Information" ? INFO_TYPES : IR_TYPES).map(
                  (t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  )
                )}
              </select>
            </div>
            <div className="flex items-end pb-2">
              {rfiCategory === "Request for Information" ? (
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006A63]">
                  <input
                    type="checkbox"
                    checked={affectsQuantity}
                    onChange={(e) => setAffectsQuantity(e.target.checked)}
                  />
                  <GlossaryTooltip term="BOQ" label="BOQ Qty Impact" />
                </label>
              ) : (
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#191C1E]">
                  <input
                    type="checkbox"
                    checked={costOrTimeImpact}
                    onChange={(e) => setCostOrTimeImpact(e.target.checked)}
                  />
                  Cost/Time Impact
                </label>
              )}
            </div>
          </div>

          {rfiCategory === "Request for Information" && affectsQuantity && (
            <div className="p-3 rounded-[6px] bg-[#99EFE5]/25 border border-[#006A63] space-y-2">
              <div>
                <label className="block text-[11px] font-bold text-[#006A63] mb-1">
                  BOQ Line Item *
                </label>
                <select
                  value={boqItemId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setBoqItemId(nextId);
                    const found = projectBoq.find((b) => b.id === nextId);
                    if (found && !qtyUnit) setQtyUnit(found.unit);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                >
                  <option value="">Select BOQ Item...</option>
                  {projectBoq.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.boqItemNo} · {b.description} ({b.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="any"
                  value={qtyDelta}
                  onChange={(e) => setQtyDelta(e.target.value)}
                  placeholder="Qty (+/-) *"
                  className="px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                />
                <input
                  value={qtyUnit}
                  onChange={(e) => setQtyUnit(e.target.value)}
                  placeholder="Unit *"
                  className="px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                />
                <input
                  type="number"
                  step="any"
                  value={costImpactEstimate}
                  onChange={(e) => setCostImpactEstimate(e.target.value)}
                  placeholder="Cost Rs."
                  className="px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-xs"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">
                Activity
              </label>
              <select
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                {ACTIVITY_OPTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">
                Point Type
              </label>
              <select
                value={pointType}
                onChange={(e) => setPointType(e.target.value as PointType)}
                className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                <option value="Hold">Hold point</option>
                <option value="Witness">Witness point</option>
              </select>
            </div>
          </div>

          {activity === "Other" && (
            <input
              value={otherActivity}
              onChange={(e) => setOtherActivity(e.target.value)}
              placeholder="Specify Other Activity *"
              className="w-full px-3 py-2 rounded-[6px] border border-[#0037B0] text-sm"
            />
          )}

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
            columns={1}
          />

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

          <div>
            <label className="block text-xs font-bold text-[#434655] mb-1">
              Requested inspection date &amp; time ({project.slaConfig.noticePeriodHours}h notice)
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
              placeholder="e.g. Slab S-402"
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
          </div>
        </div>

        {/* 3. Verification Photo */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#191C1E]">
                {rfiCategory === "Request for Information"
                  ? "Supporting Sketch / Photo (Optional)"
                  : "Site Verification Photo(s) *"}
              </div>
              <div className="text-[11px] text-[#434655]">
                Auto-compressed for fast site upload
              </div>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#006A63] text-white text-xs font-bold cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              Capture
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>
          </div>
          {attachments.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {attachments.map((att) => (
                <div key={att.id} className="relative">
                  {att.dataUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="w-full h-16 object-cover rounded-[4px] border border-[#C4C5D7]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((a) => a.id !== att.id))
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

        {existingRfi && existingRfi.currentRevision > 1 && (
          <div className="bg-[#FEF3C7] border border-[#FCD34D] rounded-[8px] p-3.5 space-y-1.5">
            <label className="block text-xs font-bold text-[#78350F]">
              Resubmission response (Required for R{existingRfi.currentRevision})
            </label>
            <textarea
              rows={2}
              value={resubmissionResponse}
              onChange={(e) => setResubmissionResponse(e.target.value)}
              placeholder="Explain how the return comments were addressed..."
              className="w-full px-3 py-2 rounded-[6px] border border-[#FCD34D] bg-white text-sm"
            />
          </div>
        )}

        <label className="flex items-start gap-2 text-xs text-[#191C1E] px-1">
          <input
            type="checkbox"
            checked={declaration}
            onChange={(e) => setDeclaration(e.target.checked)}
            className="mt-0.5 rounded border-[#747686] text-[#0037B0]"
          />
          <span>
            Work is complete and self-inspected per drawings and specifications (by{" "}
            <strong>
              {currentUser.firstName} {currentUser.lastName}
            </strong>
            ).
          </span>
        </label>
      </div>

      {/* Sticky Bottom Action Dock */}
      <div className="fixed bottom-0 w-full max-w-[430px] bg-[#FFFFFF] border-t border-[#C4C5D7] p-3 grid grid-cols-2 gap-2.5 z-30">
        <button
          type="button"
          onClick={() => handleSave(false)}
          className="py-2.5 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#191C1E]"
        >
          Save draft
        </button>
        <button
          type="button"
          onClick={() => handleSave(true)}
          className="py-2.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
        >
          {rfiCategory === "Request for Information" ? "Submit RFI" : "Submit IR"}
        </button>
      </div>
    </MobileShell>
  );
}

export default function MobileRaiseRfiPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs">Loading...</div>}>
      <MobileRaiseRfiInner />
    </Suspense>
  );
}
