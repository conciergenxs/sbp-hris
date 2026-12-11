/** Attendance status helpers shared by the Kehadiran and Jadwal screens. */
import type { TFn } from "@/lib/app/i18n";
import type { AttStatus, AttendanceRecord } from "@/lib/api/time";
import type { CorrectionCategory } from "@/lib/api/app-attendance";

// ── Status tones ─────────────────────────────────────────────────────────

export type DayTone = "ok" | "warn" | "bad" | "off" | "idle";

export function dayTone(status: AttStatus): DayTone {
  switch (status) {
    case "On time":
      return "ok";
    case "Late":
    case "Early out":
    case "No clock out":
      return "warn";
    case "Absent":
    case "Rejected":
      return "bad";
    case "Time off":
    case "Day off":
    case "Holiday":
      return "off";
    default:
      return "idle";
  }
}

/** Statuses that get a chip on history rows (the spec badges only problems). */
export const PROBLEM: AttStatus[] = ["Late", "Early out", "No clock out", "Absent", "Rejected"];

/** Days an employee can correct (with a reason) from the app. */
export const CORRECTABLE: AttStatus[] = [
  "Late",
  "Early out",
  "No clock out",
  "Absent",
  "Not clocked in",
  "Rejected",
];

export function statusLabel(t: TFn, s: AttStatus) {
  return t(`att.status.${s}`);
}

/** Localised shift name from its code (the dashboard stores English names). */
export function shiftName(t: TFn, code: string, fallback?: string) {
  const k = `shift.${code}`;
  const v = t(k);
  return v === k ? (fallback ?? code) : v;
}

/** "07:24" from an ISO time, or "". */
export const hhmm = (iso: string | null | undefined) =>
  iso
    ? `${String(new Date(iso).getHours()).padStart(2, "0")}:${String(new Date(iso).getMinutes()).padStart(2, "0")}`
    : "";

/** The category and times that most likely fix this day. */
export function guessCorrection(r: AttendanceRecord): {
  category: CorrectionCategory | null;
  clockIn: string;
  clockOut: string;
} {
  const start = r.scheduleIn ?? "";
  const end = r.scheduleOut ?? "";
  if (r.review?.status === "rejected")
    return {
      category: "Attendance rejected",
      clockIn: hhmm(r.clockIn?.at) || start,
      clockOut: hhmm(r.clockOut?.at) || end,
    };
  if (r.status === "No clock out" && r.clockIn)
    return { category: "Forgot to clock out", clockIn: hhmm(r.clockIn.at), clockOut: end };
  if (!r.clockIn && (r.status === "Absent" || r.status === "Not clocked in" || r.clockOut))
    return {
      category: "Forgot to clock in",
      clockIn: start,
      clockOut: hhmm(r.clockOut?.at) || end,
    };
  if (r.status === "Late")
    return { category: "Wrong time recorded", clockIn: start, clockOut: hhmm(r.clockOut?.at) };
  return { category: null, clockIn: hhmm(r.clockIn?.at), clockOut: hhmm(r.clockOut?.at) };
}
