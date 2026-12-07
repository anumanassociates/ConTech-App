import { compressImageFile } from "./imageCompression";
import { idbPutMediaBlob } from "../store/offlineBlobStore";
import { getSupabaseClient } from "../supabase/client";
import { RfiAttachment } from "../types";

function makeMediaId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `media-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

/**
 * Compresses an image client-side, uploads to Supabase Storage (`rfi-photos`) when
 * cloud-connected (keeping only a lightweight signed URL & storagePath in memory),
 * or caches the compressed blob in IndexedDB for offline/demo mode.
 */
export async function prepareRfiAttachment(params: {
  file: File;
  projectId: string;
  uploadedBy: string;
  isCloudConnected: boolean;
}): Promise<RfiAttachment> {
  const { file, projectId, uploadedBy, isCloudConnected } = params;
  const compressed = await compressImageFile(file);
  const id = makeMediaId();
  const safeName = compressed.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const uploadedAt = new Date().toISOString();

  if (isCloudConnected) {
    const sb = getSupabaseClient();
    if (sb) {
      const storagePath = `${projectId}/rfi/${id}-${safeName}`;
      const { error } = await sb.storage
        .from("rfi-photos")
        .upload(storagePath, compressed.blob, {
          contentType: compressed.mimeType,
          upsert: true,
        });
      if (!error) {
        const { data: signed } = await sb.storage
          .from("rfi-photos")
          .createSignedUrl(storagePath, 60 * 60 * 24 * 7);
        if (signed?.signedUrl) {
          return {
            id,
            name: compressed.fileName,
            type: compressed.mimeType,
            storagePath,
            sizeBytes: compressed.sizeBytes,
            dataUrl: signed.signedUrl,
            uploadedAt,
            uploadedBy,
          };
        }
      }
    }
  }

  await idbPutMediaBlob({
    id,
    projectId,
    name: compressed.fileName,
    mimeType: compressed.mimeType,
    dataUrl: compressed.dataUrl,
    sizeBytes: compressed.sizeBytes,
    createdAt: uploadedAt,
  });

  return {
    id,
    name: compressed.fileName,
    type: compressed.mimeType,
    sizeBytes: compressed.sizeBytes,
    dataUrl: compressed.dataUrl,
    uploadedAt,
    uploadedBy,
  };
}

export async function prepareSitePhotoMedia(params: {
  file: File;
  projectId: string;
  isCloudConnected: boolean;
}): Promise<{ dataUrl: string; storagePath?: string; sizeBytes: number }> {
  const { file, projectId, isCloudConnected } = params;
  const compressed = await compressImageFile(file);
  const id = makeMediaId();
  const safeName = compressed.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");

  if (isCloudConnected) {
    const sb = getSupabaseClient();
    if (sb) {
      const storagePath = `${projectId}/site-photos/${id}-${safeName}`;
      const { error } = await sb.storage
        .from("rfi-photos")
        .upload(storagePath, compressed.blob, {
          contentType: compressed.mimeType,
          upsert: true,
        });
      if (!error) {
        const { data: signed } = await sb.storage
          .from("rfi-photos")
          .createSignedUrl(storagePath, 60 * 60 * 24 * 7);
        if (signed?.signedUrl) {
          return {
            dataUrl: signed.signedUrl,
            storagePath,
            sizeBytes: compressed.sizeBytes,
          };
        }
      }
    }
  }

  await idbPutMediaBlob({
    id,
    projectId,
    name: compressed.fileName,
    mimeType: compressed.mimeType,
    dataUrl: compressed.dataUrl,
    sizeBytes: compressed.sizeBytes,
    createdAt: new Date().toISOString(),
  });

  return {
    dataUrl: compressed.dataUrl,
    sizeBytes: compressed.sizeBytes,
  };
}
