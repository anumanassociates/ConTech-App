"use client";

import React, { use, useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import {
  resolveInitialWbsSelection,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { CDE_STATE_META } from "@/lib/global/workflowDirectory";
import { SubmittalCategory, SubmittalStatus } from "@/lib/modules/types";
import { getMarTerm } from "@/lib/global/regions";

const SUBMITTAL_CATEGORIES: SubmittalCategory[] = [
  "MAR",
  "Shop Drawing",
  "Method Statement",
  "Mix Design",
  "Pre-Qualification",
  "As-Built",
];

const CERT_TYPES = ["Civil Defense", "BIS/ISI", "CE/DoP", "UL/FM", "Lab Test"];

export default function SubmittalsMarPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    wbsNodes,
    classificationNodes,
    submittals,
    currentUser,
    currentOrg,
    addSubmittalMar,
    reviewSubmittalMar,
    promoteCdeState,
  } = useApp();

  const project = projects.find((p) => p.id === id);

  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [showAdd, setShowAdd] = useState(false);
  const [formErr, setFormErr] = useState("");

  const [category, setCategory] = useState<SubmittalCategory>("MAR");
  const [discipline, setDiscipline] = useState("Structural");
  const [title, setTitle] = useState("");
  const [wbsSel, setWbsSel] = useState<WbsSelectionValue>(() =>
    resolveInitialWbsSelection(wbsNodes, id)
  );
  const [classificationNodeId, setClassificationNodeId] = useState("");
  const [manufacturerName, setManufacturerName] = useState("");
  const [countryOfOrigin, setCountryOfOrigin] = useState("");
  const [certificateType, setCertificateType] = useState("Civil Defense");
  const [certificateNumber, setCertificateNumber] = useState("");
  const [certificateExpiry, setCertificateExpiry] = useState("2027-06-30");
  const [reviewDueDate, setReviewDueDate] = useState("2026-12-20");

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const marTerm = getMarTerm(project.regionProfile);
  const isPmcOrAdmin =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "qc_lead" ||
    currentUser.role === "qc_inspector";

  const visibleList = submittals.filter(
    (s) =>
      s.projectId === id &&
      canUserSeeModuleRecord(s.contractorOrgId, currentUser) &&
      (statusFilter === "All" || s.status === statusFilter)
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleSave = (e: React.FormEvent, asDraft: boolean) => {
    e.preventDefault();
    setFormErr("");
    if (!title.trim()) {
      setFormErr("Title is required.");
      return;
    }
    const res = addSubmittalMar({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      wbsNodeId: wbsSel.wbsNodeId || undefined,
      wbsPath: wbsSel.wbsPath || undefined,
      classificationNodeId: classificationNodeId || undefined,
      revision: 1,
      category,
      discipline,
      title: title.trim(),
      manufacturerName: manufacturerName.trim() || undefined,
      countryOfOrigin: countryOfOrigin.trim() || undefined,
      certificateType: certificateType || undefined,
      certificateNumber: certificateNumber.trim() || undefined,
      certificateExpiry: certificateExpiry || undefined,
      status: asDraft ? "Draft" : "Submitted",
      reviewDueDate: reviewDueDate || undefined,
      attachments: [],
      createdBy: `${currentUser.firstName} ${currentUser.lastName}`,
      extraData: {},
    });
    if (!res.ok) {
      setFormErr(res.error ?? "Unable to save submittal.");
      return;
    }
    setTitle("");
    setManufacturerName("");
    setCertificateNumber("");
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={15}
          subtitle={`${marTerm} · Material Approval Requests, Shop Drawings, Mix Designs & Statutory Compliance Certificates`}
          actionLabel={currentUser.role !== "client" ? `New ${marTerm} / Submittal` : undefined}
          onAction={() => {
            setFormErr("");
            setShowAdd(true);
          }}
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[11px] font-bold text-[#434655]">Total Submittals</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E]">
              {visibleList.length}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[11px] font-bold text-[#434655]">Approved (A / B)</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D]">
              {visibleList.filter((s) => s.status.startsWith("Approved")).length}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[11px] font-bold text-[#434655]">Pending QC Review</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0]">
              {visibleList.filter((s) => s.status === "Submitted" || s.status === "Under Review").length}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[11px] font-bold text-[#434655]">Expired Compliance Certs</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#BA1A1A]">
              {
                visibleList.filter(
                  (s) => s.certificateExpiry && s.certificateExpiry < todayIso
                ).length
              }
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {["All", "Submitted", "Approved (A)", "Approved with Comments (B)", "Revise & Resubmit (C)", "Rejected (D)"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                statusFilter === st
                  ? "bg-[#0037B0] text-white border-[#0037B0]"
                  : "bg-white text-[#434655] border-[#C4C5D7]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {visibleList.map((s) => {
            const certExpired = Boolean(s.certificateExpiry && s.certificateExpiry < todayIso);
            const isApproved = s.status.startsWith("Approved");
            const isRevise = s.status.startsWith("Revise") || s.status.startsWith("Rejected");
            return (
              <div
                key={s.id}
                className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular font-bold text-xs text-[#0037B0]">
                        {s.submittalNumber} · R{s.revision}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[11px] font-bold">
                        {s.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                          CDE_STATE_META[s.cdeState ?? "Shared"].badgeClass
                        }`}
                      >
                        {CDE_STATE_META[s.cdeState ?? "Shared"].code} · {s.suitabilityCode ?? "S2"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          isApproved
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : isRevise
                            ? "bg-[#FFDAD6] text-[#BA1A1A]"
                            : "bg-[#FEF3C7] text-[#B45309]"
                        }`}
                      >
                        {s.status}
                      </span>
                      {certExpired && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#BA1A1A] text-white text-[11px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          Cert Expired ({s.certificateExpiry})
                        </span>
                      )}
                    </div>
                    <h3 className="font-headline font-bold text-base text-[#191C1E] mt-1">
                      {s.title}
                    </h3>
                    <div className="text-xs text-[#434655] mt-0.5">
                      {s.discipline}
                      {s.wbsPath ? ` · ${s.wbsPath}` : ""}
                      {s.manufacturerName ? ` · OEM: ${s.manufacturerName}` : ""}
                    </div>
                  </div>
                  {s.certificateNumber && (
                    <div className="p-2.5 rounded-[6px] bg-[#F7F9FB] border border-[#E0E2EC] text-right text-xs">
                      <div className="font-bold text-[#191C1E] flex items-center justify-end gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#006A63]" />
                        {s.certificateType} · {s.certificateNumber}
                      </div>
                      {s.certificateExpiry && (
                        <div className={`font-mono-tabular text-[11px] ${certExpired ? "text-[#BA1A1A] font-bold" : "text-[#434655]"}`}>
                          Valid until {s.certificateExpiry}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {s.reviewRemarks && (
                  <div className="text-xs text-[#434655] bg-[#F7F9FB] px-3 py-2 rounded border border-[#E0E2EC]">
                    Review ({s.reviewedBy}): {s.reviewRemarks}
                  </div>
                )}

                {isPmcOrAdmin && !isApproved && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#ECEEF0]">
                    <span className="text-[11px] font-bold text-[#434655]">PMC Grade:</span>
                    {(
                      [
                        "Approved (A)",
                        "Approved with Comments (B)",
                        "Revise & Resubmit (C)",
                        "Rejected (D)",
                      ] as SubmittalStatus[]
                    ).map((grade) => (
                      <button
                        key={grade}
                        type="button"
                        onClick={() => {
                          reviewSubmittalMar(s.id, grade);
                          if (grade.startsWith("Approved")) {
                            promoteCdeState("submittal", s.id, "Published", "A2");
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#C4C5D7] hover:border-[#0037B0] text-[11px] font-bold text-[#191C1E]"
                      >
                        {grade.startsWith("Approved") && <CheckCircle2 className="w-3 h-3 text-[#15803D]" />}
                        {grade}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-bold text-lg text-[#191C1E]">
                Raise {marTerm} / Material Submittal
              </h3>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            {formErr && (
              <div className="p-3 rounded bg-[#FFDAD6] text-[#93000A] text-xs font-bold">
                {formErr}
              </div>
            )}
            <form className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SubmittalCategory)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  {SUBMITTAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  <option value="Structural">Structural</option>
                  <option value="Civil">Civil</option>
                  <option value="MEP">MEP</option>
                  <option value="Architecture">Architecture</option>
                </select>
              </div>
              <input
                required
                placeholder="Submittal / Material Description"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <WbsCascadingSelector
                wbsNodes={wbsNodes}
                projectId={id}
                value={wbsSel}
                onChange={setWbsSel}
              />
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Classification Code (CSI / Uniclass / CPWD)
                </label>
                <select
                  value={classificationNodeId}
                  onChange={(e) => setClassificationNodeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  <option value="">Optional Classification Link...</option>
                  {classificationNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      [{n.standard}] {n.code} · {n.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Manufacturer / Vendor"
                  value={manufacturerName}
                  onChange={(e) => setManufacturerName(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
                <input
                  placeholder="Country of Origin"
                  value={countryOfOrigin}
                  onChange={(e) => setCountryOfOrigin(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={certificateType}
                  onChange={(e) => setCertificateType(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  {CERT_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Cert / License No."
                  value={certificateNumber}
                  onChange={(e) => setCertificateNumber(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-mono-tabular"
                />
                <input
                  type="date"
                  value={certificateExpiry}
                  onChange={(e) => setCertificateExpiry(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-mono-tabular"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={(e) => handleSave(e, true)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={(e) => handleSave(e, false)}
                  className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                >
                  Submit for Approval
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WebShell>
  );
}
