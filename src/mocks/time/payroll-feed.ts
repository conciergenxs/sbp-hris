/**
 * What Payroll reads from Time for a month.
 *
 * - Overtime: the approved overtime requests paid in the month (approvals
 *   that came after a run was submitted carry over to the next open run),
 *   from the first month of Time history on. Before that, the shared overtime history the
 *   requests are built from (./overtime-source.ts).
 * - Attendance: the monthly recap (absence, time off, lateness) and
 *   approved unpaid leave, for every closed month Time holds
 *   complete records for.
 *
 * `lib/api/time.ts` (`payrollInputs`) and `mocks/payroll/inputs.ts` both read
 * through here, so the two modules always show the same figures.
 */
import { addDays, day, monthEnd, monthKey, parseYmd, ymd } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { recapBetween, recapFor } from "@/mocks/time/attendance";
import { leaveOn, leaveRequests } from "@/mocks/time/leave";
import { overtimeRequests, type OvertimeRequest } from "@/mocks/time/overtime";
import { payrollMonthFor } from "@/mocks/payroll/period";
import { overtimeHistory, type OvertimeEntry } from "@/mocks/time/overtime-source";
import { shiftFor } from "@/mocks/time/shifts";
import { currentVersion, dateRange, historyStartMonth } from "@/mocks/time/util";

/** A closed month Time holds complete attendance for. */
export function timeCoversMonth(month: string): boolean {
  return month >= historyStartMonth() && month < monthKey(0);
}

/**
 * The payroll month an approved overtime request is paid in: its own month,
 * or the next open run when it was approved after that month's run was
 * submitted (late approvals carry over, they're never dropped).
 */
export function overtimePayrollMonth(r: OvertimeRequest): string {
  const month = r.date.slice(0, 7);
  const e = employeeById(r.employeeId);
  if (!e) return month;
  const acted = r.steps.map((s) => s.actedAt).filter((x): x is string => !!x);
  const decidedAt = acted.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? r.submittedAt;
  return payrollMonthFor(e.entityId, month, decidedAt);
}

let otVersion = -1;
const otCache = new Map<string, Map<string, OvertimeEntry[]>>();

/** Approved overtime per employee for a month, sorted by date. */
export function approvedOvertime(month: string): Map<string, OvertimeEntry[]> {
  if (month < historyStartMonth()) return overtimeHistory(month);
  if (otVersion !== currentVersion()) {
    otVersion = currentVersion();
    otCache.clear();
  }
  const hit = otCache.get(month);
  if (hit) return hit;
  const out = new Map<string, OvertimeEntry[]>();
  for (const r of overtimeRequests) {
    if (r.status !== "approved" || overtimePayrollMonth(r) !== month) continue;
    // Overtime taken as leave goes to the leave balance, not the payslip.
    if (r.compensation === "Overtime leave") continue;
    const list = out.get(r.employeeId) ?? [];
    list.push({
      date: r.date,
      hours: r.minutes / 60,
      minutes: r.minutes,
      restDay: r.dayType !== "Workday",
      dayType: r.dayType,
      startTime: r.startTime,
      endTime: r.endTime,
      breakMinutes: r.breakMinutes,
    });
    out.set(r.employeeId, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  otCache.set(month, out);
  return out;
}

export interface TimeAttendanceInput {
  scheduledDays: number;
  presentDays: number;
  absentDays: number;
  /** Every day of time off, unpaid leave included. */
  leaveDays: number;
  unpaidLeaveDays: number;
  lateCount: number;
  lateMinutes: number;
}

/** Approved unpaid leave on working days in a month. */
export function unpaidLeaveDays(employeeId: string, month: string): number {
  const e = employeeById(employeeId);
  if (!e) return 0;
  const first = `${month}-01`;
  const last = monthEnd(month);
  let days = 0;
  for (const r of leaveRequests) {
    if (r.employeeId !== employeeId || r.policyId !== "lp-unpaid" || r.status !== "approved")
      continue;
    if (r.endDate < first || r.startDate > last) continue;
    days += r.halfDay
      ? 0.5
      : dateRange(
          r.startDate > first ? r.startDate : first,
          r.endDate < last ? r.endDate : last,
        ).filter((d) => shiftFor(e, d).kind === "work").length;
  }
  return days;
}

/** One employee's attendance figures for a month, straight from the recap. */
export function attendanceInput(employeeId: string, month: string): TimeAttendanceInput {
  const rc = recapFor(employeeId, month);
  return {
    scheduledDays: rc.scheduledDays,
    presentDays: rc.presentDays,
    absentDays: rc.absentDays,
    leaveDays: rc.leaveDays,
    unpaidLeaveDays: unpaidLeaveDays(employeeId, month),
    lateCount: rc.lateCount,
    lateMinutes: rc.lateMinutes,
  };
}

/**
 * The month in progress: Time's records up to yesterday, plus the rest of
 * the month as scheduled (approved time off stays time off, every other
 * working day counts as present). So the open run's absence and lateness
 * match what the employee sees in their attendance history.
 */
export function attendanceToDate(employeeId: string, month: string): TimeAttendanceInput {
  const e = employeeById(employeeId);
  const first = `${month}-01`;
  const last = monthEnd(month);
  const yesterday = day(-1);
  const rc =
    yesterday >= first
      ? recapBetween(employeeId, first, yesterday < last ? yesterday : last)
      : null;
  const out: TimeAttendanceInput = {
    scheduledDays: rc?.scheduledDays ?? 0,
    presentDays: rc?.presentDays ?? 0,
    absentDays: rc?.absentDays ?? 0,
    leaveDays: rc?.leaveDays ?? 0,
    unpaidLeaveDays: unpaidLeaveDays(employeeId, month),
    lateCount: rc?.lateCount ?? 0,
    lateMinutes: rc?.lateMinutes ?? 0,
  };
  if (!e) return out;
  const startProjection = day(0) > first ? day(0) : first;
  const from = e.joinDate > startProjection ? e.joinDate : startProjection;
  const to = e.resignDate && e.resignDate < last ? e.resignDate : last;
  for (let d = parseYmd(from); ymd(d) <= to; d = addDays(d, 1)) {
    const date = ymd(d);
    if (shiftFor(e, date).kind !== "work") continue;
    out.scheduledDays++;
    if (leaveOn(employeeId, date)) out.leaveDays++;
    else out.presentDays++;
  }
  return out;
}
