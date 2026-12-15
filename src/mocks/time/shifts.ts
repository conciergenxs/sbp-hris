/**
 * Shift catalogue, schedule patterns and the roster (who works which shift on
 * which day). A day's shift comes from the employee's schedule pattern unless
 * the roster holds an override for that day (edited in the scheduler or set
 * by an approved change-shift request).
 */
import { SCHEDULES, type Employee, type ScheduleId } from "@/mocks/data/employees";
import { holidayOn } from "@/mocks/time/holidays";
import { scheduleOn } from "@/mocks/time/schedule-history";
import { bumpVersion, dow, toMin } from "@/mocks/time/util";
import { day } from "@/mocks/dates";

export type ShiftKind = "work" | "off" | "holiday";

export interface Shift {
  code: string;
  name: string;
  kind: ShiftKind;
  start: string;
  end: string;
  breakStart: string | null;
  breakEnd: string | null;
  /** Clock-in grace period (minutes) before a punch counts as late. */
  graceIn: number;
  /** Clock-out grace period (minutes) before a punch counts as early out. */
  graceOut: number;
  color: string;
  description: string;
  active: boolean;
  /** Hours typed in for particular days (e.g. livestream slots); kept out of the catalogue. */
  custom?: boolean;
}

const W = (
  code: string,
  name: string,
  start: string,
  end: string,
  brk: [string, string] | null,
  graceIn: number,
  color: string,
  description: string,
): Shift => ({
  code,
  name,
  kind: "work",
  start,
  end,
  breakStart: brk?.[0] ?? null,
  breakEnd: brk?.[1] ?? null,
  graceIn,
  graceOut: 5,
  color,
  description,
  active: true,
});

export const shifts: Shift[] = [
  W(
    "OFC",
    "Normal shift",
    "08:30",
    "17:30",
    ["12:00", "13:00"],
    15,
    "#2A5DB0",
    "Offices, and most factory and warehouse staff. Monday to Friday.",
  ),
  // Part of the factory and warehouse floor runs three shifts.
  W(
    "PG",
    "Morning shift",
    "07:00",
    "15:00",
    ["11:00", "12:00"],
    5,
    "#E0A100",
    "Factory and warehouse, 7 am to 3 pm.",
  ),
  W(
    "SG",
    "Afternoon shift",
    "15:00",
    "23:00",
    ["18:00", "19:00"],
    5,
    "#D9480F",
    "Factory and warehouse, 3 pm to 11 pm.",
  ),
  W(
    "ML",
    "Night shift",
    "23:00",
    "07:00",
    ["03:00", "04:00"],
    5,
    "#3B3285",
    "Factory and warehouse, 11 pm to 7 am.",
  ),
  {
    code: "OFF",
    name: "Day off",
    kind: "off",
    start: "00:00",
    end: "00:00",
    breakStart: null,
    breakEnd: null,
    graceIn: 0,
    graceOut: 0,
    color: "#8A7B86",
    description: "Rest day. No attendance expected.",
    active: true,
  },
  {
    code: "HOL",
    name: "Public holiday",
    kind: "holiday",
    start: "00:00",
    end: "00:00",
    breakStart: null,
    breakEnd: null,
    graceIn: 0,
    graceOut: 0,
    color: "#C4320A",
    description: "National or company holiday. Set automatically from the calendar.",
    active: true,
  },
];

export function shiftByCode(code: string): Shift | undefined {
  return shifts.find((s) => s.code === code);
}

/**
 * The shift for hours typed in by hand ("Custom, 19:00–03:00"). The same hours
 * reuse the same shift, so the roster, attendance and overtime treat it like
 * any other; it may run past midnight.
 */
export function customShift(start: string, end: string): Shift {
  const code = `CUS-${start.replace(":", "")}-${end.replace(":", "")}`;
  const found = shiftByCode(code);
  if (found) return found;
  const s: Shift = {
    code,
    name: "Custom",
    kind: "work",
    start,
    end,
    breakStart: null,
    breakEnd: null,
    graceIn: 5,
    graceOut: 5,
    color: "#9B5C8F",
    description: "Hours set by HR for particular days.",
    active: true,
    custom: true,
  };
  shifts.push(s);
  return s;
}

/** Scheduled minutes from shift start to end (overnight aware). */
export function shiftSpan(s: Shift): { start: number; end: number } {
  const start = toMin(s.start);
  let end = toMin(s.end);
  if (end <= start) end += 1440;
  return { start, end };
}

export function shiftWorkMinutes(s: Shift): number {
  if (s.kind !== "work") return 0;
  const { start, end } = shiftSpan(s);
  let brk = 0;
  if (s.breakStart && s.breakEnd) {
    brk = toMin(s.breakEnd) - toMin(s.breakStart);
    if (brk < 0) brk += 1440;
  }
  return end - start - brk;
}

export function shiftTimeLabel(s: Shift): string {
  if (s.kind !== "work") return s.name;
  return `${s.start}–${s.end}`;
}

export interface SchedulePattern {
  id: ScheduleId;
  name: string;
  description: string;
  workWeek: 5 | 6;
  /** Shortest working day (for PP 35/2021 rest-day overtime tiers). */
  shortestDay: string | null;
  rotation: string;
  /** Example cycle rendered in the UI: rows of 7 shift codes (Mon–Sun). */
  preview: { label: string; days: string[] }[];
  observesHolidays: boolean;
  effectiveFrom: string;
  isDefault?: boolean;
}

const weekly = (code: string) => [code, code, code, code, code, "OFF", "OFF"];
const nameOf = (id: ScheduleId) => SCHEDULES.find((s) => s.id === id)!.name;

export const patterns: SchedulePattern[] = [
  {
    id: "sch-office",
    name: nameOf("sch-office"),
    description: "Offices, and most factory and warehouse staff. 8 hours a day, 40 hours a week.",
    workWeek: 5,
    shortestDay: null,
    rotation: "Fixed weekly",
    preview: [{ label: "Every week", days: weekly("OFC") }],
    observesHolidays: true,
    effectiveFrom: "2024-01-01",
    isDefault: true,
  },
  {
    id: "sch-morning",
    name: nameOf("sch-morning"),
    description: "Factory and warehouse, 07:00–15:00. 7 hours a day, 35 hours a week.",
    workWeek: 5,
    shortestDay: null,
    rotation: "Fixed weekly",
    preview: [{ label: "Every week", days: weekly("PG") }],
    observesHolidays: true,
    effectiveFrom: "2024-01-01",
  },
  {
    id: "sch-afternoon",
    name: nameOf("sch-afternoon"),
    description: "Factory and warehouse, 15:00–23:00. 7 hours a day, 35 hours a week.",
    workWeek: 5,
    shortestDay: null,
    rotation: "Fixed weekly",
    preview: [{ label: "Every week", days: weekly("SG") }],
    observesHolidays: true,
    effectiveFrom: "2024-01-01",
  },
  {
    id: "sch-night",
    name: nameOf("sch-night"),
    description: "Factory and warehouse, 23:00–07:00. 7 hours a day, 35 hours a week.",
    workWeek: 5,
    shortestDay: null,
    rotation: "Fixed weekly",
    preview: [{ label: "Every week", days: weekly("ML") }],
    observesHolidays: true,
    effectiveFrom: "2024-01-01",
  },
];

export function patternById(id: string): SchedulePattern | undefined {
  return patterns.find((p) => p.id === id);
}

/** Shift code from the employee's pattern, before roster overrides and holidays. */
export function patternShift(e: Employee, date: string): string {
  const wd = dow(date); // 0 = Sunday
  // A future schedule (Scheduler › Index) takes over from its effective date.
  if (wd === 0 || wd === 6) return "OFF";
  switch (scheduleOn(e.id, e.scheduleId, date)) {
    case "sch-morning":
      return "PG";
    case "sch-afternoon":
      return "SG";
    case "sch-night":
      return "ML";
    default:
      return "OFC";
  }
}

/** Roster overrides: `${employeeId}|${date}` → shift code. */
export const rosterOverrides = new Map<
  string,
  { code: string; by: string; at: string; reason: string }
>();

export function setRosterShift(
  employeeId: string,
  date: string,
  code: string,
  by: string,
  reason: string,
) {
  rosterOverrides.set(`${employeeId}|${date}`, { code, by, at: new Date().toISOString(), reason });
  bumpVersion();
}

/** The shift an employee works on a date: override, then holiday, then pattern. */
/**
 * The demo always runs on a working day: today takes the shift of the most
 * recent Monday–Thursday, so a pitch on a weekend or a public holiday still
 * has people clocking in.
 */
function demoTodayShift(e: Employee): string {
  for (let k = 1; k <= 7; k++) {
    const d = day(-k);
    const wd = dow(d);
    if (wd >= 1 && wd <= 4) return patternShift(e, d);
  }
  return patternShift(e, day(0));
}

export function shiftCodeFor(e: Employee, date: string): string {
  const o = rosterOverrides.get(`${e.id}|${date}`);
  if (o) return o.code;
  if (date === day(0)) return demoTodayShift(e);
  const base = patternShift(e, date);
  if (base !== "OFF" && holidayOn(date, e.branchId)) return "HOL";
  return base;
}

export function shiftFor(e: Employee, date: string): Shift {
  return shiftByCode(shiftCodeFor(e, date)) ?? shifts[0]!;
}

/** Working days for leave counting: days whose shift is a work shift. */
export function isWorkday(e: Employee, date: string): boolean {
  return shiftFor(e, date).kind === "work";
}
