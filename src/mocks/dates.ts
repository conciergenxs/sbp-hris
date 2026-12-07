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
 * The clock today's attendance runs on. Before 10:30 local time it reads
 * 10:30 today, so today always shows a working morning in progress (morning
 * clock-ins in, nobody gone home yet); from 10:30 on it is the real time.
 */
export const ATTENDANCE_MORNING = { hour: 10, minute: 30 };

export function attendanceNow(): Date {
  const now = new Date();
  const morning = today();
  morning.setHours(ATTENDANCE_MORNING.hour, ATTENDANCE_MORNING.minute, 0, 0);
  return now < morning ? morning : now;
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
