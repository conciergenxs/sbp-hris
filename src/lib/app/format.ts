/**
 * Language-aware formatting for the employee app. Use `useFmt()` inside
 * components; the plain functions take the language explicitly.
 */
import { useMemo } from "react";
import { parseYmd } from "@/mocks/dates";
import { useT, type Lang } from "@/lib/app/i18n";

const MONTHS: Record<Lang, string[]> = {
  id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const MONTHS_LONG: Record<Lang, string[]> = {
  id: [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ],
  en: [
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
  ],
};
const DAYS: Record<Lang, string[]> = {
  id: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
const DAYS_SHORT: Record<Lang, string[]> = {
  id: ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};

export type DateInput = string | Date;

export function toDate(v: DateInput): Date {
  if (v instanceof Date) return v;
  return v.length <= 10 ? parseYmd(v) : new Date(v);
}

const pad = (n: number) => String(n).padStart(2, "0");
const moneyFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function makeFmt(lang: Lang) {
  const M = MONTHS[lang];
  const ML = MONTHS_LONG[lang];
  return {
    /** "07:24" (24-hour, colon, as in the spec). */
    time(v: DateInput) {
      const d = toDate(v);
      return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    },
    /** "8 Des" */
    dayMonth(v: DateInput) {
      const d = toDate(v);
      return `${d.getDate()} ${M[d.getMonth()]}`;
    },
    /** "8 Des 2026" */
    date(v: DateInput) {
      const d = toDate(v);
      return `${d.getDate()} ${M[d.getMonth()]} ${d.getFullYear()}`;
    },
    /** "8 Desember 2026" */
    dateLong(v: DateInput) {
      const d = toDate(v);
      return `${d.getDate()} ${ML[d.getMonth()]} ${d.getFullYear()}`;
    },
    /** "Selasa, 8 Desember" */
    weekdayDate(v: DateInput) {
      const d = toDate(v);
      return `${DAYS[lang][d.getDay()]}, ${d.getDate()} ${ML[d.getMonth()]}`;
    },
    /** "Selasa" */
    weekday(v: DateInput) {
      return DAYS[lang][toDate(v).getDay()]!;
    },
    /** "Sel" */
    weekdayShort(v: DateInput) {
      return DAYS_SHORT[lang][toDate(v).getDay()]!;
    },
    /** "Desember 2026" from a date or a `YYYY-MM` key. */
    month(v: DateInput) {
      const d = typeof v === "string" && v.length === 7 ? parseYmd(`${v}-01`) : toDate(v);
      return `${ML[d.getMonth()]} ${d.getFullYear()}`;
    },
    /** "15–17 Des", "28 Nov–2 Des", or a single day. */
    range(a: DateInput, b: DateInput) {
      const x = toDate(a);
      const y = toDate(b);
      if (x.toDateString() === y.toDateString()) return `${x.getDate()} ${M[x.getMonth()]}`;
      if (x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear())
        return `${x.getDate()}–${y.getDate()} ${M[y.getMonth()]}`;
      return `${x.getDate()} ${M[x.getMonth()]}–${y.getDate()} ${M[y.getMonth()]}`;
    },
    /** "Rp 7.298.885" */
    money(n: number) {
      const sign = n < 0 ? "-" : "";
      return `${sign}Rp ${moneyFmt.format(Math.abs(Math.round(n)))}`;
    },
    /** "Rp 7,3 jt" / "Rp 7.3M" */
    moneyShort(n: number) {
      const abs = Math.abs(n);
      const sign = n < 0 ? "-" : "";
      const dec = (x: number) => (lang === "id" ? x.toFixed(1).replace(".", ",") : x.toFixed(1));
      if (abs >= 1e9) return `${sign}Rp ${dec(abs / 1e9)} ${lang === "id" ? "M" : "B"}`;
      if (abs >= 1e6) return `${sign}Rp ${dec(abs / 1e6)} ${lang === "id" ? "jt" : "M"}`;
      if (abs >= 1e3) return `${sign}Rp ${Math.round(abs / 1e3)} ${lang === "id" ? "rb" : "K"}`;
      return `${sign}Rp ${abs}`;
    },
    /** "38 m" / "2,4 km" */
    distance(m: number) {
      if (m < 1000) return `${Math.round(m)} m`;
      const km = (m / 1000).toFixed(m < 10_000 ? 1 : 0);
      return `${lang === "id" ? km.replace(".", ",") : km} km`;
    },
    /** "12.500" */
    num(n: number, digits = 0) {
      return new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", {
        maximumFractionDigits: digits,
      }).format(n);
    },
    /** "3 hari" / "3 days", "½ hari" for half days. */
    days(n: number) {
      const v = n === 0.5 ? "½" : String(n).replace(".", lang === "id" ? "," : ".");
      return lang === "id" ? `${v} hari` : `${v} ${n === 1 || n === 0.5 ? "day" : "days"}`;
    },
    /** "2 j 30 m" / "2h 30m" */
    duration(minutes: number) {
      const h = Math.floor(Math.abs(minutes) / 60);
      const m = Math.abs(minutes) % 60;
      const H = lang === "id" ? " j" : "h";
      const Mi = lang === "id" ? " m" : "m";
      if (!h) return `${m}${Mi}`;
      return m ? `${h}${H} ${m}${Mi}` : `${h}${H}`;
    },
    /** "3 jam", "1 jam 20 menit", "45 menit" (for sentences, e.g. lateness). */
    durationLong(minutes: number) {
      const h = Math.floor(Math.abs(minutes) / 60);
      const m = Math.abs(minutes) % 60;
      const hours = lang === "id" ? `${h} jam` : `${h} hr`;
      const mins = lang === "id" ? `${m} menit` : `${m} min`;
      if (!h) return mins;
      return m ? `${hours} ${mins}` : hours;
    },
    /** "baru saja", "5 menit lalu", "2 jam lalu", "kemarin", else the date. */
    relative(v: DateInput) {
      const d = toDate(v);
      const diff = Date.now() - d.getTime();
      const min = Math.round(diff / 60000);
      if (lang === "id") {
        if (min < 1) return "baru saja";
        if (min < 60) return `${min} menit lalu`;
        if (min < 60 * 24) return `${Math.round(min / 60)} jam lalu`;
        if (min < 60 * 48) return "kemarin";
        if (min < 60 * 24 * 7) return `${Math.round(min / 1440)} hari lalu`;
      } else {
        if (min < 1) return "just now";
        if (min < 60) return `${min} min ago`;
        if (min < 60 * 24) return `${Math.round(min / 60)} h ago`;
        if (min < 60 * 48) return "yesterday";
        if (min < 60 * 24 * 7) return `${Math.round(min / 1440)} days ago`;
      }
      return `${d.getDate()} ${M[d.getMonth()]}`;
    },
    monthsShort: M,
    monthsLong: ML,
    daysShort: DAYS_SHORT[lang],
  };
}

export type Fmt = ReturnType<typeof makeFmt>;

/** `const f = useFmt(); f.money(1500000)` */
export function useFmt(): Fmt {
  const { lang } = useT();
  return useMemo(() => makeFmt(lang), [lang]);
}
