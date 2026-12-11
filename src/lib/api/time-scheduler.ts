/**
 * Scheduler › Index (Talenta): every employee with the schedule pattern they
 * follow, since when, and any future schedule waiting to take over.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { employeeById, employees, SCHEDULES, type ScheduleId } from "@/mocks/data/employees";
import {
  applyDueSchedules,
  futureOf,
  historyOf,
  scheduleAssignments,
  type ScheduleAssignment,
} from "@/mocks/time/schedule-history";
import { bumpVersion } from "@/mocks/time/util";
import { day } from "@/mocks/dates";

export type { ScheduleAssignment } from "@/mocks/time/schedule-history";

export interface ScheduleIndexRow {
  employeeId: string;
  branchId: string;
  departmentId: string;
  scheduleId: ScheduleId;
  /** Since when the current pattern applies. */
  effectiveDate: string;
  future: ScheduleAssignment | null;
}

export function listScheduleIndex(): Promise<ScheduleIndexRow[]> {
  return mockRequest(() => {
    applyDueSchedules();
    return employees
      .filter((e) => e.active)
      .map((e) => {
        const current = historyOf(e.id).find(
          (a) => a.effectiveDate <= day(0) && a.scheduleId === e.scheduleId,
        );
        return {
          employeeId: e.id,
          branchId: e.branchId,
          departmentId: e.departmentId,
          scheduleId: e.scheduleId,
          effectiveDate: current?.effectiveDate ?? e.joinDate,
          future: futureOf(e.id) ?? null,
        };
      });
  });
}

export function scheduleHistory(employeeId: string): Promise<ScheduleAssignment[]> {
  return mockRequest(() => historyOf(employeeId));
}

/**
 * Assign a schedule pattern from an effective date. Today applies at once;
 * a later date becomes the employee's future schedule (one at a time).
 */
export function assignSchedulePattern(
  employeeIds: string[],
  scheduleId: ScheduleId,
  effectiveDate: string,
  byId: string,
  note?: string,
): Promise<number> {
  return mockRequest(() => {
    if (!SCHEDULES.some((s) => s.id === scheduleId)) fail("Choose a schedule.");
    if (!employeeIds.length) fail("Pick at least one employee.");
    if (!effectiveDate || effectiveDate < day(0))
      fail("Pick today or a later date. Days already worked keep their schedule.");
    let n = 0;
    for (const id of employeeIds) {
      const e = must(employeeById(id), "Employee");
      // A new future schedule replaces the one already waiting.
      for (let i = scheduleAssignments.length - 1; i >= 0; i--) {
        const a = scheduleAssignments[i]!;
        if (a.employeeId === id && a.effectiveDate > day(0)) scheduleAssignments.splice(i, 1);
      }
      if (effectiveDate === day(0) && e.scheduleId === scheduleId) continue;
      scheduleAssignments.push({
        id: newId("sas"),
        employeeId: id,
        scheduleId,
        effectiveDate,
        assignedAt: new Date().toISOString(),
        assignedById: byId,
        note: note?.trim() || undefined,
      });
      if (effectiveDate === day(0)) e.scheduleId = scheduleId;
      n++;
    }
    bumpVersion();
    return n;
  });
}

/** Drops a future schedule before it takes effect. */
export function removeFutureSchedule(id: string): Promise<void> {
  return mockRequest(() => {
    const i = scheduleAssignments.findIndex((a) => a.id === id);
    if (i < 0) fail("Schedule not found.");
    if (scheduleAssignments[i]!.effectiveDate <= day(0))
      fail("Only a schedule that hasn't started can be removed.");
    scheduleAssignments.splice(i, 1);
    bumpVersion();
  });
}
