/**
 * Schedule pattern assignments (Talenta Scheduler › Index): which pattern an
 * employee follows and from when. Past rows are history; a row dated after
 * today is a "future schedule" that takes over on its effective date.
 *
 * Only future rows change which shifts the roster shows, so attendance and
 * payroll already worked on stay exactly as they were.
 */
import {
  employeeById,
  employees,
  people,
  SCHEDULES,
  type ScheduleId,
} from "@/mocks/data/employees";
import { createRng } from "@/mocks/rng";
import { branchById } from "@/mocks/data/company";
import { addDays, day, parseYmd, today, ymd } from "@/mocks/dates";

export interface ScheduleAssignment {
  id: string;
  employeeId: string;
  scheduleId: ScheduleId;
  effectiveDate: string;
  assignedAt: string;
  assignedById: string;
  note?: string;
}

export const scheduleAssignments: ScheduleAssignment[] = [];

const rng = createRng(31_12_2026);
let n = 0;
const push = (a: Omit<ScheduleAssignment, "id">) =>
  scheduleAssignments.push({ ...a, id: `sas-${++n}` });

const hr = people.payroll().id;
const at = (d: string) => `${d}T09:00:00+07:00`;
// Floor staff who started on another of the three shifts.
const other = (id: ScheduleId): ScheduleId =>
  id === "sch-morning" ? "sch-afternoon" : id === "sch-afternoon" ? "sch-morning" : "sch-afternoon";

for (const e of employees) {
  const moved = e.active && rng.next() < 0.12 && e.scheduleId !== "sch-office";
  if (moved) {
    // Started on another pattern, moved to today's one later.
    const span = Math.max(
      60,
      Math.round((today().getTime() - parseYmd(e.joinDate).getTime()) / 86_400_000),
    );
    const switchDate = ymd(addDays(parseYmd(e.joinDate), rng.int(30, Math.max(31, span - 30))));
    push({
      employeeId: e.id,
      scheduleId: other(e.scheduleId),
      effectiveDate: e.joinDate,
      assignedAt: at(e.joinDate),
      assignedById: hr,
    });
    push({
      employeeId: e.id,
      scheduleId: e.scheduleId,
      effectiveDate: switchDate,
      assignedAt: at(ymd(addDays(parseYmd(switchDate), -7))),
      assignedById: hr,
      note: "Moved to the team's shift",
    });
  } else {
    push({
      employeeId: e.id,
      scheduleId: e.scheduleId,
      effectiveDate: e.joinDate,
      assignedAt: at(e.joinDate),
      assignedById: hr,
    });
  }
}

// A few future schedules so the Index shows what is coming.
const firstOfNextMonth = (() => {
  const t = today();
  return ymd(new Date(t.getFullYear(), t.getMonth() + 1, 1));
})();
const movers = employees
  .filter(
    (e) =>
      e.active &&
      !e.resignDate &&
      e.scheduleId === "sch-office" &&
      e.levelId === "lv-8" &&
      branchById(e.branchId)?.kind !== "office" &&
      !["emp-161", "emp-076", "emp-118"].includes(e.id),
  )
  .slice(0, 3);
for (const e of movers) {
  push({
    employeeId: e.id,
    scheduleId: "sch-afternoon",
    effectiveDate: firstOfNextMonth,
    assignedAt: at(day(-3)),
    assignedById: hr,
    note: "Joins the afternoon line for the new order volume",
  });
}

/** Schedule rows for one employee, newest first. */
export function historyOf(employeeId: string): ScheduleAssignment[] {
  return scheduleAssignments
    .filter((a) => a.employeeId === employeeId)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate) || b.id.localeCompare(a.id));
}

/** The next schedule waiting to take effect, if any. */
export function futureOf(employeeId: string): ScheduleAssignment | undefined {
  const future = historyOf(employeeId).filter((a) => a.effectiveDate > day(0));
  return future[future.length - 1];
}

/** Pattern used on a date: a future schedule from its date onward, otherwise today's. */
export function scheduleOn(employeeId: string, fallback: ScheduleId, date: string): ScheduleId {
  if (date <= day(0)) return fallback;
  const due = historyOf(employeeId).find(
    (a) => a.effectiveDate > day(0) && a.effectiveDate <= date,
  );
  return due?.scheduleId ?? fallback;
}

/** Puts future schedules whose date has come onto the employee. */
export function applyDueSchedules() {
  for (const a of scheduleAssignments) {
    if (a.effectiveDate > day(0)) continue;
    const e = employeeById(a.employeeId);
    const latest = e ? historyOf(e.id).find((x) => x.effectiveDate <= day(0)) : undefined;
    if (e && latest && e.scheduleId !== latest.scheduleId) e.scheduleId = latest.scheduleId;
  }
}

export const scheduleName = (id: string) => SCHEDULES.find((s) => s.id === id)?.name ?? id;
