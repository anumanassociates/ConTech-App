"use client";

import React, { use, useState } from "react";
import { ChevronRight, FolderTree, Plus, Search } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";

export default function ProjectSetupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    projects,
    wbsNodes,
    people,
    projectMembers,
    addWbsNode,
    toggleProjectMember,
    updateProjectSla,
  } = useApp();

  const project = projects.find((p) => p.id === id);
  const [tab, setTab] = useState<"wbs" | "people" | "quality" | "safety">("wbs");
  const [wbsSearch, setWbsSearch] = useState("");
  const [peopleSearch, setPeopleSearch] = useState("");

  const towers = wbsNodes.filter(
    (n) =>
      n.projectId === id &&
      n.levelType === "Tower" &&
      n.name.toLowerCase().includes(wbsSearch.toLowerCase())
  );
  const [selectedTowerId, setSelectedTowerId] = useState<string>(towers[0]?.id ?? "");
  const [newTowerName, setNewTowerName] = useState("");
  const [newFloorName, setNewFloorName] = useState("");

  const [slaAssign, setSlaAssign] = useState(project?.slaConfig.assignmentHours ?? 4);
  const [slaReview, setSlaReview] = useState(project?.slaConfig.reviewHours ?? 24);
  const [slaWarn, setSlaWarn] = useState(project?.slaConfig.nearBreachHours ?? 2);
  const [slaNotice, setSlaNotice] = useState(project?.slaConfig.noticePeriodHours ?? 24);
  const [slaSaved, setSlaSaved] = useState(false);

  if (!project) {
    return (
      <WebShell>
        <div className="text-sm text-[#434655]">Project not found.</div>
      </WebShell>
    );
  }

  const activeTowerId =
    towers.find((t) => t.id === selectedTowerId)?.id ?? towers[0]?.id ?? "";
  const floors = wbsNodes.filter(
    (n) => n.projectId === id && n.levelType === "Floor" && n.parentId === activeTowerId
  );

  const filteredPeople = people.filter((p) =>
    `${p.firstName} ${p.lastName} ${p.designation}`
      .toLowerCase()
      .includes(peopleSearch.toLowerCase())
  );

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <div>
          <div className="text-xs font-bold text-[#747686] uppercase tracking-wider">
            {project.name}
          </div>
          <h1 className="font-headline font-bold text-[26px] text-[#191C1E]">
            Project Setup
          </h1>
        </div>

        {/* Sub-tabs */}
        <div className="flex border-b border-[#C4C5D7] gap-6">
          {(["wbs", "people", "quality", "safety"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`pb-2.5 text-sm font-bold capitalize border-b-2 transition-colors ${
                tab === t
                  ? "border-[#0037B0] text-[#0037B0]"
                  : "border-transparent text-[#434655] hover:text-[#191C1E]"
              }`}
            >
              {t === "wbs" ? "WBS" : t}
            </button>
          ))}
        </div>

        {tab === "wbs" && (
          <div className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
              <input
                type="search"
                value={wbsSearch}
                onChange={(e) => setWbsSearch(e.target.value)}
                placeholder="Search WBS structure"
                className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Tower Column */}
              <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#434655] flex items-center gap-1.5">
                    <FolderTree className="w-3.5 h-3.5" />
                    Tower / Zone
                  </span>
                </div>
                <div className="divide-y divide-[#ECEEF0]">
                  {towers.map((tw) => (
                    <button
                      key={tw.id}
                      type="button"
                      onClick={() => setSelectedTowerId(tw.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[6px] text-sm font-bold ${
                        activeTowerId === tw.id
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "hover:bg-[#F2F4F6] text-[#191C1E]"
                      }`}
                    >
                      <span>{tw.name}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 pt-2 border-t border-[#ECEEF0]">
                  <input
                    placeholder="Add Tower / Zone..."
                    value={newTowerName}
                    onChange={(e) => setNewTowerName(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newTowerName.trim()) return;
                      addWbsNode({
                        projectId: id,
                        parentId: null,
                        levelType: "Tower",
                        name: newTowerName.trim(),
                      });
                      setNewTowerName("");
                    }}
                    className="px-3 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {/* Floor Column */}
              <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#434655]">
                  Floor / Level
                </div>
                <div className="divide-y divide-[#ECEEF0]">
                  {floors.length === 0 ? (
                    <div className="text-xs text-[#747686] py-4">
                      Select a Tower or add floors below.
                    </div>
                  ) : (
                    floors.map((fl) => (
                      <div
                        key={fl.id}
                        className="flex items-center justify-between px-3 py-2.5 text-sm text-[#191C1E]"
                      >
                        <span>{fl.name}</span>
                        <ChevronRight className="w-4 h-4 text-[#747686]" />
                      </div>
                    ))
                  )}
                </div>
                {activeTowerId && (
                  <div className="flex gap-2 pt-2 border-t border-[#ECEEF0]">
                    <input
                      placeholder="Add Floor / Level..."
                      value={newFloorName}
                      onChange={(e) => setNewFloorName(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-[6px] border border-[#C4C5D7] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newFloorName.trim()) return;
                        addWbsNode({
                          projectId: id,
                          parentId: activeTowerId,
                          levelType: "Floor",
                          name: newFloorName.trim(),
                        });
                        setNewFloorName("");
                      }}
                      className="px-3 py-1.5 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "people" && (
          <div className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
              <input
                type="search"
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
                placeholder="Search people"
                className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm"
              />
            </div>

            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] divide-y divide-[#ECEEF0]">
              {filteredPeople.map((person) => {
                const member = projectMembers.find(
                  (m) => m.projectId === id && m.personId === person.id
                );
                const isActive = Boolean(member?.active);
                return (
                  <label
                    key={person.id}
                    className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-[#F7F9FB]"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={() => toggleProjectMember(id, person.id)}
                        className="rounded border-[#747686] text-[#0037B0]"
                      />
                      <div>
                        <div className="text-sm font-bold text-[#191C1E]">
                          {person.firstName} {person.lastName}
                        </div>
                        <div className="text-xs text-[#434655]">
                          {person.designation} · {person.role.replace("_", " ")}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-[4px] ${
                        isActive
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : "bg-[#ECEEF0] text-[#434655]"
                      }`}
                    >
                      {isActive ? "Active" : "Unassigned"}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {tab === "quality" && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 max-w-xl space-y-4">
            <h2 className="font-headline font-bold text-lg text-[#191C1E]">
              Quality &amp; SLA Configuration
            </h2>
            <p className="text-xs text-[#434655]">
              Configure clock-hour SLA targets and notice period for this project.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Assignment SLA (hours)
                </label>
                <input
                  type="number"
                  value={slaAssign}
                  onChange={(e) => setSlaAssign(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Review SLA (hours)
                </label>
                <input
                  type="number"
                  value={slaReview}
                  onChange={(e) => setSlaReview(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Near-breach warning (hours left)
                </label>
                <input
                  type="number"
                  value={slaWarn}
                  onChange={(e) => setSlaWarn(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Inspection notice period (hours)
                </label>
                <input
                  type="number"
                  value={slaNotice}
                  onChange={(e) => setSlaNotice(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm"
                />
              </div>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  updateProjectSla(id, {
                    assignmentHours: slaAssign,
                    reviewHours: slaReview,
                    nearBreachHours: slaWarn,
                    noticePeriodHours: slaNotice,
                  });
                  setSlaSaved(true);
                  setTimeout(() => setSlaSaved(false), 2000);
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save SLA Settings
              </button>
              {slaSaved && (
                <span className="text-xs font-bold text-[#15803D]">
                  SLA configuration saved
                </span>
              )}
            </div>
          </div>
        )}

        {tab === "safety" && (
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 text-sm text-[#434655]">
            Safety module configuration is scheduled after the SiteCheck RFI MVP.
          </div>
        )}
      </div>
    </WebShell>
  );
}
