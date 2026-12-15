/**
 * The Reports date filter: the same date-range picker as Attendance (presets
 * on the left, a range calendar on the right), with presets that suit reports.
 * Workforce and Recruitment count by date; Attendance and Payroll are monthly,
 * so they use the months the range touches and say so (see `wholeMonthsNote`).
 */
import { PeriodPicker } from "@/components/time/attendance/period-picker";
import { periodMonths, type Period } from "@/lib/api/reports";
import type { ReportFilter } from "@/components/reports/chart-kit";
import { day } from "@/mocks/dates";

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const monthKey = (offset: number) => {
  const t = new Date(`${day(0)}T00:00:00`);
  const d = new Date(t.getFullYear(), t.getMonth() + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const monthEnd = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return `${key}-${String(new Date(y!, m!, 0).getDate()).padStart(2, "0")}`;
};

/** Report presets: whole months up to today. */
function reportPresets(): { label: string; period: Period }[] {
  const t = day(0);
  const back = (n: number) => ({ from: `${monthKey(-(n - 1))}-01`, to: t });
  const lastYear = Number(t.slice(0, 4)) - 1;
  return [
    { label: "This month", period: back(1) },
    { label: "Last month", period: { from: `${monthKey(-1)}-01`, to: monthEnd(monthKey(-1)) } },
    { label: "Last 3 months", period: back(3) },
    { label: "Last 6 months", period: back(6) },
    { label: "Last 12 months", period: back(12) },
    { label: "Last year", period: { from: `${lastYear}-01-01`, to: `${lastYear}-12-31` } },
  ];
}

export function ReportDateFilter({ period, onPeriod }: ReportFilter) {
  return (
    <PeriodPicker
      value={period}
      onChange={onPeriod}
      presets={reportPresets()}
      min="2024-01-01"
      max={day(0)}
    />
  );
}

/** "Nov 2026", "Nov–Dec 2026", "Nov 2025–Feb 2026". */
function monthsLabel(p: Period): string {
  const ms = periodMonths(p);
  const a = ms[0] ?? p.from.slice(0, 7);
  const b = ms[ms.length - 1] ?? a;
  const name = (k: string) => `${MONTH[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
  if (a === b) return name(a);
  if (a.slice(0, 4) === b.slice(0, 4)) return `${MONTH[Number(a.slice(5, 7)) - 1]}–${name(b)}`;
  return `${name(a)}–${name(b)}`;
}

/**
 * For monthly reports: when the range doesn't start on the 1st or end at a
 * month's end (or today), the note says which whole months are counted.
 */
export function wholeMonthsNote(p: Period, what: string): string | undefined {
  const startsOnFirst = p.from.endsWith("-01");
  const end = p.to > day(0) ? day(0) : p.to;
  const endsWhole = end === monthEnd(end.slice(0, 7)) || end === day(0);
  if (startsOnFirst && endsWhole) return undefined;
  return `${what} covers whole months: ${monthsLabel(p)}`;
}
