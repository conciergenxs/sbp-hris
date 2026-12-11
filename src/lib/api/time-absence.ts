/**
 * Absence deduction (Talenta: Time › Attendance › Absence deduction). Days an
 * employee was scheduled but never clocked in can be turned into time off,
 * usually annual leave, so they don't stay as unexplained absences. Each day
 * becomes an approved time off request: the balance drops and the attendance
 * day shows the policy code (e.g. AL) instead of Absent.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { employeeById, employees } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { employeeRange, lockedMonths } from "@/mocks/time/attendance";
import { annualBalance, leavePolicies, leaveRequests, type LeaveRequest } from "@/mocks/time/leave";
import { approvalLine, approveAllSteps, bumpVersion } from "@/mocks/time/util";

export interface AbsenceRow {
  /** employeeId|date */
  id: string;
  employeeId: string;
  date: string;
  shiftName: string;
  scheduleIn: string | null;
  scheduleOut: string | null;
}

/** Policies HR can deduct an absence from: annual leave first, unpaid as the fallback. */
export function deductionPolicies() {
  return leavePolicies.filter((p) => p.id === "lp-annual" || p.id === "lp-unpaid");
}

/** Every Absent day in a period, up to today. */
export function listAbsences(from: string, to: string) {
  return mockRequest(() => {
    const out: AbsenceRow[] = [];
    for (const e of employees) {
      for (const r of employeeRange(e.id, from, to)) {
        if (r.status !== "Absent" || r.date > day(0)) continue;
        out.push({
          id: `${e.id}|${r.date}`,
          employeeId: e.id,
          date: r.date,
          shiftName: r.shiftName,
          scheduleIn: r.scheduleIn,
          scheduleOut: r.scheduleOut,
        });
      }
    }
    return out;
  }, 150);
}

/** Annual leave left after the absences already picked for the same person. */
export function annualLeft(employeeId: string) {
  const b = annualBalance(employeeId);
  return b.remaining - b.pending;
}

/** Marks the picked absent days as time off. Returns how many days were deducted. */
export function markAbsencesAsTimeOff(
  items: { employeeId: string; date: string }[],
  policyId: string,
  by: string,
) {
  return mockRequest(() => {
    if (!items.length) fail("Pick at least one absent day.");
    const policy = must(
      deductionPolicies().find((p) => p.id === policyId),
      "Time off policy",
    );
    if (items.some((i) => lockedMonths.has(i.date.slice(0, 7))))
      fail("Part of this period is locked for payroll. Unlock it first.");
    // Annual leave can't go below zero by more than the policy's 2-day allowance.
    if (policy.tracksBalance) {
      const perEmployee = new Map<string, number>();
      for (const i of items)
        perEmployee.set(i.employeeId, (perEmployee.get(i.employeeId) ?? 0) + 1);
      for (const [id, n] of perEmployee) {
        const left = annualLeft(id);
        if (left - n < -2)
          fail(
            `${employeeById(id)?.fullName} has ${left} days of annual leave left. Use unpaid leave for the rest.`,
          );
      }
    }
    const now = new Date().toISOString();
    for (const i of items) {
      const e = must(employeeById(i.employeeId), "Employee");
      const req: LeaveRequest = {
        id: newId("lv"),
        employeeId: e.id,
        policyId: policy.id,
        startDate: i.date,
        endDate: i.date,
        days: 1,
        halfDay: null,
        reason: "Absence deduction: no clock-in on a scheduled day",
        delegateId: null,
        attachmentName: null,
        submittedAt: now,
        status: "approved",
        steps: approvalLine(e.id).map((approverId) => ({
          approverId,
          status: "waiting" as const,
        })),
        filedBy: by,
      };
      approveAllSteps(req.steps, by, "Absence deduction by HR");
      leaveRequests.unshift(req);
    }
    bumpVersion();
    return items.length;
  }, 300);
}
