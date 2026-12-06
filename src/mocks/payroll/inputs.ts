/**
 * Time-and-attendance inputs to payroll, per employee per month: scheduled
 * days, days present, unpaid absence, paid leave, late arrivals, night
 * shifts and approved overtime.
 *
 * `payrollInputsFor(monthKey)` is the single entry point the engine reads.
 * It derives the figures deterministically today; it is the seam where the
 * Time module's attendance and approved overtime plug in.
 */
import { createRng } from "@/mocks/rng";
import { dayOfMonth, monthEnd, parseYmd, ymd } from "@/mocks/dates";
import { employees, type Employee } from "@/mocks/data/employees";
import { rankOf } from "@/mocks/payroll/config";

export interface OvertimeEntry {
  date: string;
  hours: number;
  restDay: boolean;
}

export interface PayrollInput {
  employeeId: string;
  /** Scheduled working days inside the employment window. */
  scheduledDays: number;
  /** Scheduled working days in the full month (absence divisor). */
  fullMonthDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  lateCount: number;
  nightShifts: number;
  overtime: OvertimeEntry[];
  /** Weighted overtime hours after statutory multipliers. */
  overtimeWeightedHours: number;
  overtimeHours: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function workDaysPerWeek(e: Employee): 5 | 6 {
  return e.scheduleId === "sch-office" ? 5 : 6;
}

/** Scheduled working dates between two YMD dates inclusive. */
function scheduledDates(e: Employee, from: string, to: string): string[] {
  const out: string[] = [];
  const six = workDaysPerWeek(e) === 6;
  for (let d = parseYmd(from); ymd(d) <= to; d.setDate(d.getDate() + 1)) {
    const dow = d.getDay();
    if (dow === 0) continue;
    if (dow === 6 && !six) continue;
    out.push(ymd(d));
  }
  return out;
}

/** Employment window inside a month, or null if not employed that month. */
export function employmentWindow(e: Employee, month: string): { from: string; to: string } | null {
  const start = dayOfMonth(month, 1);
  const end = monthEnd(month);
  if (e.joinDate > end) return null;
  if (e.resignDate && e.resignDate < start) return null;
  const from = e.joinDate > start ? e.joinDate : start;
  const to = e.resignDate && e.resignDate < end ? e.resignDate : end;
  return { from, to };
}

/** Overtime-eligible: Senior Staff and below. */
export function overtimeEligible(e: Employee): boolean {
  return rankOf(e) >= 6;
}

function weighted(entries: OvertimeEntry[]): number {
  let w = 0;
  for (const o of entries) {
    if (o.restDay) {
      const first8 = Math.min(o.hours, 8);
      const ninth = Math.min(Math.max(o.hours - 8, 0), 1);
      const after = Math.max(o.hours - 9, 0);
      w += first8 * 2 + ninth * 3 + after * 4;
    } else {
      w += Math.min(o.hours, 1) * 1.5 + Math.max(o.hours - 1, 0) * 2;
    }
  }
  return Math.round(w * 100) / 100;
}

function build(e: Employee, month: string): PayrollInput | null {
  const win = employmentWindow(e, month);
  if (!win) return null;
  const rng = createRng(hash(`${month}|${e.id}|payroll-inputs`));
  const full = scheduledDates(e, dayOfMonth(month, 1), monthEnd(month));
  const dates = scheduledDates(e, win.from, win.to);
  const rank = rankOf(e);
  const floor = rank >= 8;

  const absentDays = Math.min(dates.length, rng.chance(floor ? 0.07 : 0.03) ? rng.int(1, 2) : 0);
  const leaveDays = Math.min(dates.length - absentDays, rng.chance(0.28) ? rng.int(1, 3) : 0);
  const presentDays = Math.max(0, dates.length - absentDays - leaveDays);
  const lateCount = floor && rng.chance(0.18) ? rng.int(1, 3) : rng.chance(0.06) ? 1 : 0;
  const nightShifts = e.scheduleId === "sch-factory-3shift" ? Math.round(presentDays / 3) : 0;

  const overtime: OvertimeEntry[] = [];
  if (overtimeEligible(e) && presentDays > 0) {
    const factory = ["sch-factory-day", "sch-factory-3shift", "sch-wh-2shift"].includes(e.scheduleId);
    const sessions = rng.chance(factory ? 0.78 : 0.3) ? rng.int(1, factory ? 7 : 3) : 0;
    const pool = rng.shuffle(dates).slice(0, sessions).sort();
    for (const d of pool) overtime.push({ date: d, hours: rng.pick([1, 1.5, 2, 2, 3, 3, 4]), restDay: false });
    if (factory && rng.chance(0.25)) {
      // One Sunday stock-take or rush order.
      const sundays: string[] = [];
      for (let d = parseYmd(win.from); ymd(d) <= win.to; d.setDate(d.getDate() + 1)) if (d.getDay() === 0) sundays.push(ymd(d));
      if (sundays.length) overtime.push({ date: rng.pick(sundays), hours: rng.pick([5, 6, 7, 8]), restDay: true });
    }
  }
  const overtimeHours = overtime.reduce((s, o) => s + o.hours, 0);

  return {
    employeeId: e.id,
    scheduledDays: dates.length,
    fullMonthDays: full.length,
    presentDays,
    absentDays,
    leaveDays,
    lateCount,
    nightShifts,
    overtime,
    overtimeHours,
    overtimeWeightedHours: weighted(overtime),
  };
}

const cache = new Map<string, Map<string, PayrollInput>>();

/** Attendance and overtime inputs for every employee on payroll in a month. */
export function payrollInputsFor(month: string): Map<string, PayrollInput> {
  const hit = cache.get(month);
  if (hit) return hit;
  const out = new Map<string, PayrollInput>();
  for (const e of employees) {
    const input = build(e, month);
    if (input) out.set(e.id, input);
  }
  cache.set(month, out);
  return out;
}

export function inputFor(employeeId: string, month: string): PayrollInput | undefined {
  return payrollInputsFor(month).get(employeeId);
}
