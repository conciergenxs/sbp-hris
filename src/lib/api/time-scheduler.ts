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
import {
  anchorFor,
  patternById,
  patterns,
  shiftByCode,
  versionOn,
  workWeekOf,
  type PatternVersion,
  type SchedulePattern,
} from "@/mocks/time/shifts";
import { synced } from "@/lib/sync";
import { day } from "@/mocks/dates";

export type { ScheduleAssignment } from "@/mocks/time/schedule-history";
export type { PatternVersion, SchedulePattern } from "@/mocks/time/shifts";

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

// ── Schedule patterns ─────────────────────────────────────────────────────

export interface PatternRow extends SchedulePattern {
  /** The cycle in force today. */
  current: PatternVersion;
  /** An edit waiting for its effective date. */
  next: PatternVersion | null;
  employees: number;
  /** Employees moving onto it on a later date. */
  joining: number;
  sites: { branchId: string; count: number }[];
  workWeek: 5 | 6;
}

export function listPatterns(): Promise<PatternRow[]> {
  return mockRequest(() =>
    patterns.map((p) => {
      const on = employees.filter((e) => e.active && e.scheduleId === p.id);
      const sites = new Map<string, number>();
      for (const e of on) sites.set(e.branchId, (sites.get(e.branchId) ?? 0) + 1);
      const current = versionOn(p, day(0));
      return {
        ...p,
        current,
        next: p.versions.find((v) => v.from > day(0)) ?? null,
        employees: on.length,
        joining: new Set(
          scheduleAssignments
            .filter((a) => a.scheduleId === p.id && a.effectiveDate > day(0))
            .map((a) => a.employeeId),
        ).size,
        sites: [...sites].map(([branchId, count]) => ({ branchId, count })),
        workWeek: workWeekOf(current),
      };
    }),
  );
}

export interface PatternInput {
  name: string;
  description: string;
  weeks: string[][];
  observesHolidays: boolean;
}

function checkPattern(input: PatternInput, selfId?: string) {
  const name = input.name.trim();
  if (!name) fail("Enter a pattern name.");
  if (SCHEDULES.some((s) => s.id !== selfId && s.name.toLowerCase() === name.toLowerCase()))
    fail("A pattern with this name already exists.");
  if (!input.weeks.length || input.weeks.length > 4) fail("A cycle runs 1 to 4 weeks.");
  for (const w of input.weeks) {
    if (w.length !== 7 || w.some((c) => c !== "OFF" && shiftByCode(c)?.kind !== "work"))
      fail("Pick a shift or Off for every day.");
    if (w.every((c) => c === "OFF")) fail("Each week needs at least one working day.");
    if (w.every((c) => c !== "OFF")) fail("Each week needs at least one day off (UU 13/2003).");
  }
  return name;
}

export const createPattern = synced(
  "time.createPattern",
  (input: PatternInput, byId: string): Promise<PatternRow["id"]> =>
    mockRequest(() => {
      const name = checkPattern(input);
      const id = newId("sch");
      SCHEDULES.push({ id, name, active: true });
      patterns.push({
        id,
        name,
        description: input.description.trim(),
        active: true,
        versions: [
          {
            from: day(0),
            anchor: anchorFor(undefined, day(0), input.weeks.length),
            weeks: input.weeks.map((w) => [...w]),
            observesHolidays: input.observesHolidays,
            byId,
            at: new Date().toISOString(),
          },
        ],
      });
      bumpVersion();
      return id;
    }),
);

/**
 * Saves a pattern. Name and description change at once; a new cycle or
 * holiday rule applies from `from` (today or later), so days before it keep
 * the cycle they were worked on. A later edit replaces one still waiting.
 */
export const updatePattern = synced(
  "time.updatePattern",
  (id: string, input: PatternInput, from: string, byId: string, note?: string) =>
    mockRequest(() => {
      const p = must(patternById(id), "Pattern");
      const name = checkPattern(input, id);
      p.name = name;
      p.description = input.description.trim();
      SCHEDULES.find((s) => s.id === id)!.name = name;
      const latest = p.versions[p.versions.length - 1]!;
      const changed =
        latest.observesHolidays !== input.observesHolidays ||
        JSON.stringify(latest.weeks) !== JSON.stringify(input.weeks);
      if (changed) {
        if (!from || from < day(0))
          fail("Pick today or a later date. Days already worked keep their cycle.");
        const anchor = anchorFor(p, from, input.weeks.length);
        // Whatever was set for this date or later is replaced by this edit.
        p.versions = p.versions.filter((v) => v.from < from);
        p.versions.push({
          from,
          anchor,
          weeks: input.weeks.map((w) => [...w]),
          observesHolidays: input.observesHolidays,
          byId,
          at: new Date().toISOString(),
          note: note?.trim() || undefined,
        });
      }
      bumpVersion();
      return changed;
    }),
);

/** Drops an edit that hasn't taken effect yet. */
export const cancelPatternChange = synced("time.cancelPatternChange", (id: string) =>
  mockRequest(() => {
    const p = must(patternById(id), "Pattern");
    if (p.versions.length < 2 || p.versions[p.versions.length - 1]!.from <= day(0))
      fail("There is no upcoming change to cancel.");
    p.versions.pop();
    bumpVersion();
  }),
);

export const setPatternActive = synced("time.setPatternActive", (id: string, active: boolean) =>
  mockRequest(() => {
    const p = must(patternById(id), "Pattern");
    if (!active) {
      if (p.isDefault) fail("The default pattern can't be deactivated.");
      const on = employees.filter((e) => e.active && e.scheduleId === id).length;
      const joining = scheduleAssignments.some(
        (a) => a.scheduleId === id && a.effectiveDate > day(0),
      );
      if (on || joining)
        fail(
          `${on || "Some"} ${on === 1 ? "employee follows" : "employees follow"} this pattern. Move them to another one first.`,
        );
    }
    p.active = active;
    SCHEDULES.find((s) => s.id === id)!.active = active;
    bumpVersion();
  }),
);
