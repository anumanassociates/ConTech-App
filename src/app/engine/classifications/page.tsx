"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Link2, Plus, Trash2 } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import { ClassificationStandardKey } from "@/lib/modules/types";
import { CLASSIFICATION_STANDARD_LABELS } from "@/lib/global/regions";
import { resolveCrosswalkForWbs } from "@/lib/global/codesCatalog";

export default function EngineClassificationsPage() {
  const {
    projects,
    wbsNodes,
    classificationNodes,
    wbsClassificationMaps,
    crosswalkRules,
    codeClauses,
    addClassificationNode,
    mapWbsToClassification,
    unmapWbsClassification,
  } = useApp();

  const [standardFilter, setStandardFilter] = useState<ClassificationStandardKey | "all">("all");
  const [search, setSearch] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? "");
  const [selectedWbsId, setSelectedWbsId] = useState<string>("");
  const [selectedClsId, setSelectedClsId] = useState<string>("");

  const [showAdd, setShowAdd] = useState(false);
  const [newStd, setNewStd] = useState<ClassificationStandardKey>("csi_masterformat");
  const [newCode, setNewCode] = useState("");
  const [newTitle, setNewTitle] = useState("");

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0];
  const projectWbs = useMemo(
    () =>
      wbsNodes
        .filter((n) => n.projectId === (activeProject?.id ?? ""))
        .sort((a, b) => a.code.localeCompare(b.code)),
    [wbsNodes, activeProject?.id]
  );

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classificationNodes.filter((n) => {
      if (standardFilter !== "all" && n.standard !== standardFilter) return false;
      if (!q) return true;
      return n.code.toLowerCase().includes(q) || n.title.toLowerCase().includes(q);
    });
  }, [classificationNodes, standardFilter, search]);

  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newTitle.trim()) return;
    addClassificationNode({
      standard: newStd,
      code: newCode.trim(),
      title: newTitle.trim(),
      level: 2,
    });
    setNewCode("");
    setNewTitle("");
    setShowAdd(false);
  };

  const handleMapWbs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWbsId || !selectedClsId) return;
    mapWbsToClassification({
      wbsNodeId: selectedWbsId,
      classificationNodeId: selectedClsId,
      isPrimary: true,
    });
  };

  const wbsPreview = useMemo(
    () =>
      selectedWbsId
        ? resolveCrosswalkForWbs({
            wbsNodeId: selectedWbsId,
            regionProfile: activeProject?.regionProfile,
            wbsMaps: wbsClassificationMaps,
            classificationNodes,
            crosswalkRules,
            codeClauses,
          })
        : null,
    [selectedWbsId, activeProject?.regionProfile, wbsClassificationMaps, classificationNodes, crosswalkRules, codeClauses]
  );

  return (
    <WebShell>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href="/engine" className="hover:text-[#0037B0]">
            Engine
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">Multi-Standard Classifications &amp; WBS Mapper</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-headline font-bold text-[24px] text-[#191C1E]">
              Classification Taxonomy &amp; WBS Crosswalk
            </h1>
            <p className="text-sm text-[#434655]">
              Decouples site WBS nodes from CSI MasterFormat, Uniclass 2015, CAWS/NRM &amp; CPWD/IS standards for global benchmarking.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            Add Classification Code
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAddNode}
            className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <select
              value={newStd}
              onChange={(e) => setNewStd(e.target.value as ClassificationStandardKey)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
            >
              {(Object.keys(CLASSIFICATION_STANDARD_LABELS) as ClassificationStandardKey[]).map((k) => (
                <option key={k} value={k}>
                  {CLASSIFICATION_STANDARD_LABELS[k]}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Code (e.g. 09 29 00 / Pr_30)"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm font-mono-tabular"
            />
            <input
              required
              placeholder="Classification Title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-[6px] bg-[#006A63] text-white text-xs font-bold"
            >
              Save Code
            </button>
          </form>
        )}

        {/* WBS-to-Classification Mapper */}
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-headline font-bold text-base text-[#191C1E] flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#0037B0]" />
              Map Project WBS Node to Classification Standard
            </h2>
            <select
              value={activeProject?.id ?? ""}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setSelectedWbsId("");
              }}
              className="px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs font-bold bg-white"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name} ({p.regionProfile ?? "india"})
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleMapWbs} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              required
              value={selectedWbsId}
              onChange={(e) => setSelectedWbsId(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
            >
              <option value="">Select WBS Node...</option>
              {projectWbs.map((n) => (
                <option key={n.id} value={n.id}>
                  {"—".repeat(Math.max(0, n.depth - 1))} {n.code} {n.name} ({n.levelType})
                </option>
              ))}
            </select>

            <select
              required
              value={selectedClsId}
              onChange={(e) => setSelectedClsId(e.target.value)}
              className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
            >
              <option value="">Select Standard Classification...</option>
              {classificationNodes.map((c) => (
                <option key={c.id} value={c.id}>
                  [{c.standard}] {c.code} · {c.title}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
            >
              Link WBS Node &amp; Classification
            </button>
          </form>

          {wbsPreview && wbsPreview.mappedClassifications.length > 0 && (
            <div className="p-3 rounded-[6px] bg-[#F7F9FB] border border-[#E0E2EC] space-y-2">
              <div className="text-xs font-bold text-[#191C1E]">
                Active Crosswalk for Selected WBS Node:
              </div>
              <div className="flex flex-wrap gap-2">
                {wbsPreview.mappedClassifications.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#E0E1F4] text-[#0037B0] text-xs font-bold"
                  >
                    {c.code} · {c.title}
                    <button
                      type="button"
                      onClick={() => unmapWbsClassification(selectedWbsId, c.id)}
                      className="text-[#BA1A1A] hover:opacity-80"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              {wbsPreview.clauses.length > 0 && (
                <div className="text-xs text-[#434655]">
                  Mapped Clauses:{" "}
                  {wbsPreview.clauses.map((cl) => `${cl.codeFamily} ${cl.clauseNumber}`).join(" · ")}{" "}
                  {wbsPreview.requiresAuthoritySignoff && "· Authority Witness Required "}
                  {wbsPreview.requiresMarApproval && "· MAR Pre-Approval Required"}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Standard Catalog Table */}
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-hidden">
          <div className="p-4 border-b border-[#E0E2EC] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStandardFilter("all")}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-bold ${
                  standardFilter === "all"
                    ? "bg-[#0037B0] text-white"
                    : "bg-[#F2F4F6] text-[#434655]"
                }`}
              >
                All ({classificationNodes.length})
              </button>
              {(Object.keys(CLASSIFICATION_STANDARD_LABELS) as ClassificationStandardKey[]).map((std) => (
                <button
                  key={std}
                  type="button"
                  onClick={() => setStandardFilter(std)}
                  className={`px-3 py-1.5 rounded-[6px] text-xs font-bold ${
                    standardFilter === std
                      ? "bg-[#0037B0] text-white"
                      : "bg-[#F2F4F6] text-[#434655]"
                  }`}
                >
                  {CLASSIFICATION_STANDARD_LABELS[std]}
                </button>
              ))}
            </div>
            <input
              placeholder="Search classification code or title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs w-64"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F2F4F6] text-[#434655] font-bold">
                <tr>
                  <th className="p-3">Standard</th>
                  <th className="p-3">Code</th>
                  <th className="p-3">Classification Title</th>
                  <th className="p-3">Mapped WBS Nodes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E0E2EC]">
                {filteredNodes.map((node) => {
                  const mappedCount = wbsClassificationMaps.filter(
                    (m) => m.classificationNodeId === node.id
                  ).length;
                  return (
                    <tr key={node.id} className="hover:bg-[#F7F9FB]">
                      <td className="p-3 font-bold text-[#006A63]">{node.standard}</td>
                      <td className="p-3 font-mono-tabular font-bold text-[#191C1E]">
                        {node.code}
                      </td>
                      <td className="p-3 text-[#191C1E]">{node.title}</td>
                      <td className="p-3 font-mono-tabular text-[#434655]">{mappedCount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </WebShell>
  );
}
