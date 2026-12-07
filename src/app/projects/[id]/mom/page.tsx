"use client";

import React, { use, useState } from "react";
import { X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { ModuleHeader } from "@/components/ModuleHeader";
import { DynamicModuleFields } from "@/components/DynamicModuleFields";
import { useApp } from "@/lib/store/AppContext";
import { MomActionItem } from "@/lib/modules/types";

export default function MomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { projects, momMeetings, currentUser, addMomMeeting, toggleMomActionStatus } =
    useApp();
  const project = projects.find((p) => p.id === id);

  const [showAdd, setShowAdd] = useState(false);
  const [meetingType, setMeetingType] = useState("Weekly progress");
  const [venue, setVenue] = useState("Site conference room");
  const [attendees, setAttendees] = useState("");
  const [agenda, setAgenda] = useState("");
  const [decisionsTaken, setDecisionsTaken] = useState("");
  const [newActionText, setNewActionText] = useState("");
  const [newActionOwner, setNewActionOwner] = useState("");
  const [newActionDue, setNewActionDue] = useState("2026-12-18");
  const [linkedRefs, setLinkedRefs] = useState("");
  const [extraData, setExtraData] = useState<Record<string, string | number | boolean>>({});

  if (!project || !currentUser) {
    return (
      <WebShell projectId={id}>
        <div className="text-sm text-[#434655]">Project not found or sign in required.</div>
      </WebShell>
    );
  }

  const meetings = momMeetings.filter((m) => m.projectId === id);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const carriedOver: MomActionItem[] = meetings.flatMap((m) =>
      m.actionItems
        .filter((a) => a.status === "Open")
        .map((a) => ({ ...a, carriedOver: true }))
    );
    const items: MomActionItem[] = [
      ...carriedOver,
      ...(newActionText.trim()
        ? [
            {
              id: `act-${Date.now()}`,
              action: newActionText.trim(),
              responsible: newActionOwner || "Team",
              dueDate: newActionDue,
              status: "Open" as const,
            },
          ]
        : []),
    ];

    addMomMeeting({
      projectId: id,
      momNo: `MOM-PRG-${String(meetings.length + 5).padStart(3, "0")}`,
      meetingDate: new Date().toISOString().slice(0, 10),
      meetingTime: "11:00",
      venue,
      meetingType,
      attendees,
      agenda,
      discussionPoints: agenda,
      decisionsTaken,
      actionItems: items,
      carryOverOpenCount: carriedOver.length,
      linkedRefs: linkedRefs || undefined,
      verifiedBy: `${currentUser.firstName} ${currentUser.lastName}`,
      extraData,
    });
    setAgenda("");
    setDecisionsTaken("");
    setNewActionText("");
    setExtraData({});
    setShowAdd(false);
  };

  return (
    <WebShell projectId={id}>
      <div className="space-y-6">
        <ModuleHeader
          projectId={id}
          projectType={project.projectType ?? "commercial"}
          moduleNo={13}
          actionLabel={currentUser.role !== "client" ? "New MOM (Auto-Carries Open Actions)" : undefined}
          onAction={() => setShowAdd(true)}
        />

        <div className="space-y-4">
          {meetings.map((m) => (
            <div
              key={m.id}
              className="bg-white border border-[#C4C5D7] rounded-[8px] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0]">
                    {m.momNo}
                  </span>
                  <span className="font-headline font-bold text-sm text-[#191C1E]">
                    {m.meetingType} · {m.meetingDate} ({m.meetingTime})
                  </span>
                </div>
                <span className="text-xs text-[#434655]">
                  Venue: {m.venue} · Carry-over open: {m.carryOverOpenCount}
                </span>
              </div>

              <div className="text-xs text-[#434655] space-y-1">
                <div>
                  <strong>Attendees:</strong> {m.attendees}
                </div>
                <div>
                  <strong>Decisions Taken:</strong> {m.decisionsTaken}
                </div>
                {m.linkedRefs && (
                  <div>
                    <strong>Linked RFIs / Hindrances:</strong> {m.linkedRefs}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#ECEEF0] space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#747686]">
                  Action Items ({m.actionItems.length})
                </div>
                {m.actionItems.map((act) => (
                  <label
                    key={act.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded bg-[#F7F9FB] border border-[#ECEEF0] text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={act.status === "Closed"}
                        onChange={() => toggleMomActionStatus(m.id, act.id)}
                      />
                      <span
                        className={
                          act.status === "Closed"
                            ? "line-through text-[#747686]"
                            : "font-bold text-[#191C1E]"
                        }
                      >
                        {act.action}
                      </span>
                      {act.carriedOver && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FEF3C7] text-[#78350F]">
                          Carried Over
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#434655] shrink-0">
                      {act.responsible} · Due {act.dueDate}
                    </span>
                  </label>
                ))}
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
              <h2 className="font-headline font-bold text-lg">Create Minutes of Meeting (MOM)</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
              >
                <option value="Weekly progress">Weekly progress</option>
                <option value="Monthly review">Monthly review</option>
                <option value="Design">Design</option>
                <option value="Safety">Safety</option>
                <option value="Coordination">Coordination</option>
                <option value="Kick-off">Kick-off</option>
              </select>
              <input
                placeholder="Venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              required
              placeholder="Attendees (Name / Org / Designation)"
              value={attendees}
              onChange={(e) => setAttendees(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <textarea
              required
              rows={2}
              placeholder="Agenda & Discussion Summary"
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <textarea
              required
              rows={2}
              placeholder="Decisions Taken"
              value={decisionsTaken}
              onChange={(e) => setDecisionsTaken(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="New Action Item"
                value={newActionText}
                onChange={(e) => setNewActionText(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                placeholder="Responsible"
                value={newActionOwner}
                onChange={(e) => setNewActionOwner(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
              <input
                type="date"
                value={newActionDue}
                onChange={(e) => setNewActionDue(e.target.value)}
                className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
              />
            </div>
            <input
              placeholder="Linked RFIs / Hindrances (e.g. RFI-0412, HIN-004)"
              value={linkedRefs}
              onChange={(e) => setLinkedRefs(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-xs"
            />
            <DynamicModuleFields
              moduleNo={13}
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
                Publish MOM
              </button>
            </div>
          </form>
        </div>
      )}
    </WebShell>
  );
}
