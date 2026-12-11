/**
 * Punches recorded in the employee app (location, then a live selfie). The
 * attendance generator reads this store before its deterministic seed, so a
 * clock-in made on a phone shows on Beranda, in Time › Attendance and in
 * Live attendance straight away (same tab, same session).
 *
 * "Live" days are days the generator must not fill in: today for the app's
 * featured accounts (so the presenter can clock in for real), plus any day
 * someone punched in the app. On a live day the record only holds the app's
 * punches, and the clock-in stays open until 4 hours after the shift ends
 * (the same window as clock-out), so the presenter can demo at any hour.
 */
import type { Punch } from "@/mocks/time/attendance";
import { FEATURED_ACCOUNTS } from "@/mocks/app/accounts";
import { day } from "@/mocks/dates";

export interface LiveDay {
  in: Punch | null;
  out: Punch | null;
}

/** `${employeeId}|${date}` → the app's punches for that day. */
export const liveDays = new Map<string, LiveDay>();

/** People whose today starts empty ("Belum clock in"). */
const FRESH_TODAY = new Set(FEATURED_ACCOUNTS.map((a) => a.employeeId));

/** The app's punches for a day, or null when the generator owns the day. */
export function liveDay(employeeId: string, date: string): LiveDay | null {
  const hit = liveDays.get(`${employeeId}|${date}`);
  if (hit) return hit;
  if (date === day(0) && FRESH_TODAY.has(employeeId)) return { in: null, out: null };
  return null;
}

/** Stores one punch. `seed` is the day as it stood, kept when the day wasn't live yet. */
export function putLivePunch(
  employeeId: string,
  date: string,
  kind: "in" | "out",
  punch: Punch,
  seed: LiveDay,
) {
  const key = `${employeeId}|${date}`;
  const cur = liveDay(employeeId, date) ?? seed;
  liveDays.set(key, { ...cur, [kind]: punch });
}

/** Whether a live day holds a flagged clock-in (for the HR review queue). */
export function liveFlagged(employeeId: string, date: string): boolean {
  const d = liveDays.get(`${employeeId}|${date}`);
  return !!d?.in?.flags.length || !!d?.out?.flags.length;
}
