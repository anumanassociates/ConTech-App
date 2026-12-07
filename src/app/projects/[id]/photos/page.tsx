"use client";

import React, { use, useState } from "react";
import { Camera, MapPin, Video, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import {
  resolveInitialWbsSelection,
  WbsCascadingSelector,
  WbsSelectionValue,
} from "@/components/WbsCascadingSelector";
import { prepareSitePhotoMedia } from "@/lib/media/uploadMedia";
import { useApp } from "@/lib/store/AppContext";
import { canUserSeeModuleRecord } from "@/lib/workflow";
import { SitePhotoRecord } from "@/lib/modules/types";

export default function SitePhotographsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { projects, wbsNodes, sitePhotos, currentUser, currentOrg, isCloudConnected, addSitePhoto } = useApp();
  const project = projects.find((p) => p.id === id);

  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showAdd, setShowAdd] = useState(false);

  const [wbsSel, setWbsSel] = useState<WbsSelectionValue>(() =>
    resolveInitialWbsSelection(wbsNodes, id)
  );
  const [locationText, setLocationText] = useState("");
  const [gpsLat, setGpsLat] = useState("18.5204");
  const [gpsLng, setGpsLng] = useState("73.8567");
  const [stage, setStage] = useState<SitePhotoRecord["stage"]>("During");
  const [category, setCategory] = useState<SitePhotoRecord["category"]>("Progress");
  const [caption, setCaption] = useState("");
  const [linkedRecordType, setLinkedRecordType] = useState("RFI");
  const [linkedRecordRef, setLinkedRecordRef] = useState("");
  const [isVideo, setIsVideo] = useState(false);
  const [dataUrl, setDataUrl] = useState<string | undefined>(undefined);
  const [storagePath, setStoragePath] = useState<string | undefined>(undefined);
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const scoped = sitePhotos.filter(
    (p) =>
      p.projectId === id &&
      canUserSeeModuleRecord(p.contractorOrgId, currentUser) &&
      (categoryFilter === "All" || p.category === categoryFilter)
  );

  const captureBrowserGps = () => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setGpsLat(pos.coords.latitude.toFixed(4));
        setGpsLng(pos.coords.longitude.toFixed(4));
      });
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prepared = await prepareSitePhotoMedia({
      file,
      projectId: id,
      isCloudConnected,
    });
    setDataUrl(prepared.dataUrl);
    setStoragePath(prepared.storagePath);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const code = `PH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(
      sitePhotos.length + 1
    ).padStart(3, "0")}`;
    addSitePhoto({
      projectId: id,
      contractorOrgId: currentOrg?.type === "contractor" ? currentOrg.id : undefined,
      photoCode: code,
      capturedAt: new Date().toISOString(),
      gpsLat: gpsLat ? Number(gpsLat) : undefined,
      gpsLng: gpsLng ? Number(gpsLng) : undefined,
      locationText: locationText || wbsSel.wbsPath,
      wbsNodeId: wbsSel.wbsNodeId,
      wbsPath: wbsSel.wbsPath,
      stage,
      category,
      caption,
      takenBy: `${currentUser.firstName} ${currentUser.lastName}`,
      linkedRecordType: linkedRecordRef ? linkedRecordType : undefined,
      linkedRecordRef: linkedRecordRef || undefined,
      isVideo,
      dataUrl,
      storagePath,
      extraData,
    });
    setCaption("");
    setLocationText("");
    setLinkedRecordRef("");
    setDataUrl(undefined);
    setStoragePath(undefined);
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={2}
          actionLabel="Upload Photo / Video"
          onAction={() => setShowAdd(true)}
        />

        <div className="flex flex-wrap gap-2">
          {["All", "Progress", "Quality", "Safety", "Hindrance", "Material", "Testing"].map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-bold border ${
                  categoryFilter === cat
                    ? "bg-[#0037B0] text-white border-[#0037B0]"
                    : "bg-white text-[#434655] border-[#C4C5D7]"
                }`}
              >
                {cat}
              </button>
            )
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {scoped.map((ph) => (
            <div
              key={ph.id}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] overflow-hidden flex flex-col justify-between"
            >
              {ph.dataUrl ? (
                <img
                  src={ph.dataUrl}
                  alt={ph.caption || ph.photoCode}
                  className="w-full h-44 object-cover bg-[#F2F4F6]"
                />
              ) : (
                <div className="w-full h-36 bg-[#F2F4F6] flex flex-col items-center justify-center text-[#747686] gap-1">
                  {ph.isVideo ? <Video className="w-7 h-7" /> : <Camera className="w-7 h-7" />}
                  <span className="font-mono-tabular text-[11px] font-bold">{ph.photoCode}</span>
                </div>
              )}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-xs font-bold text-[#0037B0]">
                    {ph.photoCode}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#E0F2FE] text-[#0369A1]">
                      {ph.stage}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#ECEEF0] text-[#434655]">
                      {ph.category}
                    </span>
                  </div>
                </div>
                <div className="text-xs font-bold text-[#191C1E]">{ph.caption || "Site progress record"}</div>
                <div className="text-[11px] text-[#434655]">
                  <strong>WBS:</strong> {ph.wbsPath || ph.locationText}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#ECEEF0] text-[10px] text-[#747686]">
                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                    <MapPin className="w-3 h-3" />
                    {ph.gpsLat != null && ph.gpsLng != null
                      ? `${ph.gpsLat}, ${ph.gpsLng}`
                      : "No GPS"}
                  </span>
                  <span>
                    {ph.takenBy}
                    {ph.linkedRecordRef ? ` · ${ph.linkedRecordType} ${ph.linkedRecordRef}` : ""}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#C4C5D7] rounded-[8px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline font-bold text-lg">Log Site Photograph / Video</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>

            <WbsCascadingSelector
              projectId={id}
              wbsNodes={wbsNodes}
              value={wbsSel}
              onChange={setWbsSel}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Location / Chainage
                </label>
                <input
                  value={locationText}
                  onChange={(e) => setLocationText(e.target.value)}
                  placeholder="Ch. 12+450, Pier P-27"
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">Stage</label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as SitePhotoRecord["stage"])}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  <option value="Before">Before</option>
                  <option value="During">During</option>
                  <option value="After">After</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SitePhotoRecord["category"])}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">GPS Latitude</label>
                <input
                  value={gpsLat}
                  onChange={(e) => setGpsLat(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">GPS Longitude</label>
                <input
                  value={gpsLng}
                  onChange={(e) => setGpsLng(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                />
              </div>
              <button
                type="button"
                onClick={captureBrowserGps}
                className="px-3 py-2 rounded-[6px] border border-[#0037B0] text-[#0037B0] text-xs font-bold"
              >
                Use Device GPS
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">Linked Record</label>
                <select
                  value={linkedRecordType}
                  onChange={(e) => setLinkedRecordType(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  <option value="RFI">RFI</option>
                  <option value="DPR">DPR</option>
                  <option value="IPC">IPC</option>
                  <option value="NCR">NCR</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">Record Ref No.</label>
                <input
                  value={linkedRecordRef}
                  onChange={(e) => setLinkedRecordRef(e.target.value)}
                  placeholder="e.g. RFI-0412"
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-[#191C1E] pt-5">
                <input
                  type="checkbox"
                  checked={isVideo}
                  onChange={(e) => setIsVideo(e.target.checked)}
                />
                Video Evidence (Load/Hydro Test)
              </label>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">Caption / Remarks *</label>
              <input
                required
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Rebar cage before pour, cover blocks in place"
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#434655] mb-1">Photo File</label>
              <input type="file" accept="image/*,video/*" onChange={handleFile} className="text-xs" />
            </div>

            <DynamicModuleFields
              moduleNo={2}
              projectType={project.projectType ?? "commercial"}
              values={extraData}
              onChange={setExtraData}
            />

            <div className="flex justify-end gap-2 pt-2">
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
                Save Photo Record
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
