"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ClipboardList,
  Package,
  Plus,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { computeInventoryStock } from "@/lib/modules/calculations";
import {
  GatePassRecord,
  GatePassStatus,
  InventoryTxnType,
} from "@/lib/modules/types";
import { prepareSitePhotoMedia } from "@/lib/media/uploadMedia";

type LogisticsTab = "gate_passes" | "inventory" | "calibration";

function LogisticsPageInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as LogisticsTab | null;

  const {
    projects,
    gatePasses,
    inventoryLedger,
    currentUser,
    currentOrg,
    isCloudConnected,
    addGatePass,
    advanceGatePassStatus,
    addInventoryTxn,
  } = useApp();

  const project = projects.find((p) => p.id === id);

  const [tab, setTab] = useState<LogisticsTab>(
    urlTab === "inventory" || urlTab === "calibration" ? urlTab : "gate_passes"
  );
  const [showAddGatePass, setShowAddGatePass] = useState(false);
  const [showAddTxn, setShowAddTxn] = useState(false);

  // Gate Pass form state
  const [direction, setDirection] = useState<GatePassRecord["direction"]>("Inward");
  const [vehicleNo, setVehicleNo] = useState("");
  const [driverName, setDriverName] = useState("");
  const [vendorOrParty, setVendorOrParty] = useState("");
  const [materialSummary, setMaterialSummary] = useState("");
  const [qtyDescription, setQtyDescription] = useState("");
  const [wbsPath, setWbsPath] = useState("");
  const [poOrChallanNo, setPoOrChallanNo] = useState("");
  const [passPhotoUrl, setPassPhotoUrl] = useState("");

  // Inventory / Calibration txn form state
  const [txnType, setTxnType] = useState<InventoryTxnType>("GRN");
  const [itemCode, setItemCode] = useState("MAT-CEM-OPC53");
  const [itemName, setItemName] = useState("OPC 53 Grade Bulk Cement");
  const [unit, setUnit] = useState("MT");
  const [quantity, setQuantity] = useState("10");
  const [partyName, setPartyName] = useState("");
  const [equipmentId, setEquipmentId] = useState("");
  const [calibrationDueDate, setCalibrationDueDate] = useState("2027-06-30");
  const [runningHours, setRunningHours] = useState("0");
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    if (urlTab === "inventory" || urlTab === "calibration" || urlTab === "gate_passes") {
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

  const projectPasses = gatePasses.filter(
    (g) => g.projectId === id && canUserSeeModuleRecord(g.contractorOrgId, currentUser)
  );
  const projectInventory = inventoryLedger.filter(
    (i) => i.projectId === id && canUserSeeModuleRecord(i.contractorOrgId, currentUser)
  );
  const stockSummary = computeInventoryStock(projectInventory);
  const calibrationLogs = projectInventory.filter((i) => i.txnType === "Plant Calibration");
  const pendingPassesCount = projectPasses.filter(
    (g) => g.status !== "Security Cleared" && g.status !== "Rejected"
  ).length;
  const todayIso = new Date().toISOString().slice(0, 10);
  const fullName = `${currentUser.firstName} ${currentUser.lastName}`;

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prepared = await prepareSitePhotoMedia({
      file,
      projectId: id,
      isCloudConnected,
    });
    setPassPhotoUrl(prepared.dataUrl);
  };

  const handleAddGatePass = (e: React.FormEvent) => {
    e.preventDefault();
    const passNo = `GP-${direction === "Inward" ? "IN" : "OUT"}-2026-${String(
      projectPasses.length + 115
    )}`;
    addGatePass({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      passNo,
      direction,
      passDate: todayIso,
      vehicleNo: vehicleNo.trim(),
      driverName: driverName.trim(),
      vendorOrParty: vendorOrParty.trim(),
      materialSummary: materialSummary.trim(),
      qtyDescription: qtyDescription.trim(),
      wbsPath: wbsPath.trim() || undefined,
      poOrChallanNo: poOrChallanNo.trim() || undefined,
      status: "Requested",
      requestedBy: fullName,
      photoDataUrl: passPhotoUrl || undefined,
      extraData: {},
    });
    setVehicleNo("");
    setDriverName("");
    setVendorOrParty("");
    setMaterialSummary("");
    setQtyDescription("");
    setPassPhotoUrl("");
    setShowAddGatePass(false);
  };

  const handleAddInventoryTxn = (e: React.FormEvent) => {
    e.preventDefault();
    const prefix =
      txnType === "Plant Calibration"
        ? "CAL"
        : txnType === "Store Issue"
          ? "ISS"
          : txnType === "Indent"
            ? "IND"
            : txnType === "Opening"
              ? "OPN"
              : txnType === "Return"
                ? "RET"
                : "GRN";
    addInventoryTxn({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      txnNo: `${prefix}-${String(projectInventory.length + 101)}`,
      txnType,
      txnDate: todayIso,
      itemCode: itemCode.trim(),
      itemName: itemName.trim(),
      unit: unit.trim() || "Nos",
      quantity: Number(quantity) || 0,
      wbsPath: wbsPath.trim() || undefined,
      partyName: partyName.trim() || undefined,
      equipmentId: equipmentId.trim() || undefined,
      calibrationDueDate: txnType === "Plant Calibration" ? calibrationDueDate : undefined,
      runningHours: txnType === "Plant Calibration" ? Number(runningHours) || 0 : undefined,
      recordedBy: fullName,
      remarks: remarks.trim() || undefined,
      extraData: {},
    });
    setRemarks("");
    setShowAddTxn(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={17}
          actionLabel={
            currentUser.role !== "client"
              ? tab === "gate_passes"
                ? "Issue Gate Pass"
                : "Log Store / Equipment Entry"
              : undefined
          }
          onAction={() =>
            tab === "gate_passes" ? setShowAddGatePass(true) : setShowAddTxn(true)
          }
          extraActions={
            currentUser.role !== "client" ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTxn(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#0037B0] text-[#0037B0] text-xs font-bold hover:bg-[#E0E1F4]/40"
                >
                  <Plus className="w-3.5 h-3.5" /> GRN / Store Issue / Calibration
                </button>
              </div>
            ) : undefined
          }
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">Total Gate Passes</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#191C1E]">
              {projectPasses.length}
            </div>
            <div className="text-[11px] text-[#B45309] font-semibold">
              {pendingPassesCount} awaiting gate clearance
            </div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">Tracked Material SKUs</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#0037B0]">
              {stockSummary.length}
            </div>
            <div className="text-[11px] text-[#747686]">Opening + GRN - Store Issues</div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">Inventory Ledger Txns</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#006A63]">
              {projectInventory.length}
            </div>
            <div className="text-[11px] text-[#747686]">WBS issue &amp; GRN audit trail</div>
          </div>
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3.5">
            <div className="text-[11px] font-bold text-[#434655]">Plant Calibration Records</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#15803D]">
              {calibrationLogs.length}
            </div>
            <div className="text-[11px] text-[#747686]">Cranes, batching &amp; TPI gauges</div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#C4C5D7] pb-2">
          <button
            type="button"
            onClick={() => setTab("gate_passes")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "gate_passes"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Truck className="w-3.5 h-3.5" /> Gate Passes (In/Out · {projectPasses.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("inventory")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "inventory"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Package className="w-3.5 h-3.5" /> Site Store Inventory ({stockSummary.length} SKUs)
          </button>
          <button
            type="button"
            onClick={() => setTab("calibration")}
            className={`px-3.5 py-2 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${
              tab === "calibration"
                ? "bg-[#0037B0] text-white"
                : "bg-white text-[#434655] border border-[#C4C5D7]"
            }`}
          >
            <Wrench className="w-3.5 h-3.5" /> Plant &amp; Calibration ({calibrationLogs.length})
          </button>
        </div>

        {/* Tab 1: Gate Passes */}
        {tab === "gate_passes" && (
          <div className="space-y-3">
            {projectPasses.map((gp) => (
              <div
                key={gp.id}
                className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                      {gp.passNo}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        gp.direction === "Inward"
                          ? "bg-[#E0F2FE] text-[#0369A1]"
                          : gp.direction === "Returnable"
                            ? "bg-[#FEF3C7] text-[#B45309]"
                            : "bg-[#FCE7F3] text-[#9D174D]"
                      }`}
                    >
                      {gp.direction}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        gp.status === "Security Cleared"
                          ? "bg-[#DCFCE7] text-[#15803D]"
                          : gp.status === "Rejected"
                            ? "bg-[#FFDAD6] text-[#93000A]"
                            : "bg-[#E0E1F4] text-[#0037B0]"
                      }`}
                    >
                      {gp.status}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#434655]">
                      {gp.passDate} · Vehicle {gp.vehicleNo}
                    </span>
                  </div>
                  <div className="font-headline font-bold text-sm text-[#191C1E]">
                    {gp.materialSummary} ({gp.qtyDescription})
                  </div>
                  <div className="text-xs text-[#434655]">
                    Party: <strong>{gp.vendorOrParty}</strong> · Driver: {gp.driverName}
                    {gp.poOrChallanNo ? ` · Challan/PO: ${gp.poOrChallanNo}` : ""}
                    {gp.wbsPath ? ` · WBS: ${gp.wbsPath}` : ""}
                  </div>
                  {gp.securityGuardName && (
                    <div className="text-[11px] text-[#15803D]">
                      Cleared by {gp.securityGuardName}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {gp.photoDataUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={gp.photoDataUrl}
                      alt={gp.passNo}
                      className="w-12 h-12 rounded object-cover border border-[#C4C5D7]"
                    />
                  )}
                  {currentUser.role !== "client" &&
                    gp.status !== "Security Cleared" &&
                    gp.status !== "Rejected" && (
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            "Storekeeper Verified",
                            "PM Approved",
                            "Security Cleared",
                          ] as GatePassStatus[]
                        ).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => advanceGatePassStatus(gp.id, st)}
                            className={`px-2.5 py-1 rounded text-[10px] font-bold ${
                              st === "Security Cleared"
                                ? "bg-[#15803D] text-white"
                                : "bg-[#E0E1F4] text-[#0037B0]"
                            }`}
                          >
                            {st === "Security Cleared" && (
                              <CheckCircle2 className="w-3 h-3 inline mr-0.5" />
                            )}
                            {st}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tab 2: Inventory Stock & Transactions */}
        {tab === "inventory" && (
          <div className="space-y-5">
            <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
              <div className="px-4 py-2.5 bg-[#F2F4F6] border-b border-[#C4C5D7] font-bold text-xs text-[#191C1E] flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5 text-[#0037B0]" />
                Live Stock Balance Register (Opening + GRN + Returns - Issues)
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAFBFD] border-b border-[#E0E2EC] text-[#434655] font-bold">
                    <th className="py-2 px-3">SKU Code &amp; Material</th>
                    <th className="py-2 px-3">Opening</th>
                    <th className="py-2 px-3">GRN (+)</th>
                    <th className="py-2 px-3">Returned (+)</th>
                    <th className="py-2 px-3">Issued (-)</th>
                    <th className="py-2 px-3">Net Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF0]">
                  {stockSummary.map((sku) => (
                    <tr key={sku.itemCode} className="hover:bg-[#F7F9FB]">
                      <td className="py-2.5 px-3">
                        <div className="font-mono-tabular font-bold text-[#0037B0]">{sku.itemCode}</div>
                        <div className="font-bold text-[#191C1E]">{sku.itemName}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular">
                        {sku.openingQty} {sku.unit}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-[#15803D]">
                        +{sku.grnQty} {sku.unit}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-[#0369A1]">
                        +{sku.returnedQty} {sku.unit}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-[#B45309]">
                        -{sku.issuedQty} {sku.unit}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#191C1E]">
                        {sku.currentBalance} {sku.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
              <div className="px-4 py-2.5 bg-[#F2F4F6] border-b border-[#C4C5D7] font-bold text-xs text-[#191C1E]">
                Transaction Ledger (Indents, GRNs &amp; Store Issues)
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAFBFD] border-b border-[#E0E2EC] text-[#434655] font-bold">
                    <th className="py-2 px-3">Txn No &amp; Date</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Material</th>
                    <th className="py-2 px-3">Qty</th>
                    <th className="py-2 px-3">WBS / Party</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF0]">
                  {projectInventory
                    .filter((i) => i.txnType !== "Plant Calibration")
                    .map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 px-3 font-mono-tabular">
                          <span className="font-bold text-[#0037B0]">{row.txnNo}</span> · {row.txnDate}
                        </td>
                        <td className="py-2 px-3 font-bold">{row.txnType}</td>
                        <td className="py-2 px-3">
                          {row.itemCode} · {row.itemName}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular font-bold">
                          {row.quantity} {row.unit}
                        </td>
                        <td className="py-2 px-3 text-[#434655]">
                          {row.wbsPath || row.partyName || "Central Store"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Plant & Calibration */}
        {tab === "calibration" && (
          <div className="bg-white border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F2F4F6] border-b border-[#C4C5D7] text-[#434655] font-bold">
                  <th className="py-2.5 px-3">Equip / Calibration ID</th>
                  <th className="py-2.5 px-3">Plant / Gauge Description</th>
                  <th className="py-2.5 px-3">Running Hours</th>
                  <th className="py-2.5 px-3">Next Calibration Due</th>
                  <th className="py-2.5 px-3">TPI / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF0]">
                {calibrationLogs.map((eq) => {
                  const expired = Boolean(eq.calibrationDueDate && eq.calibrationDueDate < todayIso);
                  return (
                    <tr key={eq.id} className="hover:bg-[#F7F9FB]">
                      <td className="py-3 px-3 font-mono-tabular font-bold text-[#0037B0]">
                        {eq.equipmentId || eq.txnNo}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#191C1E]">{eq.itemName}</td>
                      <td className="py-3 px-3 font-mono-tabular">{eq.runningHours ?? 0} hrs</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded font-mono-tabular text-[11px] font-bold ${
                            expired
                              ? "bg-[#FFDAD6] text-[#93000A]"
                              : "bg-[#DCFCE7] text-[#15803D]"
                          }`}
                        >
                          {eq.calibrationDueDate || "Unscheduled"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#434655]">
                        {eq.partyName} {eq.remarks ? `· ${eq.remarks}` : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Gate Pass Modal */}
      {showAddGatePass && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleAddGatePass}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-lg w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-base">Issue Site Gate Pass</h2>
              <button type="button" onClick={() => setShowAddGatePass(false)}>
                <X className="w-4 h-4 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as GatePassRecord["direction"])}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Inward">Inward</option>
                <option value="Outward">Outward</option>
                <option value="Returnable">Returnable</option>
              </select>
              <input
                required
                placeholder="Vehicle No."
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                required
                placeholder="Driver Name"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              required
              placeholder="Vendor / Receiving Party"
              value={vendorOrParty}
              onChange={(e) => setVendorOrParty(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Material / Equipment Summary"
                value={materialSummary}
                onChange={(e) => setMaterialSummary(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                required
                placeholder="Qty / Unit Description"
                value={qtyDescription}
                onChange={(e) => setQtyDescription(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="PO / Delivery Challan No."
                value={poOrChallanNo}
                onChange={(e) => setPoOrChallanNo(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Target WBS / Store Yard"
                value={wbsPath}
                onChange={(e) => setWbsPath(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoPick}
              className="text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddGatePass(false)}
                className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Request Gate Pass
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Store / Calibration Modal */}
      {showAddTxn && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleAddInventoryTxn}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-lg w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-base">Log Store / Plant Calibration Entry</h2>
              <button type="button" onClick={() => setShowAddTxn(false)}>
                <X className="w-4 h-4 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={txnType}
                onChange={(e) => setTxnType(e.target.value as InventoryTxnType)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="GRN">GRN (Goods Receipt Note)</option>
                <option value="Store Issue">Store Issue (To WBS)</option>
                <option value="Indent">Material Indent</option>
                <option value="Opening">Opening Stock</option>
                <option value="Return">Site Return to Store</option>
                <option value="Plant Calibration">Plant / Gauge Calibration</option>
              </select>
              <input
                required
                placeholder="SKU / Equipment Code"
                value={itemCode}
                onChange={(e) => setItemCode(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
              />
            </div>
            <input
              required
              placeholder="Material or Equipment Name"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                step="any"
                required
                placeholder="Quantity"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Unit (MT/Nos)"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Party / Vendor / WBS"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            {txnType === "Plant Calibration" && (
              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="Equipment Tag ID"
                  value={equipmentId}
                  onChange={(e) => setEquipmentId(e.target.value)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
                <input
                  type="number"
                  placeholder="Running Hrs"
                  value={runningHours}
                  onChange={(e) => setRunningHours(e.target.value)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
                <input
                  type="date"
                  value={calibrationDueDate}
                  onChange={(e) => setCalibrationDueDate(e.target.value)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
            )}
            <input
              placeholder="Remarks / Gate Pass Ref"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddTxn(false)}
                className="px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save Transaction
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}

export default function LogisticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#434655]">Loading Logistics &amp; Gate Pass...</div>}>
      <LogisticsPageInner id={id} />
    </Suspense>
  );
}
