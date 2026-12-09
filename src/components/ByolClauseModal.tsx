"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ExternalLink, Lock, X } from "lucide-react";
import { useApp } from "@/lib/store/AppContext";
import { getByolSignedUrl } from "@/lib/supabase/modulesRepository";
import { JurisdictionalCodeClause } from "@/lib/modules/types";

interface ByolClauseModalProps {
  clause: JurisdictionalCodeClause | null;
  projectId?: string;
  onClose: () => void;
}

export function ByolClauseModal({ clause, projectId, onClose }: ByolClauseModalProps) {
  const { byolDocuments, byolClauseAnchors, currentOrg, currentUser } = useApp();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);

  const anchor = clause
    ? byolClauseAnchors.find((a) => a.clauseId === clause.id)
    : undefined;
  const doc = anchor
    ? byolDocuments.find(
        (d) =>
          d.id === anchor.byolDocumentId &&
          (d.organizationId === currentOrg?.id || currentUser?.role === "admin" || d.organizationId === "org-qc")
      )
    : clause
    ? byolDocuments.find((d) =>
        d.standardCode.toLowerCase().includes(clause.codeFamily.split(":")[0].toLowerCase())
      )
    : undefined;

  useEffect(() => {
    let active = true;
    async function load() {
      if (!doc) {
        setSignedUrl(null);
        return;
      }
      if (doc.dataUrl) {
        setSignedUrl(doc.dataUrl);
        return;
      }
      setLoadingUrl(true);
      const url = await getByolSignedUrl(doc.storagePath);
      if (active) {
        setSignedUrl(url);
        setLoadingUrl(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [doc]);

  if (!clause) return null;

  const pageTarget = anchor?.pageNumber ? `#page=${anchor.pageNumber}` : "";
  const fullViewerUrl = signedUrl ? `${signedUrl}${pageTarget}` : null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-[#E0E2EC] flex items-start justify-between gap-3 bg-[#F7F9FB]">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#0037B0] font-mono-tabular">
              <BookOpen className="w-4 h-4" />
              {clause.codeFamily} · {clause.clauseNumber} ({clause.jurisdictionCode})
            </div>
            <h3 className="font-headline font-bold text-base text-[#191C1E] mt-0.5">
              {clause.clauseTitle}
            </h3>
            {clause.acceptanceSummary && (
              <p className="text-xs text-[#434655] mt-1">
                Target / Tolerance: {clause.acceptanceSummary}{" "}
                {clause.testingStandard ? `(${clause.testingStandard})` : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#747686] hover:text-[#191C1E]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 flex-1 overflow-y-auto space-y-3">
          {doc ? (
            <>
              <div className="p-3 rounded-[6px] bg-[#DCFCE7]/50 border border-[#86EFAC] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[#15803D]">
                    Org Licensed PDF Connected: {doc.publisher} · {doc.standardCode} ({doc.editionYear})
                  </span>
                  <div className="text-[11px] text-[#434655] font-mono-tabular">
                    License Ref: {doc.licenseReference} · Seats: {doc.licensedSeats}
                    {anchor ? ` · Pinned Page ${anchor.pageNumber} (${anchor.sectionLabel ?? ""})` : ""}
                  </div>
                </div>
                {fullViewerUrl && (
                  <a
                    href={fullViewerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#0037B0] text-white font-bold"
                  >
                    Open Signed PDF <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {loadingUrl ? (
                <div className="h-72 flex items-center justify-center text-xs text-[#434655]">
                  Generating time-bound private signed URL...
                </div>
              ) : fullViewerUrl ? (
                <iframe
                  title={`${clause.codeFamily} ${clause.clauseNumber}`}
                  src={fullViewerUrl}
                  className="w-full h-[55vh] rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6]"
                />
              ) : (
                <div className="p-6 rounded-[6px] border border-dashed border-[#C4C5D7] bg-[#F7F9FB] text-center space-y-2">
                  <Lock className="w-6 h-6 text-[#006A63] mx-auto" />
                  <p className="text-xs font-bold text-[#191C1E]">
                    Licensed PDF anchor registered at Page {anchor?.pageNumber ?? 1}
                  </p>
                  <p className="text-[11px] text-[#434655]">
                    Demo/Metadata placeholder ({doc.storagePath}). Upload your organization&apos;s licensed PDF in BYOL Standards Vault to render the embedded reader directly to Page {anchor?.pageNumber ?? 1}.
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="p-6 rounded-[6px] border border-dashed border-[#C4C5D7] bg-[#F7F9FB] text-center space-y-2">
              <Lock className="w-6 h-6 text-[#747686] mx-auto" />
              <div className="text-sm font-bold text-[#191C1E]">
                No Licensed BYOL PDF Anchored Yet for {clause.codeFamily}
              </div>
              <p className="text-xs text-[#434655] max-w-lg mx-auto">
                Anuman App does not distribute copyrighted code books. Upload your licensed {clause.codeFamily} PDF inside your organization&apos;s private BYOL Vault and pin clause {clause.clauseNumber}.
              </p>
              {projectId && (
                <Link
                  href={`/projects/${projectId}/documents/vault`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold mt-2"
                >
                  Open BYOL Standards Vault
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
