"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Crosshair,
  Eye,
  FileText,
  Layers,
  Maximize2,
  Minimize2,
  Move,
  Pin,
  RotateCcw,
  Ruler,
  Upload,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  X,
} from "lucide-react";
import {
  DrawingPinCoords,
  ProjectDocumentRecord,
} from "@/lib/modules/types";
import { CDE_STATE_META } from "@/lib/global/workflowDirectory";
import { idbGetMediaBlob } from "@/lib/store/offlineBlobStore";

export interface DrawingPinItem {
  id: string;
  kind: "RFI" | "Safety" | "Punch";
  code: string;
  title: string;
  status: string;
  severityOrType?: string;
  href?: string;
  coords: DrawingPinCoords;
}

type ViewerTool = "pan" | "pin" | "measure" | "calibrate";

interface NormalizedPt {
  xPct: number;
  yPct: number;
}

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

function isPdfSource(doc?: ProjectDocumentRecord, url?: string): boolean {
  if (!doc) return false;
  if (doc.fileMimeType === "application/pdf") return true;
  if (url && url.startsWith("data:application/pdf")) return true;
  if (doc.fileName?.toLowerCase().endsWith(".pdf")) return true;
  if (url?.toLowerCase().includes(".pdf")) return true;
  return false;
}

function getPinBadgeColors(kind: DrawingPinItem["kind"], status: string) {
  const closed =
    status === "Approved" ||
    status === "Closed" ||
    status === "QC Verified";
  if (kind === "RFI") {
    return closed
      ? "bg-emerald-600 text-white border-emerald-200"
      : "bg-blue-600 text-white border-blue-200";
  }
  if (kind === "Safety") {
    return closed
      ? "bg-emerald-600 text-white border-emerald-200"
      : "bg-amber-600 text-white border-amber-200";
  }
  return closed
    ? "bg-emerald-600 text-white border-emerald-200"
    : "bg-purple-600 text-white border-purple-200";
}

export default function DrawingPinViewer({
  documents,
  pins,
  selectedCoords,
  onSelectCoords,
  initialDocumentId,
  title = "2D Blueprint & Multi-Page PDF Pin Viewer",
  compact = false,
  onUploadSheet,
}: {
  documents: ProjectDocumentRecord[];
  pins: DrawingPinItem[];
  selectedCoords?: DrawingPinCoords;
  onSelectCoords?: (coords: DrawingPinCoords) => void;
  initialDocumentId?: string;
  title?: string;
  compact?: boolean;
  onUploadSheet?: (file: File) => Promise<ProjectDocumentRecord | void>;
}) {
  const drawingDocs = useMemo(() => {
    const drawings = documents.filter(
      (d) => d.category === "Drawing" || d.category === "As-built" || d.fileUrl
    );
    return drawings.length > 0 ? drawings : documents;
  }, [documents]);

  const [activeDocId, setActiveDocId] = useState<string>(
    initialDocumentId ||
      selectedCoords?.documentId ||
      drawingDocs[0]?.id ||
      ""
  );
  const [compareDocId, setCompareDocId] = useState<string>("");
  const [showCompare, setShowCompare] = useState(false);
  const [compareOpacity, setCompareOpacity] = useState(0.45);

  const activeDoc = useMemo(
    () =>
      drawingDocs.find((d) => d.id === activeDocId) ??
      drawingDocs[0] ??
      undefined,
    [drawingDocs, activeDocId]
  );
  const compareDoc = useMemo(
    () => (compareDocId ? drawingDocs.find((d) => d.id === compareDocId) : undefined),
    [drawingDocs, compareDocId]
  );

  // Resolve URLs including IndexedDB-cached offline blobs
  const [resolvedUrl, setResolvedUrl] = useState<string>("");
  const [resolvedCompareUrl, setResolvedCompareUrl] = useState<string>("");

  useEffect(() => {
    let alive = true;
    async function resolveDoc(doc?: ProjectDocumentRecord): Promise<string> {
      if (!doc) return "";
      if (
        doc.fileUrl &&
        doc.fileUrl !== "idb://stripped" &&
        !doc.fileUrl.startsWith("idb://")
      ) {
        return doc.fileUrl;
      }
      if (doc.fileStoragePath?.startsWith("idb://")) {
        const blobId = doc.fileStoragePath.slice(6);
        const entry = await idbGetMediaBlob(blobId);
        if (entry?.dataUrl) return entry.dataUrl;
      }
      return "";
    }
    void resolveDoc(activeDoc).then((u) => {
      if (alive) setResolvedUrl(u);
    });
    void resolveDoc(compareDoc).then((u) => {
      if (alive) setResolvedCompareUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [activeDoc, compareDoc]);

  const [pageNo, setPageNo] = useState<number>(selectedCoords?.pageNo ?? 1);
  const [numPages, setNumPages] = useState<number>(1);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ width: 1200, height: 800 });

  const [zoom, setZoom] = useState<number>(1);
  const [tool, setTool] = useState<ViewerTool>(onSelectCoords ? "pin" : "pan");
  const [visibleKinds, setVisibleKinds] = useState<Record<DrawingPinItem["kind"], boolean>>({
    RFI: true,
    Safety: true,
    Punch: true,
  });
  const [inspectedPin, setInspectedPin] = useState<DrawingPinItem | null>(null);
  const [hoverPt, setHoverPt] = useState<NormalizedPt | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Calibrated Measurement state (default assumes 100% sheet width = 40.0 meters until calibrated)
  const [metersPerPctUnit, setMetersPerPctUnit] = useState<number>(0.4);
  const [calibPts, setCalibPts] = useState<NormalizedPt[]>([]);
  const [calibKnownMeters, setCalibKnownMeters] = useState<string>("10.0");
  const [measurePts, setMeasurePts] = useState<NormalizedPt[]>([]);

  // Pan drag state
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const compareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ dragging: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });

  const activeIsPdf = isPdfSource(activeDoc, resolvedUrl);
  const compareIsPdf = isPdfSource(compareDoc, resolvedCompareUrl);

  // Render PDF via pdfjs-dist onto HiDPI canvas whenever document/page/zoom changes
  useEffect(() => {
    if (!activeIsPdf || !resolvedUrl) {
      setNumPages(1);
      setPdfError(null);
      return;
    }

    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let renderTask: any = null;

    async function renderPdf() {
      setPdfLoading(true);
      setPdfError(null);
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument({ url: resolvedUrl });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        setNumPages(pdfDoc.numPages);
        const safePage = Math.max(1, Math.min(pageNo, pdfDoc.numPages));
        if (safePage !== pageNo) setPageNo(safePage);

        const page = await pdfDoc.getPage(safePage);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        setNaturalSize({
          width: Math.round(baseViewport.width),
          height: Math.round(baseViewport.height),
        });

        const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        const viewport = page.getViewport({ scale: 1.5 * dpr });
        const canvas = canvasRef.current;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled) {
          setPdfError(
            err instanceof Error ? err.message : "Could not decode PDF blueprint sheet."
          );
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    }

    void renderPdf();
    return () => {
      cancelled = true;
      if (renderTask && typeof renderTask.cancel === "function") {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [activeIsPdf, resolvedUrl, pageNo]);

  // Render Compare Revision PDF overlay if toggled
  useEffect(() => {
    if (!showCompare || !compareIsPdf || !resolvedCompareUrl) return;
    let cancelled = false;
    async function renderComparePdf() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const pdfDoc = await pdfjs.getDocument({ url: resolvedCompareUrl }).promise;
        if (cancelled || !compareCanvasRef.current) return;
        const safePage = Math.max(1, Math.min(pageNo, pdfDoc.numPages));
        const page = await pdfDoc.getPage(safePage);
        const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        const viewport = page.getViewport({ scale: 1.5 * dpr });
        const canvas = compareCanvasRef.current;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      } catch {
        // ignore compare preview error
      }
    }
    void renderComparePdf();
    return () => {
      cancelled = true;
    };
  }, [showCompare, compareIsPdf, resolvedCompareUrl, pageNo]);

  const handleFitWidth = useCallback(() => {
    if (!viewportRef.current) return;
    const availW = Math.max(300, viewportRef.current.clientWidth - 40);
    const nextZoom = Math.max(0.25, Math.min(2, Math.round((availW / naturalSize.width) * 100) / 100));
    setZoom(nextZoom);
  }, [naturalSize.width]);

  const stepZoom = useCallback((dir: 1 | -1) => {
    setZoom((cur) => {
      if (dir > 0) {
        return ZOOM_STEPS.find((s) => s > cur + 0.01) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
      }
      const lower = [...ZOOM_STEPS].reverse().find((s) => s < cur - 0.01);
      return lower ?? ZOOM_STEPS[0];
    });
  }, []);

  const visiblePins = useMemo(
    () =>
      pins.filter(
        (p) =>
          p.coords.documentId === (activeDoc?.id ?? "") &&
          (p.coords.pageNo || 1) === pageNo &&
          visibleKinds[p.kind]
      ),
    [pins, activeDoc?.id, pageNo, visibleKinds]
  );

  const getRelativePct = useCallback((e: React.MouseEvent<HTMLDivElement>): NormalizedPt | null => {
    if (!sheetRef.current) return null;
    const rect = sheetRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const xPct = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10));
    const yPct = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10));
    return { xPct, yPct };
  }, []);

  const handleSheetClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const pt = getRelativePct(e);
      if (!pt || !activeDoc) return;

      if (tool === "pin" && onSelectCoords) {
        onSelectCoords({
          documentId: activeDoc.id,
          docNo: activeDoc.docNo,
          pageNo,
          xPct: pt.xPct,
          yPct: pt.yPct,
        });
      } else if (tool === "measure") {
        setMeasurePts((prev) => (prev.length >= 2 ? [pt] : [...prev, pt]));
      } else if (tool === "calibrate") {
        setCalibPts((prev) => {
          const next = prev.length >= 2 ? [pt] : [...prev, pt];
          if (next.length === 2) {
            const aspect = naturalSize.height / Math.max(1, naturalSize.width);
            const dx = next[1].xPct - next[0].xPct;
            const dy = (next[1].yPct - next[0].yPct) * aspect;
            const pctDist = Math.hypot(dx, dy);
            const known = parseFloat(calibKnownMeters) || 10;
            if (pctDist > 0.2) {
              setMetersPerPctUnit(known / pctDist);
            }
          }
          return next;
        });
      }
    },
    [
      getRelativePct,
      activeDoc,
      tool,
      onSelectCoords,
      pageNo,
      naturalSize.width,
      naturalSize.height,
      calibKnownMeters,
    ]
  );

  const measuredDistanceM = useMemo(() => {
    if (measurePts.length !== 2) return null;
    const aspect = naturalSize.height / Math.max(1, naturalSize.width);
    const dx = measurePts[1].xPct - measurePts[0].xPct;
    const dy = (measurePts[1].yPct - measurePts[0].yPct) * aspect;
    const pctDist = Math.hypot(dx, dy);
    return Math.round(pctDist * metersPerPctUnit * 100) / 100;
  }, [measurePts, naturalSize.width, naturalSize.height, metersPerPctUnit]);

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool !== "pan" || !viewportRef.current) return;
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: viewportRef.current.scrollLeft,
      scrollTop: viewportRef.current.scrollTop,
    };
  };

  const handleViewportMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool === "pan" && dragStateRef.current.dragging && viewportRef.current) {
      viewportRef.current.scrollLeft =
        dragStateRef.current.scrollLeft - (e.clientX - dragStateRef.current.startX);
      viewportRef.current.scrollTop =
        dragStateRef.current.scrollTop - (e.clientY - dragStateRef.current.startY);
    }
  };

  const stopDragging = () => {
    dragStateRef.current.dragging = false;
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadSheet) return;
    const created = await onUploadSheet(file);
    if (created && created.id) {
      setActiveDocId(created.id);
      setPageNo(1);
    }
    e.target.value = "";
  };

  const displayWidth = Math.round(naturalSize.width * zoom);
  const displayHeight = Math.round(naturalSize.height * zoom);
  const cdeMeta = activeDoc?.cdeState ? CDE_STATE_META[activeDoc.cdeState] : null;

  return (
    <div
      className={`border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden flex flex-col ${
        isFullscreen ? "fixed inset-4 z-50 shadow-2xl" : ""
      }`}
    >
      {/* Top Toolbar */}
      <div className="px-3 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold flex items-center gap-1.5 text-slate-100">
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            {title}
          </span>
          <select
            value={activeDoc?.id ?? ""}
            onChange={(e) => {
              setActiveDocId(e.target.value);
              setPageNo(1);
              setInspectedPin(null);
            }}
            className="bg-slate-800 border border-slate-700 text-slate-100 rounded px-2 py-1 text-xs max-w-[260px]"
          >
            {drawingDocs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.docNo} ({d.revisionNo}) · {d.title}
              </option>
            ))}
          </select>
          {cdeMeta && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 font-medium">
              {cdeMeta.code} {activeDoc?.suitabilityCode ?? ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Mode Buttons */}
          <button
            type="button"
            onClick={() => setTool("pan")}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              tool === "pan" ? "bg-sky-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
            title="Pan & Inspect Pins"
          >
            <Move className="w-3.5 h-3.5" /> Pan
          </button>
          {onSelectCoords && (
            <button
              type="button"
              onClick={() => setTool("pin")}
              className={`px-2 py-1 rounded flex items-center gap-1 ${
                tool === "pin" ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
              title="Click on drawing to drop coordinate pin"
            >
              <Pin className="w-3.5 h-3.5" /> Drop Pin
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTool("measure");
              setMeasurePts([]);
            }}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              tool === "measure" ? "bg-amber-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
            title="Measure distance between two points"
          >
            <Ruler className="w-3.5 h-3.5" /> Measure
          </button>
          <button
            type="button"
            onClick={() => {
              setTool("calibrate");
              setCalibPts([]);
            }}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              tool === "calibrate" ? "bg-violet-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
            title="Calibrate drawing scale using a known dimension"
          >
            <Crosshair className="w-3.5 h-3.5" /> Calibrate
          </button>

          {/* Zoom Controls */}
          <div className="flex items-center bg-slate-800 rounded border border-slate-700 ml-1">
            <button
              type="button"
              onClick={() => stepZoom(-1)}
              className="px-1.5 py-1 hover:bg-slate-700"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono text-[11px] min-w-[46px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => stepZoom(1)}
              className="px-1.5 py-1 hover:bg-slate-700"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitWidth}
              className="px-2 py-1 border-l border-slate-700 hover:bg-slate-700 text-[11px]"
            >
              Fit
            </button>
          </div>

          {/* Compare Revision Toggle */}
          {drawingDocs.length > 1 && (
            <button
              type="button"
              onClick={() => setShowCompare((s) => !s)}
              className={`px-2 py-1 rounded flex items-center gap-1 ${
                showCompare ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
              title="Slip-Sheet / Revision Overlay Compare"
            >
              <GitCompare className="w-3.5 h-3.5" /> Compare
            </button>
          )}

          {/* Upload Drawing */}
          {onUploadSheet && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={handleFilePicked}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white flex items-center gap-1"
              >
                <Upload className="w-3.5 h-3.5" /> Upload Sheet
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
            title={isFullscreen ? "Exit Fullscreen" : "Expand Fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Sub-bar: Layers, PDF Pagination, Measure/Calibrate Readout & Revision Compare Controls */}
      <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-medium text-slate-600">Layers:</span>
          {(["RFI", "Safety", "Punch"] as const).map((kind) => {
            const count = pins.filter(
              (p) => p.kind === kind && p.coords.documentId === (activeDoc?.id ?? "")
            ).length;
            return (
              <label key={kind} className="flex items-center gap-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={visibleKinds[kind]}
                  onChange={() =>
                    setVisibleKinds((prev) => ({ ...prev, [kind]: !prev[kind] }))
                  }
                  className="rounded border-slate-300"
                />
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    kind === "RFI"
                      ? "bg-blue-600"
                      : kind === "Safety"
                        ? "bg-amber-600"
                        : "bg-purple-600"
                  }`}
                />
                <span>
                  {kind} ({count})
                </span>
              </label>
            );
          })}

          {activeIsPdf && (
            <div className="flex items-center gap-1 pl-2 border-l border-slate-300">
              <button
                type="button"
                disabled={pageNo <= 1}
                onClick={() => setPageNo((p) => Math.max(1, p - 1))}
                className="p-0.5 rounded border border-slate-300 bg-white disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] px-1">
                Pg {pageNo} / {numPages}
              </span>
              <button
                type="button"
                disabled={pageNo >= numPages}
                onClick={() => setPageNo((p) => Math.min(numPages, p + 1))}
                className="p-0.5 rounded border border-slate-300 bg-white disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {tool === "calibrate" && (
            <div className="flex items-center gap-1.5 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded">
              <span className="text-violet-800 font-medium">Known span (m):</span>
              <input
                type="number"
                value={calibKnownMeters}
                onChange={(e) => setCalibKnownMeters(e.target.value)}
                className="w-16 px-1 py-0.5 border border-violet-300 rounded bg-white text-xs"
              />
              <span className="text-violet-700">
                {calibPts.length === 0
                  ? "Click Start Pt"
                  : calibPts.length === 1
                    ? "Click End Pt"
                    : "Calibrated!"}
              </span>
            </div>
          )}

          {tool === "measure" && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-amber-900">
              <span>
                {measurePts.length === 0
                  ? "Click point 1"
                  : measurePts.length === 1
                    ? "Click point 2"
                    : `Measured Distance: ${measuredDistanceM ?? 0} m`}
              </span>
              {measurePts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMeasurePts([])}
                  className="text-amber-700 hover:text-amber-900 flex items-center gap-0.5"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
          )}

          {showCompare && (
            <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
              <span className="text-indigo-900 font-medium">Overlay:</span>
              <select
                value={compareDocId}
                onChange={(e) => setCompareDocId(e.target.value)}
                className="border border-indigo-300 rounded bg-white px-1.5 py-0.5 text-xs max-w-[170px]"
              >
                <option value="">Select comparison sheet...</option>
                {drawingDocs
                  .filter((d) => d.id !== activeDoc?.id)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.docNo} ({d.revisionNo})
                    </option>
                  ))}
              </select>
              <input
                type="range"
                min={0.1}
                max={0.9}
                step={0.05}
                value={compareOpacity}
                onChange={(e) => setCompareOpacity(Number(e.target.value))}
                className="w-16"
                title={`Overlay opacity ${Math.round(compareOpacity * 100)}%`}
              />
            </div>
          )}

          <span className="font-mono text-[11px] text-slate-500">
            {hoverPt ? `X: ${hoverPt.xPct}% · Y: ${hoverPt.yPct}%` : "Move cursor over sheet"}
          </span>
        </div>
      </div>

      {/* Main Scrollable Viewport */}
      <div
        ref={viewportRef}
        onMouseDown={handleViewportMouseDown}
        onMouseMove={handleViewportMouseMove}
        onMouseUp={stopDragging}
        onMouseLeave={stopDragging}
        className={`relative bg-slate-200/80 overflow-auto p-4 ${
          isFullscreen
            ? "flex-1"
            : compact
              ? "h-[360px]"
              : "h-[520px]"
        } ${
          tool === "pan"
            ? "cursor-grab active:cursor-grabbing"
            : "cursor-crosshair"
        }`}
      >
        {!activeDoc ? (
          <div className="h-full flex items-center justify-center text-sm text-slate-500">
            No drawings registered in Document Management yet.
          </div>
        ) : (
          <div
            ref={sheetRef}
            onClick={handleSheetClick}
            onMouseMove={(e) => setHoverPt(getRelativePct(e))}
            onMouseLeave={() => setHoverPt(null)}
            style={{ width: `${displayWidth}px`, height: `${displayHeight}px` }}
            className="relative mx-auto bg-white shadow-md border border-slate-300 select-none overflow-hidden"
          >
            {/* Base Rendering Layer: Vector PDF Canvas OR Image Sheet OR Metadata Grid Fallback */}
            {activeIsPdf && resolvedUrl ? (
              <>
                <canvas
                  ref={canvasRef}
                  className="w-full h-full block pointer-events-none"
                />
                {pdfLoading && (
                  <div className="absolute inset-0 bg-white/75 flex items-center justify-center text-xs font-medium text-slate-700">
                    Rendering vector PDF page {pageNo} via PDF.js...
                  </div>
                )}
                {pdfError && (
                  <div className="absolute inset-0 bg-amber-50/90 flex flex-col items-center justify-center p-4 text-center text-xs text-amber-900">
                    <FileText className="w-6 h-6 mb-1" />
                    <p className="font-semibold">PDF Render Notice: {pdfError}</p>
                  </div>
                )}
              </>
            ) : resolvedUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolvedUrl}
                alt={activeDoc.title}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setNaturalSize({
                      width: img.naturalWidth,
                      height: img.naturalHeight,
                    });
                  }
                }}
                draggable={false}
                className="w-full h-full object-contain pointer-events-none"
              />
            ) : (
              <div
                className="w-full h-full flex flex-col items-center justify-center text-slate-500 p-6 text-center"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgba(148,163,184,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.2) 1px, transparent 1px)",
                  backgroundSize: "40px 40px",
                }}
              >
                <FileText className="w-10 h-10 text-slate-400 mb-2" />
                <p className="font-semibold text-slate-700 text-sm">
                  {activeDoc.docNo} · {activeDoc.title}
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  Metadata-registered sheet ({activeDoc.fileName || "No binary uploaded yet"}). You can drop normalized 2D coordinates directly on this grid or upload the PDF/PNG file above.
                </p>
              </div>
            )}

            {/* Slip-Sheet Revision Comparison Layer */}
            {showCompare && compareDoc && resolvedCompareUrl && (
              <div
                style={{ opacity: compareOpacity }}
                className="absolute inset-0 pointer-events-none mix-blend-multiply"
              >
                {compareIsPdf ? (
                  <canvas ref={compareCanvasRef} className="w-full h-full block" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={resolvedCompareUrl}
                    alt={compareDoc.title}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>
            )}

            {/* Measurement & Calibration SVG Overlay */}
            {(measurePts.length > 0 || calibPts.length > 0) && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {calibPts.length === 2 && (
                  <line
                    x1={calibPts[0].xPct}
                    y1={calibPts[0].yPct}
                    x2={calibPts[1].xPct}
                    y2={calibPts[1].yPct}
                    stroke="#7c3aed"
                    strokeWidth="0.45"
                    strokeDasharray="1 0.8"
                  />
                )}
                {measurePts.length === 2 && (
                  <line
                    x1={measurePts[0].xPct}
                    y1={measurePts[0].yPct}
                    x2={measurePts[1].xPct}
                    y2={measurePts[1].yPct}
                    stroke="#d97706"
                    strokeWidth="0.5"
                  />
                )}
                {measurePts.map((pt, i) => (
                  <circle key={`m-${i}`} cx={pt.xPct} cy={pt.yPct} r="0.8" fill="#d97706" />
                ))}
                {calibPts.map((pt, i) => (
                  <circle key={`c-${i}`} cx={pt.xPct} cy={pt.yPct} r="0.8" fill="#7c3aed" />
                ))}
              </svg>
            )}

            {/* Live Selected Placement Pin */}
            {selectedCoords &&
              selectedCoords.documentId === activeDoc.id &&
              (selectedCoords.pageNo || 1) === pageNo && (
                <div
                  style={{
                    left: `${selectedCoords.xPct}%`,
                    top: `${selectedCoords.yPct}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-full pointer-events-none z-20"
                >
                  <div className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow-lg border-2 border-white flex items-center gap-1 animate-bounce">
                    <Pin className="w-3 h-3" /> Selected ({selectedCoords.xPct}%, {selectedCoords.yPct}%)
                  </div>
                </div>
              )}

            {/* Existing Record Pins */}
            {visiblePins.map((pin) => {
              const isInspected = inspectedPin?.id === pin.id;
              return (
                <button
                  key={`${pin.kind}-${pin.id}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectedPin((cur) => (cur?.id === pin.id ? null : pin));
                  }}
                  style={{
                    left: `${pin.coords.xPct}%`,
                    top: `${pin.coords.yPct}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-full px-1.5 py-0.5 rounded-full text-[10px] font-bold shadow-md border transition-transform hover:scale-110 z-10 flex items-center gap-1 ${getPinBadgeColors(
                    pin.kind,
                    pin.status
                  )} ${isInspected ? "ring-2 ring-slate-900 scale-110 z-30" : ""}`}
                  title={`${pin.code}: ${pin.title}`}
                >
                  <span>{pin.code}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer / Pin Inspector Strip */}
      {inspectedPin && (
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span
                className={`px-1.5 py-0.5 rounded font-semibold text-[11px] ${getPinBadgeColors(
                  inspectedPin.kind,
                  inspectedPin.status
                )}`}
              >
                {inspectedPin.kind} · {inspectedPin.code}
              </span>
              <span className="font-semibold text-slate-900">{inspectedPin.title}</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                {inspectedPin.status}
              </span>
            </div>
            <p className="text-slate-500">
              Sheet {inspectedPin.coords.docNo || activeDoc?.docNo} · Page{" "}
              {inspectedPin.coords.pageNo || 1} · Coords ({inspectedPin.coords.xPct}%,{" "}
              {inspectedPin.coords.yPct}%)
            </p>
          </div>
          <div className="flex items-center gap-2">
            {inspectedPin.href && (
              <Link
                href={inspectedPin.href}
                className="px-2.5 py-1 rounded bg-slate-900 text-white hover:bg-slate-800 flex items-center gap-1 font-medium"
              >
                <Eye className="w-3.5 h-3.5" /> Open Record
              </Link>
            )}
            <button
              type="button"
              onClick={() => setInspectedPin(null)}
              className="p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
