import { parseYmd } from "@/mocks/dates";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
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
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const idrFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** "Rp 5.729.876" */
export function idr(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "-";
  const sign = n < 0 ? "-" : "";
  return `${sign}Rp ${idrFmt.format(Math.abs(Math.round(n)))}`;
}

/** "Rp 5,7 jt" style short form, English: "Rp 5.7M", "Rp 820K", "Rp 1.2B". */
export function idrShort(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}Rp ${(abs / 1e9).toFixed(abs >= 1e10 ? 1 : 2)}B`;
  if (abs >= 1e6) return `${sign}Rp ${(abs / 1e6).toFixed(abs >= 1e8 ? 0 : 1)}M`;
  if (abs >= 1e3) return `${sign}Rp ${Math.round(abs / 1e3)}K`;
  return `${sign}Rp ${abs}`;
}

/** Plain thousands-separated number, Indonesian style: 1.234.567 */
export function num(n: number, digits = 0): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(n);
}

export function pct(n: number, digits = 1): string {
  return `${n.toFixed(digits)}%`;
}

function toDate(v: string | Date): Date {
  if (v instanceof Date) return v;
  return v.length <= 10 ? parseYmd(v) : new Date(v);
}

/** "12 Dec 2026" */
export function fmtDate(v: string | Date | null | undefined): string {
  if (!v) return "-";
  const d = toDate(v);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Mon, 12 Dec 2026" */
export function fmtDateDay(v: string | Date | null | undefined): string {
  if (!v) return "-";
  const d = toDate(v);
  return `${DAYS[d.getDay()]}, ${fmtDate(d)}`;
}

/** "12 Dec" */
export function fmtDayMonth(v: string | Date | null | undefined): string {
  if (!v) return "-";
  const d = toDate(v);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "December 2026" from a YYYY-MM key or a date. */
export function fmtMonth(v: string | Date): string {
  if (typeof v === "string" && /^\d{4}-\d{2}$/.test(v)) {
    const [y, m] = v.split("-").map(Number);
    return `${MONTHS_LONG[m! - 1]} ${y}`;
  }
  const d = toDate(v);
  return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

/** "08:05" */
export function fmtTime(v: string | Date | null | undefined): string {
  if (!v) return "-";
  if (typeof v === "string" && /^\d{2}:\d{2}/.test(v)) return v.slice(0, 5);
  const d = toDate(v);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "12 Dec 2026, 08:05" */
export function fmtDateTime(v: string | Date | null | undefined): string {
  if (!v) return "-";
  return `${fmtDate(v)}, ${fmtTime(v)}`;
}

/** "3 min ago", "2 hours ago", "Yesterday", or a date. */
export function fmtRelative(v: string | Date): string {
  const d = toDate(v);
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h > 1 ? "s" : ""} ago`;
  const days = Math.round(h / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return fmtDate(d);
}

/** "2 years 3 months" between two dates (defaults to today). */
export function fmtTenure(from: string, to?: string | null): string {
  const a = toDate(from);
  const b = to ? toDate(to) : new Date();
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months -= 1;
  months = Math.max(0, months);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0 && m === 0) return "Less than a month";
  return [y ? `${y} year${y > 1 ? "s" : ""}` : "", m ? `${m} month${m > 1 ? "s" : ""}` : ""]
    .filter(Boolean)
    .join(" ");
}

export function age(birthDate: string): number {
  const b = toDate(birthDate);
  const t = new Date();
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate()))
    a -= 1;
  return a;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** "1h 30m" from minutes. */
export function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function plural(n: number, word: string, pluralWord?: string): string {
  return `${num(n)} ${n === 1 ? word : (pluralWord ?? `${word}s`)}`;
}

/** "0812-8830-4417" from any way a mobile number was typed (+62, spaces, dashes). */
export function fmtPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("62")) d = `0${d.slice(2)}`;
  if (d.length < 8) return phone;
  return `${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8)}`.replace(/-$/, "");
}
