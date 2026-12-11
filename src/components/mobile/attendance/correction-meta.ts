/** Shared bits of the Koreksi absen screens (list, form, detail). */
import type { IllustratedKey } from "@/components/mobile/illustrated-icons";
import type { AttendanceRecord } from "@/lib/api/time";
import type { CorrectionCategory } from "@/lib/api/app-attendance";

/** The illustration for a correction category. */
export function correctionArt(c: CorrectionCategory): IllustratedKey {
  switch (c) {
    case "Forgot to clock in":
    case "Forgot to clock out":
      return "clock";
    case "Machine offline":
      return "phone";
    case "Wrong time recorded":
      return "history";
    default:
      return "correction";
  }
}

/**
 * A past working day with a punch missing (no clock-out, absent, or a
 * clock-in HR rejected) that is still open for correction. Lateness is not
 * listed: being late is usually just being late.
 */
export function needsCorrection(r: AttendanceRecord, today: string) {
  return (
    !!r.scheduleIn &&
    !r.locked &&
    !r.timeOff &&
    r.date < today &&
    (r.status === "No clock out" || r.status === "Absent" || r.status === "Rejected")
  );
}
