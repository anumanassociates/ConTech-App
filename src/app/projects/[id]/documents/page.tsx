"use client";

import React, { use, useState } from "react";
import { X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { ProjectDocumentRecord } from "@/lib/modules/types";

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

export default function DocumentManagementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    projectDocuments,
    currentUser,
    currentOrg,
    addProjectDocument,
    reviewProjectDocument,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [catFilter, setCatFilter] = useState("All");
  const [showAdd, setShowAdd] = useState(false);

  const [docNo, setDocNo] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Drawing");
  const [discipline, setDiscipline] = useState("Structural");
  const [revisionNo, setRevisionNo] = useState("Rev-A");
  const [transmittalNo, setTransmittalNo] = useState("");
  const [reviewDueDate, setReviewDueDate] = useState("2026-12-20");
  const [validityExpiryDate, setValidityExpiryDate] = useState("");
  const [linkedRfiNumber, setLinkedRfiNumber] = useState("");
  const [accessPermission, setAccessPermission] =
    useState<ProjectDocumentRecord["accessPermission"]>("Contractor");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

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

  const docs = projectDocuments.filter(
    (d) =>
      d.projectId === id &&
      canUserSeeModuleRecord(d.contractorOrgId, currentUser, d.accessPermission) &&
      (catFilter === "All" || d.category === catFilter)
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    addProjectDocument({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      docNo: docNo.trim(),
      title: title.trim(),
      category,
      discipline,
      revisionNo,
      revisionDate: new Date().toISOString().slice(0, 10),
      status: "For approval",
      submittedBy: currentOrg?.name ?? `${currentUser.firstName} ${currentUser.lastName}`,
      submittedAt: new Date().toISOString().slice(0, 10),
      transmittalNo: transmittalNo || undefined,
      reviewDueDate: reviewDueDate || undefined,
      validityExpiryDate: validityExpiryDate || undefined,
      linkedRfiNumber: linkedRfiNumber || undefined,
      accessPermission,
      extraData,
    });
    setDocNo("");
    setTitle("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={3}
          actionLabel={currentUser.role !== "client" ? "Register Document" : undefined}
          onAction={() => setShowAdd(true)}
        />

        <div className="flex flex-wrap gap-2">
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

        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                <th className="py-2.5 px-3">Doc No. &amp; Rev</th>
                <th className="py-2.5 px-3">Title &amp; Category</th>
                <th className="py-2.5 px-3">Transmittal / Due</th>
                <th className="py-2.5 px-3">Review Code &amp; Status</th>
                <th className="py-2.5 px-3">Access</th>
                {isPmcOrAdmin && <th className="py-2.5 px-3 text-right">PMC Review</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF0]">
              {docs.map((d) => (
                <tr key={d.id} className="hover:bg-[#F7F9FB]">
                  <td className="py-3 px-3">
                    <div className="font-mono-tabular font-bold text-[#0037B0]">{d.docNo}</div>
                    <div className="text-[11px] text-[#434655]">{d.revisionNo}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#191C1E]">{d.title}</div>
                    <div className="text-[11px] text-[#434655]">
                      {d.category} · {d.discipline}
                      {d.linkedRfiNumber ? ` · Linked ${d.linkedRfiNumber}` : ""}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono-tabular text-[11px] text-[#434655]">
                    <div>{d.transmittalNo ?? "—"}</div>
                    <div>{d.reviewDueDate ? `Due ${d.reviewDueDate}` : ""}</div>
                    {d.validityExpiryDate && (
                      <div className="text-[#B45309]">Exp {d.validityExpiryDate}</div>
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
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#ECEEF0] text-[#434655]">
                      {d.accessPermission}
                    </span>
                  </td>
                  {isPmcOrAdmin && (
                    <td className="py-3 px-3 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() =>
                          reviewProjectDocument(d.id, "A", "Approved for construction")
                        }
                        className="px-2 py-1 rounded bg-[#DCFCE7] text-[#14532D] font-bold text-[10px]"
                      >
                        A · Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          reviewProjectDocument(d.id, "B", "Approved for construction")
                        }
                        className="px-2 py-1 rounded bg-[#E0F2FE] text-[#0369A1] font-bold text-[10px]"
                      >
                        B · Comments
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewProjectDocument(d.id, "C", "For approval")}
                        className="px-2 py-1 rounded bg-[#FEF3C7] text-[#78350F] font-bold text-[10px]"
                      >
                        C · Revise
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Submit Document
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
