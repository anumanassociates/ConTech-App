"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Plus, ShieldAlert, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { computeBoqAmount } from "@/lib/modules/calculations";
import { ChangeEventStatus, ChangeEventType } from "@/lib/modules/types";
import { getCurrencyMeta } from "@/lib/global/currencyAndTax";

type ContractTab = "boq" | "changes" | "coi";

function ContractsBoqInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as ContractTab | null;

  const {
    projects,
    contractsBoq,
    changeEvents,
    rfis,
    hindrances,
    currentUser,
    currentOrg,
    addContractBoqItem,
    addChangeEvent,
    advanceChangeEventStatus,
  } = useApp();
  const project = projects.find((p) => p.id === id);

  const [tab, setTab] = useState<ContractTab>(
    urlTab === "changes" || urlTab === "coi" ? urlTab : "boq"
  );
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
  const [coiExpiryDate, setCoiExpiryDate] = useState("2027-06-30");
  const [bondExpiryDate, setBondExpiryDate] = useState("2027-12-31");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  // Change Event Modal state
  const [showAddChange, setShowAddChange] = useState(false);
  const [changeNo, setChangeNo] = useState("");
  const [eventType, setEventType] = useState<ChangeEventType>("PCO");
  const [changeTitle, setChangeTitle] = useState("");
  const [wbsPath, setWbsPath] = useState("");
  const [linkedBoqId, setLinkedBoqId] = useState("");
  const [linkedRfiId, setLinkedRfiId] = useState("");
  const [linkedHindranceId, setLinkedHindranceId] = useState("");
  const [qtyDelta, setQtyDelta] = useState("10");
  const [changeUnit, setChangeUnit] = useState("cum");
  const [changeRate, setChangeRate] = useState("8500");
  const [timeImpactDays, setTimeImpactDays] = useState("0");
  const [justification, setJustification] = useState("");

  useEffect(() => {
    if (urlTab === "changes" || urlTab === "coi" || urlTab === "boq") {
      setTab(urlTab);
    }
  }, [urlTab]);

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const isSpecAia = project.commercialMode === "spec_aia";
  const curSymbol = getCurrencyMeta(project.currency).symbol;
  const isPmcOrAdmin =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "client";

  const items = contractsBoq.filter(
    (b) => b.projectId === id && canUserSeeModuleRecord(b.contractorOrgId, currentUser)
  );
  const projectChanges = changeEvents.filter(
    (c) => c.projectId === id && canUserSeeModuleRecord(c.contractorOrgId, currentUser)
  );
  const totalContractValue = items.find((b) => b.contractValue > 0)?.contractValue ?? 0;
  const totalBoqAmount = items.reduce((s, b) => s + b.amount, 0);
  const pendingChangeExposure = projectChanges
    .filter((c) => c.status !== "Executed" && c.status !== "Rejected")
    .reduce((s, c) => s + c.costDelta, 0);

  const todayIso = new Date().toISOString().slice(0, 10);
  const plus30Iso = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    addContractBoqItem({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      contractNo,
      contractTitle: contractTitle || project.name,
      employerName: project.clientName,
      pmcName: project.pmName,
      contractorName: currentOrg?.name ?? "Contractor",
      contractType,
      contractValue: Number(contractValue) || 0,
      boqItemNo: boqItemNo.trim(),
      description: description.trim(),
      unit,
      contractQty: Number(contractQty) || 0,
      rate: Number(rate) || 0,
      variationOrderNo: variationOrderNo || undefined,
      escalationClause: escalationClause || undefined,
      eotSummary: eotSummary || undefined,
      coiExpiryDate: coiExpiryDate || undefined,
      bondExpiryDate: bondExpiryDate || undefined,
      extraData,
    });
    setBoqItemNo("");
    setDescription("");
    setExtraData({});
    setShowAdd(false);
  };

  const handleSaveChangeEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(qtyDelta) || 0;
    const rt = Number(changeRate) || 0;
    const boq = items.find((b) => b.id === linkedBoqId);
    addChangeEvent({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      changeNo:
        changeNo.trim() ||
        `${eventType}-${String(projectChanges.length + 10).padStart(3, "0")}`,
      eventType,
      title: changeTitle.trim(),
      wbsPath: wbsPath.trim() || undefined,
      linkedRfiId: linkedRfiId || undefined,
      linkedHindranceId: linkedHindranceId || undefined,
      boqItemId: boq?.id,
      boqItemRef: boq ? `${boq.boqItemNo} · ${boq.description}` : undefined,
      qtyDelta: qty,
      unit: boq?.unit ?? changeUnit,
      rate: boq?.rate ?? rt,
      costDelta: qty * (boq?.rate ?? rt),
      timeImpactDays: Number(timeImpactDays) || 0,
      status: "Potential",
      raisedBy: `${currentUser.firstName} ${currentUser.lastName}`,
      raisedDate: todayIso,
      justification: justification.trim(),
      cdeState: "WIP",
      extraData: {},
    });
    setChangeNo("");
    setChangeTitle("");
    setJustification("");
    setShowAddChange(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={5}
          subtitle={
            isSpecAia
              ? "AIA G702 / G703 Schedule of Values (SOV), CSI Divisions, Change Events (PCO/CCD) & COI"
              : "BOQ Master, Rate Variations (VO), Change Events & Subcontractor COI / Performance Bonds"
          }
          actionLabel={
            currentUser.role !== "client"
              ? tab === "changes"
                ? "Raise Change Event (PCO/VO)"
                : isSpecAia
                  ? "Add SOV Line Item"
                  : "Add BOQ Item"
              : undefined
          }
          onAction={() =>
            tab === "changes" ? setShowAddChange(true) : setShowAdd(true)
          }
          extraActions={
            currentUser.role !== "client" ? (
              <button
                type="button"
                onClick={() => setShowAddChange(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#0037B0] text-[#0037B0] text-xs font-bold hover:bg-[#E0E1F4]/40"
              >
                <Plus className="w-3.5 h-3.5" /> New Change Event
              </button>
            ) : undefined
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Contract Agreement Value</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E] mt-1">
              {curSymbol}
              {totalContractValue.toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">
              {isSpecAia ? "Total SOV Scheduled Value" : "Total BOQ Value"} ({project.currency})
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0] mt-1">
              {curSymbol}
              {totalBoqAmount.toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Pending PCO / VO Exposure</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#B45309] mt-1">
              {curSymbol}
              {Math.round(pendingChangeExposure).toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Variations / Executed VOs</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#006A63] mt-1">
              {items.filter((i) => i.variationOrderNo || i.eotSummary).length}
            </div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#C4C5D7] pb-2">
          <button
            type="button"
            onClick={() => setTab("boq")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "boq"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            BOQ / SOV Ledger ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("changes")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold ${
              tab === "changes"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            Change Events · PCO / ASI / CCD / VO ({projectChanges.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("coi")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "coi"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Subcontractor COI &amp; Bonds (08_03)
          </button>
        </div>

        {/* Tab 1: BOQ / SOV */}
        {tab === "boq" && (
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                  <th className="py-2.5 px-3">Contract &amp; Type</th>
                  <th className="py-2.5 px-3">
                    {isSpecAia ? "CSI Division / SOV Item" : "BOQ No. & Description"}
                  </th>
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
                      {b.revisedQty ? (
                        <span className="text-[#006A63] font-bold"> (Rev {b.revisedQty})</span>
                      ) : (
                        ""
                      )}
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
                      <div className="font-bold text-[#0037B0]">{b.variationOrderNo ?? "—"}</div>
                      <div>{b.eotSummary ?? b.escalationClause ?? ""}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Change Events Pipeline */}
        {tab === "changes" && (
          <div className="space-y-3">
            {projectChanges.length === 0 ? (
              <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-6 text-xs text-[#434655]">
                No PCO / ASI / CCD / Variation events logged yet.
              </div>
            ) : (
              projectChanges.map((ce) => (
                <div
                  key={ce.id}
                  className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular font-bold text-xs text-[#0037B0]">
                          {ce.changeNo}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[10px] font-bold">
                          {ce.eventType}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            ce.status === "Executed"
                              ? "bg-[#DCFCE7] text-[#15803D]"
                              : ce.status === "Rejected"
                                ? "bg-[#FFDAD6] text-[#93000A]"
                                : "bg-[#FEF3C7] text-[#B45309]"
                          }`}
                        >
                          {ce.status}
                        </span>
                        {ce.boqItemRef && (
                          <span className="font-mono-tabular text-[10px] px-2 py-0.5 rounded bg-[#F2F4F6] text-[#191C1E]">
                            BOQ: {ce.boqItemRef}
                          </span>
                        )}
                      </div>
                      <h3 className="font-headline font-bold text-sm text-[#191C1E] mt-1">
                        {ce.title}
                      </h3>
                      <p className="text-xs text-[#434655] mt-0.5">{ce.justification}</p>
                    </div>
                    <div className="text-right font-mono-tabular">
                      <div className="text-sm font-bold text-[#191C1E]">
                        {curSymbol}
                        {ce.costDelta.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-[#434655]">
                        +{ce.qtyDelta} {ce.unit} · +{ce.timeImpactDays}d Time Impact
                      </div>
                    </div>
                  </div>

                  {isPmcOrAdmin && ce.status !== "Executed" && ce.status !== "Rejected" && (
                    <div className="pt-2 border-t border-[#ECEEF0] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#747686]">
                        Executing syncs linked BOQ revised qty or appends an Extra/Variation line item automatically.
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            "Quoted",
                            "PMC Recommended",
                            "Client Approved",
                            "Executed",
                            "Rejected",
                          ] as ChangeEventStatus[]
                        ).map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            onClick={() => advanceChangeEventStatus(ce.id, nextSt, true)}
                            className={`px-2.5 py-1 rounded text-[10px] font-bold ${
                              nextSt === "Executed"
                                ? "bg-[#15803D] text-white"
                                : nextSt === "Rejected"
                                  ? "bg-[#FFDAD6] text-[#93000A]"
                                  : "bg-[#E0E1F4] text-[#0037B0]"
                            }`}
                          >
                            {nextSt === "Executed" && (
                              <CheckCircle2 className="w-3 h-3 inline mr-0.5" />
                            )}
                            {nextSt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 3: Subcontractor COI & Performance Bonds */}
        {tab === "coi" && (
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                  <th className="py-2.5 px-3">Contract &amp; Contractor</th>
                  <th className="py-2.5 px-3">BOQ / Package Scope</th>
                  <th className="py-2.5 px-3">Insurance (COI) Expiry</th>
                  <th className="py-2.5 px-3">Performance Bond (PBG) Expiry</th>
                  <th className="py-2.5 px-3">Compliance Gate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF0]">
                {items.map((b) => {
                  const coiExpired = Boolean(b.coiExpiryDate && b.coiExpiryDate < todayIso);
                  const coiNear = Boolean(
                    b.coiExpiryDate && !coiExpired && b.coiExpiryDate <= plus30Iso
                  );
                  const bondExpired = Boolean(b.bondExpiryDate && b.bondExpiryDate < todayIso);
                  return (
                    <tr key={`coi-${b.id}`} className="hover:bg-[#F7F9FB]">
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#191C1E]">
                          {b.subcontractorSummary || b.contractorName}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-[#0037B0]">
                          {b.contractNo}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {b.boqItemNo} · {b.description}
                      </td>
                      <td className="py-3 px-3 font-mono-tabular">
                        {b.coiExpiryDate ?? "Not logged"}
                      </td>
                      <td className="py-3 px-3 font-mono-tabular">
                        {b.bondExpiryDate ?? "Not logged"}
                        {b.pbgSummary && (
                          <div className="text-[10px] text-[#747686]">{b.pbgSummary}</div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {coiExpired || bondExpired ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFDAD6] text-[#93000A] text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" /> Expired — Hold Payment
                          </span>
                        ) : coiNear ? (
                          <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold">
                            Expiring &lt;30d
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">
                            Compliant
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add BOQ Item Modal */}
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
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[11px] font-bold text-[#434655] block mb-1">
                  COI Insurance Expiry Date
                </label>
                <input
                  type="date"
                  value={coiExpiryDate}
                  onChange={(e) => setCoiExpiryDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#434655] block mb-1">
                  Performance Bond Expiry Date
                </label>
                <input
                  type="date"
                  value={bondExpiryDate}
                  onChange={(e) => setBondExpiryDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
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

      {/* Raise Change Event Modal */}
      {showAddChange && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveChangeEvent}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-xl w-full p-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-base">
                Raise Change Event (PCO / ASI / CCD / FIDIC Variation)
              </h2>
              <button type="button" onClick={() => setShowAddChange(false)}>
                <X className="w-4 h-4 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as ChangeEventType)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="PCO">PCO (Potential Change Order)</option>
                <option value="ASI">ASI (Architect Supp. Inst.)</option>
                <option value="CCD">CCD (Const. Change Directive)</option>
                <option value="FIDIC Variation">FIDIC Variation (VO)</option>
              </select>
              <input
                placeholder="Ref No. (auto if blank)"
                value={changeNo}
                onChange={(e) => setChangeNo(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
              />
              <input
                placeholder="WBS Path"
                value={wbsPath}
                onChange={(e) => setWbsPath(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              required
              placeholder="Change Title / Scope Summary"
              value={changeTitle}
              onChange={(e) => setChangeTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={linkedBoqId}
                onChange={(e) => setLinkedBoqId(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="">Create New Extra/Variation BOQ Line</option>
                {items.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.boqItemNo} · {b.description.slice(0, 28)}
                  </option>
                ))}
              </select>
              <select
                value={linkedRfiId}
                onChange={(e) => setLinkedRfiId(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="">Link RFI (optional)</option>
                {rfis
                  .filter((r) => r.projectId === id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.rfiNumber}
                    </option>
                  ))}
              </select>
              <select
                value={linkedHindranceId}
                onChange={(e) => setLinkedHindranceId(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="">Link Hindrance (optional)</option>
                {hindrances
                  .filter((h) => h.projectId === id)
                  .map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.hindranceNo}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <input
                type="number"
                placeholder="Qty Delta"
                value={qtyDelta}
                onChange={(e) => setQtyDelta(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Unit"
                value={changeUnit}
                onChange={(e) => setChangeUnit(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Unit Rate"
                value={changeRate}
                onChange={(e) => setChangeRate(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Time Impact (d)"
                value={timeImpactDays}
                onChange={(e) => setTimeImpactDays(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder="Contractual Justification / Engineering Basis"
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddChange(false)}
                className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Log Change Event
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}

export default function ContractsBoqPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#434655]">Loading Commercial Controls...</div>}>
      <ContractsBoqInner id={id} />
    </Suspense>
  );
}
