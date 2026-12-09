"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronRight, FileUp, Link2, Lock } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ByolClauseModal } from "@/components/ByolClauseModal";
import { useApp } from "@/lib/store/AppContext";
import { JurisdictionalCodeClause } from "@/lib/modules/types";

const PUBLISHERS = ["BIS", "ICC", "BSI", "ASTM", "ASHRAE", "NFPA", "ISO", "IRC / MoRTH"];

export default function ByolStandardsVaultPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    currentUser,
    currentOrg,
    byolDocuments,
    byolClauseAnchors,
    codeClauses,
    addByolDocument,
    addByolClauseAnchor,
  } = useApp();

  const project = projects.find((p) => p.id === id);

  const [publisher, setPublisher] = useState("BIS");
  const [standardCode, setStandardCode] = useState("");
  const [editionYear, setEditionYear] = useState("2024");
  const [licenseReference, setLicenseReference] = useState("");
  const [licensedSeats, setLicensedSeats] = useState("10");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [anchorDocId, setAnchorDocId] = useState(byolDocuments[0]?.id ?? "");
  const [anchorClauseId, setAnchorClauseId] = useState(codeClauses[0]?.id ?? "");
  const [pageNumber, setPageNumber] = useState("1");
  const [sectionLabel, setSectionLabel] = useState("");
  const [previewClause, setPreviewClause] = useState<JurisdictionalCodeClause | null>(null);

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const orgDocs = byolDocuments.filter(
    (d) =>
      currentUser.role === "admin" ||
      d.organizationId === currentOrg?.id ||
      d.organizationId === "org-qc"
  );

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!standardCode.trim() || !licenseReference.trim()) return;
    setUploading(true);
    try {
      await addByolDocument({
        organizationId: currentOrg?.id ?? "org-qc",
        publisher,
        standardCode: standardCode.trim(),
        editionYear: editionYear.trim(),
        licenseReference: licenseReference.trim(),
        licensedSeats: Number(licensedSeats) || 1,
        uploadedBy: currentUser.id,
        file: pdfFile ?? undefined,
      });
      setStandardCode("");
      setLicenseReference("");
      setPdfFile(null);
    } finally {
      setUploading(false);
    }
  };

  const handlePinAnchor = (e: React.FormEvent) => {
    e.preventDefault();
    const docId = anchorDocId || orgDocs[0]?.id;
    if (!docId || !anchorClauseId) return;
    addByolClauseAnchor({
      byolDocumentId: docId,
      clauseId: anchorClauseId,
      pageNumber: Number(pageNumber) || 1,
      sectionLabel: sectionLabel.trim() || undefined,
    });
    setSectionLabel("");
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href={`/projects/${id}/documents`} className="hover:text-[#0037B0]">
            Module 3: Documents
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">BYOL Standards Vault</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-headline font-bold text-[24px] text-[#191C1E]">
              BYOL (Bring Your Own License) Standards Vault
            </h1>
            <p className="text-sm text-[#434655]">
              Upload licensed standards PDFs into your organization&apos;s private bucket (`byol-standards-vault`) and pin exact clause pages for field inspectors.
            </p>
          </div>
          <Link
            href={`/projects/${id}/documents`}
            className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#191C1E]"
          >
            Back to Document Register
          </Link>
        </div>

        <div className="p-3 rounded-[8px] bg-[#E0E1F4]/60 border border-[#C4C5D7] text-xs text-[#191C1E] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#0037B0] shrink-0" />
          Copyright Compliance: Files are encrypted and stored under org-isolated RLS (`{currentOrg?.id}/...`). Users outside your organization cannot access licensed PDFs.
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upload Licensed Standard */}
          <form
            onSubmit={handleUpload}
            className="bg-white border border-[#C4C5D7] rounded-[8px] p-5 space-y-3"
          >
            <h2 className="font-headline font-bold text-base text-[#191C1E] flex items-center gap-2">
              <FileUp className="w-4 h-4 text-[#0037B0]" />
              Register Org-Licensed Standard PDF
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">Publisher</label>
                <select
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
                >
                  {PUBLISHERS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">Edition Year</label>
                <input
                  required
                  value={editionYear}
                  onChange={(e) => setEditionYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
            </div>
            <input
              required
              placeholder="Standard Code (e.g. IBC 2024, IS 456:2000, BS EN 13670)"
              value={standardCode}
              onChange={(e) => setStandardCode(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Enterprise License Ref"
                value={licenseReference}
                onChange={(e) => setLicenseReference(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm font-mono-tabular"
              />
              <input
                type="number"
                min={1}
                placeholder="Licensed Seats"
                value={licensedSeats}
                onChange={(e) => setLicensedSeats(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">
                Licensed PDF File (Optional offline / required for viewer)
              </label>
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-[#434655]"
              />
            </div>
            <button
              type="submit"
              disabled={uploading}
              className="w-full py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold disabled:opacity-60"
            >
              {uploading ? "Uploading to Private Vault..." : "Register Standard in Vault"}
            </button>
          </form>

          {/* Pin Clause Anchor */}
          <form
            onSubmit={handlePinAnchor}
            className="bg-white border border-[#C4C5D7] rounded-[8px] p-5 space-y-3"
          >
            <h2 className="font-headline font-bold text-base text-[#191C1E] flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#006A63]" />
              Pin Jurisdictional Clause Anchor (#page)
            </h2>
            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">
                Licensed Document
              </label>
              <select
                value={anchorDocId || orgDocs[0]?.id || ""}
                onChange={(e) => setAnchorDocId(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                {orgDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.publisher} · {d.standardCode} ({d.licenseReference})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">
                Jurisdictional Code Clause
              </label>
              <select
                value={anchorClauseId}
                onChange={(e) => setAnchorClauseId(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                {codeClauses.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    [{cl.regionProfile}] {cl.codeFamily} {cl.clauseNumber} — {cl.clauseTitle}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">PDF Page #</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={pageNumber}
                  onChange={(e) => setPageNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">Section Label</label>
                <input
                  placeholder="e.g. Cl. 13.3 Slump & Formwork"
                  value={sectionLabel}
                  onChange={(e) => setSectionLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-[6px] bg-[#006A63] text-white text-xs font-bold"
            >
              Save Clause Page Anchor
            </button>
          </form>
        </div>

        {/* Registered Licensed PDFs & Anchors */}
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-hidden">
          <div className="p-4 border-b border-[#E0E2EC]">
            <h2 className="font-headline font-bold text-sm text-[#191C1E]">
              Organization Standards Library ({orgDocs.length})
            </h2>
          </div>
          <div className="divide-y divide-[#E0E2EC]">
            {orgDocs.map((d) => {
              const anchors = byolClauseAnchors.filter((a) => a.byolDocumentId === d.id);
              return (
                <div key={d.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[11px] font-bold mr-2">
                        {d.publisher}
                      </span>
                      <span className="font-bold text-sm text-[#191C1E]">
                        {d.standardCode} · Ed. {d.editionYear}
                      </span>
                    </div>
                    <div className="font-mono-tabular text-xs text-[#434655]">
                      License: {d.licenseReference} · Seats: {d.licensedSeats}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#747686]">
                    Bucket Path: byol-standards-vault/{d.storagePath}
                  </div>
                  {anchors.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {anchors.map((a) => {
                        const clause = codeClauses.find((c) => c.id === a.clauseId);
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => clause && setPreviewClause(clause)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F2F4F6] hover:bg-[#E0E1F4] text-xs font-bold text-[#0037B0]"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            {clause ? `${clause.codeFamily} ${clause.clauseNumber}` : a.clauseId} · p.{a.pageNumber}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <ByolClauseModal
        clause={previewClause}
        projectId={id}
        onClose={() => setPreviewClause(null)}
      />
    </WebShell>
  );
}
