"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  MapPin,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import {
  ClassificationStandard,
  CommercialMode,
  CurrencyCode,
  RegionProfile,
  ScheduleTemplateType,
  WbsMode,
} from "@/lib/types";
import {
  CLASSIFICATION_STANDARD_LABELS,
  getRegionProfileMeta,
  REGION_PROFILES,
} from "@/lib/global/regions";
import { CURRENCIES } from "@/lib/global/currencyAndTax";
import {
  PROJECT_TYPE_LABELS,
  PROJECT_TYPE_SUBTITLES,
  ProjectType,
} from "@/lib/modules/types";

const WBS_MODE_LABELS: Record<WbsMode, string> = {
  hybrid: "Hybrid WBS (Sync + Async)",
  synchronous: "Synchronous WBS",
  asynchronous: "Asynchronous WBS",
};

export default function ProjectsPage() {
  const { projects, projectMembers, currentUser, createProject, deleteProject } = useApp();
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [location, setLocation] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [projectType, setProjectType] = useState<ProjectType>("commercial");
  const [regionProfile, setRegionProfile] = useState<RegionProfile>("india");
  const [classificationStandard, setClassificationStandard] =
    useState<ClassificationStandard>("cpwd_is");
  const [commercialMode, setCommercialMode] = useState<CommercialMode>("boq_sor");
  const [authorityHoldGating, setAuthorityHoldGating] = useState(false);
  const [scheduleType, setScheduleType] = useState<ScheduleTemplateType>("Blank WBS");
  const [wbsMode, setWbsMode] = useState<WbsMode>("hybrid");
  const [seedFromCatalog, setSeedFromCatalog] = useState(true);
  const [startDate, setStartDate] = useState("2026-12-03");
  const [endDate, setEndDate] = useState("2028-03-31");

  const allowedProjectIds = new Set(
    projectMembers
      .filter((m) => currentUser && m.personId === currentUser.id && m.active)
      .map((m) => m.projectId)
  );

  const filtered = projects
    .filter((p) =>
      currentUser?.role === "admin" ? true : allowedProjectIds.has(p.id)
    )
    .filter(
      (p) =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.code.toLowerCase().includes(search.toLowerCase()) ||
        p.location.toLowerCase().includes(search.toLowerCase())
    );

  const handleRegionChange = (nextRegion: RegionProfile) => {
    setRegionProfile(nextRegion);
    const meta = getRegionProfileMeta(nextRegion);
    setClassificationStandard(meta.defaultClassification);
    setCommercialMode(meta.defaultCommercialMode);
    setCurrency(meta.defaultCurrency);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    const regionMeta = getRegionProfileMeta(regionProfile);
    createProject({
      code: code.trim(),
      name: name.trim(),
      clientName: clientName.trim() || "Client",
      location: location.trim() || "Site",
      currency,
      projectType,
      regionProfile,
      classificationStandard,
      commercialMode,
      taxConfig: regionMeta.defaultTaxConfig,
      authorityHoldGating,
      scheduleType,
      wbsMode,
      seedWbsFromCatalog: seedFromCatalog,
      startDate,
      endDate,
    });
    setCode("");
    setName("");
    setClientName("");
    setLocation("");
    setShowCreate(false);
  };

  return (
    <WebShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline font-bold text-[28px] leading-9 tracking-tight text-[#191C1E]">
              Projects
            </h1>
            <p className="text-sm text-[#434655]">
              Open a project to manage Site Data, Quality RFIs, and Safety.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-sm font-bold transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Project
          </button>
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#0037B0]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded-[4px] bg-[#F2F4F6] border border-[#C4C5D7] text-[#191C1E]">
                    {p.code}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#99EFE5]/40 text-[#006A63]">
                      {PROJECT_TYPE_LABELS[p.projectType ?? "commercial"]}
                    </span>
                    <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#E0F2FE] text-[#0369A1]">
                      {WBS_MODE_LABELS[p.wbsMode ?? "hybrid"]}
                    </span>
                    <span className="font-mono-tabular text-xs font-semibold text-[#434655]">
                      {p.currency}
                    </span>
                  </div>
                </div>

                <div>
                  <h2 className="font-headline font-bold text-lg text-[#191C1E]">
                    {p.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#434655] mt-1.5">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#747686]" />
                      {p.location} · {p.clientName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-[#747686]" />
                      PM: {p.pmName}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <Calendar className="w-3.5 h-3.5 text-[#747686]" />
                      {p.startDate} → {p.endDate}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {p.modules.map((mod) => (
                    <span
                      key={mod}
                      className={`px-2 py-0.5 rounded-[4px] text-[11px] font-bold border ${
                        mod === "Quality"
                          ? "bg-[#E0E1F4] text-[#0037B0] border-[#C4C5D7]"
                          : "bg-[#F2F4F6] text-[#434655] border-[#E6E8EA]"
                      }`}
                    >
                      {mod}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#ECEEF0]">
                <Link
                  href={`/projects/${p.id}/quality/rfi`}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0037B0] hover:underline"
                >
                  Open Project
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <div className="flex items-center gap-3">
                  <Link
                    href={`/projects/${p.id}/setup`}
                    className="text-xs font-bold text-[#434655] hover:text-[#191C1E]"
                  >
                    Setup
                  </Link>
                  {currentUser?.role === "admin" && (
                    <button
                      type="button"
                      onClick={() => deleteProject(p.id)}
                      title="Delete project (Admin only)"
                      className="p-1.5 rounded-[6px] text-[#747686] hover:text-[#BA1A1A] hover:bg-[#FFDAD6]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Create Project Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-bold text-lg text-[#191C1E]">
                Create New Project
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-[#747686] hover:text-[#191C1E]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Project Type (Drives Module Fields &amp; Items Catalog)
                </label>
                <select
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value as ProjectType)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-[#FFFFFF]"
                >
                  {(Object.keys(PROJECT_TYPE_LABELS) as ProjectType[]).map((pt) => (
                    <option key={pt} value={pt}>
                      {PROJECT_TYPE_LABELS[pt]} — {PROJECT_TYPE_SUBTITLES[pt]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Project Code
                  </label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. PRJ-02"
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Project Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Project Name"
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Project Type (Drives Module Fields &amp; Items Catalog)
                </label>
                <select
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value as ProjectType)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-[#FFFFFF]"
                >
                  {(Object.keys(PROJECT_TYPE_LABELS) as ProjectType[]).map((pt) => (
                    <option key={pt} value={pt}>
                      {PROJECT_TYPE_LABELS[pt]} — {PROJECT_TYPE_SUBTITLES[pt]}
                    </option>
                  ))}
                </select>
              </div>
              {/* Clean single Project Type selector + Regional Localization */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Project Region Profile
                  </label>
                  <select
                    value={regionProfile}
                    onChange={(e) => handleRegionChange(e.target.value as RegionProfile)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-[#FFFFFF]"
                  >
                    {(Object.keys(REGION_PROFILES) as RegionProfile[]).map((rp) => (
                      <option key={rp} value={rp}>
                        {REGION_PROFILES[rp].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Classification Standard
                  </label>
                  <select
                    value={classificationStandard}
                    onChange={(e) =>
                      setClassificationStandard(e.target.value as ClassificationStandard)
                    }
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-[#FFFFFF]"
                  >
                    {(
                      Object.keys(CLASSIFICATION_STANDARD_LABELS) as ClassificationStandard[]
                    ).map((cs) => (
                      <option key={cs} value={cs}>
                        {CLASSIFICATION_STANDARD_LABELS[cs]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Client Name
                  </label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Client Name"
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Location"
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Commercial Mode
                  </label>
                  <select
                    value={commercialMode}
                    onChange={(e) => setCommercialMode(e.target.value as CommercialMode)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-[#FFFFFF]"
                  >
                    <option value="boq_sor">BOQ / SOR + RA Bills / IPC</option>
                    <option value="spec_aia">Spec SOV + AIA G702/G703 Pay Apps</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-[#FFFFFF]"
                  >
                    {(Object.keys(CURRENCIES) as CurrencyCode[]).map((cur) => (
                      <option key={cur} value={cur}>
                        {CURRENCIES[cur].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Schedule / WBS Template
                </label>
                <select
                  value={scheduleType}
                  onChange={(e) => {
                    const val = e.target.value as ScheduleTemplateType;
                    setScheduleType(val);
                    if (val === "Standard Residential") setWbsMode("synchronous");
                    else if (val === "Asymmetric Infrastructure") setWbsMode("asynchronous");
                  }}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-[#FFFFFF]"
                >
                  <option value="Blank WBS">Blank WBS (Start Empty)</option>
                  <option value="Standard Residential">Standard Residential (Sync L3)</option>
                  <option value="Asymmetric Infrastructure">Asymmetric Infrastructure (L2–L5)</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#191C1E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={authorityHoldGating}
                  onChange={(e) => setAuthorityHoldGating(e.target.checked)}
                />
                <span>
                  Enforce secondary Authority / Civil Defense Witness sign-off on Crosswalk Hold Points
                </span>
              </label>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  WBS Structure Mode
                </label>
                <select
                  value={wbsMode}
                  onChange={(e) => setWbsMode(e.target.value as WbsMode)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-[#FFFFFF]"
                >
                  <option value="hybrid">Hybrid — Synchronous Parallel &amp; Asymmetric Depths</option>
                  <option value="synchronous">Synchronous — Parallel Uniform Workstreams</option>
                  <option value="asynchronous">Asynchronous (Asymmetric) — Variable Depth (L1–L6)</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#191C1E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={seedFromCatalog}
                  onChange={(e) => setSeedFromCatalog(e.target.checked)}
                />
                <span>
                  Auto-seed WBS from <strong>{PROJECT_TYPE_LABELS[projectType]}</strong> Master Items &amp; Sub-Items catalog
                </span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#434655]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WebShell>
  );
}
