"use client";

import React, { Suspense, use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, Lock, Mail, Plus, Upload, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import DrawingPinViewer, { DrawingPinItem } from "@/components/DrawingPinViewer";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import {
  CdeState,
  ProjectDocumentRecord,
  ProjectMailType,
  SuitabilityCode,
} from "@/lib/modules/types";
import { CDE_STATE_META, SUITABILITY_CODE_LABELS } from "@/lib/global/workflowDirectory";
import { prepareDrawingFile } from "@/lib/media/uploadMedia";

const DOC_CATEGORIES = [
  "Contract",
  "Drawing",
  "Specification",
  "Method statement",
  "ITP",
  "Submittal",
  "Test report",
  "Permit",
  "Correspondence",
  "As-built",
];

function DocumentManagementInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");

  const {
    projects,
    projectDocuments,
    projectMail,
    rfis,
    safetyRecords,
    punchListItems,
    currentUser,
    currentOrg,
    isCloudConnected,
    addProjectDocument,
    reviewProjectDocument,
    promoteCdeState,
    addProjectMail,
    respondProjectMail,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [activeTab, setActiveTab] = useState<"docs" | "mail">(
    urlTab === "mail" ? "mail" : "docs"
  );
  const [catFilter, setCatFilter] = useState("All");
  const [cdeFilter, setCdeFilter] = useState<"All" | CdeState>("All");
  const [showAdd, setShowAdd] = useState(false);
  const [viewerDocId, setViewerDocId] = useState<string | null>(null);

  // Add Document state
  const [docNo, setDocNo] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Drawing");
  const [discipline, setDiscipline] = useState("Structural");
  const [revisionNo, setRevisionNo] = useState("Rev-A");
  const [transmittalNo, setTransmittalNo] = useState("");
  const [reviewDueDate, setReviewDueDate] = useState("2026-12-20");
  const [validityExpiryDate, setValidityExpiryDate] = useState("");
  const [linkedRfiNumber, setLinkedRfiNumber] = useState("");
  const [cdeState, setCdeState] = useState<CdeState>("WIP");
  const [suitabilityCode, setSuitabilityCode] = useState<SuitabilityCode>("S0");
  const [accessPermission, setAccessPermission] =
    useState<ProjectDocumentRecord["accessPermission"]>("Contractor");
  const [sheetFile, setSheetFile] = useState<File | null>(null);
  const [uploadingSheet, setUploadingSheet] = useState(false);
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  // Formal Mail state
  const [showAddMail, setShowAddMail] = useState(false);
  const [mailNo, setMailNo] = useState("");
  const [mailType, setMailType] = useState<ProjectMailType>("Transmittal");
  const [mailSubject, setMailSubject] = useState("");
  const [recipientOrg, setRecipientOrg] = useState("Anuman PMC");
  const [responseDueDate, setResponseDueDate] = useState("2026-12-18");
  const [mailWbsPath, setMailWbsPath] = useState("");
  const [mailBody, setMailBody] = useState("");
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  useEffect(() => {
    if (urlTab === "mail") setActiveTab("mail");
    else if (urlTab === "docs") setActiveTab("docs");
  }, [urlTab]);

  const allDrawingPins = useMemo<DrawingPinItem[]>(() => {
    const out: DrawingPinItem[] = [];
    rfis
      .filter((r) => r.projectId === id)
      .forEach((r) => {
        const rev = r.revisions.find((x) => x.revisionNo === r.currentRevision);
        if (rev?.pinCoords) {
          out.push({
            id: r.id,
            kind: "RFI",
            code: r.rfiNumber,
            title: rev.activityName,
            status: r.status,
            href: `/projects/${id}/quality/rfi/${r.id}`,
            coords: rev.pinCoords,
          });
        }
      });
    safetyRecords
      .filter((s) => s.projectId === id && s.pinCoords)
      .forEach((s) => {
        out.push({
          id: s.id,
          kind: "Safety",
          code: s.checklistId,
          title: s.observation,
          status: s.status,
          href: `/projects/${id}/safety`,
          coords: s.pinCoords!,
        });
      });
    punchListItems
      .filter((p) => p.projectId === id && p.pinCoords)
      .forEach((p) => {
        out.push({
          id: p.id,
          kind: "Punch",
          code: p.snagNo,
          title: p.title,
          status: p.status,
          href: `/projects/${id}/closeout?tab=punch`,
          coords: p.pinCoords!,
        });
      });
    return out;
  }, [rfis, safetyRecords, punchListItems, id]);

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const isPmcOrAdmin =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "qc_lead" ||
    currentUser.role === "qc_inspector";

  const visibleDocsAll = projectDocuments.filter(
    (d) =>
      d.projectId === id &&
      canUserSeeModuleRecord(d.contractorOrgId, currentUser, d.accessPermission)
  );
  const docs = visibleDocsAll.filter(
    (d) =>
      (catFilter === "All" || d.category === catFilter) &&
      (cdeFilter === "All" || (d.cdeState ?? "WIP") === cdeFilter)
  );

  const visibleMail = projectMail.filter(
    (m) => m.projectId === id && canUserSeeModuleRecord(m.contractorOrgId, currentUser)
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadingSheet(true);
    try {
      let fileFields:
        | {
            fileName?: string;
            fileMimeType?: string;
            fileStoragePath?: string;
            fileUrl?: string;
          }
        | undefined;
      if (sheetFile) {
        fileFields = await prepareDrawingFile({
          file: sheetFile,
          projectId: id,
          isCloudConnected,
        });
      }
      addProjectDocument({
        projectId: id,
        contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
        docNo: docNo.trim(),
        title: title.trim(),
        category,
        discipline,
        revisionNo,
        revisionDate: new Date().toISOString().slice(0, 10),
        status: cdeState === "Published" ? "Approved for construction" : "For approval",
        submittedBy: currentOrg?.name ?? `${currentUser.firstName} ${currentUser.lastName}`,
        submittedAt: new Date().toISOString().slice(0, 10),
        transmittalNo: transmittalNo || undefined,
        reviewDueDate: reviewDueDate || undefined,
        validityExpiryDate: validityExpiryDate || undefined,
        linkedRfiNumber: linkedRfiNumber || undefined,
        accessPermission,
        cdeState,
        suitabilityCode,
        fileName: fileFields?.fileName,
        fileMimeType: fileFields?.fileMimeType,
        fileStoragePath: fileFields?.fileStoragePath,
        fileUrl: fileFields?.fileUrl,
        extraData,
      });
      setDocNo("");
      setTitle("");
      setSheetFile(null);
      setExtraData({});
      setShowAdd(false);
    } finally {
      setUploadingSheet(false);
    }
  };

  const handleQuickUploadInViewer = async (file: File) => {
    const fileFields = await prepareDrawingFile({
      file,
      projectId: id,
      isCloudConnected,
    });
    const rec = addProjectDocument({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      docNo: `DWG-${String(visibleDocsAll.length + 101)}`,
      title: file.name.replace(/\.[^.]+$/, ""),
      category: "Drawing",
      discipline: "Structural",
      revisionNo: "Rev-A",
      revisionDate: new Date().toISOString().slice(0, 10),
      status: "For approval",
      submittedBy: `${currentUser.firstName} ${currentUser.lastName}`,
      submittedAt: new Date().toISOString().slice(0, 10),
      accessPermission: "Contractor",
      cdeState: "Shared",
      suitabilityCode: "S1",
      fileName: fileFields.fileName,
      fileMimeType: fileFields.fileMimeType,
      fileStoragePath: fileFields.fileStoragePath,
      fileUrl: fileFields.fileUrl,
      extraData: {},
    });
    return rec;
  };

  const handleAddMail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailNo.trim() || !mailSubject.trim()) return;
    addProjectMail({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      mailNo: mailNo.trim(),
      mailType,
      subject: mailSubject.trim(),
      senderOrg: currentOrg?.name ?? `${currentUser.firstName} ${currentUser.lastName}`,
      recipientOrg: recipientOrg.trim() || "Project Stakeholder",
      sentDate: new Date().toISOString().slice(0, 10),
      responseDueDate: responseDueDate || undefined,
      status: "Open",
      linkedWbsPath: mailWbsPath.trim() || undefined,
      bodySummary: mailBody.trim(),
      cdeState: "Shared",
      extraData: {},
    });
    setMailNo("");
    setMailSubject("");
    setMailBody("");
    setShowAddMail(false);
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={3}
          actionLabel={
            currentUser.role !== "client"
              ? activeTab === "mail"
                ? "New Formal Mail"
                : "Register Document"
              : undefined
          }
          onAction={() =>
            activeTab === "mail" ? setShowAddMail(true) : setShowAdd(true)
          }
          extraActions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setViewerDocId((cur) =>
                    cur ? null : visibleDocsAll[0]?.id ?? "open"
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#0037B0] text-[#0037B0] text-xs font-bold hover:bg-[#E0E1F4]/40"
              >
                <Eye className="w-3.5 h-3.5" />
                {viewerDocId ? "Hide 2D Viewer" : "Open 2D Blueprint / PDF Viewer"}
              </button>
              <Link
                href={`/projects/${id}/documents/vault`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#006A63] text-[#006A63] text-xs font-bold hover:bg-[#99EFE5]/30"
              >
                <Lock className="w-3.5 h-3.5" />
                BYOL Standards Vault
              </Link>
            </div>
          }
        />

        {/* Layer A Tabs: Docs CDE vs Formal Project Mail */}
        <div className="flex flex-wrap gap-2 border-b border-[#C4C5D7] pb-2">
          <button
            type="button"
            onClick={() => setActiveTab("docs")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold ${
              activeTab === "docs"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            Documents &amp; Drawings CDE (03_01 · {visibleDocsAll.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("mail")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              activeTab === "mail"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            Formal Mail &amp; Transmittals (03_04 · {visibleMail.length})
          </button>
        </div>

        {/* Optional Interactive 2D PDF / Image Viewer Drawer */}
        {viewerDocId && (
          <DrawingPinViewer
            documents={visibleDocsAll}
            pins={allDrawingPins}
            initialDocumentId={viewerDocId === "open" ? undefined : viewerDocId}
            onUploadSheet={currentUser.role !== "client" ? handleQuickUploadInViewer : undefined}
          />
        )}

        {activeTab === "docs" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {["All", ...DOC_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatFilter(cat)}
                    className={`px-2.5 py-1 rounded-[6px] text-xs font-bold border ${
                      catFilter === cat
                        ? "bg-[#0037B0] text-white border-[#0037B0]"
                        : "bg-white text-[#434655] border-[#C4C5D7]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(["All", "WIP", "Shared", "Published", "Archived"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCdeFilter(st)}
                    className={`px-2 py-1 rounded-[6px] text-[11px] font-bold border ${
                      cdeFilter === st
                        ? "bg-[#191C1E] text-white border-[#191C1E]"
                        : "bg-white text-[#434655] border-[#C4C5D7]"
                    }`}
                  >
                    {st === "All" ? "CDE: All" : CDE_STATE_META[st].code}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                    <th className="py-2.5 px-3">Doc No. &amp; Rev</th>
                    <th className="py-2.5 px-3">Title &amp; Category</th>
                    <th className="py-2.5 px-3">ISO 19650 CDE</th>
                    <th className="py-2.5 px-3">Review Code &amp; Status</th>
                    <th className="py-2.5 px-3">Sheet / Access</th>
                    {isPmcOrAdmin && <th className="py-2.5 px-3 text-right">PMC Review &amp; CDE</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF0]">
                  {docs.map((d) => {
                    const cde = d.cdeState ?? "WIP";
                    const cdeMeta = CDE_STATE_META[cde];
                    return (
                      <tr key={d.id} className="hover:bg-[#F7F9FB]">
                        <td className="py-3 px-3">
                          <div className="font-mono-tabular font-bold text-[#0037B0]">{d.docNo}</div>
                          <div className="text-[11px] text-[#434655]">{d.revisionNo}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#191C1E]">{d.title}</div>
                          <div className="text-[11px] text-[#434655]">
                            {d.category} · {d.discipline}
                            {d.transmittalNo ? ` · ${d.transmittalNo}` : ""}
                            {d.linkedRfiNumber ? ` · Linked ${d.linkedRfiNumber}` : ""}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold ${cdeMeta.badgeClass}`}
                          >
                            {cdeMeta.code} · {d.suitabilityCode ?? "S0"}
                          </span>
                          {d.validityExpiryDate && (
                            <div className="text-[10px] text-[#B45309] mt-0.5">
                              Exp {d.validityExpiryDate}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            {d.reviewCode && (
                              <span className="px-1.5 py-0.5 rounded font-mono-tabular font-bold bg-[#E0E1F4] text-[#0037B0]">
                                Code {d.reviewCode}
                              </span>
                            )}
                            <span className="font-bold text-[#191C1E]">{d.status}</span>
                          </div>
                          {d.reviewedBy && (
                            <div className="text-[10px] text-[#747686]">By {d.reviewedBy}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-[#ECEEF0] text-[#434655]">
                            {d.accessPermission}
                          </span>
                          <div>
                            <button
                              type="button"
                              onClick={() => setViewerDocId(d.id)}
                              className="text-[11px] font-bold text-[#0037B0] hover:underline inline-flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" /> Open Sheet
                            </button>
                          </div>
                        </td>
                        {isPmcOrAdmin && (
                          <td className="py-3 px-3 text-right space-x-1 space-y-1">
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  reviewProjectDocument(d.id, "A", "Approved for construction");
                                  promoteCdeState("document", d.id, "Published", "A1");
                                }}
                                className="px-2 py-1 rounded bg-[#DCFCE7] text-[#14532D] font-bold text-[10px]"
                              >
                                A · Publish (A1)
                              </button>{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  reviewProjectDocument(d.id, "B", "Approved for construction");
                                  promoteCdeState("document", d.id, "Shared", "S3");
                                }}
                                className="px-2 py-1 rounded bg-[#E0F2FE] text-[#0369A1] font-bold text-[10px]"
                              >
                                B · Share
                              </button>{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  reviewProjectDocument(d.id, "C", "For approval");
                                  promoteCdeState("document", d.id, "WIP", "S0");
                                }}
                                className="px-2 py-1 rounded bg-[#FEF3C7] text-[#78350F] font-bold text-[10px]"
                              >
                                C · Revise
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Tab 2: Formal Project Mail (Folder 03_04) */}
        {activeTab === "mail" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#434655]">
                Auditable contractual correspondence, transmittals, early warnings, and SLA-tracked notices across Organizations.
              </p>
              {currentUser.role !== "client" && (
                <button
                  type="button"
                  onClick={() => setShowAddMail(true)}
                  className="px-3 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Compose Mail / Transmittal
                </button>
              )}
            </div>

            <div className="space-y-3">
              {visibleMail.map((m) => {
                const overdue = Boolean(
                  m.status === "Open" && m.responseDueDate && m.responseDueDate < todayIso
                );
                return (
                  <div
                    key={m.id}
                    className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular font-bold text-xs text-[#0037B0]">
                          {m.mailNo}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[11px] font-bold">
                          {m.mailType}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            m.status === "Closed" || m.status === "Responded"
                              ? "bg-[#DCFCE7] text-[#15803D]"
                              : overdue
                                ? "bg-[#FFDAD6] text-[#BA1A1A]"
                                : "bg-[#FEF3C7] text-[#B45309]"
                          }`}
                        >
                          {overdue ? `SLA Overdue · ${m.status}` : m.status}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[#434655]">
                        Sent {m.sentDate}
                        {m.responseDueDate ? ` · Due ${m.responseDueDate}` : ""}
                      </span>
                    </div>
                    <h3 className="font-headline font-bold text-sm text-[#191C1E]">
                      {m.subject}
                    </h3>
                    <div className="text-[11px] text-[#434655]">
                      From: <strong>{m.senderOrg}</strong> → To: <strong>{m.recipientOrg}</strong>
                      {m.linkedWbsPath ? ` · WBS: ${m.linkedWbsPath}` : ""}
                    </div>
                    <p className="text-xs text-[#191C1E] bg-[#F7F9FB] p-2.5 rounded border border-[#ECEEF0]">
                      {m.bodySummary}
                    </p>
                    {m.responseSummary && (
                      <div className="text-xs text-[#14532D] bg-[#F0FDF4] p-2.5 rounded border border-[#BBF7D0]">
                        <strong>Official Response ({m.respondedAt}):</strong> {m.responseSummary}
                      </div>
                    )}
                    {m.status === "Open" && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTargetId(m.id);
                            setReplyText("");
                          }}
                          className="px-3 py-1 rounded bg-[#0037B0] text-white text-[11px] font-bold"
                        >
                          Log Formal Response
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Add Document Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleAdd}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-lg">Register Project Document</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Document No. (e.g. PRJ01-STR-DWG-0027)"
                value={docNo}
                onChange={(e) => setDocNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
              />
              <input
                required
                placeholder="Document Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {DOC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                placeholder="Discipline"
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Revision (e.g. Rev-A)"
                value={revisionNo}
                onChange={(e) => setRevisionNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={cdeState}
                onChange={(e) => setCdeState(e.target.value as CdeState)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {(Object.keys(CDE_STATE_META) as CdeState[]).map((st) => (
                  <option key={st} value={st}>
                    {CDE_STATE_META[st].code} · {st}
                  </option>
                ))}
              </select>
              <select
                value={suitabilityCode}
                onChange={(e) => setSuitabilityCode(e.target.value as SuitabilityCode)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {(Object.keys(SUITABILITY_CODE_LABELS) as SuitabilityCode[]).map((code) => (
                  <option key={code} value={code}>
                    {SUITABILITY_CODE_LABELS[code]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                placeholder="Transmittal No."
                value={transmittalNo}
                onChange={(e) => setTransmittalNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="date"
                value={reviewDueDate}
                onChange={(e) => setReviewDueDate(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <select
                value={accessPermission}
                onChange={(e) =>
                  setAccessPermission(
                    e.target.value as ProjectDocumentRecord["accessPermission"]
                  )
                }
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Contractor">Access: Contractor</option>
                <option value="Client">Access: Client + Contractor + PMC</option>
                <option value="PMC only">Access: PMC only</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                placeholder="Validity / Expiry Date"
                value={validityExpiryDate}
                onChange={(e) => setValidityExpiryDate(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Linked RFI Number (optional)"
                value={linkedRfiNumber}
                onChange={(e) => setLinkedRfiNumber(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>

            <div className="p-3 rounded-[6px] border border-dashed border-[#0037B0] bg-[#F7F9FB]">
              <label className="text-xs font-bold text-[#191C1E] flex items-center gap-1.5 mb-1">
                <Upload className="w-3.5 h-3.5 text-[#0037B0]" />
                Attach 2D Blueprint PDF or Drawing Sheet (PNG/JPG/SVG for Pin-Drop Viewer)
              </label>
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => setSheetFile(e.target.files?.[0] ?? null)}
                className="text-xs"
              />
            </div>

            <DynamicModuleFields
              moduleNo={3}
              projectType={project.projectType ?? "commercial"}
              values={extraData}
              onChange={setExtraData}
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingSheet}
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold disabled:opacity-60"
              >
                {uploadingSheet ? "Uploading Sheet..." : "Submit Document"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Compose Formal Mail Modal */}
      {showAddMail && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleAddMail}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-lg w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-base">
                Send Formal Project Mail (03_04)
              </h2>
              <button type="button" onClick={() => setShowAddMail(false)}>
                <X className="w-4 h-4 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Mail Ref (e.g. LTR/APX/2026/099)"
                value={mailNo}
                onChange={(e) => setMailNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
              />
              <select
                value={mailType}
                onChange={(e) => setMailType(e.target.value as ProjectMailType)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                {(
                  [
                    "Contractual Notice",
                    "Transmittal",
                    "Instruction",
                    "Query",
                    "General Letter",
                  ] as ProjectMailType[]
                ).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              placeholder="Subject"
              value={mailSubject}
              onChange={(e) => setMailSubject(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Recipient Organization"
                value={recipientOrg}
                onChange={(e) => setRecipientOrg(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="date"
                value={responseDueDate}
                onChange={(e) => setResponseDueDate(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              placeholder="Linked WBS Path (optional)"
              value={mailWbsPath}
              onChange={(e) => setMailWbsPath(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <textarea
              required
              rows={3}
              placeholder="Correspondence body / summary"
              value={mailBody}
              onChange={(e) => setMailBody(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddMail(false)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Transmit Formal Mail
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Respond to Mail Modal */}
      {replyTargetId && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-3">
            <h3 className="font-headline font-bold text-base">Record Official Mail Response</h3>
            <textarea
              rows={3}
              placeholder="Official response / resolution summary..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplyTargetId(null)}
                className="px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!replyText.trim()) return;
                  respondProjectMail(replyTargetId, replyText.trim(), "Closed");
                  setReplyTargetId(null);
                }}
                className="px-3.5 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Send &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}
    </WebShell>
  );
}

export default function DocumentManagementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#434655]">Loading Document CDE...</div>}>
      <DocumentManagementInner id={id} />
    </Suspense>
  );
}
