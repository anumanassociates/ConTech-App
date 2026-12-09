"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  MapPin,
  Pin,
  ShieldAlert,
  Truck,
  Users,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import {
  resolveInitialWbsSelection,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { prepareSitePhotoMedia } from "@/lib/media/uploadMedia";
import { useApp } from "@/lib/store/AppContext";
import {
  ManpowerLogRecord,
  ModuleNo,
  ProjectType,
  SafetyRecord,
  SitePhotoRecord,
} from "@/lib/modules/types";

type FieldTab =
  | "photos"
  | "dpr"
  | "safety"
  | "hindrances"
  | "manpower"
  | "logistics"
  | "closeout";

const TAB_CONFIG: {
  key: FieldTab;
  label: string;
  moduleNo: ModuleNo;
  icon: React.ReactNode;
}[] = [
  { key: "photos", label: "Photo", moduleNo: 2, icon: <Camera className="w-3.5 h-3.5" /> },
  { key: "dpr", label: "DPR", moduleNo: 8, icon: <ClipboardList className="w-3.5 h-3.5" /> },
  { key: "safety", label: "Safety", moduleNo: 4, icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  { key: "hindrances", label: "Hindrance", moduleNo: 10, icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  { key: "manpower", label: "Manpower", moduleNo: 11, icon: <Users className="w-3.5 h-3.5" /> },
  { key: "logistics", label: "Gate Pass", moduleNo: 17, icon: <Truck className="w-3.5 h-3.5" /> },
  { key: "closeout", label: "Snag", moduleNo: 18, icon: <Pin className="w-3.5 h-3.5" /> },
];

function MobileFieldInner() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("module") as FieldTab | null;
  const projectIdParam = searchParams.get("projectId");

  const {
    projects,
    wbsNodes,
    currentUser,
    currentOrg,
    isCloudConnected,
    sitePhotos,
    dprEntries,
    safetyRecords,
    hindrances,
    manpowerLogs,
    gatePasses,
    punchListItems,
    addSitePhoto,
    addDprEntry,
    addSafetyRecord,
    addHindrance,
    addManpowerLog,
    addGatePass,
    addPunchListItem,
  } = useApp();

  const [tab, setTab] = useState<FieldTab>(
    initialTabParam && TAB_CONFIG.some((t) => t.key === initialTabParam)
      ? initialTabParam
      : "photos"
  );
  const project =
    projects.find((p) => p.id === projectIdParam) ?? projects[0];
  const projectId = project?.id ?? "";
  const pt: ProjectType = project?.projectType ?? "commercial";

  const [wbsSel, setWbsSel] = useState<WbsSelectionValue>(() =>
    resolveInitialWbsSelection(wbsNodes, projectId)
  );
  const [extraData, setExtraData] = useState<
    Record<string, string | number | boolean>
  >({});
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Photo state (Module 2)
  const [photoStage, setPhotoStage] = useState<SitePhotoRecord["stage"]>("During");
  const [photoCategory, setPhotoCategory] =
    useState<SitePhotoRecord["category"]>("Progress");
  const [photoCaption, setPhotoCaption] = useState("");
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>("");
  const [photoStoragePath, setPhotoStoragePath] = useState<string | undefined>(undefined);

  // DPR state (Module 8)
  const [dprWeather, setDprWeather] = useState("Clear");
  const [dprQtyToday, setDprQtyToday] = useState("45");
  const [dprPlannedQty, setDprPlannedQty] = useState("50");
  const [dprUnit, setDprUnit] = useState("Cum");
  const [dprManpowerSummary, setDprManpowerSummary] = useState(
    "42 skilled, 28 helper"
  );
  const [dprEquipmentSummary, setDprEquipmentSummary] = useState(
    "1 Transit Mixer, 1 Tower Crane"
  );

  // Safety state (Module 4)
  const [safetyChecklistType, setSafetyChecklistType] = useState(
    "Height / Scaffolding Check"
  );
  const [safetySeverity, setSafetySeverity] =
    useState<SafetyRecord["severity"]>("Medium");
  const [safetyObservation, setSafetyObservation] = useState("");
  const [safetyAction, setSafetyAction] = useState("");
  const [safetyTbtTopic, setSafetyTbtTopic] = useState("PPE & Edge Protection");

  // Hindrance state (Module 10)
  const [hindranceCategory, setHindranceCategory] = useState("Drawing delay");
  const [hindranceDaysLost, setHindranceDaysLost] = useState("1");
  const [hindranceParty, setHindranceParty] = useState<
    "Client" | "PMC" | "Contractor" | "Third party"
  >("Client");
  const [hindranceDesc, setHindranceDesc] = useState("");
  const [hindranceCritical, setHindranceCritical] = useState(true);

  // Manpower state (Module 11)
  const [mpCategory, setMpCategory] =
    useState<ManpowerLogRecord["category"]>("Skilled");
  const [mpTrade, setMpTrade] = useState("Carpenter / Bar Bender");
  const [mpPlanned, setMpPlanned] = useState("20");
  const [mpActual, setMpActual] = useState("18");
  const [mpHours, setMpHours] = useState("8");

  // Logistics Gate Pass state (Module 17)
  const [gpDirection, setGpDirection] = useState<"Inward" | "Outward" | "Returnable">("Inward");
  const [gpVehicle, setGpVehicle] = useState("");
  const [gpParty, setGpParty] = useState("");
  const [gpMaterial, setGpMaterial] = useState("");
  const [gpQty, setGpQty] = useState("");

  // Mobile Snag / Punch state (Module 18)
  const [snagTitle, setSnagTitle] = useState("");
  const [snagSeverity, setSnagSeverity] = useState<"Minor" | "Major" | "Critical">("Major");
  const [snagTrade, setSnagTrade] = useState("Civil Finishing");
  const [snagPhotoUrl, setSnagPhotoUrl] = useState("");

  if (!project || !currentUser) {
    return (
      <MobileShell title="Field Capture" backHref="/m">
        <div className="text-sm text-[#434655]">No project available.</div>
      </MobileShell>
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const fullUserName = `${currentUser.firstName} ${currentUser.lastName}`;
  const locationLabel = wbsSel.wbsPath || project.name;
  const activeTabDef = TAB_CONFIG.find((t) => t.key === tab)!;

  const handleCaptureGps = () => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsCoords({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
          });
        },
        () => {
          setGpsCoords({ lat: 19.076, lng: 72.8777 });
        }
      );
    } else {
      setGpsCoords({ lat: 19.076, lng: 72.8777 });
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prepared = await prepareSitePhotoMedia({
      file,
      projectId,
      isCloudConnected,
    });
    setPhotoPreviewUrl(prepared.dataUrl);
    setPhotoStoragePath(prepared.storagePath);
  };

  const handleSnagPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prepared = await prepareSitePhotoMedia({
      file,
      projectId,
      isCloudConnected,
    });
    setSnagPhotoUrl(prepared.dataUrl);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === "photos") {
      const code = `PHO-${String(sitePhotos.length + 1).padStart(3, "0")}`;
      addSitePhoto({
        projectId,
        contractorOrgId: currentOrg?.id,
        photoCode: code,
        capturedAt: new Date().toISOString(),
        gpsLat: gpsCoords?.lat,
        gpsLng: gpsCoords?.lng,
        locationText: locationLabel,
        wbsNodeId: wbsSel.wbsNodeId,
        wbsPath: locationLabel,
        stage: photoStage,
        category: photoCategory,
        caption: photoCaption.trim() || `${photoStage} ${photoCategory} update`,
        takenBy: fullUserName,
        isVideo: false,
        dataUrl: photoPreviewUrl || undefined,
        storagePath: photoStoragePath,
        extraData,
      });
      setPhotoCaption("");
      setPhotoPreviewUrl("");
      setPhotoStoragePath(undefined);
      setSavedBanner(`Saved Site Photograph ${code}`);
    } else if (tab === "dpr") {
      const qty = Number(dprQtyToday) || 0;
      addDprEntry({
        projectId,
        contractorOrgId: currentOrg?.id,
        reportDate: todayIso,
        weather: dprWeather,
        workHoursLost: 0,
        wbsNodeId: wbsSel.wbsNodeId,
        wbsPath: locationLabel,
        locationText: locationLabel,
        qtyToday: qty,
        qtyCumulative: qty,
        unit: dprUnit,
        plannedQtyToday: Number(dprPlannedQty) || 0,
        manpowerSummary: dprManpowerSummary,
        equipmentSummary: dprEquipmentSummary,
        materialSummary: "Logged from mobile site walk",
        testsRfisSummary: "Logged via mobile field capture",
        photosCount: photoPreviewUrl ? 1 : 0,
        preparedBy: fullUserName,
        status: "Submitted",
        extraData,
      });
      setSavedBanner(`Submitted DPR for ${todayIso}`);
    } else if (tab === "safety") {
      const checkId = `HSE-${String(safetyRecords.length + 1).padStart(3, "0")}`;
      addSafetyRecord({
        projectId,
        contractorOrgId: currentOrg?.id,
        checklistId: checkId,
        recordDate: todayIso,
        inspectorName: fullUserName,
        inspectorRole: currentUser.role,
        locationText: locationLabel,
        wbsPath: locationLabel,
        checklistType: safetyChecklistType,
        observation: safetyObservation.trim() || "Mobile HSE walk inspection",
        severity: safetySeverity,
        correctiveAction: safetyAction.trim() || "Immediate compliance verified",
        responsiblePerson: fullUserName,
        status: "Open",
        tbtTopic: safetyTbtTopic,
        tbtAttendees: 12,
        manHours: 96,
        ltiCount: 0,
        extraData,
      });
      setSafetyObservation("");
      setSafetyAction("");
      setSavedBanner(`Logged Safety Check ${checkId}`);
    } else if (tab === "hindrances") {
      const hindNo = `HIN-${String(hindrances.length + 1).padStart(3, "0")}`;
      addHindrance({
        projectId,
        contractorOrgId: currentOrg?.id,
        hindranceNo: hindNo,
        raisedDate: todayIso,
        category: hindranceCategory,
        locationText: locationLabel,
        wbsPath: locationLabel,
        startDate: todayIso,
        daysLost: Number(hindranceDaysLost) || 0,
        responsibleParty: hindranceParty,
        description: hindranceDesc.trim() || `${hindranceCategory} reported on site`,
        criticalPathImpact: hindranceCritical,
        status: "Open",
        extraData,
      });
      setHindranceDesc("");
      setSavedBanner(`Logged Hindrance ${hindNo}`);
    } else if (tab === "manpower") {
      addManpowerLog({
        projectId,
        contractorOrgId: currentOrg?.id,
        logDate: todayIso,
        contractorName: currentOrg?.name ?? "Site Contractor",
        category: mpCategory,
        trade: mpTrade,
        plannedHeadcount: Number(mpPlanned) || 0,
        actualHeadcount: Number(mpActual) || 0,
        locationText: locationLabel,
        workingHours: Number(mpHours) || 8,
        overtimeHours: 0,
        inductionStatus: "Done",
        extraData,
      });
      setSavedBanner(`Logged Manpower for ${mpTrade}`);
    } else if (tab === "logistics") {
      const passNo = `GP-${gpDirection === "Inward" ? "IN" : "OUT"}-${String(
        gatePasses.length + 120
      )}`;
      addGatePass({
        projectId,
        contractorOrgId: currentOrg?.id,
        passNo,
        direction: gpDirection,
        passDate: todayIso,
        vehicleNo: gpVehicle.trim() || "TBD",
        driverName: "Site Carrier",
        vendorOrParty: gpParty.trim() || "Supplier",
        materialSummary: gpMaterial.trim() || "Site Material",
        qtyDescription: gpQty.trim() || "1 Lot",
        wbsPath: locationLabel,
        status: "Requested",
        requestedBy: fullUserName,
        extraData,
      });
      setGpVehicle("");
      setGpMaterial("");
      setGpQty("");
      setSavedBanner(`Submitted Gate Pass ${passNo}`);
    } else if (tab === "closeout") {
      const snagNo = `SNAG-${String(punchListItems.length + 30).padStart(3, "0")}`;
      addPunchListItem({
        projectId,
        contractorOrgId: currentOrg?.id,
        snagNo,
        title: snagTitle.trim() || `Site snag at ${locationLabel}`,
        discipline: "Finishing",
        severity: snagSeverity,
        wbsPath: locationLabel,
        locationText: locationLabel,
        assignedTrade: snagTrade.trim(),
        status: "Open",
        raisedBy: fullUserName,
        beforePhotoUrl: snagPhotoUrl || undefined,
        extraData,
      });
      setSnagTitle("");
      setSnagPhotoUrl("");
      setSavedBanner(`Logged Snag ${snagNo}`);
    }
    setExtraData({});
  };

  return (
    <MobileShell
      title="Field Quick-Capture"
      subtitle={project.name}
      backHref="/m"
      projectId={projectId}
    >
      <div className="space-y-4">
        {/* Horizontal Module Tabs */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {TAB_CONFIG.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setTab(item.key);
                setSavedBanner(null);
              }}
              className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[8px] border text-[11px] font-bold transition-colors ${
                tab === item.key
                  ? "bg-[#0037B0] text-white border-[#0037B0]"
                  : "bg-white text-[#434655] border-[#C4C5D7]"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {savedBanner && (
          <div className="p-3 rounded-[8px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#C4C5D7] rounded-[8px] p-4 space-y-3.5"
        >
          <WbsCascadingSelector
            projectId={projectId}
            wbsNodes={wbsNodes}
            value={wbsSel}
            onChange={setWbsSel}
            layout="stack"
          />

          {tab === "photos" && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Stage
                  </label>
                  <select
                    value={photoStage}
                    onChange={(e) =>
                      setPhotoStage(e.target.value as SitePhotoRecord["stage"])
                    }
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="Before">Before</option>
                    <option value="During">During</option>
                    <option value="After">After</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Category
                  </label>
                  <select
                    value={photoCategory}
                    onChange={(e) =>
                      setPhotoCategory(
                        e.target.value as SitePhotoRecord["category"]
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="Progress">Progress</option>
                    <option value="Quality">Quality</option>
                    <option value="Safety">Safety</option>
                    <option value="Hindrance">Hindrance</option>
                    <option value="Material">Material</option>
                    <option value="Testing">Testing</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] text-xs font-bold text-[#0037B0]"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {gpsCoords
                    ? `${gpsCoords.lat}, ${gpsCoords.lng}`
                    : "Tag GPS Coordinates"}
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] text-xs font-bold text-[#191C1E] cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  Pick Image
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFilePick}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Photo Caption
                </label>
                <input
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="Describe work visible in photo"
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
            </>
          )}

          {tab === "dpr" && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Qty Today
                  </label>
                  <input
                    type="number"
                    value={dprQtyToday}
                    onChange={(e) => setDprQtyToday(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Plan Qty
                  </label>
                  <input
                    type="number"
                    value={dprPlannedQty}
                    onChange={(e) => setDprPlannedQty(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Unit
                  </label>
                  <input
                    value={dprUnit}
                    onChange={(e) => setDprUnit(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Weather
                  </label>
                  <select
                    value={dprWeather}
                    onChange={(e) => setDprWeather(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="Clear">Clear</option>
                    <option value="Cloudy">Cloudy</option>
                    <option value="Rain">Rain</option>
                    <option value="High Wind">High Wind</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Manpower Deployed
                  </label>
                  <input
                    value={dprManpowerSummary}
                    onChange={(e) => setDprManpowerSummary(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Equipment Deployed
                </label>
                <input
                  value={dprEquipmentSummary}
                  onChange={(e) => setDprEquipmentSummary(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
            </>
          )}

          {tab === "safety" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Checklist Type
                  </label>
                  <input
                    value={safetyChecklistType}
                    onChange={(e) => setSafetyChecklistType(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Severity
                  </label>
                  <select
                    value={safetySeverity}
                    onChange={(e) =>
                      setSafetySeverity(e.target.value as SafetyRecord["severity"])
                    }
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  TBT Topic
                </label>
                <input
                  value={safetyTbtTopic}
                  onChange={(e) => setSafetyTbtTopic(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Site Observation
                </label>
                <textarea
                  rows={2}
                  value={safetyObservation}
                  onChange={(e) => setSafetyObservation(e.target.value)}
                  placeholder="Describe hazard or compliance finding"
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Immediate Corrective Action
                </label>
                <input
                  value={safetyAction}
                  onChange={(e) => setSafetyAction(e.target.value)}
                  placeholder="Action assigned on site"
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
            </>
          )}

          {tab === "hindrances" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Category
                  </label>
                  <select
                    value={hindranceCategory}
                    onChange={(e) => setHindranceCategory(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="Drawing delay">Drawing delay</option>
                    <option value="Utility">Utility</option>
                    <option value="ROW">ROW</option>
                    <option value="Material">Material</option>
                    <option value="Weather">Weather</option>
                    <option value="Approval">Approval</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Days Lost
                  </label>
                  <input
                    type="number"
                    value={hindranceDaysLost}
                    onChange={(e) => setHindranceDaysLost(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 items-center">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Responsible Party
                  </label>
                  <select
                    value={hindranceParty}
                    onChange={(e) =>
                      setHindranceParty(
                        e.target.value as
                          | "Client"
                          | "PMC"
                          | "Contractor"
                          | "Third party"
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="Client">Client</option>
                    <option value="PMC">PMC</option>
                    <option value="Contractor">Contractor</option>
                    <option value="Third party">Third party</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-[#191C1E] pt-4">
                  <input
                    type="checkbox"
                    checked={hindranceCritical}
                    onChange={(e) => setHindranceCritical(e.target.checked)}
                  />
                  Critical Path Impact
                </label>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={hindranceDesc}
                  onChange={(e) => setHindranceDesc(e.target.value)}
                  placeholder="Describe blocker & impacted workfront"
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
            </>
          )}

          {tab === "manpower" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Category
                  </label>
                  <select
                    value={mpCategory}
                    onChange={(e) =>
                      setMpCategory(
                        e.target.value as ManpowerLogRecord["category"]
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                  >
                    <option value="Skilled">Skilled</option>
                    <option value="Semi-skilled">Semi-skilled</option>
                    <option value="Unskilled">Unskilled</option>
                    <option value="Staff">Staff</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Trade / Skill
                  </label>
                  <input
                    value={mpTrade}
                    onChange={(e) => setMpTrade(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Planned
                  </label>
                  <input
                    type="number"
                    value={mpPlanned}
                    onChange={(e) => setMpPlanned(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Actual
                  </label>
                  <input
                    type="number"
                    value={mpActual}
                    onChange={(e) => setMpActual(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Hours
                  </label>
                  <input
                    type="number"
                    value={mpHours}
                    onChange={(e) => setMpHours(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                </div>
              </div>
            </>
          )}

          {tab === "logistics" && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={gpDirection}
                  onChange={(e) =>
                    setGpDirection(e.target.value as "Inward" | "Outward" | "Returnable")
                  }
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  <option value="Inward">Inward Gate Pass</option>
                  <option value="Outward">Outward Gate Pass</option>
                  <option value="Returnable">Returnable</option>
                </select>
                <input
                  required
                  placeholder="Vehicle No."
                  value={gpVehicle}
                  onChange={(e) => setGpVehicle(e.target.value)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
              <input
                required
                placeholder="Vendor / Supplier"
                value={gpParty}
                onChange={(e) => setGpParty(e.target.value)}
                className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Material Summary"
                  value={gpMaterial}
                  onChange={(e) => setGpMaterial(e.target.value)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
                <input
                  required
                  placeholder="Qty & Unit"
                  value={gpQty}
                  onChange={(e) => setGpQty(e.target.value)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
            </div>
          )}

          {tab === "closeout" && (
            <div className="space-y-2.5">
              <input
                required
                placeholder="Snag / Punch Title"
                value={snagTitle}
                onChange={(e) => setSnagTitle(e.target.value)}
                className="w-full px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={snagSeverity}
                  onChange={(e) =>
                    setSnagSeverity(e.target.value as "Minor" | "Major" | "Critical")
                  }
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  <option value="Critical">Critical</option>
                  <option value="Major">Major</option>
                  <option value="Minor">Minor</option>
                </select>
                <input
                  required
                  placeholder="Assigned Trade"
                  value={snagTrade}
                  onChange={(e) => setSnagTrade(e.target.value)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
              <label className="block text-[11px] font-bold text-[#434655]">
                Attach Compressed Snag Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleSnagPhotoPick}
                  className="mt-1 block text-xs"
                />
              </label>
            </div>
          )}

          <DynamicModuleFields
            moduleNo={activeTabDef.moduleNo}
            projectType={pt}
            values={extraData}
            onChange={setExtraData}
            columns={1}
          />

          <button
            type="submit"
            className="w-full py-2.5 rounded-[8px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-sm font-bold"
          >
            Save {activeTabDef.label} Record
          </button>
        </form>

        {/* Live Counts Summary */}
        <div className="bg-white border border-[#C4C5D7] rounded-[8px] p-3 text-xs text-[#434655] flex flex-wrap justify-between gap-2">
          <span>
            Photos:{" "}
            <strong>{sitePhotos.filter((r) => r.projectId === projectId).length}</strong>
          </span>
          <span>
            DPRs:{" "}
            <strong>{dprEntries.filter((r) => r.projectId === projectId).length}</strong>
          </span>
          <span>
            Safety:{" "}
            <strong>{safetyRecords.filter((r) => r.projectId === projectId).length}</strong>
          </span>
          <span>
            Hindrances:{" "}
            <strong>{hindrances.filter((r) => r.projectId === projectId).length}</strong>
          </span>
          <span>
            Manpower:{" "}
            <strong>{manpowerLogs.filter((r) => r.projectId === projectId).length}</strong>
          </span>
          <span>
            Gate Passes:{" "}
            <strong>{gatePasses.filter((r) => r.projectId === projectId).length}</strong>
          </span>
          <span>
            Snags:{" "}
            <strong>{punchListItems.filter((r) => r.projectId === projectId).length}</strong>
          </span>
        </div>
      </div>
    </MobileShell>
  );
}

export default function MobileFieldCapturePage() {
  return (
    <Suspense
      fallback={
        <MobileShell title="Field Quick-Capture" backHref="/m">
          <div className="text-xs text-[#434655]">Loading field form...</div>
        </MobileShell>
      }
    >
      <MobileFieldInner />
    </Suspense>
  );
}
