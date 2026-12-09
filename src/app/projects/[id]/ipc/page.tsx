"use client";

import React, { use, useState } from "react";
import { X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { computeIpcMetrics } from "@/lib/modules/calculations";
import { IpcBillRecord } from "@/lib/modules/types";
import { computeTaxAndPayableBreakdown, getCurrencyMeta } from "@/lib/global/currencyAndTax";

export default function IpcBillsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    contractsBoq,
    ipcBills,
    currentUser,
    currentOrg,
    addIpcBill,
    advanceIpcStatus,
  } = useApp();
  const project = projects.find((p) => p.id === id);
  const projectBoq = contractsBoq.filter((b) => b.projectId === id);

  const [showAdd, setShowAdd] = useState(false);
  const [ipcNo, setIpcNo] = useState("");
  const [billType, setBillType] = useState<IpcBillRecord["billType"]>("Running");
  const [boqItemId, setBoqItemId] = useState(projectBoq[0]?.id ?? "");
  const [previousQty, setPreviousQty] = useState("0");
  const [currentQty, setCurrentQty] = useState("100");
  const [rate, setRate] = useState(String(projectBoq[0]?.rate ?? 8500));
  const [mbReference, setMbReference] = useState("");
  const [materialOnSiteAmount, setMaterialOnSiteAmount] = useState("0");
  const [deductionsAmount, setDeductionsAmount] = useState("0");
  const [deductionsNotes, setDeductionsNotes] = useState("5% Retention + 2% TDS");
  const [gstInvoiceNo, setGstInvoiceNo] = useState("");
  const [gstin, setGstin] = useState("");
  const [lienWaiverStatus, setLienWaiverStatus] =
    useState<NonNullable<IpcBillRecord["lienWaiverStatus"]>>("Conditional Received");
  const [retentionReleaseStage, setRetentionReleaseStage] =
    useState<NonNullable<IpcBillRecord["retentionReleaseStage"]>>("Held");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const curSymbol = getCurrencyMeta(project.currency).symbol;
  const isSpecAia = project.commercialMode === "spec_aia";
  const bills = ipcBills.filter(
    (b) => b.projectId === id && canUserSeeModuleRecord(b.contractorOrgId, currentUser)
  );

  const totalContractValue =
    projectBoq.find((b) => b.contractValue > 0)?.contractValue ||
    projectBoq.reduce((s, b) => s + b.amount, 0);
  const totalBilled = bills.reduce((s, b) => s + b.amount, 0);
  const totalPaid = bills
    .filter((b) => b.status === "Paid")
    .reduce((s, b) => s + b.netPayableAmount, 0);

  const preview = computeIpcMetrics({
    previousQty: Number(previousQty),
    currentQty: Number(currentQty),
    rate: Number(rate),
    materialOnSiteAmount: Number(materialOnSiteAmount),
    deductionsAmount: Number(deductionsAmount),
    totalContractValue,
    priorBilledAmount: totalBilled,
  });

  const taxPreview = computeTaxAndPayableBreakdown({
    grossAmount: preview.amount,
    materialOnSiteAmount: Number(materialOnSiteAmount) || 0,
    deductionsAmount: Number(deductionsAmount) || 0,
    taxConfig: project.taxConfig,
  });

  const isPmc =
    currentUser.role === "admin" ||
    currentUser.role === "pm_qc" ||
    currentUser.role === "qc_lead";
  const isClientOrAdmin = currentUser.role === "client" || currentUser.role === "admin";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedBoq = projectBoq.find((b) => b.id === boqItemId);
    addIpcBill({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      ipcNo: ipcNo.trim() || `IPC-${String(bills.length + 1).padStart(2, "0")}`,
      billPeriodStart: new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10),
      billPeriodEnd: new Date().toISOString().slice(0, 10),
      billType,
      boqItemId: selectedBoq?.id,
      boqItemRef: selectedBoq
        ? `${selectedBoq.boqItemNo} · ${selectedBoq.description}`
        : "General RA Bill",
      previousQty: Number(previousQty) || 0,
      currentQty: Number(currentQty) || 0,
      rate: Number(rate) || 0,
      mbReference: mbReference || undefined,
      materialOnSiteAmount: Number(materialOnSiteAmount) || 0,
      deductionsAmount: Number(deductionsAmount) || 0,
      deductionsNotes: deductionsNotes || undefined,
      gstInvoiceNo: gstInvoiceNo || undefined,
      gstin: gstin || undefined,
      lienWaiverStatus,
      retentionReleaseStage,
      status: "Submitted",
      extraData: {
        ...extraData,
        taxType: project.taxConfig?.taxType ?? "GST",
        taxAmount: taxPreview.taxAmount,
        tdsAmount: taxPreview.tdsAmount,
        netPayableWithTax: taxPreview.netPayableWithTax,
        taxSummary: taxPreview.components
          .map((c) => `${c.label}: ${curSymbol}${c.amount.toLocaleString()}`)
          .join(" · "),
      },
    });
    setIpcNo("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={7}
          subtitle={
            isSpecAia
              ? `AIA G702 / G703 Pay Application · Tax Engine: ${project.taxConfig?.taxType ?? "US Sales Tax"}`
              : `BOQ / RA Billing · Tax Engine: ${project.taxConfig?.taxType ?? "GST"} (${project.taxConfig?.ratePct ?? 18}%)`
          }
          actionLabel={currentUser.role !== "client" ? (isSpecAia ? "Raise Pay App (G702)" : "Raise IPC / RA Bill") : undefined}
          onAction={() => setShowAdd(true)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Total Billed Gross</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0] mt-1">
              {curSymbol}
              {totalBilled.toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Paid to Date</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D] mt-1">
              {curSymbol}
              {totalPaid.toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-4">
            <div className="text-xs font-bold text-[#434655]">Billed vs Contract Value</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E] mt-1">
              {totalContractValue > 0
                ? `${Math.round((totalBilled / totalContractValue) * 1000) / 10}%`
                : "—"}
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                <th className="py-2.5 px-3">IPC &amp; Period</th>
                <th className="py-2.5 px-3">BOQ Item &amp; Qty (Prev / Cur / Cum)</th>
                <th className="py-2.5 px-3">Gross / Net Payable</th>
                <th className="py-2.5 px-3">GST / MB / Dates</th>
                <th className="py-2.5 px-3">Status &amp; Billed %</th>
                <th className="py-2.5 px-3 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF0]">
              {bills.map((b) => (
                <tr key={b.id} className="hover:bg-[#F7F9FB]">
                  <td className="py-3 px-3">
                    <div className="font-mono-tabular font-bold text-[#0037B0]">{b.ipcNo}</div>
                    <div className="text-[11px] text-[#434655]">{b.billType}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#191C1E]">{b.boqItemRef}</div>
                    <div className="font-mono-tabular text-[11px] text-[#434655]">
                      {b.previousQty} / {b.currentQty} / <strong>{b.cumulativeQty}</strong> @{" "}
                      {curSymbol}
                      {b.rate.toLocaleString()}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono-tabular">
                    <div>
                      Gross: {curSymbol}
                      {b.amount.toLocaleString()}
                    </div>
                    <div className="font-bold text-[#15803D]">
                      Net: {curSymbol}
                      {b.netPayableAmount.toLocaleString()}
                    </div>
                    {b.extraData?.taxSummary && (
                      <div className="text-[10px] text-[#0037B0] mt-0.5">
                        {String(b.extraData.taxSummary)} · With Tax:{" "}
                        <strong>
                          {curSymbol}
                          {Number(b.extraData.netPayableWithTax ?? b.netPayableAmount).toLocaleString()}
                        </strong>
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-[11px] text-[#434655]">
                    <div>{b.gstInvoiceNo ?? "—"} · {b.mbReference ?? "—"}</div>
                    <div>
                      {b.pmcCertifiedAt ? `PMC: ${b.pmcCertifiedAt}` : ""}
                      {b.clientApprovedAt ? ` · Client: ${b.clientApprovedAt}` : ""}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E0F2FE] text-[#0369A1]">
                      {b.status}
                    </span>
                    <div className="font-mono-tabular text-[11px] text-[#434655] mt-0.5">
                      {b.cumulativeBilledPct}% cumulative
                    </div>
                    <div className="text-[10px] text-[#747686] mt-0.5">
                      Lien: <strong>{b.lienWaiverStatus ?? "Not Required"}</strong> · Ret:{" "}
                      <strong>{b.retentionReleaseStage ?? "Held"}</strong>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right space-x-1 space-y-1">
                    {isPmc && b.status === "Submitted" && (
                      <button
                        type="button"
                        onClick={() => advanceIpcStatus(b.id, "Certified")}
                        className="px-2.5 py-1 rounded bg-[#0037B0] text-white text-[11px] font-bold"
                      >
                        PMC Certify
                      </button>
                    )}
                    {isClientOrAdmin && b.status === "Certified" && (
                      <button
                        type="button"
                        onClick={() =>
                          advanceIpcStatus(
                            b.id,
                            "Client Approved",
                            undefined,
                            b.lienWaiverStatus === "Not Required"
                              ? "Conditional Received"
                              : b.lienWaiverStatus
                          )
                        }
                        className="px-2.5 py-1 rounded bg-[#006A63] text-white text-[11px] font-bold"
                      >
                        Client Approve
                      </button>
                    )}
                    {(isPmc || isClientOrAdmin) && b.status === "Client Approved" && (
                      <div className="inline-flex flex-col items-end gap-1">
                        {b.lienWaiverStatus !== "Unconditional Received" && (
                          <button
                            type="button"
                            onClick={() =>
                              advanceIpcStatus(
                                b.id,
                                "Client Approved",
                                undefined,
                                "Unconditional Received"
                              )
                            }
                            className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold"
                          >
                            Verify Unconditional Lien Waiver
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            advanceIpcStatus(
                              b.id,
                              "Paid",
                              `UTR-${Date.now().toString().slice(-6)}`,
                              b.lienWaiverStatus ?? "Unconditional Received",
                              b.retentionReleaseStage ?? "Held"
                            )
                          }
                          className="px-2.5 py-1 rounded bg-[#15803D] text-white text-[11px] font-bold"
                        >
                          Record Payment
                        </button>
                      </div>
                    )}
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
              <h2 className="font-headline font-bold text-lg">Raise IPC / RA Bill</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                placeholder="IPC No. (auto if blank)"
                value={ipcNo}
                onChange={(e) => setIpcNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <select
                value={billType}
                onChange={(e) => setBillType(e.target.value as IpcBillRecord["billType"])}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Running">Running</option>
                <option value="Final">Final</option>
                <option value="Advance">Advance</option>
                <option value="Escalation">Escalation</option>
                <option value="Extra item">Extra item</option>
              </select>
              <select
                value={boqItemId}
                onChange={(e) => {
                  setBoqItemId(e.target.value);
                  const found = projectBoq.find((b) => b.id === e.target.value);
                  if (found) setRate(String(found.rate));
                }}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="">Select BOQ Item...</option>
                {projectBoq.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.boqItemNo} · {b.description}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <input
                type="number"
                placeholder="Prev Qty"
                value={previousQty}
                onChange={(e) => setPreviousQty(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Current Qty"
                value={currentQty}
                onChange={(e) => setCurrentQty(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Rate"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="MB Ref (MB-07)"
                value={mbReference}
                onChange={(e) => setMbReference(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                placeholder="Material on Site"
                value={materialOnSiteAmount}
                onChange={(e) => setMaterialOnSiteAmount(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="number"
                placeholder="Deductions (Ret/TDS)"
                value={deductionsAmount}
                onChange={(e) => setDeductionsAmount(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Deduction Notes"
                value={deductionsNotes}
                onChange={(e) => setDeductionsNotes(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="GST Invoice No."
                value={gstInvoiceNo}
                onChange={(e) => setGstInvoiceNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="GSTIN"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={lienWaiverStatus}
                onChange={(e) =>
                  setLienWaiverStatus(
                    e.target.value as NonNullable<IpcBillRecord["lienWaiverStatus"]>
                  )
                }
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Not Required">Lien Waiver: Not Required</option>
                <option value="Conditional Received">Lien Waiver: Conditional Received</option>
                <option value="Unconditional Received">Lien Waiver: Unconditional Received</option>
              </select>
              <select
                value={retentionReleaseStage}
                onChange={(e) =>
                  setRetentionReleaseStage(
                    e.target.value as NonNullable<IpcBillRecord["retentionReleaseStage"]>
                  )
                }
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Held">Retention: Held</option>
                <option value="TOC 50% Released">Retention: TOC 50% Released</option>
                <option value="Final DNP Released">Retention: Final DNP Released</option>
              </select>
            </div>
            <div className="p-3 rounded bg-[#E0F2FE] text-xs font-bold text-[#0369A1] space-y-1">
              <div className="flex flex-wrap gap-4">
                <span>Cum Qty: {preview.cumulativeQty}</span>
                <span>Gross: {curSymbol}{preview.amount.toLocaleString()}</span>
                <span>Net Before Tax: {curSymbol}{preview.netPayableAmount.toLocaleString()}</span>
                <span className="text-[#15803D]">
                  Total w/ Tax: {curSymbol}{taxPreview.netPayableWithTax.toLocaleString()}
                </span>
                <span>Billed %: {preview.cumulativeBilledPct}%</span>
              </div>
              {taxPreview.components.length > 0 && (
                <div className="text-[11px] font-mono-tabular text-[#191C1E]">
                  {taxPreview.components.map((c) => `${c.label}: ${curSymbol}${c.amount.toLocaleString()}`).join(" | ")}
                </div>
              )}
            </div>

            <DynamicModuleFields
              moduleNo={7}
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
                Submit IPC
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
