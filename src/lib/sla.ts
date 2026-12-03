import { RfiRecord, SlaConfig } from "./types";

export interface SlaStatus {
  clockType: "Assignment clock" | "Review clock" | "Completed" | "Draft";
  state: "ok" | "near_breach" | "breached" | "none";
  label: string;
  dueAt?: string;
  remainingMs?: number;
}

export function formatDuration(ms: number): string {
  const abs = Math.abs(ms);
  const totalMinutes = Math.floor(abs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const hStr = String(hours).padStart(2, "0");
  const mStr = String(mins).padStart(2, "0");
  return `${hStr}h ${mStr}m`;
}

export function computeRfiSla(
  rfi: RfiRecord,
  config: SlaConfig,
  nowMs: number = Date.now()
): SlaStatus {
  const rev = rfi.revisions.find((r) => r.revisionNo === rfi.currentRevision);
  if (!rev || rfi.status === "Draft") {
    return { clockType: "Draft", state: "none", label: "No clock" };
  }

  if (
    rfi.status === "Approved" ||
    rfi.status === "Approved with comments" ||
    rfi.status === "Returned" ||
    rfi.status === "Rejected" ||
    rfi.status === "Withdrawn" ||
    rfi.status === "Revoked"
  ) {
    return {
      clockType: "Completed",
      state: "none",
      label: rfi.status,
    };
  }

  const warnMs = config.nearBreachHours * 3600 * 1000;

  if (rfi.status === "Submitted" && rev.submittedAt) {
    const dueMs = new Date(rev.submittedAt).getTime() + config.assignmentHours * 3600 * 1000;
    const diff = dueMs - nowMs;
    if (diff < 0) {
      return {
        clockType: "Assignment clock",
        state: "breached",
        label: `Breached +${formatDuration(diff)}`,
        dueAt: new Date(dueMs).toISOString(),
        remainingMs: diff,
      };
    }
    if (diff <= warnMs) {
      return {
        clockType: "Assignment clock",
        state: "near_breach",
        label: `${formatDuration(diff)} left`,
        dueAt: new Date(dueMs).toISOString(),
        remainingMs: diff,
      };
    }
    return {
      clockType: "Assignment clock",
      state: "ok",
      label: `${formatDuration(diff)} left`,
      dueAt: new Date(dueMs).toISOString(),
      remainingMs: diff,
    };
  }

  if ((rfi.status === "Assigned" || rfi.status === "In Review") && rev.assignedAt) {
    const reqMs = new Date(rev.requestedInspectionAt).getTime();
    const assignedMs = new Date(rev.assignedAt).getTime();
    const baseMs = Math.max(reqMs, assignedMs);
    const dueMs = baseMs + config.reviewHours * 3600 * 1000;
    const diff = dueMs - nowMs;
    if (diff < 0) {
      return {
        clockType: "Review clock",
        state: "breached",
        label: `Breached +${formatDuration(diff)}`,
        dueAt: new Date(dueMs).toISOString(),
        remainingMs: diff,
      };
    }
    if (diff <= warnMs) {
      return {
        clockType: "Review clock",
        state: "near_breach",
        label: `${formatDuration(diff)} left`,
        dueAt: new Date(dueMs).toISOString(),
        remainingMs: diff,
      };
    }
    return {
      clockType: "Review clock",
      state: "ok",
      label: `${formatDuration(diff)} left`,
      dueAt: new Date(dueMs).toISOString(),
      remainingMs: diff,
    };
  }

  return { clockType: "Draft", state: "none", label: "—" };
}

export function formatShortDateTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
