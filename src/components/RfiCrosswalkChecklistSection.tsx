"use client";

import React from "react";
import { AlertTriangle, BookOpen, CheckCircle2, ShieldAlert } from "lucide-react";
import { resolveCrosswalkForWbs } from "@/lib/global/codesCatalog";
import { useApp } from "@/lib/store/AppContext";
import { ChecklistAnswer, ChecklistTemplate, Project } from "@/lib/types";
import { evaluateMarGateForWbs } from "@/lib/workflow";

interface RfiCrosswalkChecklistSectionProps {
  project: Project;
  wbsNodeId: string;
  discipline: string;
  isInfoRequest: boolean;
  templateId: string;
  onTemplateChange: (tpl: ChecklistTemplate | undefined) => void;
  checklistAnswers: ChecklistAnswer[];
  onAnswersChange: (answers: ChecklistAnswer[]) => void;
}

export function RfiCrosswalkChecklistSection({
  project,
  wbsNodeId,
  discipline,
  isInfoRequest,
  templateId,
  onTemplateChange,
  checklistAnswers,
  onAnswersChange,
}: RfiCrosswalkChecklistSectionProps) {
  const {
    templates,
    wbsClassificationMaps,
    classificationNodes,
    crosswalkRules,
    codeClauses,
    submittals,
  } = useApp();

  const crosswalk = resolveCrosswalkForWbs({
    wbsNodeId,
    regionProfile: project.regionProfile,
    wbsMaps: wbsClassificationMaps,
    classificationNodes,
    crosswalkRules,
    codeClauses,
  });

  const marGate = !isInfoRequest
    ? evaluateMarGateForWbs({
        project,
        wbsNodeId,
        wbsMaps: wbsClassificationMaps,
        crosswalkRules,
        submittals,
      })
    : null;

  const activeTemplate =
    templates.find((t) => t.id === templateId) ??
    templates.find((t) => t.discipline.toLowerCase() === discipline.toLowerCase()) ??
    templates[0];

  const ensureAnswersInitialized = (tpl: ChecklistTemplate): ChecklistAnswer[] =>
    tpl.items.map((item) => {
      const existing = checklistAnswers.find((a) => a.itemId === item.id);
      return (
        existing ?? {
          itemId: item.id,
          text: item.text,
          result: "Pass",
          remarks: "",
          photoAttached: false,
          measuredValue: "",
        }
      );
    });

  const handleSelectTpl = (nextId: string) => {
    const nextTpl = templates.find((t) => t.id === nextId);
    onTemplateChange(nextTpl);
    if (nextTpl) {
      onAnswersChange(ensureAnswersInitialized(nextTpl));
    }
  };

  const updateAnswer = (itemId: string, patch: Partial<ChecklistAnswer>) => {
    const base = activeTemplate ? ensureAnswersInitialized(activeTemplate) : checklistAnswers;
    onAnswersChange(
      base.map((a) => (a.itemId === itemId ? { ...a, ...patch } : a))
    );
  };

  return (
    <div className="space-y-3">
      {/* Crosswalk & Regional Compliance Banner */}
      {(crosswalk.mappedClassifications.length > 0 || crosswalk.clauses.length > 0) && (
        <div className="p-3 rounded-[6px] bg-[#EEF2FF] border border-[#C7D2FE] space-y-1.5 text-xs">
          <div className="font-bold text-[#0037B0] flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            WBS Classification &amp; Code Crosswalk ({project.regionProfile ?? "india"})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {crosswalk.mappedClassifications.map((c) => (
              <span
                key={c.id}
                className="px-2 py-0.5 rounded bg-white border border-[#C4C5D7] font-mono-tabular font-bold text-[11px] text-[#191C1E]"
              >
                {c.code} · {c.title}
              </span>
            ))}
            {crosswalk.clauses.map((cl) => (
              <span
                key={cl.id}
                className="px-2 py-0.5 rounded bg-[#E0E1F4] font-mono-tabular font-bold text-[11px] text-[#0037B0]"
              >
                {cl.codeFamily} {cl.clauseNumber}
              </span>
            ))}
            {crosswalk.requiresAuthoritySignoff && project.authorityHoldGating && (
              <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-bold text-[11px] inline-flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                Authority Witness Gate Active
              </span>
            )}
          </div>
        </div>
      )}

      {/* MAR Pre-Approval Readiness Banner */}
      {marGate && marGate.required && (
        <div
          className={`p-3 rounded-[6px] border text-xs flex items-center gap-2 ${
            marGate.satisfied
              ? "bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]"
              : marGate.blocking
              ? "bg-[#FFDAD6] border-[#FCA5A5] text-[#93000A] font-bold"
              : "bg-[#FEF3C7] border-[#FDE68A] text-[#78350F]"
          }`}
        >
          {marGate.satisfied ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                MAR Verified:{" "}
                <strong className="font-mono-tabular">
                  {marGate.approvedMar?.submittalNumber}
                </strong>{" "}
                ({marGate.approvedMar?.status})
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{marGate.message}</span>
            </>
          )}
        </div>
      )}

      {/* ITP Checklist & Measurement Parameters */}
      {!isInfoRequest && templates.length > 0 && (
        <div className="p-3.5 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#191C1E]">
              ITP Checklist &amp; Measurement Tolerances
            </label>
            <select
              value={activeTemplate?.id ?? ""}
              onChange={(e) => handleSelectTpl(e.target.value)}
              className="px-2.5 py-1 rounded border border-[#C4C5D7] bg-white text-xs font-bold"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.discipline} · {t.activityName} ({t.pointType})
                </option>
              ))}
            </select>
          </div>

          {activeTemplate && (
            <div className="space-y-2">
              {activeTemplate.items.map((item, idx) => {
                const ans = checklistAnswers.find((a) => a.itemId === item.id);
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded bg-white border border-[#E0E2EC] space-y-1.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#191C1E]">
                        {idx + 1}. {item.text}
                        {item.required && <span className="text-[#BA1A1A] ml-1">*</span>}
                      </span>
                      <select
                        value={ans?.result ?? "Pass"}
                        onChange={(e) =>
                          updateAnswer(item.id, {
                            result: e.target.value as ChecklistAnswer["result"],
                          })
                        }
                        className="px-2 py-1 rounded border border-[#C4C5D7] text-[11px] font-bold bg-[#F7F9FB]"
                      >
                        <option value="Pass">Pass</option>
                        <option value="Fail">Fail</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </div>
                    {(item.acceptanceCriteria || item.standardRef) && (
                      <div className="text-[11px] font-mono-tabular text-[#006A63]">
                        {item.standardRef ? `Ref: ${item.standardRef}` : ""}{" "}
                        {item.acceptanceCriteria ? `· Criteria: ${item.acceptanceCriteria}` : ""}
                      </div>
                    )}
                    {item.dataType && item.dataType !== "check" && (
                      <div className="flex items-center gap-2">
                        <input
                          type={item.dataType === "number" ? "number" : "text"}
                          step="any"
                          placeholder={`Measured value${item.unit ? ` (${item.unit})` : ""}`}
                          value={ans?.measuredValue ?? ""}
                          onChange={(e) =>
                            updateAnswer(item.id, { measuredValue: e.target.value })
                          }
                          className="w-48 px-2 py-1 rounded border border-[#C4C5D7] text-xs font-mono-tabular"
                        />
                        {item.unit && (
                          <span className="text-[11px] font-mono-tabular font-bold text-[#434655]">
                            {item.unit}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
