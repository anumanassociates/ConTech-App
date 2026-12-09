const DB_NAME = "anuman_offline_media_v1";
const STORE_NAME = "media_blobs";

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export interface OfflineBlobEntry {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  createdAt: string;
}

export async function idbPutMediaBlob(entry: OfflineBlobEntry): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbGetMediaBlob(id: string): Promise<OfflineBlobEntry | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as OfflineBlobEntry) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbDeleteMediaBlob(id: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
  } catch {
    // ignore cleanup failures
  }
}

export async function idbClearAllMediaBlobs(): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
  } catch {
    // ignore cleanup failures
  }
}

/**
 * Strips heavy inline data URLs before persisting state snapshots to localStorage
 * so main-thread serialization never hits the ~5MB quota or stalls typing.
 */
export function sanitizeStateForLocalStorage<T>(state: T): T {
  const seen = new WeakSet<object>();
  function stripLarge(val: unknown): unknown {
    if (typeof val === "string") {
      if (
        (val.startsWith("data:image/") || val.startsWith("data:application/pdf")) &&
        val.length > 24000
      ) {
        return "idb://stripped";
      }
      return val;
    }
    if (Array.isArray(val)) {
      return val.map(stripLarge);
    }
    if (val && typeof val === "object") {
      if (seen.has(val as object)) return val;
      seen.add(val as object);
      const out: Record<string, unknown> = {};
      Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
        out[k] = stripLarge(v);
      });
      return out;
    }
    return val;
  }
  return stripLarge(state) as T;
}
