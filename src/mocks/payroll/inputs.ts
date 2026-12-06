/**
 * Time-and-attendance inputs to payroll, per employee per month: scheduled
 * days, days present, unpaid absence, paid leave, late arrivals, night
 * shifts and approved overtime.
 *
 * `payrollInputsFor(monthKey)` is the single entry point the engine reads.
 * Every figure comes from the Time module where Time has the records:
 *  - Overtime is always Time's: the month's approved overtime requests, or,
 *    before Time's first month of history, the shared overtime history those
 *    requests are built from. Pay uses the same calculation as Time.
 *  - Attendance (absence, time off, lateness, night shifts) is Time's
 *    monthly recap for every closed month Time holds complete records for.
 *    Older months, and the month still in progress, are estimated with the
 *    same per-person odds the daily attendance records are drawn from, so
 *    the figures sit in the same range on both sides of that boundary.
 */
import { createRng } from "@/mocks/rng";
import { dayOfMonth, monthEnd, parseYmd, ymd } from "@/mocks/dates";
import { employees, type Employee } from "@/mocks/data/employees";
import { attendanceOdds } from "@/mocks/time/attendance";
import {
  overtimeEligible as eligible,
  overtimePay,
  plannedShiftCode,
  type OvertimeEntry,
} from "@/mocks/time/overtime-source";
import { approvedOvertime, attendanceInput, timeCoversMonth } from "@/mocks/time/payroll-feed";
import { shiftByCode } from "@/mocks/time/shifts";
import { currentVersion, historyStartMonth } from "@/mocks/time/util";

export type { OvertimeEntry };

export interface PayrollInput {
  employeeId: string;
  /** Where the attendance figures come from. */
  source: "Time recap" | "Estimate";
  /** Scheduled working days inside the employment window. */
  scheduledDays: number;
  /** Scheduled working days in the full month (absence divisor). */
  fullMonthDays: number;
  presentDays: number;
  absentDays: number;
  /** Days of time off, unpaid leave included. */
  leaveDays: number;
  unpaidLeaveDays: number;
  lateCount: number;
  lateMinutes: number;
  nightShifts: number;
  overtime: OvertimeEntry[];
  /** Weighted overtime hours after statutory multipliers. */
  overtimeWeightedHours: number;
  overtimeHours: number;
  /** Overtime pay, summed per entry exactly as Time's overtime summary does. */
  overtimePay: number;
  overtimeHourlyRate: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Scheduled working dates between two YMD dates inclusive (pattern and holidays). */
function scheduledDates(e: Employee, from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = parseYmd(from); ymd(d) <= to; d.setDate(d.getDate() + 1)) {
    const code = plannedShiftCode(e, ymd(d));
    if (code !== "OFF" && code !== "HOL") out.push(ymd(d));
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
  return eligible(e);
}

type Attendance = Pick<
  PayrollInput,
  | "source"
  | "scheduledDays"
  | "presentDays"
  | "absentDays"
  | "leaveDays"
  | "unpaidLeaveDays"
  | "lateCount"
  | "lateMinutes"
  | "nightShifts"
>;

/** Months without complete Time records: drawn day by day with Time's own odds. */
function estimate(e: Employee, month: string, win: { from: string; to: string }): Attendance {
  const rng = createRng(hash(`${month}|${e.id}|payroll-inputs`));
  const dates = scheduledDates(e, win.from, win.to);
  const leaveCount = Math.min(dates.length, rng.chance(0.3) ? rng.int(1, 3) : 0);
  const unpaid = leaveCount && rng.chance(0.03) ? leaveCount : 0;
  const leave = new Set(rng.shuffle(dates).slice(0, leaveCount));
  let absentDays = 0;
  let presentDays = 0;
  let lateCount = 0;
  let lateMinutes = 0;
  let nightShifts = 0;
  for (const d of dates) {
    if (leave.has(d)) continue;
    const code = plannedShiftCode(e, d);
    const grace = shiftByCode(code)?.graceIn ?? 5;
    const odds = attendanceOdds(e, grace);
    if (rng.chance(odds.absent)) {
      absentDays++;
      continue;
    }
    presentDays++;
    if (code === "P3") nightShifts++;
    if (rng.chance(odds.late)) {
      lateCount++;
      lateMinutes +=
        grace +
        rng.weighted([
          [rng.int(1, 12), 60],
          [rng.int(13, 35), 30],
          [rng.int(36, 90), 10],
        ] as const);
    }
  }
  return {
    source: "Estimate",
    scheduledDays: dates.length,
    presentDays,
    absentDays,
    leaveDays: leaveCount,
    unpaidLeaveDays: unpaid,
    lateCount,
    lateMinutes,
    nightShifts,
  };
}

function build(e: Employee, month: string): PayrollInput | null {
  const win = employmentWindow(e, month);
  if (!win) return null;
  const att: Attendance = timeCoversMonth(month)
    ? { source: "Time recap", ...attendanceInput(e.id, month) }
    : estimate(e, month, win);
  const overtime = approvedOvertime(month).get(e.id) ?? [];
  const pay = overtimePay(e, overtime);
  return {
    employeeId: e.id,
    ...att,
    fullMonthDays: scheduledDates(e, dayOfMonth(month, 1), monthEnd(month)).length,
    overtime,
    overtimeHours: Math.round(overtime.reduce((s, o) => s + o.hours, 0) * 100) / 100,
    overtimeWeightedHours: pay.weightedHours,
    overtimePay: pay.amount,
    overtimeHourlyRate: pay.hourlyRate,
  };
}

const cache = new Map<string, { version: number; inputs: Map<string, PayrollInput> }>();

/** Attendance and overtime inputs for every employee on payroll in a month. */
export function payrollInputsFor(month: string): Map<string, PayrollInput> {
  // Months Time holds records for follow Time's edits; older months never change.
  const version = month >= historyStartMonth() ? currentVersion() : -1;
  const hit = cache.get(month);
  if (hit && hit.version === version) return hit.inputs;
  const out = new Map<string, PayrollInput>();
  for (const e of employees) {
    const input = build(e, month);
    if (input) out.set(e.id, input);
  }
  cache.set(month, { version, inputs: out });
  return out;
}

export function inputFor(employeeId: string, month: string): PayrollInput | undefined {
  return payrollInputsFor(month).get(employeeId);
}
