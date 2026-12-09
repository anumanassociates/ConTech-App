"use client";

import React, { use, useState } from "react";
import { AlertTriangle, CheckCircle2, FileBadge, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import {
  resolveInitialWbsSelection,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { PermitStatus } from "@/lib/modules/types";

export default function PermitsNocPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    wbsNodes,
    permitsNoc,
    currentUser,
    currentOrg,
    addPermitNoc,
    updatePermitNocStatus,
  } = useApp();

  const project = projects.find((p) => p.id === id);

  const [showAdd, setShowAdd] = useState(false);
  const [permitCode, setPermitCode] = useState("");
  const [authorityName, setAuthorityName] = useState("");
  const [permitTitle, setPermitTitle] = useState("");
  const [applicationRef, setApplicationRef] = useState("");
  const [wbsSel, setWbsSel] = useState<WbsSelectionValue>(() =>
    resolveInitialWbsSelection(wbsNodes, id)
  );
  const [targetApprovalDate, setTargetApprovalDate] = useState("2026-12-30");
  const [expiryDate, setExpiryDate] = useState("2027-12-30");
  const [isCriticalPath, setIsCriticalPath] = useState(true);
  const [remarks, setRemarks] = useState("");

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const list = permitsNoc.filter(
    (p) => p.projectId === id && canUserSeeModuleRecord(p.contractorOrgId, currentUser)
  );
  const todayIso = new Date().toISOString().slice(0, 10);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorityName.trim() || !permitTitle.trim()) return;
    addPermitNoc({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      wbsNodeId: wbsSel.wbsNodeId || undefined,
      wbsPath: wbsSel.wbsPath || undefined,
      permitCode:
        permitCode.trim() || `NOC-${String(permitsNoc.length + 1).padStart(3, "0")}`,
      authorityName: authorityName.trim(),
      permitTitle: permitTitle.trim(),
      applicationRef: applicationRef.trim() || undefined,
      submittedDate: todayIso,
      targetApprovalDate: targetApprovalDate || undefined,
      expiryDate: expiryDate || undefined,
      isCriticalPath,
      status: "Applied",
      remarks: remarks.trim() || undefined,
      attachments: [],
      extraData: {},
    });
    setPermitCode("");
    setPermitTitle("");
    setApplicationRef("");
    setRemarks("");
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={16}
          subtitle="Regulatory Building Permits, Civil Defense NOCs, Utility Diversions & Critical-Path Expiry Tracking"
          actionLabel={currentUser.role !== "client" ? "Register Permit / NOC" : undefined}
          onAction={() => setShowAdd(true)}
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[11px] font-bold text-[#434655]">Total Clearances</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E]">{list.length}</div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[11px] font-bold text-[#434655]">Approved</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D]">
              {list.filter((p) => p.status === "Approved").length}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[11px] font-bold text-[#434655]">Critical Pending</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#BA1A1A]">
              {list.filter((p) => p.isCriticalPath && p.status !== "Approved").length}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3">
            <div className="text-[11px] font-bold text-[#434655]">Query / Expired</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#B45309]">
              {list.filter((p) => p.status === "Query Raised" || p.status === "Expired").length}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {list.map((perm) => (
            <div
              key={perm.id}
              className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular font-bold text-xs text-[#0037B0] flex items-center gap-1">
                    <FileBadge className="w-3.5 h-3.5" />
                    {perm.permitCode}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[11px] font-bold">
                    {perm.authorityName}
                  </span>
                  {perm.isCriticalPath && (
                    <span className="px-2 py-0.5 rounded bg-[#FFDAD6] text-[#93000A] text-[11px] font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Critical Path
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      perm.status === "Approved"
                        ? "bg-[#DCFCE7] text-[#15803D]"
                        : perm.status === "Expired" || perm.status === "Query Raised"
                        ? "bg-[#FFDAD6] text-[#BA1A1A]"
                        : "bg-[#FEF3C7] text-[#B45309]"
                    }`}
                  >
                    {perm.status}
                  </span>
                </div>
                <div className="font-headline font-bold text-base text-[#191C1E]">
                  {perm.permitTitle}
                </div>
                <div className="text-xs text-[#434655]">
                  {perm.applicationRef ? `Ref: ${perm.applicationRef} · ` : ""}
                  {perm.wbsPath ? `WBS: ${perm.wbsPath} · ` : ""}
                  {perm.targetApprovalDate ? `Target: ${perm.targetApprovalDate}` : ""}
                  {perm.expiryDate ? ` · Expires: ${perm.expiryDate}` : ""}
                </div>
                {perm.remarks && (
                  <p className="text-xs text-[#434655] italic">{perm.remarks}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {(["Applied", "Query Raised", "Approved", "Expired"] as PermitStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={perm.status === st}
                      onClick={() => updatePermitNocStatus(perm.id, st)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold border ${
                        perm.status === st
                          ? "bg-[#F2F4F6] text-[#747686] border-[#E0E2EC]"
                          : "bg-white text-[#191C1E] border-[#C4C5D7] hover:border-[#0037B0]"
                      }`}
                    >
                      {st === "Approved" && <CheckCircle2 className="w-3 h-3 text-[#15803D]" />}
                      {st}
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-bold text-lg text-[#191C1E]">
                Register Statutory Permit / NOC
              </h3>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Permit Code (e.g. NOC-DCD-01)"
                  value={permitCode}
                  onChange={(e) => setPermitCode(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm font-mono-tabular"
                />
                <input
                  required
                  placeholder="Authority (e.g. Dubai Civil Defense, MCGM, DEWA)"
                  value={authorityName}
                  onChange={(e) => setAuthorityName(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <input
                required
                placeholder="Permit / NOC Title"
                value={permitTitle}
                onChange={(e) => setPermitTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <WbsCascadingSelector
                wbsNodes={wbsNodes}
                projectId={id}
                value={wbsSel}
                onChange={setWbsSel}
              />
              <div className="grid grid-cols-3 gap-3">
                <input
                  placeholder="Application Ref #"
                  value={applicationRef}
                  onChange={(e) => setApplicationRef(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-mono-tabular"
                />
                <div>
                  <label className="block text-[10px] font-bold text-[#434655]">Target Approval</label>
                  <input
                    type="date"
                    value={targetApprovalDate}
                    onChange={(e) => setTargetApprovalDate(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-[#C4C5D7] text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#434655]">Expiry Date</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-[#C4C5D7] text-xs font-mono-tabular"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-[#191C1E]">
                <input
                  type="checkbox"
                  checked={isCriticalPath}
                  onChange={(e) => setIsCriticalPath(e.target.checked)}
                />
                Flag as Critical-Path Gate (feeds High-Priority Alerts)
              </label>
              <textarea
                rows={2}
                placeholder="Conditions / remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                >
                  Save Permit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WebShell>
  );
}
