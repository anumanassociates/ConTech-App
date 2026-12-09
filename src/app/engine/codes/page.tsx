"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, ShieldAlert } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import { RegionProfile } from "@/lib/types";
import { REGION_PROFILES } from "@/lib/global/regions";

export default function EngineCodesCrosswalkPage() {
  const {
    codeClauses,
    crosswalkRules,
    classificationNodes,
    templates,
    addCodeClause,
    addCrosswalkRule,
  } = useApp();

  const [regionFilter, setRegionFilter] = useState<RegionProfile | "all">("all");
  const [showAddClause, setShowAddClause] = useState(false);
  const [showAddRule, setShowAddRule] = useState(false);

  // Add Clause state
  const [regionProfile, setRegionProfile] = useState<RegionProfile>("gcc");
  const [jurisdictionCode, setJurisdictionCode] = useState("AE-DU");
  const [codeFamily, setCodeFamily] = useState("");
  const [clauseNumber, setClauseNumber] = useState("");
  const [clauseTitle, setClauseTitle] = useState("");
  const [testingStandard, setTestingStandard] = useState("");
  const [acceptanceSummary, setAcceptanceSummary] = useState("");

  // Add Crosswalk Rule state
  const [ruleClsId, setRuleClsId] = useState(classificationNodes[0]?.id ?? "");
  const [ruleClauseId, setRuleClauseId] = useState(codeClauses[0]?.id ?? "");
  const [rulePointType, setRulePointType] = useState<"Hold" | "Witness" | "Review">("Hold");
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [requiresMar, setRequiresMar] = useState(true);
  const [ruleTplId, setRuleTplId] = useState("");

  const visibleClauses = useMemo(
    () =>
      regionFilter === "all"
        ? codeClauses
        : codeClauses.filter((c) => c.regionProfile === regionFilter),
    [codeClauses, regionFilter]
  );

  const handleSaveClause = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeFamily.trim() || !clauseNumber.trim() || !clauseTitle.trim()) return;
    addCodeClause({
      regionProfile,
      jurisdictionCode: jurisdictionCode.trim(),
      codeFamily: codeFamily.trim(),
      clauseNumber: clauseNumber.trim(),
      clauseTitle: clauseTitle.trim(),
      testingStandard: testingStandard.trim() || undefined,
      acceptanceSummary: acceptanceSummary.trim() || undefined,
    });
    setCodeFamily("");
    setClauseNumber("");
    setClauseTitle("");
    setShowAddClause(false);
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleClsId || !ruleClauseId) return;
    addCrosswalkRule({
      classificationNodeId: ruleClsId,
      clauseId: ruleClauseId,
      pointType: rulePointType,
      requiresAuthoritySignoff: requiresAuth,
      requiresMarApproval: requiresMar,
      checklistTemplateId: ruleTplId || undefined,
    });
    setShowAddRule(false);
  };

  return (
    <WebShell>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href="/engine" className="hover:text-[#0037B0]">
            Engine
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">Jurisdictional Codes &amp; Crosswalk Rules</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-headline font-bold text-[24px] text-[#191C1E]">
              Jurisdictional Code Registry &amp; Crosswalk Matrix
            </h1>
            <p className="text-sm text-[#434655]">
              Stores copyright-safe clause metadata (edition, clause index, tolerances) and connects classifications to Authority Hold &amp; MAR gates.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAddClause((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#0037B0] text-[#0037B0] text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Add Code Clause
            </button>
            <button
              type="button"
              onClick={() => setShowAddRule((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Add Crosswalk Rule
            </button>
          </div>
        </div>

        <div className="p-3 rounded-[8px] bg-[#E0F2FE]/60 border border-[#7DD3FC] text-xs text-[#0C4A6E] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          Copyright-Safe Notice: Only structured standard references and acceptance numbers are registered here. Full licensed standards text lives solely inside your organization&apos;s private BYOL Vault.
        </div>

        {showAddClause && (
          <form
            onSubmit={handleSaveClause}
            className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={regionProfile}
                onChange={(e) => setRegionProfile(e.target.value as RegionProfile)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                {(Object.keys(REGION_PROFILES) as RegionProfile[]).map((k) => (
                  <option key={k} value={k}>
                    {REGION_PROFILES[k].label}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Jurisdiction (e.g. AE-DU, IN-NAT, US-IBC)"
                value={jurisdictionCode}
                onChange={(e) => setJurisdictionCode(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm font-mono-tabular"
              />
              <input
                required
                placeholder="Code Family (e.g. SBC 301, ACI 318)"
                value={codeFamily}
                onChange={(e) => setCodeFamily(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                required
                placeholder="Clause # (e.g. §26.5 / Cl. 13.3)"
                value={clauseNumber}
                onChange={(e) => setClauseNumber(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm font-mono-tabular"
              />
              <input
                required
                placeholder="Clause Title"
                value={clauseTitle}
                onChange={(e) => setClauseTitle(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <input
                placeholder="Testing Standard (e.g. ASTM C39)"
                value={testingStandard}
                onChange={(e) => setTestingStandard(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
            </div>
            <input
              placeholder="Numeric Acceptance Criteria Summary"
              value={acceptanceSummary}
              onChange={(e) => setAcceptanceSummary(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddClause(false)}
                className="px-3 py-1.5 rounded border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#0037B0] text-white text-xs font-bold"
              >
                Save Code Clause
              </button>
            </div>
          </form>
        )}

        {showAddRule && (
          <form
            onSubmit={handleSaveRule}
            className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={ruleClsId}
                onChange={(e) => setRuleClsId(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                {classificationNodes.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.standard}] {c.code} · {c.title}
                  </option>
                ))}
              </select>
              <select
                value={ruleClauseId}
                onChange={(e) => setRuleClauseId(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                {codeClauses.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    [{cl.regionProfile}] {cl.codeFamily} {cl.clauseNumber}
                  </option>
                ))}
              </select>
              <select
                value={rulePointType}
                onChange={(e) =>
                  setRulePointType(e.target.value as "Hold" | "Witness" | "Review")
                }
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                <option value="Hold">Hold Point</option>
                <option value="Witness">Witness Point</option>
                <option value="Review">Review Only</option>
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
              <label className="flex items-center gap-2 text-xs font-bold text-[#191C1E]">
                <input
                  type="checkbox"
                  checked={requiresAuth}
                  onChange={(e) => setRequiresAuth(e.target.checked)}
                />
                Enforce Authority Witness Sign-Off Gate
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-[#191C1E]">
                <input
                  type="checkbox"
                  checked={requiresMar}
                  onChange={(e) => setRequiresMar(e.target.checked)}
                />
                Require Approved MAR / Submittal Before IR/WIR
              </label>
              <select
                value={ruleTplId}
                onChange={(e) => setRuleTplId(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="">Optional Linked ITP Form Template...</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.discipline} · {t.activityName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddRule(false)}
                className="px-3 py-1.5 rounded border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#006A63] text-white text-xs font-bold"
              >
                Save Crosswalk Rule
              </button>
            </div>
          </form>
        )}

        {/* Code Clauses Table */}
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-hidden">
          <div className="p-4 border-b border-[#E0E2EC] flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setRegionFilter("all")}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-bold ${
                regionFilter === "all"
                  ? "bg-[#0037B0] text-white"
                  : "bg-[#F2F4F6] text-[#434655]"
              }`}
            >
              All Regions ({codeClauses.length})
            </button>
            {(Object.keys(REGION_PROFILES) as RegionProfile[]).map((rk) => (
              <button
                key={rk}
                type="button"
                onClick={() => setRegionFilter(rk)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-bold ${
                  regionFilter === rk
                    ? "bg-[#0037B0] text-white"
                    : "bg-[#F2F4F6] text-[#434655]"
                }`}
              >
                {REGION_PROFILES[rk].shortLabel}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F2F4F6] text-[#434655] font-bold">
                <tr>
                  <th className="p-3">Region / Jur.</th>
                  <th className="p-3">Code &amp; Clause</th>
                  <th className="p-3">Requirement Title</th>
                  <th className="p-3">Test Standard</th>
                  <th className="p-3">Acceptance Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E0E2EC]">
                {visibleClauses.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F7F9FB]">
                    <td className="p-3 font-mono-tabular font-bold text-[#006A63]">
                      {c.regionProfile} / {c.jurisdictionCode}
                    </td>
                    <td className="p-3 font-mono-tabular font-bold text-[#191C1E]">
                      {c.codeFamily} · {c.clauseNumber}
                    </td>
                    <td className="p-3 text-[#191C1E] font-medium">{c.clauseTitle}</td>
                    <td className="p-3 font-mono-tabular text-[#434655]">
                      {c.testingStandard ?? "—"}
                    </td>
                    <td className="p-3 text-[#434655]">{c.acceptanceSummary ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Crosswalk Matrix */}
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-hidden">
          <div className="p-4 border-b border-[#E0E2EC]">
            <h2 className="font-headline font-bold text-sm text-[#191C1E]">
              Active Crosswalk Matrix ({crosswalkRules.length} Rules)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F2F4F6] text-[#434655] font-bold">
                <tr>
                  <th className="p-3">Classification Node</th>
                  <th className="p-3">Mapped Jurisdictional Clause</th>
                  <th className="p-3">Point Type</th>
                  <th className="p-3">Authority Witness Gate</th>
                  <th className="p-3">MAR Pre-Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E0E2EC]">
                {crosswalkRules.map((rule) => {
                  const cls = classificationNodes.find((n) => n.id === rule.classificationNodeId);
                  const cl = codeClauses.find((c) => c.id === rule.clauseId);
                  return (
                    <tr key={rule.id} className="hover:bg-[#F7F9FB]">
                      <td className="p-3">
                        <span className="font-mono-tabular font-bold text-[#0037B0]">
                          {cls?.code ?? rule.classificationNodeId}
                        </span>{" "}
                        <span className="text-[#434655]">{cls?.title}</span>
                      </td>
                      <td className="p-3 font-mono-tabular">
                        {cl ? `${cl.codeFamily} ${cl.clauseNumber}` : rule.clauseId}
                      </td>
                      <td className="p-3 font-bold">{rule.pointType}</td>
                      <td className="p-3">
                        {rule.requiresAuthoritySignoff ? (
                          <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-bold">
                            Required
                          </span>
                        ) : (
                          "Standard"
                        )}
                      </td>
                      <td className="p-3">
                        {rule.requiresMarApproval ? (
                          <span className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-bold">
                            MAR Required
                          </span>
                        ) : (
                          "Optional"
                        )}
                      </td>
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
