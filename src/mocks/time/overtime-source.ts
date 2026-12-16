/**
 * Approved overtime history and the PP 35/2021 overtime pay calculation.
 *
 * This is the one place both modules read overtime from:
 *  - Time turns the entries into approved overtime requests (and so into
 *    the clock-outs on the attendance records).
 *  - Payroll pays the same entries with the same calculation.
 *
 * The history is generated lazily per month and cached. It depends only on
 * the schedule pattern, the holiday calendar and the seeded time off, never
 * on session edits, so it reads the same whenever it is first asked for.
 *
 * Hourly wage = 1/173 × (basic salary + position allowance), never below
 * the site's UMK. Workday: 1st hour × 1.5, every following hour × 2. Daily
 * cap 4 h, weekly 18 h. Rest day / public holiday:
 *   6-day week: hours 1–7 × 2, hour 8 × 3, hours 9–11 × 4
 *     (holiday on the shortest workday: hours 1–5 × 2, hour 6 × 3, hours 7–9 × 4)
 *   5-day week: hours 1–8 × 2, hour 9 × 3, hours 10–12 × 4
 */
import { createRng } from "@/mocks/rng";
import { addDays, dayOfMonth, monthEnd, parseYmd, ymd } from "@/mocks/dates";
import { branchById } from "@/mocks/data/company";
import { employees, type Employee } from "@/mocks/data/employees";
import { POSITION_ALLOWANCE, componentActive, rankOf } from "@/mocks/payroll/config";
import { salaryAt } from "@/mocks/payroll/salary";
import { holidayOn } from "@/mocks/time/holidays";
import { leaveOn } from "@/mocks/time/leave";
import {
  patternOn,
  patternShift,
  shiftByCode,
  shiftSpan,
  shortestDayOf,
  workWeekOf,
} from "@/mocks/time/shifts";
import { dateRange, dow, employedOn, fromMin, hash } from "@/mocks/time/util";

export type DayType = "Workday" | "Rest day" | "Public holiday";

export interface OvertimeEntry {
  date: string;
  hours: number;
  minutes: number;
  restDay: boolean;
  dayType: DayType;
  startTime: string;
  endTime: string;
  breakMinutes: number;
}

export const OT_LIMITS = { dailyMinutes: 240, weeklyMinutes: 1080 };

/** Overtime-eligible: Senior Staff and below. */
export function overtimeEligible(e: Employee): boolean {
  return rankOf(e) >= 6;
}

/**
 * Factory and warehouse floor on a day shift (normal or morning): the people
 * who run overtime most. Afternoon and night shifts don't stay on.
 */
export function isFloor(e: Employee): boolean {
  return (
    branchById(e.branchId)?.kind !== "office" &&
    (e.scheduleId === "sch-office" || e.scheduleId === "sch-morning")
  );
}

// ── Calendar without session edits ─────────────────────────────────────────
const holidayCache = new Map<string, boolean>();
function isHoliday(date: string, branchId: string): boolean {
  const key = `${date}|${branchId}`;
  let hit = holidayCache.get(key);
  if (hit === undefined) {
    hit = !!holidayOn(date, branchId);
    holidayCache.set(key, hit);
  }
  return hit;
}

/** Shift code from the pattern and the holiday calendar (no roster overrides). */
export function plannedShiftCode(e: Employee, date: string): string {
  const base = patternShift(e, date);
  if (base !== "OFF" && patternOn(e, date).version.observesHolidays && isHoliday(date, e.branchId))
    return "HOL";
  return base;
}

export function plannedDayType(e: Employee, date: string): DayType {
  const code = plannedShiftCode(e, date);
  return code === "HOL" ? "Public holiday" : code === "OFF" ? "Rest day" : "Workday";
}

// ── Pay ────────────────────────────────────────────────────────────────────
export interface OvertimeTier {
  label: string;
  hours: number;
  multiplier: number;
  amount: number;
}

export interface OvertimeCalc {
  wageBase: number;
  wageNote: string;
  hourlyRate: number;
  dayType: DayType;
  workWeek: 5 | 6;
  shortestDay: boolean;
  hours: number;
  /** Hours after the statutory multipliers. */
  weightedHours: number;
  tiers: OvertimeTier[];
  total: number;
  rule: string;
}

/** Monthly wage the overtime rate is based on, for the payroll month of `date`. */
export function overtimeWage(e: Employee, date: string): { wageBase: number; wageNote: string } {
  const month = date.slice(0, 7);
  const umk = branchById(e.branchId)?.umk ?? 0;
  const pos = componentActive("cmp-position") ? (POSITION_ALLOWANCE[e.levelId] ?? 0) : 0;
  const wage = salaryAt(e.id, month) + pos;
  if (wage >= umk)
    return {
      wageBase: wage,
      wageNote: pos ? "Basic salary plus position allowance" : "Basic salary",
    };
  return { wageBase: umk, wageNote: "Raised to the site UMK" };
}

export function calcOvertime(
  e: Employee,
  date: string,
  minutes: number,
  dayType: DayType,
): OvertimeCalc {
  const { wageBase, wageNote } = overtimeWage(e, date);
  const hourlyRate = Math.round(wageBase / 173);
  const { version } = patternOn(e, date);
  const workWeek = workWeekOf(version);
  const hours = minutes / 60;
  const shortestDay =
    dayType === "Public holiday" &&
    workWeek === 6 &&
    shortestDayOf(version) === "Saturday" &&
    dow(date) === 6;

  let bands: [number, number, string][];
  let rule: string;
  if (dayType === "Workday") {
    bands = [
      [1, 1.5, "First hour"],
      [Infinity, 2, "Following hours"],
    ];
    rule = "Workday: first hour × 1.5, following hours × 2";
  } else if (workWeek === 6 && shortestDay) {
    bands = [
      [5, 2, "Hours 1–5"],
      [1, 3, "Hour 6"],
      [3, 4, "Hours 7–9"],
    ];
    rule = "Holiday on the shortest workday, 6-day week: hours 1–5 × 2, hour 6 × 3, hours 7–9 × 4";
  } else if (workWeek === 6) {
    bands = [
      [7, 2, "Hours 1–7"],
      [1, 3, "Hour 8"],
      [3, 4, "Hours 9–11"],
    ];
    rule = "Rest day or holiday, 6-day week: hours 1–7 × 2, hour 8 × 3, hours 9–11 × 4";
  } else {
    bands = [
      [8, 2, "Hours 1–8"],
      [1, 3, "Hour 9"],
      [3, 4, "Hours 10–12"],
    ];
    rule = "Rest day or holiday, 5-day week: hours 1–8 × 2, hour 9 × 3, hours 10–12 × 4";
  }
  let left = hours;
  let weightedHours = 0;
  const tiers: OvertimeTier[] = [];
  for (const [size, mult, label] of bands) {
    if (left <= 0) break;
    const h = Math.min(left, size);
    weightedHours += h * mult;
    tiers.push({ label, hours: h, multiplier: mult, amount: Math.round(h * mult * hourlyRate) });
    left -= h;
  }
  const total = tiers.reduce((s, t) => s + t.amount, 0);
  return {
    wageBase,
    wageNote,
    hourlyRate,
    dayType,
    workWeek,
    shortestDay,
    hours,
    weightedHours,
    tiers,
    total,
    rule,
  };
}

/** Pay for a list of entries, summed per entry exactly as Time's summary does. */
export function overtimePay(
  e: Employee,
  entries: Pick<OvertimeEntry, "date" | "minutes" | "dayType">[],
) {
  let amount = 0;
  let weighted = 0;
  let hourly = 0;
  for (const o of entries) {
    const c = calcOvertime(e, o.date, o.minutes, o.dayType);
    amount += c.total;
    weighted += c.weightedHours;
    hourly = c.hourlyRate;
  }
  return { amount, weightedHours: Math.round(weighted * 100) / 100, hourlyRate: hourly };
}

// ── History ────────────────────────────────────────────────────────────────
/** Monday of the week containing `date`. */
export function weekOf(date: string): string {
  const d = parseYmd(date);
  const shift = (d.getDay() + 6) % 7;
  return ymd(addDays(d, -shift));
}

function entryFor(e: Employee, date: string, minutes: number, dayType: DayType): OvertimeEntry {
  let start: number;
  let breakMinutes = 0;
  let gross = minutes;
  if (dayType === "Workday") start = shiftSpan(shiftByCode(plannedShiftCode(e, date))!).end;
  else {
    start = 8 * 60;
    if (minutes >= 300) {
      breakMinutes = 60;
      gross = minutes + 60;
    }
  }
  return {
    date,
    hours: minutes / 60,
    minutes,
    restDay: dayType !== "Workday",
    dayType,
    startTime: fromMin(start),
    endTime: fromMin(start + gross),
    breakMinutes,
  };
}

function generate(e: Employee, month: string): OvertimeEntry[] {
  if (!overtimeEligible(e)) return [];
  const dates = dateRange(dayOfMonth(month, 1), monthEnd(month)).filter(
    (d) => employedOn(e, d) && !leaveOn(e.id, d),
  );
  if (!dates.length) return [];
  const rng = createRng(hash(`${month}|${e.id}|overtime-history`));
  const floor = isFloor(e);
  const workdays: string[] = [];
  const restDays: string[] = [];
  const holidays: string[] = [];
  for (const d of dates) {
    const code = plannedShiftCode(e, d);
    if (code === "OFF") restDays.push(d);
    else if (code === "HOL") holidays.push(d);
    else workdays.push(d);
  }

  const out: OvertimeEntry[] = [];
  const week = new Map<string, number>();
  const sessions = rng.chance(floor ? 0.8 : 0.3) ? rng.int(1, floor ? 7 : 3) : 0;
  const pool = rng.shuffle(workdays).slice(0, sessions).sort();
  for (const d of pool) {
    const minutes = rng.pick(floor ? [60, 90, 120, 120, 180, 180, 240] : [60, 90, 120, 120, 180]);
    const wk = weekOf(d);
    if ((week.get(wk) ?? 0) + minutes > OT_LIMITS.weeklyMinutes) continue;
    week.set(wk, (week.get(wk) ?? 0) + minutes);
    out.push(entryFor(e, d, minutes, "Workday"));
  }
  if (floor && restDays.length && rng.chance(0.28)) {
    // A Sunday stock-take or rush order.
    out.push(entryFor(e, rng.pick(restDays), rng.pick([300, 360, 420, 480]), "Rest day"));
  }
  if (floor && holidays.length && rng.chance(0.15)) {
    // A stock-take while the lines are down for a public holiday.
    out.push(entryFor(e, rng.pick(holidays), rng.pick([300, 360, 420]), "Public holiday"));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

const cache = new Map<string, Map<string, OvertimeEntry[]>>();

/** Approved overtime per employee for a month (employees without overtime are absent from the map). */
export function overtimeHistory(month: string): Map<string, OvertimeEntry[]> {
  const hit = cache.get(month);
  if (hit) return hit;
  const out = new Map<string, OvertimeEntry[]>();
  for (const e of employees) {
    const list = generate(e, month);
    if (list.length) out.set(e.id, list);
  }
  cache.set(month, out);
  return out;
}
