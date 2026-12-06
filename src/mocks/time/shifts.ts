/**
 * Shift catalogue, schedule patterns and the roster (who works which shift on
 * which day). A day's shift comes from the employee's schedule pattern unless
 * the roster holds an override for that day (edited in the scheduler or set
 * by an approved change-shift request).
 */
import { parseYmd } from "@/mocks/dates";
import { SCHEDULES, type Employee, type ScheduleId } from "@/mocks/data/employees";
import { holidayOn } from "@/mocks/time/holidays";
import { bumpVersion, dow, empNum, toMin } from "@/mocks/time/util";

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
    "Office",
    "08:30",
    "17:30",
    ["12:00", "13:00"],
    15,
    "#2A5DB0",
    "Head office and admin staff, Monday to Thursday.",
  ),
  W(
    "OFCF",
    "Office Friday",
    "08:30",
    "17:30",
    ["11:30", "13:00"],
    15,
    "#5B86CF",
    "Fridays, with a longer break for Friday prayers.",
  ),
  W(
    "OF6",
    "Office 6-day",
    "08:00",
    "16:00",
    ["12:00", "13:00"],
    15,
    "#0F7C8A",
    "Sales, e-commerce and warehouse admin on a 6-day week.",
  ),
  W(
    "OSAT",
    "Saturday half day",
    "08:00",
    "13:00",
    null,
    15,
    "#4FA3AE",
    "Short Saturday for 6-day office schedules.",
  ),
  W(
    "FD",
    "Factory day",
    "07:30",
    "15:30",
    ["11:30", "12:30"],
    5,
    "#12805C",
    "Factory support, QC and maintenance, Monday to Friday.",
  ),
  W(
    "FDS",
    "Factory Saturday",
    "07:30",
    "12:30",
    null,
    5,
    "#4DA584",
    "Shortest working day for 6-day factory schedules.",
  ),
  W(
    "P1",
    "Production shift 1",
    "07:00",
    "15:00",
    ["11:00", "11:30"],
    5,
    "#C4007A",
    "Morning production shift.",
  ),
  W(
    "P2",
    "Production shift 2",
    "15:00",
    "23:00",
    ["18:30", "19:00"],
    5,
    "#E0A100",
    "Afternoon production shift.",
  ),
  W(
    "P3",
    "Production shift 3",
    "23:00",
    "07:00",
    ["03:00", "03:30"],
    5,
    "#652761",
    "Night production shift, ends the next morning.",
  ),
  W(
    "W1",
    "Warehouse morning",
    "06:00",
    "14:00",
    ["10:00", "10:30"],
    10,
    "#7B4BB7",
    "Distribution center inbound and picking.",
  ),
  W(
    "W2",
    "Warehouse afternoon",
    "14:00",
    "22:00",
    ["18:00", "18:30"],
    10,
    "#A15C07",
    "Distribution center outbound and dispatch.",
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

export const patterns: SchedulePattern[] = [
  {
    id: "sch-office",
    name: SCHEDULES.find((s) => s.id === "sch-office")!.name,
    description: "Head office and back-office staff. 8 hours a day, 40 hours a week.",
    workWeek: 5,
    shortestDay: null,
    rotation: "Fixed weekly",
    preview: [{ label: "Every week", days: ["OFC", "OFC", "OFC", "OFC", "OFCF", "OFF", "OFF"] }],
    observesHolidays: true,
    effectiveFrom: "2024-01-01",
    isDefault: true,
  },
  {
    id: "sch-office-sat",
    name: SCHEDULES.find((s) => s.id === "sch-office-sat")!.name,
    description: "Sales, e-commerce and warehouse admin. 7 hours on weekdays and 5 on Saturday.",
    workWeek: 6,
    shortestDay: "Saturday",
    rotation: "Fixed weekly",
    preview: [{ label: "Every week", days: ["OF6", "OF6", "OF6", "OF6", "OF6", "OSAT", "OFF"] }],
    observesHolidays: true,
    effectiveFrom: "2024-01-01",
  },
  {
    id: "sch-factory-day",
    name: SCHEDULES.find((s) => s.id === "sch-factory-day")!.name,
    description: "Factory support roles: QC, PPIC, maintenance and plant admin.",
    workWeek: 6,
    shortestDay: "Saturday",
    rotation: "Fixed weekly",
    preview: [{ label: "Every week", days: ["FD", "FD", "FD", "FD", "FD", "FDS", "OFF"] }],
    observesHolidays: true,
    effectiveFrom: "2024-01-01",
  },
  {
    id: "sch-factory-3shift",
    name: SCHEDULES.find((s) => s.id === "sch-factory-3shift")!.name,
    description:
      "Continuous production in three groups. Shifts rotate every Monday (1 → 3 → 2), and each operator has one staggered rest day a week so the lines run 7 days.",
    workWeek: 6,
    shortestDay: null,
    rotation: "Weekly rotation, 3 groups",
    preview: [
      { label: "Week 1", days: ["P1", "P1", "P1", "P1", "P1", "P1", "OFF"] },
      { label: "Week 2", days: ["P3", "P3", "P3", "P3", "P3", "P3", "OFF"] },
      { label: "Week 3", days: ["P2", "P2", "P2", "P2", "P2", "P2", "OFF"] },
    ],
    observesHolidays: true,
    effectiveFrom: "2025-07-01",
  },
  {
    id: "sch-wh-2shift",
    name: SCHEDULES.find((s) => s.id === "sch-wh-2shift")!.name,
    description:
      "Distribution center floor staff. A 7-day cycle of 3 mornings, 3 afternoons and a rest day, staggered across the team.",
    workWeek: 6,
    shortestDay: null,
    rotation: "7-day cycle, staggered",
    preview: [{ label: "Cycle", days: ["W1", "W1", "W1", "W2", "W2", "W2", "OFF"] }],
    observesHolidays: true,
    effectiveFrom: "2025-01-01",
  },
];

export function patternById(id: string): SchedulePattern | undefined {
  return patterns.find((p) => p.id === id);
}

const EPOCH = parseYmd("2024-01-01").getTime(); // a Monday
function dayIndex(date: string): number {
  return Math.round((parseYmd(date).getTime() - EPOCH) / 86_400_000);
}

/** Rotation group (A/B/C) for 3-shift operators. */
export function shiftGroup(e: Employee): "A" | "B" | "C" {
  return (["A", "B", "C"] as const)[empNum(e.id) % 3]!;
}

/** Shift code from the employee's pattern, before roster overrides and holidays. */
export function patternShift(e: Employee, date: string): string {
  const wd = dow(date); // 0 = Sunday
  switch (e.scheduleId) {
    case "sch-office":
      return wd === 0 || wd === 6 ? "OFF" : wd === 5 ? "OFCF" : "OFC";
    case "sch-office-sat":
      return wd === 0 ? "OFF" : wd === 6 ? "OSAT" : "OF6";
    case "sch-factory-day":
      return wd === 0 ? "OFF" : wd === 6 ? "FDS" : "FD";
    case "sch-factory-3shift": {
      const n = empNum(e.id);
      const restDay = (n * 5) % 7;
      if (wd === restDay) return "OFF";
      const week = Math.floor(dayIndex(date) / 7);
      return ["P1", "P3", "P2"][(week + (n % 3)) % 3]!;
    }
    case "sch-wh-2shift": {
      const cycle = ["W1", "W1", "W1", "W2", "W2", "W2", "OFF"];
      return cycle[(dayIndex(date) + empNum(e.id)) % 7]!;
    }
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
export function shiftCodeFor(e: Employee, date: string): string {
  const o = rosterOverrides.get(`${e.id}|${date}`);
  if (o) return o.code;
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
