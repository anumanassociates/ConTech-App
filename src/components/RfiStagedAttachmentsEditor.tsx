"use client";

import React, { useState } from "react";
import { Camera, FileText, MapPin, Trash2 } from "lucide-react";
import { prepareRfiAttachment } from "@/lib/media/uploadMedia";
import { RfiAttachment } from "@/lib/types";

interface RfiStagedAttachmentsEditorProps {
  projectId: string;
  uploadedBy: string;
  isCloudConnected: boolean;
  isInfoRequest: boolean;
  attachments: RfiAttachment[];
  onChange: React.Dispatch<React.SetStateAction<RfiAttachment[]>>;
  compact?: boolean;
}

const STAGES: Array<NonNullable<RfiAttachment["stage"]>> = ["Before", "During", "After"];
const CATEGORIES: Array<NonNullable<RfiAttachment["category"]>> = [
  "Quality",
  "Testing",
  "Material",
  "Progress",
  "Safety",
];

export function RfiStagedAttachmentsEditor({
  projectId,
  uploadedBy,
  isCloudConnected,
  isInfoRequest,
  attachments,
  onChange,
  compact = false,
}: RfiStagedAttachmentsEditorProps) {
  const [stage, setStage] = useState<NonNullable<RfiAttachment["stage"]>>("During");
  const [category, setCategory] =
    useState<NonNullable<RfiAttachment["category"]>>("Quality");
  const [caption, setCaption] = useState("");
  const [gpsLatLng, setGpsLatLng] = useState("");

  const captureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLatLng(
          `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
        );
      },
      () => {
        setGpsLatLng("Unavailable");
      },
      { timeout: 4000 }
    );
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    void Promise.all(
      Array.from(files).map(async (file) => {
        const base = await prepareRfiAttachment({
          file,
          projectId,
          uploadedBy,
          isCloudConnected,
        });
        const fileType: RfiAttachment["fileType"] = file.type.includes("video")
          ? "video"
          : file.type.includes("pdf") || /\.pdf$/i.test(file.name)
          ? "pdf"
          : "image";
        return {
          ...base,
          stage,
          category,
          fileType,
          gpsLatLng: gpsLatLng.trim() || undefined,
          caption: caption.trim() || undefined,
        } satisfies RfiAttachment;
      })
    ).then((uploaded) => {
      onChange((prev) => [...prev, ...uploaded]);
      setCaption("");
    });
    e.target.value = "";
  };

  return (
    <div className="p-3.5 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-[#191C1E]">
            {isInfoRequest
              ? "Supporting Markup / Photo / PDF (Optional)"
              : "Staged Verification Photo / Evidence *"}
          </div>
          <div className="text-[11px] text-[#434655]">
            {isInfoRequest
              ? "Attach sketch, PDF specification, or site reference photo."
              : "Tag Before / During / After stage & upload at least 1 compressed photo."}
          </div>
        </div>
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#006A63] text-white text-xs font-bold cursor-pointer hover:bg-[#005750]">
          <Camera className="w-3.5 h-3.5" />
          Upload Evidence
          <input
            type="file"
            accept="image/*,application/pdf,video/*"
            capture={compact ? "environment" : undefined}
            multiple
            onChange={handleUpload}
            className="hidden"
          />
        </label>
      </div>

      {/* Stage / Category / GPS Meta Controls */}
      <div className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value as NonNullable<RfiAttachment["stage"]>)}
          className="px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-[11px] font-bold"
          aria-label="Attachment Stage"
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              Stage: {s}
            </option>
          ))}
        </select>

        <select
          value={category}
          onChange={(e) =>
            setCategory(e.target.value as NonNullable<RfiAttachment["category"]>)
          }
          className="px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-[11px] font-bold"
          aria-label="Attachment Category"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              Cat: {c}
            </option>
          ))}
        </select>

        <input
          placeholder="Photo caption (optional)"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          className="px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white text-[11px]"
        />

        <button
          type="button"
          onClick={captureGps}
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-white hover:bg-[#E0E1F4]/40 text-[11px] font-mono-tabular font-bold text-[#0037B0]"
        >
          <MapPin className="w-3 h-3" />
          {gpsLatLng ? gpsLatLng : "Capture GPS"}
        </button>
      </div>

      {attachments.length > 0 && (
        <div
          className={`grid gap-2 pt-1 ${
            compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"
          }`}
        >
          {attachments.map((att) => (
            <div
              key={att.id}
              className="relative rounded-[6px] border border-[#C4C5D7] bg-white p-1.5 space-y-1"
            >
              {att.dataUrl && att.fileType !== "pdf" && att.fileType !== "video" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={att.dataUrl}
                  alt={att.name}
                  className="w-full h-20 object-cover rounded-[4px]"
                />
              ) : (
                <div className="w-full h-20 bg-[#ECEEF0] rounded-[4px] flex flex-col items-center justify-center text-[10px] text-[#434655] px-1 text-center">
                  <FileText className="w-4 h-4 mb-1 text-[#0037B0]" />
                  <span className="truncate w-full">{att.name}</span>
                </div>
              )}
              <div className="flex flex-wrap gap-1">
                {att.stage && (
                  <span className="px-1 py-0.5 rounded bg-[#E0E1F4] text-[#0037B0] text-[9px] font-bold">
                    {att.stage}
                  </span>
                )}
                {att.category && (
                  <span className="px-1 py-0.5 rounded bg-[#99EFE5]/50 text-[#006A63] text-[9px] font-bold">
                    {att.category}
                  </span>
                )}
              </div>
              {att.gpsLatLng && (
                <div className="text-[9px] font-mono-tabular text-[#747686] truncate">
                  GPS: {att.gpsLatLng}
                </div>
              )}
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] truncate text-[#434655]">
                  {att.caption || att.name}
                </span>
                <button
                  type="button"
                  onClick={() => onChange((prev) => prev.filter((a) => a.id !== att.id))}
                  className="text-[#BA1A1A] hover:opacity-80 shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
