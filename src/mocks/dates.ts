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
 * Two clocks keep the demo presentable at any hour.
 *
 * `demoNow()` is the app's clock (status bar, greetings, the Today card) and
 * the clock of the presenter's own punches. It starts at 06:50, before the
 * morning shifts, whenever the page loads and ticks from there. After a
 * clock-in the app moves it past the end of the shift (`jumpDemoClock`), so
 * the presenter can clock out, with overtime, straight away.
 *
 * `attendanceNow()` is the point the rest of today's attendance is shown at:
 * the end of the day, so every record is complete (clock-in and clock-out,
 * late, early out, no clock-out, absent) instead of half-filled. The app's
 * featured accounts are the exception: their today starts empty and follows
 * `demoNow()`, so the presenter can clock in for real.
 *
 * The presenter can pin another start time (long-press the time in the app's
 * status bar, or add `?jam=10:30` to any URL; `?jam=auto` goes back). The
 * choice lasts for the browser tab.
 */
const DEMO_KEY = "sbp.demo.time";

/** Where the demo clock starts unless the presenter picks another time. */
export const DEMO_START = "06:50";

/** The presenter's preset start times. */
export const DEMO_TIMES = ["06:50", "10:30", "15:32"] as const;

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

/** The demo clock's start time ("06:50"). */
export function demoTime(): string {
  return pinned ?? DEMO_START;
}

/** Pins the demo start time and reloads the page. */
export function setDemoTime(hhmm: string) {
  if (typeof window === "undefined") return;
  if (hhmm === DEMO_START) window.sessionStorage.removeItem(DEMO_KEY);
  else window.sessionStorage.setItem(DEMO_KEY, hhmm);
  const url = new URL(window.location.href);
  url.searchParams.delete("jam");
  window.location.replace(url.toString());
}

/** The demo time at `realAt` (real epoch ms): it ticks with the real clock from there. */
let demoAt = atToday(demoTime());
let realAt = Date.now();

export function demoNow(): Date {
  return new Date(demoAt + (Date.now() - realAt));
}

export function demoNowMs(): number {
  return demoNow().getTime();
}

/**
 * Moves the demo clock forward to `ms` (never back) and keeps it ticking from
 * there. In memory only, like the punches: a reload starts the day again.
 */
export function jumpDemoClock(ms: number) {
  if (ms <= demoNowMs()) return;
  demoAt = ms;
  realAt = Date.now();
}

/** Today's attendance is shown as of 23:00: the whole day is on record. */
const DAY_CLOSED = { hour: 23, minute: 0 };

export function attendanceNow(): Date {
  const d = today();
  d.setHours(DAY_CLOSED.hour, DAY_CLOSED.minute, 0, 0);
  return d;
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
