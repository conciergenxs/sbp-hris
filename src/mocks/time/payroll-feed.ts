/**
 * What Payroll reads from Time for a month.
 *
 * - Overtime: the month's approved overtime requests, from the first month
 *   of Time history on. Before that, the shared overtime history the
 *   requests are built from (./overtime-source.ts).
 * - Attendance: the monthly recap (absence, time off, lateness) and
 *   approved unpaid leave, for every closed month Time holds
 *   complete records for.
 *
 * `lib/api/time.ts` (`payrollInputs`) and `mocks/payroll/inputs.ts` both read
 * through here, so the two modules always show the same figures.
 */
import { monthEnd, monthKey } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { recapFor } from "@/mocks/time/attendance";
import { leaveRequests } from "@/mocks/time/leave";
import { overtimeRequests } from "@/mocks/time/overtime";
import { overtimeHistory, type OvertimeEntry } from "@/mocks/time/overtime-source";
import { shiftFor } from "@/mocks/time/shifts";
import { currentVersion, dateRange, historyStartMonth } from "@/mocks/time/util";

/** A closed month Time holds complete attendance for. */
export function timeCoversMonth(month: string): boolean {
  return month >= historyStartMonth() && month < monthKey(0);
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
    if (r.status !== "approved" || !r.date.startsWith(month)) continue;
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
