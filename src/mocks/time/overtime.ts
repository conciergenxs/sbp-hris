/**
 * Overtime requests, overtime plans, and the PP 35/2021 pay calculation.
 *
 * Hourly wage = 1/173 × monthly wage (never below the site's UMK).
 * Workday: 1st hour × 1.5, every following hour × 2. Daily cap 4 h, weekly 18 h.
 * Rest day / public holiday:
 *   6-day week: hours 1–7 × 2, hour 8 × 3, hours 9–11 × 4
 *     (holiday on the shortest workday: hours 1–5 × 2, hour 6 × 3, hours 7–9 × 4)
 *   5-day week: hours 1–8 × 2, hour 9 × 3, hours 10–12 × 4
 */
import { createRng } from "@/mocks/rng";
import { addDays, at, day, minutesAgo, parseYmd, today, ymd } from "@/mocks/dates";
import { branchById } from "@/mocks/data/company";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";
import { patternById, shiftFor, shiftSpan } from "@/mocks/time/shifts";
import { buildSteps, dateRange, dow, employedOn, fromMin } from "@/mocks/time/util";

export type DayType = "Workday" | "Rest day" | "Public holiday";

export interface OvertimeRequest {
  id: string;
  employeeId: string;
  date: string;
  dayType: DayType;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  minutes: number;
  reason: string;
  compensation: "Paid overtime" | "Overtime leave";
  attachmentName: string | null;
  planId: string | null;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  filedBy: string | null;
}

export interface OvertimePlan {
  id: string;
  name: string;
  date: string;
  branchId: string;
  startTime: string;
  minutes: number;
  employeeIds: string[];
  reason: string;
  createdBy: string;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  claims: Record<string, "Not yet claimed" | "Claimed" | "Approved">;
}

export const OT_LIMITS = { dailyMinutes: 240, weeklyMinutes: 1080 };

export function dayTypeFor(e: Employee, date: string): DayType {
  const s = shiftFor(e, date);
  if (s.kind === "holiday") return "Public holiday";
  if (s.kind === "off") return "Rest day";
  return "Workday";
}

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
  tiers: OvertimeTier[];
  total: number;
  rule: string;
}

export function calcOvertime(e: Employee, date: string, minutes: number, dayType: DayType): OvertimeCalc {
  const umk = branchById(e.branchId)?.umk ?? 0;
  const wageBase = Math.max(e.basicSalary, umk);
  const hourlyRate = wageBase / 173;
  const pattern = patternById(e.scheduleId);
  const workWeek = pattern?.workWeek ?? 5;
  const hours = minutes / 60;
  const shortestDay = dayType === "Public holiday" && workWeek === 6 && pattern?.shortestDay === "Saturday" && dow(date) === 6;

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
  const tiers: OvertimeTier[] = [];
  for (const [size, mult, label] of bands) {
    if (left <= 0) break;
    const h = Math.min(left, size);
    tiers.push({ label, hours: h, multiplier: mult, amount: Math.round(h * mult * hourlyRate) });
    left -= h;
  }
  const total = tiers.reduce((s, t) => s + t.amount, 0);
  return {
    wageBase,
    wageNote: e.basicSalary >= umk ? "Basic salary (fixed allowances included)" : "Raised to the site UMK",
    hourlyRate,
    dayType,
    workWeek,
    shortestDay,
    hours,
    tiers,
    total,
    rule,
  };
}

/** Monday of the week containing `date`. */
export function weekOf(date: string): string {
  const d = parseYmd(date);
  const shift = (d.getDay() + 6) % 7;
  return ymd(addDays(d, -shift));
}

/** Overtime minutes already requested (pending or approved) on workdays. */
export function workdayMinutes(employeeId: string, from: string, to: string, excludeId?: string): number {
  let sum = 0;
  for (const r of overtimeRequests) {
    if (r.employeeId !== employeeId || r.id === excludeId) continue;
    if (r.status !== "approved" && r.status !== "pending") continue;
    if (r.dayType !== "Workday" || r.date < from || r.date > to) continue;
    sum += r.minutes;
  }
  return sum;
}

export function limitCheck(e: Employee, date: string, minutes: number, dayType: DayType, excludeId?: string) {
  const ws = weekOf(date);
  const we = ymd(addDays(parseYmd(ws), 6));
  const sameDay = workdayMinutes(e.id, date, date, excludeId);
  const week = workdayMinutes(e.id, ws, we, excludeId);
  const applies = dayType === "Workday";
  return {
    applies,
    dayTotal: sameDay + (applies ? minutes : 0),
    weekTotal: week + (applies ? minutes : 0),
    dailyOk: !applies || sameDay + minutes <= OT_LIMITS.dailyMinutes,
    weeklyOk: !applies || week + minutes <= OT_LIMITS.weeklyMinutes,
  };
}

const PROD_REASONS = [
  "Chasing the year-end order for Matahari",
  "Export shipment closes on Friday",
  "Recovering output after the plating line breakdown",
  "Rework after QC hold on batch 12",
  "New collection sampling for Ramayana",
  "Backlog from the power outage on Tuesday",
];
const WH_REASONS = ["Marketplace flash sale orders", "Inbound container unloading", "Month-end stock opname", "Year-end dispatch backlog"];
const OFFICE_REASONS = ["Monthly closing", "Tax reporting deadline", "Payroll cut-off reconciliation", "Live commerce campaign"];

function seedRequests(): OvertimeRequest[] {
  const rng = createRng(18_000_35);
  const out: OvertimeRequest[] = [];
  const prodPool = employees.filter((e) => ["sch-factory-3shift", "sch-factory-day"].includes(e.scheduleId) && ["br-cikupa", "br-cikarang", "br-kalideres"].includes(e.branchId));
  const whPool = employees.filter((e) => e.branchId === "br-kapuk" && e.scheduleId === "sch-wh-2shift");
  const officePool = employees.filter((e) => ["dep-fin", "dep-ecom", "dep-hc"].includes(e.departmentId) && e.branchId === "br-asemka");
  const weekUse = new Map<string, number>();
  let pendingToday = 0;

  const add = (e: Employee, date: string, minutes: number, reason: string, opts: { restDay?: boolean; status?: InboxStatus; plan?: string } = {}) => {
    if (!employedOn(e, date)) return;
    const dt = dayTypeFor(e, date);
    if (opts.restDay ? dt === "Workday" : dt !== "Workday") return;
    if (out.some((r) => r.employeeId === e.id && r.date === date)) return;
    const wk = `${e.id}|${weekOf(date)}`;
    if (dt === "Workday") {
      if ((weekUse.get(wk) ?? 0) + minutes > OT_LIMITS.weeklyMinutes) return;
      weekUse.set(wk, (weekUse.get(wk) ?? 0) + minutes);
    }
    const s = shiftFor(e, date);
    let start: number;
    let breakMinutes = 0;
    let gross = minutes;
    if (dt === "Workday") start = shiftSpan(s).end;
    else {
      start = 9 * 60;
      if (minutes >= 240) {
        breakMinutes = 60;
        gross = minutes + 60;
      }
    }
    const offset = Math.round((parseYmd(date).getTime() - today().getTime()) / 86_400_000);
    const past = offset < -2;
    let status: InboxStatus =
      opts.status ?? (past ? rng.weighted([["approved", 88], ["rejected", 7], ["cancelled", 5]] as const) : rng.weighted([["pending", 60], ["approved", 40]] as const));
    if (status === "pending" && offset < -6) status = "approved";
    let submitted = at(Math.min(offset, 0), rng.int(13, 22), rng.int(0, 59));
    if (status === "pending" && pendingToday < 4 && offset >= -1) {
      submitted = minutesAgo(rng.int(15, 500));
      pendingToday++;
    }
    if (new Date(submitted).getTime() > Date.now()) submitted = minutesAgo(rng.int(30, 700));
    const steps = buildSteps(e.id, status, (i) => at(Math.min(offset + 1 + i, 0), rng.int(8, 11), rng.int(0, 59)), {
      approvedSteps: status === "pending" ? (rng.chance(0.3) ? 1 : 0) : 0,
      note: status === "rejected" ? rng.pick(["Target already met for this week.", "Please use the overtime plan for this line.", "Weekly overtime budget for the department is used up."]) : undefined,
    });
    for (const st of steps) if (st.actedAt && new Date(st.actedAt).getTime() > Date.now()) st.actedAt = minutesAgo(rng.int(5, 90));
    out.push({
      id: `ot-${String(out.length + 1).padStart(4, "0")}`,
      employeeId: e.id,
      date,
      dayType: dt,
      startTime: fromMin(start),
      endTime: fromMin(start + gross),
      breakMinutes,
      minutes,
      reason,
      compensation: "Paid overtime",
      attachmentName: rng.chance(0.55) ? "SPL.pdf" : null,
      planId: opts.plan ?? null,
      submittedAt: submitted,
      status,
      steps,
      filedBy: null,
    });
  };

  for (const date of dateRange(day(-62), day(3))) {
    // Production: a handful of operators stay back most workdays.
    const n = rng.int(3, 8);
    for (let i = 0; i < n; i++) {
      const e = rng.pick(prodPool);
      const s = shiftFor(e, date);
      if (s.code === "P3" || s.code === "P2") continue;
      add(e, date, rng.weighted([[60, 25], [90, 15], [120, 35], [180, 20], [240, 5]] as const), rng.pick(PROD_REASONS));
    }
    // Warehouse: busy days and rest-day work.
    if (rng.chance(0.5)) {
      const e = rng.pick(whPool);
      add(e, date, rng.pick([60, 120, 120, 180]), rng.pick(WH_REASONS));
    }
    if (dow(date) === 0 && rng.chance(0.7)) {
      for (let i = 0; i < 4; i++) add(rng.pick(whPool), date, 300, "Sunday stock opname, 09:00–15:00 with a 1-hour break", { restDay: true });
    }
    // Office month-end closing.
    const d = parseYmd(date);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    if (d.getDate() >= last - 2) {
      for (const e of officePool.filter((x) => x.departmentId === "dep-fin")) add(e, date, rng.pick([90, 120, 150]), "Monthly closing");
    }
    if (rng.chance(0.12)) add(rng.pick(officePool), date, rng.pick([60, 120]), rng.pick(OFFICE_REASONS));
  }
  return out.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export const overtimeRequests: OvertimeRequest[] = seedRequests();

function seedPlans(): OvertimePlan[] {
  const rng = createRng(5151);
  const kapuk = employees.filter((e) => e.active && e.branchId === "br-kapuk" && e.scheduleId === "sch-wh-2shift").slice(0, 12);
  const cikarang = employees.filter((e) => e.active && e.branchId === "br-cikarang" && e.positionId === "pos-sewing").slice(0, 10);
  const cikupa = employees.filter((e) => e.active && e.branchId === "br-cikupa" && e.positionId === "pos-plating").slice(0, 8);
  const whSpv = employees.find((e) => e.branchId === "br-kapuk" && e.positionId === "pos-wh-spv")!;
  const prodSpvBtg = employees.find((e) => e.branchId === "br-cikarang" && e.positionId === "pos-prod-spv")!;
  const prodSpvBka = employees.find((e) => e.branchId === "br-cikupa" && e.positionId === "pos-prod-spv")!;
  const plan = (
    id: string,
    name: string,
    date: string,
    branchId: string,
    startTime: string,
    minutes: number,
    list: Employee[],
    reason: string,
    creator: Employee,
    status: InboxStatus,
    submittedOffset: number,
    claimMix?: () => "Not yet claimed" | "Claimed" | "Approved",
  ): OvertimePlan => ({
    id,
    name,
    date,
    branchId,
    startTime,
    minutes,
    employeeIds: list.map((e) => e.id),
    reason,
    createdBy: creator.id,
    submittedAt: submittedOffset === 0 ? minutesAgo(95) : at(submittedOffset, 10, 15),
    status,
    steps: buildSteps(creator.id, status, (i) => at(submittedOffset + i, 14, 30), { approvedSteps: 0 }),
    claims: Object.fromEntries(list.map((e) => [e.id, claimMix ? claimMix() : "Not yet claimed"])),
  });
  return [
    plan("otp-1", "Year-end stock opname, Distribution Center Kapuk", day(22), "br-kapuk", "14:00", 120, kapuk, "Full count before closing the books. 2 hours after the morning shift.", whSpv, "pending", 0),
    plan("otp-2", "Export order for Ramayana, sewing line 2", day(2), "br-cikarang", "15:30", 120, cikarang, "Order 4,800 pcs ships on Friday.", prodSpvBtg, "approved", -3),
    plan("otp-3", "Plating line changeover", day(-6), "br-cikupa", "15:00", 180, cikupa, "Changeover to the new gold tone for the Lebaran collection.", prodSpvBka, "approved", -10, () => rng.weighted([["Approved", 6], ["Claimed", 2], ["Not yet claimed", 1]] as const)),
    plan("otp-4", "Marketplace twin-date sale (12.12)", day(6), "br-kapuk", "14:00", 180, kapuk.slice(4, 10), "Expected 3× normal order volume on 12.12.", whSpv, "pending", -1),
  ];
}

export const overtimePlans: OvertimePlan[] = seedPlans();

export function planCreatorLabel(p: OvertimePlan) {
  return employeeById(p.createdBy)?.fullName ?? "";
}
