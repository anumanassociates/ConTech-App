export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  mimeType: string;
  fileName: string;
  width: number;
  height: number;
  sizeBytes: number;
}

const MAX_EDGE_PX = 1280;
const JPEG_QUALITY = 0.75;

function readFileAsDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image decode failed"));
    img.src = src;
  });
}

/**
 * Downscales and compresses browser image files onto a canvas (max 1280px edge, 0.75 quality)
 * to keep uploads lightweight (~120-250 KB instead of multi-MB camera originals).
 */
export async function compressImageFile(
  file: File,
  maxEdge: number = MAX_EDGE_PX,
  quality: number = JPEG_QUALITY
): Promise<CompressedImageResult> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    const fallbackUrl = await readFileAsDataUrl(file);
    return {
      blob: file,
      dataUrl: fallbackUrl,
      mimeType: file.type || "application/octet-stream",
      fileName: file.name,
      width: 0,
      height: 0,
      sizeBytes: file.size,
    };
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    let img: HTMLImageElement;
    try {
      img = await loadHtmlImage(objectUrl);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }

    const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      const rawUrl = await readFileAsDataUrl(file);
      return {
        blob: file,
        dataUrl: rawUrl,
        mimeType: file.type,
        fileName: file.name,
        width: img.width,
        height: img.height,
        sizeBytes: file.size,
      };
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP with JPEG fallback for universal Safari/Chrome compatibility
    const targetMime = "image/jpeg";
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))),
        targetMime,
        quality
      );
    });

    const dataUrl = await readFileAsDataUrl(blob);
    const baseName = file.name.replace(/\.[^/.]+$/, "");
    return {
      blob,
      dataUrl,
      mimeType: targetMime,
      fileName: `${baseName}.jpg`,
      width: targetW,
      height: targetH,
      sizeBytes: blob.size,
    };
  } catch {
    const rawUrl = await readFileAsDataUrl(file);
    return {
      blob: file,
      dataUrl: rawUrl,
      mimeType: file.type,
      fileName: file.name,
      width: 0,
      height: 0,
      sizeBytes: file.size,
    };
  }
}

export function formatBytesCompact(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
