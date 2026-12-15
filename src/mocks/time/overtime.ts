/**
 * Overtime requests and overtime plans.
 *
 * Approved overtime comes from the shared history in ./overtime-source.ts,
 * which Payroll pays from as well, so a month's approved requests here are
 * exactly the overtime on that month's payslips. On top of that history the
 * store holds the requests still moving through approval (the last few days
 * and the days ahead), declined and withdrawn requests, and overtime claimed
 * against approved plans. The pay calculation lives in the shared module.
 */
import { createRng } from "@/mocks/rng";
import { FEATURED_ACCOUNTS } from "@/mocks/app/accounts";
import {
  addDays,
  at,
  day,
  daysBetween,
  minutesAgo,
  parseYmd,
  today,
  weekday,
  ymd,
} from "@/mocks/dates";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";
import {
  isFloor,
  OT_LIMITS,
  overtimeEligible,
  overtimeHistory,
  plannedDayType,
  plannedShiftCode,
  weekOf,
  type DayType,
  type OvertimeEntry,
} from "@/mocks/time/overtime-source";
import { shiftFor, shiftSpan } from "@/mocks/time/shifts";
import {
  buildSteps,
  dateRange,
  employedOn,
  fromMin,
  historyStart,
  rngFor,
  toMin,
} from "@/mocks/time/util";

export {
  OT_LIMITS,
  calcOvertime,
  weekOf,
  type DayType,
  type OvertimeCalc,
  type OvertimeTier,
} from "@/mocks/time/overtime-source";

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
  claims: Record<string, "Not yet claimed" | "Claimed" | "Approved" | "Rejected">;
  /** Planned minutes per employee when they differ from `minutes` (Talenta sets them per row). */
  minutesByEmployee?: Record<string, number>;
  /** People told about the plan (Talenta: "Send overtime planning detail to", up to 5). */
  notifyIds?: string[];
}

export function dayTypeFor(e: Employee, date: string): DayType {
  const s = shiftFor(e, date);
  if (s.kind === "holiday") return "Public holiday";
  if (s.kind === "off") return "Rest day";
  return "Workday";
}

/** Overtime minutes already requested (pending or approved) on workdays. */
export function workdayMinutes(
  employeeId: string,
  from: string,
  to: string,
  excludeId?: string,
): number {
  let sum = 0;
  for (const r of overtimeRequests) {
    if (r.employeeId !== employeeId || r.id === excludeId) continue;
    if (r.status !== "approved" && r.status !== "pending") continue;
    if (r.dayType !== "Workday" || r.date < from || r.date > to) continue;
    sum += r.minutes;
  }
  return sum;
}

export function limitCheck(
  e: Employee,
  date: string,
  minutes: number,
  dayType: DayType,
  excludeId?: string,
) {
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
const WH_REASONS = [
  "Marketplace flash sale orders",
  "Inbound container unloading",
  "Month-end stock opname",
  "Year-end dispatch backlog",
];
const OFFICE_REASONS = [
  "Monthly closing",
  "Tax reporting deadline",
  "Payroll cut-off reconciliation",
  "Live commerce campaign",
];

const REST_REASONS = [
  "Stock opname on the rest day",
  "Rush order for an export shipment",
  "Machine changeover while the line is down",
  "Inbound containers on the rest day",
];
const REJECT_NOTES = [
  "Target already met for this week.",
  "Please use the overtime plan for this line.",
  "Weekly overtime budget for the department is used up.",
];

function reasonFor(
  e: Employee,
  date: string,
  dayType: DayType,
  pick: <T>(list: readonly T[]) => T,
): string {
  if (dayType !== "Workday") return pick(REST_REASONS);
  if (e.branchId === "br-kapuk" && isFloor(e)) return pick(WH_REASONS);
  if (isFloor(e)) return pick(PROD_REASONS);
  const d = parseYmd(date);
  if (d.getDate() >= new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - 3)
    return "Monthly closing";
  return pick(OFFICE_REASONS);
}

interface Draft {
  e: Employee;
  date: string;
  dayType: DayType;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  minutes: number;
  status: InboxStatus;
  planId?: string;
  reason?: string;
}

let pendingToday = 0;

function toRequest(d: Draft, id: string): OvertimeRequest {
  const r = rngFor("ot-request", d.e.id, d.date);
  const offset = daysBetween(day(0), d.date);
  let submitted = at(Math.min(offset, 0), r.int(13, 21), r.int(0, 59));
  if (d.status === "pending" && pendingToday < 4 && offset >= -1) {
    submitted = minutesAgo(r.int(15, 500));
    pendingToday++;
  }
  if (new Date(submitted).getTime() > Date.now()) submitted = minutesAgo(r.int(30, 700));
  const steps = buildSteps(
    d.e.id,
    d.status,
    (i) => at(Math.min(offset + 1 + i, 0), r.int(8, 11), r.int(0, 59)),
    {
      approvedSteps: d.status === "pending" ? (r.chance(0.3) ? 1 : 0) : 0,
      note: d.status === "rejected" ? r.pick(REJECT_NOTES) : undefined,
    },
  );
  for (const st of steps)
    if (st.actedAt && new Date(st.actedAt).getTime() > Date.now())
      st.actedAt = minutesAgo(r.int(5, 90));
  return {
    id,
    employeeId: d.e.id,
    date: d.date,
    dayType: d.dayType,
    startTime: d.startTime,
    endTime: d.endTime,
    breakMinutes: d.breakMinutes,
    minutes: d.minutes,
    reason: d.reason ?? reasonFor(d.e, d.date, d.dayType, (l) => r.pick(l)),
    compensation: "Paid overtime",
    attachmentName: r.chance(0.55) ? "SPL.pdf" : null,
    planId: d.planId ?? null,
    submittedAt: submitted,
    status: d.status,
    steps,
    filedBy: null,
  };
}

const FRESH_TODAY = new Set(FEATURED_ACCOUNTS.map((a) => a.employeeId));

function seedRequests(): OvertimeRequest[] {
  const rng = createRng(18_000_35);
  const from = historyStart();
  const settled = day(-3);
  const to = day(3);
  const drafts: Draft[] = [];
  const taken = new Set<string>();

  // Approved history (and the newest requests still in approval), from the shared source.
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = nextMonth(m)) {
    for (const [empId, list] of overtimeHistory(m)) {
      const e = employeeById(empId)!;
      for (const o of list) {
        if (o.date < from || o.date > to) continue;
        // The app's featured accounts start today empty (the presenter clocks
        // in and out live), so nothing is filed for it yet.
        if (o.date === day(0) && FRESH_TODAY.has(empId)) continue;
        const offset = daysBetween(day(0), o.date);
        // Only some overtime for the coming days has been filed yet.
        if (offset > 0 && !rng.chance(0.3)) continue;
        const status: InboxStatus =
          o.date <= settled
            ? "approved"
            : offset < 0
              ? rng.weighted([
                  ["approved", 85],
                  ["pending", 15],
                ] as const)
              : rng.weighted([
                  ["pending", 60],
                  ["approved", 40],
                ] as const);
        drafts.push({ e, ...entryFields(o), status });
        taken.add(`${empId}|${o.date}`);
      }
    }
  }

  // Declined and withdrawn requests on other days.
  const pool = employees.filter(
    (e) => overtimeEligible(e) && (isFloor(e) || e.branchId === "br-asemka"),
  );
  for (const date of dateRange(from, to)) {
    const n = rng.int(0, 2);
    for (let i = 0; i < n; i++) {
      const e = rng.pick(pool);
      const code = plannedShiftCode(e, date);
      if (!employedOn(e, date) || taken.has(`${e.id}|${date}`) || code === "OFF" || code === "HOL")
        continue;
      const minutes = rng.pick([60, 120, 120, 180, 240]);
      const start = shiftSpan(shiftFor(e, date)).end;
      const status: InboxStatus =
        date <= settled
          ? rng.weighted([
              ["rejected", 60],
              ["cancelled", 40],
            ] as const)
          : "rejected";
      drafts.push({
        e,
        date,
        dayType: plannedDayType(e, date),
        startTime: fromMin(start),
        endTime: fromMin(start + minutes),
        breakMinutes: 0,
        minutes,
        status,
      });
      taken.add(`${e.id}|${date}`);
    }
  }

  drafts.sort((a, b) => a.date.localeCompare(b.date) || a.e.id.localeCompare(b.e.id));
  return drafts
    .map((d, i) => toRequest(d, `ot-${String(i + 1).padStart(4, "0")}`))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

function nextMonth(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y!, mo!, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function entryFields(o: OvertimeEntry) {
  return {
    date: o.date,
    dayType: o.dayType,
    startTime: o.startTime,
    endTime: o.endTime,
    breakMinutes: o.breakMinutes,
    minutes: o.minutes,
  };
}

export const overtimeRequests: OvertimeRequest[] = seedRequests();

function seedPlans(): OvertimePlan[] {
  const rng = createRng(5151);
  const kapuk = employees
    .filter((e) => e.active && e.branchId === "br-kapuk" && e.scheduleId === "sch-office")
    .slice(0, 12);
  const cikarang = employees
    .filter(
      (e) =>
        e.active &&
        e.branchId === "br-cikarang" &&
        e.positionId === "pos-sewing" &&
        e.scheduleId === "sch-office",
    )
    .slice(0, 10);
  const cikupa = employees
    .filter(
      (e) =>
        e.active &&
        e.branchId === "br-cikupa" &&
        e.positionId === "pos-plating" &&
        e.scheduleId === "sch-office",
    )
    .slice(0, 8);
  const whSpv = employees.find((e) => e.branchId === "br-kapuk" && e.positionId === "pos-wh-spv")!;
  const prodSpvBtg = employees.find(
    (e) => e.branchId === "br-cikarang" && e.positionId === "pos-prod-spv",
  )!;
  const prodSpvBka = employees.find(
    (e) => e.branchId === "br-cikupa" && e.positionId === "pos-prod-spv",
  )!;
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
    steps: buildSteps(creator.id, status, (i) => at(submittedOffset + i, 14, 30), {
      approvedSteps: 0,
    }),
    claims: Object.fromEntries(list.map((e) => [e.id, claimMix ? claimMix() : "Not yet claimed"])),
  });
  return [
    plan(
      "otp-1",
      "Year-end stock opname, Gudang Asemka",
      weekday(22),
      "br-kapuk",
      "17:30",
      120,
      kapuk,
      "Full count before closing the books. 2 hours after the normal shift.",
      whSpv,
      "pending",
      0,
    ),
    plan(
      "otp-2",
      "Export order for Ramayana, sewing line 2",
      weekday(2),
      "br-cikarang",
      "17:30",
      120,
      cikarang,
      "Order 4,800 pcs ships on Friday.",
      prodSpvBtg,
      "approved",
      -3,
    ),
    plan(
      "otp-3",
      "Plating line changeover",
      pastWeekday(-6),
      "br-cikupa",
      "17:30",
      180,
      cikupa,
      "Changeover to the new gold tone for the Lebaran collection.",
      prodSpvBka,
      "approved",
      -10,
      () =>
        rng.weighted([
          ["Approved", 6],
          ["Claimed", 2],
          ["Not yet claimed", 1],
        ] as const),
    ),
    plan(
      "otp-4",
      "Marketplace twin-date sale (12.12)",
      weekday(6),
      "br-kapuk",
      "17:30",
      180,
      kapuk.slice(4, 10),
      "Expected 3× normal order volume on 12.12.",
      whSpv,
      "pending",
      -1,
    ),
  ];
}

/** Latest weekday on or before `offset` days from today. */
function pastWeekday(offset: number): string {
  let d = addDays(today(), offset);
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, -1);
  return ymd(d);
}

export const overtimePlans: OvertimePlan[] = seedPlans();

/**
 * Approved plans replace whatever else was on file for their people that
 * day: a claimed assignment is a pending request, an approved claim an
 * approved one, and an unclaimed one has no request yet.
 */
function linkPlans() {
  let n = 0;
  for (const p of overtimePlans) {
    if (p.status !== "approved") continue;
    for (const empId of p.employeeIds) {
      const e = employeeById(empId);
      if (!e) continue;
      for (let i = overtimeRequests.length - 1; i >= 0; i--) {
        const r = overtimeRequests[i]!;
        if (r.employeeId === empId && r.date === p.date) overtimeRequests.splice(i, 1);
      }
      const claim = p.claims[empId];
      if (claim !== "Approved" && claim !== "Claimed") continue;
      const start = toMin(p.startTime);
      overtimeRequests.push(
        toRequest(
          {
            e,
            date: p.date,
            dayType: dayTypeFor(e, p.date),
            startTime: p.startTime,
            endTime: fromMin(start + p.minutes),
            breakMinutes: 0,
            minutes: p.minutes,
            status: claim === "Approved" ? "approved" : "pending",
            planId: p.id,
            reason: p.name,
          },
          `ot-${p.id.replace("otp-", "p")}-${++n}`,
        ),
      );
    }
  }
  overtimeRequests.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}
linkPlans();

export function planCreatorLabel(p: OvertimePlan) {
  return employeeById(p.createdBy)?.fullName ?? "";
}
