/**
 * Every mock date is relative to "now", so the seed data always reads as
 * current: last month's invoice is always last month, a leave request is
 * always next week, and so on.
 */

const MS_DAY = 86_400_000;

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Local midnight today. */
export function today(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** `YYYY-MM-DD` in local time. */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

/**
 * The demo clock: what "now" is for today's attendance, in the dashboard and
 * the app alike. A pitch can happen at any hour, so the demo always runs in
 * working hours: between 10:30 and 15:00 it is the real time; outside that
 * window it starts at 10:30 when the page loads and ticks from there.
 *
 * The presenter can pin another start time (long-press the time in the app's
 * status bar, or add `?jam=07:22` to any URL; `?jam=auto` goes back). The
 * choice lasts for the browser tab.
 */
export const ATTENDANCE_MORNING = { hour: 10, minute: 30 };
const REAL_UNTIL = { hour: 15, minute: 0 };
const DEMO_KEY = "sbp.demo.time";

/** The presenter's preset start times. */
export const DEMO_TIMES = ["07:22", "10:30", "15:32"] as const;

const loadedAt = Date.now();

function atToday(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  const d = today();
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  return d.getTime();
}

function readDemoTime(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const q = new URLSearchParams(window.location.search).get("jam");
    if (q === "auto") window.sessionStorage.removeItem(DEMO_KEY);
    else if (q && /^\d{1,2}:\d{2}$/.test(q)) window.sessionStorage.setItem(DEMO_KEY, q);
    return window.sessionStorage.getItem(DEMO_KEY);
  } catch {
    return null;
  }
}

const pinned = readDemoTime();

/** The pinned start time ("07:22"), or null for automatic. */
export function demoTime(): string | null {
  return pinned;
}

/** Pins the demo start time (null: automatic) and reloads the page. */
export function setDemoTime(hhmm: string | null) {
  if (typeof window === "undefined") return;
  if (hhmm) window.sessionStorage.setItem(DEMO_KEY, hhmm);
  else window.sessionStorage.removeItem(DEMO_KEY);
  const url = new URL(window.location.href);
  url.searchParams.delete("jam");
  window.location.replace(url.toString());
}

/** Where the clock started at load: null when it follows the real time. */
const startAt: number | null = (() => {
  if (pinned) return atToday(pinned);
  const morning = atToday(`${ATTENDANCE_MORNING.hour}:${ATTENDANCE_MORNING.minute}`);
  const until = atToday(`${REAL_UNTIL.hour}:${REAL_UNTIL.minute}`);
  return loadedAt >= morning && loadedAt < until ? null : morning;
})();

export function attendanceNow(): Date {
  if (startAt === null) return new Date();
  return new Date(startAt + (Date.now() - loadedAt));
}

/** `attendanceNow()` in epoch milliseconds. */
export function attendanceNowMs(): number {
  return attendanceNow().getTime();
}

/** `YYYY-MM-DD`, `offset` days from today (negative = past). */
export function day(offset: number): string {
  return ymd(addDays(today(), offset));
}

/** ISO timestamp `offset` days from now at `hour`:`minute` local time. */
export function at(offset: number, hour = 9, minute = 0): string {
  const d = addDays(today(), offset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

/** ISO timestamp `minutes` ago. */
export function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / MS_DAY);
}

/** The month `offset` months from the current one, as a Date on its 1st. */
export function monthStart(offset: number): Date {
  const t = today();
  return new Date(t.getFullYear(), t.getMonth() + offset, 1);
}

/** `YYYY-MM`, `offset` months from the current month. */
export function monthKey(offset: number): string {
  const d = monthStart(offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** Months between two `YYYY-MM` keys (b − a). */
export function monthDiff(a: string, b: string): number {
  const [ay, am] = a.split("-").map(Number);
  const [by, bm] = b.split("-").map(Number);
  return (by! - ay!) * 12 + (bm! - am!);
}

/** Offset of a `YYYY-MM` key from the current month. */
export function monthOffset(key: string): number {
  return monthDiff(monthKey(0), key);
}

/** "December 2026". */
export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return `${MONTH_LONG[m! - 1]} ${y}`;
}

/** "Dec 2026" — the payslip-month form. */
export function monthShortLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return `${MONTH_SHORT[m! - 1]} ${y}`;
}

/** Last day of a `YYYY-MM` month, `YYYY-MM-DD`. */
export function monthEnd(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return ymd(new Date(y!, m!, 0));
}

/** A day inside a `YYYY-MM` month, `YYYY-MM-DD`. */
export function dayOfMonth(key: string, dayNum: number): string {
  const [y, m] = key.split("-").map(Number);
  return ymd(new Date(y!, m! - 1, dayNum));
}

/** Monday of the current week. */
export function weekStart(): Date {
  const t = today();
  const dow = (t.getDay() + 6) % 7;
  return addDays(t, -dow);
}

/** StarChips run in two cycles a year — "Periode 1 2026" (Jan–Jun) and
 *  "Periode 2 2026" (Jul–Dec). */
export function starPeriod(offsetHalves = 0): string {
  const t = today();
  const half = t.getMonth() < 6 ? 0 : 1;
  const idx = t.getFullYear() * 2 + half + offsetHalves;
  return `Periode ${(idx % 2) + 1} ${Math.floor(idx / 2)}`;
}

/** Next weekday on or after `offset` days from today. */
export function weekday(offset: number): string {
  let d = addDays(today(), offset);
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
  return ymd(d);
}
