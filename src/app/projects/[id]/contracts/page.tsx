"use client";

import React, { use, useState } from "react";
import { X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { computeBoqAmount } from "@/lib/modules/calculations";

export default function ContractsBoqPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { projects, contractsBoq, currentUser, currentOrg, addContractBoqItem } = useApp();
  const project = projects.find((p) => p.id === id);

  const [showAdd, setShowAdd] = useState(false);
  const [contractNo, setContractNo] = useState("C-2026-01");
  const [contractTitle, setContractTitle] = useState("");
  const [contractType, setContractType] = useState("Item rate");
  const [contractValue, setContractValue] = useState("100000000");
  const [boqItemNo, setBoqItemNo] = useState("");
  const [description, setDescription] = useState("");
  const [unit, setUnit] = useState("cum");
  const [contractQty, setContractQty] = useState("100");
  const [rate, setRate] = useState("5000");
  const [variationOrderNo, setVariationOrderNo] = useState("");
  const [escalationClause, setEscalationClause] = useState("");
  const [eotSummary, setEotSummary] = useState("");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const items = contractsBoq.filter(
    (b) => b.projectId === id && canUserSeeModuleRecord(b.contractorOrgId, currentUser)
  );
  const totalBoqAmount = items.reduce((s, b) => s + b.amount, 0);
  const curSymbol = project.currency === "USD" ? "$" : "₹";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    addContractBoqItem({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      contractNo,
      contractTitle: contractTitle || project.name,
      employerName: project.clientName,
      pmcName: "Anuman PMC / QC Team",
      contractorName: currentOrg?.name ?? "Contractor",
      contractType,
      contractValue: Number(contractValue) || 0,
      startDate: project.startDate,
      completionDate: project.endDate,
      dlpMonths: 24,
      boqItemNo,
      description,
      unit,
      contractQty: Number(contractQty) || 0,
      rate: Number(rate) || 0,
      variationOrderNo: variationOrderNo || undefined,
      escalationClause: escalationClause || undefined,
      eotSummary: eotSummary || undefined,
      extraData,
    });
    setBoqItemNo("");
    setDescription("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={5}
          actionLabel={currentUser.role !== "client" ? "Add Contract / BOQ Item" : undefined}
          onAction={() => setShowAdd(true)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">BOQ Line Items</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E] mt-1">
              {items.length}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Total BOQ Value</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0] mt-1">
              {curSymbol}
              {totalBoqAmount.toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Variations / EOT Logged</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#006A63] mt-1">
              {items.filter((i) => i.variationOrderNo || i.eotSummary).length}
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                <th className="py-2.5 px-3">Contract &amp; Type</th>
                <th className="py-2.5 px-3">BOQ No. &amp; Description</th>
                <th className="py-2.5 px-3">Qty &amp; Unit</th>
                <th className="py-2.5 px-3">Rate</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">VO / Escalation / EOT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF0]">
              {items.map((b) => (
                <tr key={b.id} className="hover:bg-[#F7F9FB]">
                  <td className="py-3 px-3">
                    <div className="font-mono-tabular font-bold text-[#0037B0]">{b.contractNo}</div>
                    <div className="text-[11px] text-[#434655]">
                      {b.contractType} · {b.contractorName}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#191C1E]">
                      {b.boqItemNo} · {b.description}
                    </div>
                    <div className="text-[11px] text-[#747686]">{b.contractTitle}</div>
                  </td>
                  <td className="py-3 px-3 font-mono-tabular">
                    {b.contractQty} {b.unit}
                    {b.revisedQty ? ` (Rev ${b.revisedQty})` : ""}
                  </td>
                  <td className="py-3 px-3 font-mono-tabular">
                    {curSymbol}
                    {b.rate.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 font-mono-tabular font-bold text-[#191C1E]">
                    {curSymbol}
                    {b.amount.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-[11px] text-[#434655]">
                    <div>{b.variationOrderNo ?? "—"}</div>
                    <div>{b.eotSummary ?? b.escalationClause ?? ""}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-lg">Add Contract / BOQ Item</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                required
                placeholder="Contract No."
                value={contractNo}
                onChange={(e) => setContractNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Item rate">Item rate</option>
                <option value="Lump sum">Lump sum</option>
                <option value="EPC">EPC</option>
                <option value="HAM">HAM</option>
                <option value="Percentage rate">Percentage rate</option>
              </select>
              <input
                type="number"
                placeholder="Contract Value"
                value={contractValue}
                onChange={(e) => setContractValue(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              placeholder="Contract Title"
              value={contractTitle}
              onChange={(e) => setContractTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-4 gap-2">
              <input
                required
                placeholder="BOQ Item No."
                value={boqItemNo}
                onChange={(e) => setBoqItemNo(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                required
                placeholder="Item Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="col-span-3 px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-4 gap-2 items-center">
              <input
                placeholder="Unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Qty"
                value={contractQty}
                onChange={(e) => setContractQty(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Rate"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <div className="text-xs font-mono-tabular font-bold text-[#0037B0]">
                Amt: {curSymbol}
                {computeBoqAmount(Number(contractQty), Number(rate)).toLocaleString()}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Variation Order No."
                value={variationOrderNo}
                onChange={(e) => setVariationOrderNo(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Escalation Clause"
                value={escalationClause}
                onChange={(e) => setEscalationClause(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="EOT Record"
                value={eotSummary}
                onChange={(e) => setEotSummary(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>

            <DynamicModuleFields
              moduleNo={5}
              projectType={project.projectType ?? "commercial"}
              values={extraData}
              onChange={setExtraData}
            />

            <div className="flex justify-end gap-2">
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
                Save BOQ Item
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
