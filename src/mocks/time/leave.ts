/**
 * Time off: policies (Indonesian statutory set, UU 13/2003 as amended),
 * requests with a manager → HR approval line, annual-leave balances with
 * accrual, carry-over and expiry, and admin balance adjustments.
 */
import { createRng } from "@/mocks/rng";
import { addDays, at, day, daysBetween, minutesAgo, parseYmd, today, ymd } from "@/mocks/dates";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";
import { isWorkday } from "@/mocks/time/shifts";
import { calendarEvents } from "@/mocks/time/holidays";
import {
  buildSteps,
  bumpVersion,
  currentVersion,
  dateRange,
  employedOn,
  historyStart,
  rngFor,
} from "@/mocks/time/util";

export interface LeavePolicy {
  id: string;
  code: string;
  name: string;
  description: string;
  /** Days granted per period; null = no fixed limit. */
  entitlement: number | null;
  period: "year" | "month" | "event" | "employment";
  countBy: "workdays" | "calendar";
  paid: boolean;
  attachment: "required" | "optional" | "over-1-day";
  gender?: "Female" | "Male";
  halfDay: boolean;
  maxPerRequest: number | null;
  accrual: string;
  carryOver: string;
  expiry: string;
  basis: string;
  color: string;
  tracksBalance: boolean;
}

export const leavePolicies: LeavePolicy[] = [
  {
    id: "lp-annual",
    code: "AL",
    name: "Annual leave",
    description: "12 working days a year once the employee has 12 months of continuous service.",
    entitlement: 12,
    period: "year",
    countBy: "workdays",
    paid: true,
    attachment: "optional",
    halfDay: true,
    maxPerRequest: 6,
    accrual: "Granted on 1 January; prorated in the first eligible year (round down).",
    carryOver: "Up to 5 days, usable until 31 March of the next year.",
    expiry: "31 December. The balance can't go below zero.",
    basis: "UU 13/2003 art. 79(3)",
    color: "#C4007A",
    tracksBalance: true,
  },
  {
    id: "lp-sick",
    code: "SL",
    name: "Sick leave",
    description:
      "Paid sick days with a doctor's note. No fixed limit; long illness follows art. 93 pay steps.",
    entitlement: null,
    period: "year",
    countBy: "workdays",
    paid: true,
    attachment: "over-1-day",
    halfDay: false,
    maxPerRequest: null,
    accrual: "Not accrued",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 93(2)(a)",
    color: "#2A5DB0",
    tracksBalance: false,
  },
  {
    id: "lp-maternity",
    code: "ML",
    name: "Maternity leave",
    description: "1.5 months before and 1.5 months after giving birth.",
    entitlement: 90,
    period: "event",
    countBy: "calendar",
    paid: true,
    attachment: "required",
    gender: "Female",
    halfDay: false,
    maxPerRequest: 90,
    accrual: "Per birth",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 82(1)",
    color: "#E26A9A",
    tracksBalance: false,
  },
  {
    id: "lp-miscarriage",
    code: "MC",
    name: "Miscarriage leave",
    description: "1.5 months of rest after a miscarriage, per the doctor's or midwife's note.",
    entitlement: 45,
    period: "event",
    countBy: "calendar",
    paid: true,
    attachment: "required",
    gender: "Female",
    halfDay: false,
    maxPerRequest: 45,
    accrual: "Per event",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 82(2)",
    color: "#B05C8A",
    tracksBalance: false,
  },
  {
    id: "lp-menstrual",
    code: "MN",
    name: "Menstrual leave",
    description: "The first and second day of menstruation, when the employee reports pain.",
    entitlement: 2,
    period: "month",
    countBy: "workdays",
    paid: true,
    attachment: "optional",
    gender: "Female",
    halfDay: false,
    maxPerRequest: 2,
    accrual: "Renews monthly",
    carryOver: "None",
    expiry: "End of month",
    basis: "UU 13/2003 art. 81",
    color: "#D0679A",
    tracksBalance: false,
  },
  {
    id: "lp-marriage",
    code: "MR",
    name: "Marriage leave",
    description: "The employee's own marriage.",
    entitlement: 3,
    period: "event",
    countBy: "workdays",
    paid: true,
    attachment: "required",
    halfDay: false,
    maxPerRequest: 3,
    accrual: "Per event",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 93(4)(a)",
    color: "#E0A100",
    tracksBalance: false,
  },
  {
    id: "lp-child-marriage",
    code: "CM",
    name: "Child's marriage",
    description: "Marriage of the employee's child.",
    entitlement: 2,
    period: "event",
    countBy: "workdays",
    paid: true,
    attachment: "required",
    halfDay: false,
    maxPerRequest: 2,
    accrual: "Per event",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 93(4)(b)",
    color: "#C98A00",
    tracksBalance: false,
  },
  {
    id: "lp-circumcision",
    code: "CB",
    name: "Circumcision or baptism of child",
    description: "Circumcision or baptism of the employee's child.",
    entitlement: 2,
    period: "event",
    countBy: "workdays",
    paid: true,
    attachment: "optional",
    halfDay: false,
    maxPerRequest: 2,
    accrual: "Per event",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 93(4)(c, d)",
    color: "#0F7C8A",
    tracksBalance: false,
  },
  {
    id: "lp-paternity",
    code: "WB",
    name: "Wife giving birth or miscarriage",
    description: "The employee's wife gives birth or has a miscarriage.",
    entitlement: 2,
    period: "event",
    countBy: "workdays",
    paid: true,
    attachment: "required",
    gender: "Male",
    halfDay: false,
    maxPerRequest: 2,
    accrual: "Per event",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 93(4)(e)",
    color: "#12805C",
    tracksBalance: false,
  },
  {
    id: "lp-bereavement",
    code: "BR",
    name: "Bereavement leave",
    description:
      "2 days for a spouse, parent, in-law, child or son/daughter-in-law; 1 day for another household member.",
    entitlement: 2,
    period: "event",
    countBy: "workdays",
    paid: true,
    attachment: "optional",
    halfDay: false,
    maxPerRequest: 2,
    accrual: "Per event",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 93(4)(f, g)",
    color: "#5D5560",
    tracksBalance: false,
  },
  {
    id: "lp-hajj",
    code: "HJ",
    name: "Hajj or Umrah",
    description:
      "Religious pilgrimage, once during employment. Paid for the length of the official departure group.",
    entitlement: 40,
    period: "employment",
    countBy: "calendar",
    paid: true,
    attachment: "required",
    halfDay: false,
    maxPerRequest: 40,
    accrual: "Once per employment",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "UU 13/2003 art. 93(2)(e)",
    color: "#652761",
    tracksBalance: false,
  },
  {
    id: "lp-unpaid",
    code: "UL",
    name: "Unpaid leave",
    description:
      "Leave without pay, deducted in payroll at 1/21 (5-day) or 1/25 (6-day) of monthly wage per day.",
    entitlement: null,
    period: "year",
    countBy: "workdays",
    paid: false,
    attachment: "optional",
    halfDay: true,
    maxPerRequest: 14,
    accrual: "Not accrued",
    carryOver: "Not applicable",
    expiry: "Not applicable",
    basis: "Company policy",
    color: "#8A7B86",
    tracksBalance: false,
  },
];

export const policyById = (id: string) => leavePolicies.find((p) => p.id === id);

export interface LeaveRequest {
  id: string;
  employeeId: string;
  policyId: string;
  startDate: string;
  endDate: string;
  days: number;
  halfDay: "morning" | "afternoon" | null;
  reason: string;
  delegateId: string | null;
  attachmentName: string | null;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  /** Set when an admin filed the request for the employee. */
  filedBy: string | null;
}

export interface BalanceAdjustment {
  id: string;
  employeeId: string;
  policyId: string;
  days: number;
  reason: string;
  effectiveDate: string;
  by: string;
  at: string;
  /** Rows saved together in one Adjust balance transaction share this. */
  batchId?: string;
}

/** Days a request consumes for one employee. */
export function countLeaveDays(
  e: Employee,
  policy: LeavePolicy,
  start: string,
  end: string,
  halfDay: boolean,
): number {
  if (end < start) return 0;
  if (policy.countBy === "calendar") return dateRange(start, end).length;
  const n = dateRange(start, end).filter((d) => isWorkday(e, d)).length;
  return halfDay ? Math.min(n, 1) * 0.5 : n;
}

const REASONS: Record<string, string[]> = {
  "lp-annual": [
    "Family trip to Yogyakarta",
    "Visiting parents in Garut",
    "Personal errands",
    "Child's school graduation",
    "Family event in hometown",
    "Renewing documents at Dukcapil",
    "Rest after peak season",
    "Wedding of a relative",
  ],
  "lp-sick": [
    "Fever and flu, doctor's note attached",
    "Gastritis, advised 2 days of rest",
    "Dental surgery",
    "Typhoid, outpatient treatment",
    "Migraine, clinic visit",
  ],
  "lp-menstrual": ["Menstrual pain"],
  "lp-marriage": ["My wedding"],
  "lp-child-marriage": ["My daughter's wedding"],
  "lp-circumcision": ["Son's circumcision ceremony", "Child's baptism"],
  "lp-paternity": ["Wife gave birth at RSIA Bunda"],
  "lp-bereavement": [
    "Passing of my father",
    "Passing of my mother-in-law",
    "Passing of my grandmother",
  ],
  "lp-unpaid": ["Extended family matter", "Moving house"],
  "lp-maternity": ["Maternity leave, expected delivery date per doctor's letter"],
  "lp-hajj": ["Umrah with family, travel agent itinerary attached"],
};

const REJECT_NOTES = [
  "Peak production week. Please pick dates after the 15th.",
  "Too many people from the same line are already off on these dates.",
  "Overlaps with year-end stock opname. Please reschedule.",
  "Please attach the doctor's note and resubmit.",
];

function seed(): LeaveRequest[] {
  const rng = createRng(330_303);
  const out: LeaveRequest[] = [];
  // Requests on record run from the first month of Time history to 45 days ahead.
  const back = daysBetween(historyStart(), day(0));
  const pool = employees.filter((e) => e.active || (e.resignDate && e.resignDate > historyStart()));
  const byEmp = new Map<string, LeaveRequest[]>();
  const overlaps = (empId: string, s: string, e: string) =>
    (byEmp.get(empId) ?? []).some((r) => !(e < r.startDate || s > r.endDate));
  let pendingToday = 0;

  const push = (r: LeaveRequest) => {
    out.push(r);
    byEmp.set(r.employeeId, [...(byEmp.get(r.employeeId) ?? []), r]);
  };

  const make = (
    e: Employee,
    policyId: string,
    startOffset: number,
    len: number,
    forced?: InboxStatus,
  ) => {
    const policy = policyById(policyId)!;
    let start = day(startOffset);
    if (policy.countBy === "workdays") {
      let guard = 0;
      while (!isWorkday(e, start) && guard++ < 7) start = ymd(addDays(parseYmd(start), 1));
    }
    let end = start;
    if (policy.countBy === "calendar") end = ymd(addDays(parseYmd(start), len - 1));
    else {
      let n = 1;
      let cur = start;
      let guard = 0;
      while (n < len && guard++ < 20) {
        cur = ymd(addDays(parseYmd(cur), 1));
        if (isWorkday(e, cur)) {
          n++;
          end = cur;
        }
      }
    }
    if (!employedOn(e, start) || overlaps(e.id, start, end)) return;
    if (policyId === "lp-annual") {
      if (addMonths(e.joinDate, 12) > start) return;
      const used = (byEmp.get(e.id) ?? [])
        .filter(
          (r) => r.policyId === "lp-annual" && r.status !== "rejected" && r.status !== "cancelled",
        )
        .reduce((s, r) => s + r.days, 0);
      if (used + len > 7) return;
    }
    const half = policyId === "lp-annual" && len === 1 && rng.chance(0.12);
    const days = countLeaveDays(e, policy, start, end, half);
    if (days <= 0) return;
    const past = start <= day(0);
    let status: InboxStatus =
      forced ??
      (past
        ? rng.weighted([
            ["approved", 91],
            ["rejected", 6],
            ["cancelled", 3],
          ] as const)
        : start <= day(21)
          ? rng.weighted([
              ["approved", 74],
              ["pending", 22],
              ["rejected", 4],
            ] as const)
          : rng.weighted([
              ["approved", 85],
              ["pending", 15],
            ] as const));
    // Sick leave is filed on or after the first day.
    const leadDays =
      policyId === "lp-sick" || policyId === "lp-bereavement" || policyId === "lp-menstrual"
        ? -rng.int(0, 1)
        : rng.int(3, 24);
    let submitted = at(Math.min(startOffset - leadDays, 0), rng.int(7, 17), rng.int(0, 59));
    if (status === "pending" && pendingToday < 5 && rng.chance(0.5)) {
      submitted = minutesAgo(rng.int(20, 600));
      pendingToday++;
    }
    if (new Date(submitted).getTime() > Date.now()) submitted = minutesAgo(rng.int(60, 900));
    if (status === "pending" && past) status = "approved";
    const subOffset = Math.round((new Date(submitted).getTime() - today().getTime()) / 86_400_000);
    const steps = buildSteps(
      e.id,
      status,
      (i) => at(Math.min(subOffset + i + rng.int(0, 1), 0), rng.int(8, 18), rng.int(0, 59)),
      {
        approvedSteps: status === "pending" ? (rng.chance(0.35) ? 1 : 0) : rng.int(0, 1),
        note: status === "rejected" ? rng.pick(REJECT_NOTES) : undefined,
      },
    );
    // Steps acted in the future make no sense; clamp to now.
    for (const s of steps)
      if (s.actedAt && new Date(s.actedAt).getTime() > Date.now())
        s.actedAt = minutesAgo(rng.int(5, 120));
    push({
      id: `lv-${String(out.length + 1).padStart(4, "0")}`,
      employeeId: e.id,
      policyId,
      startDate: start,
      endDate: end,
      days,
      halfDay: half ? rng.pick(["morning", "afternoon"] as const) : null,
      reason: rng.pick(REASONS[policyId] ?? ["Personal matter"]),
      delegateId:
        policyId === "lp-annual" && e.managerId && rng.chance(0.4)
          ? (employees.find((x) => x.managerId === e.managerId && x.id !== e.id && x.active)?.id ??
            null)
          : null,
      attachmentName:
        policy.attachment === "required" || (policy.attachment === "over-1-day" && days > 1)
          ? rng.pick(["surat-dokter.pdf", "scan-surat.jpg", "lampiran.pdf"])
          : null,
      submittedAt: submitted,
      status,
      steps,
      filedBy: null,
    });
  };

  // Long leaves that span today.
  const women = pool.filter(
    (e) => e.gender === "Female" && e.maritalStatus === "Married" && e.active,
  );
  if (women[3]) make(women[3], "lp-maternity", -34, 90, "approved");
  if (women[17]) make(women[17], "lp-maternity", 12, 90, "pending");
  const umrah = pool.find(
    (e) => e.religion === "Islam" && e.active && e.joinDate < day(-1500) && e.levelId <= "lv-6",
  );
  if (umrah) make(umrah, "lp-hajj", 18, 12, "approved");

  const count = Math.round((430 * (back + 45)) / 107);
  for (let i = 0; i < count; i++) {
    const e = rng.pick(pool);
    const female = e.gender === "Female";
    const policyId = rng.weighted([
      ["lp-annual", 56],
      ["lp-sick", 24],
      ["lp-menstrual", female ? 7 : 0],
      ["lp-unpaid", 3],
      ["lp-bereavement", 2.5],
      ["lp-paternity", female ? 0 : 1.5],
      ["lp-marriage", e.maritalStatus === "Single" ? 1.2 : 0],
      ["lp-circumcision", e.children > 0 ? 1.2 : 0],
      ["lp-child-marriage", e.children > 0 && e.birthDate < "1980-01-01" ? 0.6 : 0],
    ] as const);
    const policy = policyById(policyId)!;
    const len =
      policyId === "lp-annual"
        ? rng.weighted([
            [1, 38],
            [2, 26],
            [3, 20],
            [4, 6],
            [5, 10],
          ] as const)
        : policyId === "lp-sick"
          ? rng.weighted([
              [1, 45],
              [2, 35],
              [3, 20],
            ] as const)
          : policyId === "lp-unpaid"
            ? rng.int(1, 3)
            : policyId === "lp-menstrual"
              ? rng.int(1, 2)
              : (policy.entitlement ?? 1);
    const startOffset =
      policyId === "lp-sick" || policyId === "lp-bereavement"
        ? rng.int(-back, 0)
        : rng.int(-back, 45);
    make(e, policyId, startOffset, len);
  }
  return out.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export const leaveRequests: LeaveRequest[] = seed();

export const balanceAdjustments: BalanceAdjustment[] = (() => {
  const rng = createRng(4401);
  const hc = employees.find((e) => e.positionId === "pos-hc-mgr")!;
  const eligible = employees.filter((e) => e.active && e.joinDate < day(-800));
  const out: BalanceAdjustment[] = [];
  const reasons: [string, number][] = [
    ["Long-service award: 10 years with SBP", 3],
    ["Replacement days for working the Independence Day event", 1],
    ["Compensation for weekend stock opname", 2],
    ["Correction: leave recorded twice in September", 1],
    ["Replacement day for Idul Adha duty", 1],
  ];
  for (let i = 0; i < 14; i++) {
    const e = rng.pick(eligible);
    const [reason, d] = rng.pick(reasons);
    const eff = day(-rng.int(20, 300));
    out.push({
      id: `adj-${i + 1}`,
      employeeId: e.id,
      policyId: "lp-annual",
      days: d,
      reason,
      effectiveDate: eff,
      by: hc.id,
      at: `${eff}T03:00:00.000Z`,
    });
  }
  return out;
})();

// ── Indexes ────────────────────────────────────────────────────────────────
let indexVersion = -1;
let approvedByEmp = new Map<string, LeaveRequest[]>();

function ensureIndex() {
  if (indexVersion === currentVersion()) return;
  indexVersion = currentVersion();
  approvedByEmp = new Map();
  for (const r of leaveRequests) {
    if (r.status !== "approved") continue;
    const list = approvedByEmp.get(r.employeeId);
    if (list) list.push(r);
    else approvedByEmp.set(r.employeeId, [r]);
  }
}

/** Approved leave covering a date. */
export function leaveOn(employeeId: string, date: string): LeaveRequest | undefined {
  ensureIndex();
  const list = approvedByEmp.get(employeeId);
  if (!list) return undefined;
  return list.find((r) => r.startDate <= date && r.endDate >= date);
}

// ── Annual leave balance ───────────────────────────────────────────────────
export interface LedgerEntry {
  date: string;
  label: string;
  source:
    | "Entitlement"
    | "Carry forward"
    | "Time off request"
    | "Cuti bersama"
    | "Adjustment"
    | "Expired";
  days: number;
  ref?: string;
}

export interface AnnualBalance {
  employeeId: string;
  year: number;
  eligibleFrom: string;
  eligible: boolean;
  carriedOver: number;
  carryUsed: number;
  carryExpired: number;
  entitlement: number;
  adjustments: number;
  taken: number;
  /** Collective leave days (cuti bersama) taken from annual leave, part of `taken`. */
  collective: number;
  pending: number;
  remaining: number;
  expiresOn: string;
  carryForwardNext: number;
  ledger: LedgerEntry[];
}

function addMonths(date: string, months: number): string {
  const d = parseYmd(date);
  d.setMonth(d.getMonth() + months);
  return ymd(d);
}

export function annualBalance(employeeId: string): AnnualBalance {
  const e = employeeById(employeeId)!;
  const year = today().getFullYear();
  const yStart = `${year}-01-01`;
  const yEnd = `${year}-12-31`;
  const eligibleFrom = addMonths(e.joinDate, 12);
  const rng = rngFor("al-balance", e.id, year);
  const ledger: LedgerEntry[] = [];

  // Entitlement this year: 12, or prorated from the month the employee becomes eligible.
  let entitlement = 0;
  if (eligibleFrom <= yStart) {
    entitlement = 12;
    ledger.push({
      date: yStart,
      label: `Annual entitlement ${year}`,
      source: "Entitlement",
      days: 12,
    });
  } else if (eligibleFrom <= yEnd) {
    const m = parseYmd(eligibleFrom).getMonth();
    entitlement = Math.floor((12 * (12 - m)) / 12);
    if (entitlement > 0)
      ledger.push({
        date: eligibleFrom,
        label: `Prorated entitlement (eligible from ${eligibleFrom.slice(8)}/${eligibleFrom.slice(5, 7)})`,
        source: "Entitlement",
        days: entitlement,
      });
  }

  // Carry-over from last year, expired on 31 March.
  const carriedOver = eligibleFrom <= `${year - 1}-01-01` ? rng.int(0, 5) : 0;
  const carryUsed = Math.min(carriedOver, rng.int(0, 3));
  const carryExpired = carriedOver - carryUsed;
  if (carriedOver) {
    ledger.push({
      date: yStart,
      label: `Carried forward from ${year - 1}`,
      source: "Carry forward",
      days: carriedOver,
    });
    if (carryUsed)
      ledger.push({
        date: `${year}-02-${String(rng.int(10, 27)).padStart(2, "0")}`,
        label: "Time off request (carry-forward days)",
        source: "Time off request",
        days: -carryUsed,
      });
    if (carryExpired)
      ledger.push({
        date: `${year}-03-31`,
        label: "Carry-forward days expired",
        source: "Expired",
        days: -carryExpired,
      });
  }

  // Cuti bersama deducts annual leave (SE Menaker 70/2018), on the day itself,
  // for employees already eligible and not on approved leave that day.
  const collectiveDays = calendarEvents.filter(
    (h) =>
      h.kind === "collective" &&
      h.deductsLeave &&
      h.date >= yStart &&
      h.date <= day(0) &&
      h.date >= eligibleFrom &&
      h.date >= e.joinDate &&
      (!h.branchIds || h.branchIds.includes(e.branchId)),
  );

  // Leave taken before the requests on record (January to the window start).
  const windowStart = historyStart();
  let prior = 0;
  if (entitlement > 0 && eligibleFrom < windowStart) {
    const inWindow = leaveRequests
      .filter(
        (r) =>
          r.employeeId === e.id &&
          r.policyId === "lp-annual" &&
          r.status === "approved" &&
          r.startDate >= yStart,
      )
      .reduce((s, r) => s + r.days, 0);
    const bonus = balanceAdjustments
      .filter((a) => a.employeeId === e.id)
      .reduce((s, a) => s + a.days, 0);
    prior =
      bonus >= 3 ? 0 : Math.max(0, Math.min(entitlement - inWindow - rng.int(0, 4), rng.int(2, 8)));
    // Collective leave already used part of what people took early in the year.
    prior = Math.max(0, prior - collectiveDays.filter((h) => h.date < windowStart).length);
    // Never more than the year leaves room for: the balance can't go below zero.
    const extra = balanceAdjustments
      .filter(
        (a) => a.employeeId === e.id && a.policyId === "lp-annual" && a.effectiveDate >= yStart,
      )
      .reduce((s, a) => s + a.days, 0);
    prior = Math.min(prior, Math.max(0, entitlement + extra - inWindow - collectiveDays.length));
    let left = prior;
    let chunk = 0;
    while (left > 0 && chunk < 4) {
      const take = chunk === 3 ? left : Math.min(left, rng.int(1, 3));
      const from = Math.max(
        parseYmd(eligibleFrom > yStart ? eligibleFrom : yStart).getTime(),
        parseYmd(yStart).getTime() + 14 * 86_400_000,
      );
      const to = parseYmd(windowStart).getTime() - 86_400_000;
      const when = ymd(new Date(from + rng.next() * Math.max(0, to - from)));
      ledger.push({
        date: when,
        label: "Time off request",
        source: "Time off request",
        days: -take,
      });
      left -= take;
      chunk++;
    }
  }

  let taken = prior;
  let pending = 0;
  let collective = 0;
  for (const h of collectiveDays) {
    if (
      leaveRequests.some(
        (x) =>
          x.employeeId === e.id &&
          x.status === "approved" &&
          x.startDate <= h.date &&
          x.endDate >= h.date,
      )
    )
      continue;
    collective += 1;
    ledger.push({
      date: h.date,
      label: `Cuti bersama, ${h.name.replace(/\s*collective leave$/i, "")}`,
      source: "Cuti bersama",
      days: -1,
    });
  }
  taken += collective;
  for (const r of leaveRequests) {
    if (r.employeeId !== e.id || r.policyId !== "lp-annual") continue;
    if (r.startDate < yStart || r.startDate > yEnd) continue;
    if (r.status === "approved") {
      taken += r.days;
      ledger.push({
        date: r.startDate,
        label: "Time off request",
        source: "Time off request",
        days: -r.days,
        ref: r.id,
      });
    } else if (r.status === "pending") pending += r.days;
  }

  let adjustments = 0;
  for (const a of balanceAdjustments) {
    if (a.employeeId !== e.id || a.policyId !== "lp-annual") continue;
    if (a.effectiveDate < yStart || a.effectiveDate > yEnd) continue;
    adjustments += a.days;
    ledger.push({
      date: a.effectiveDate,
      label: a.reason,
      source: "Adjustment",
      days: a.days,
      ref: a.id,
    });
  }

  // The balance can't go below zero: days past it (cuti bersama before the
  // year's leave was granted, or a request approved over the balance) are
  // unpaid leave, not a debt on next year.
  const over = Math.max(0, taken - entitlement - adjustments);
  if (over > 0) {
    taken -= over;
    ledger.push({
      date: day(0),
      label: "Days past the balance taken as unpaid leave",
      source: "Adjustment",
      days: over,
    });
  }
  ledger.sort((a, b) => a.date.localeCompare(b.date));
  const remaining = entitlement + adjustments - taken;
  return {
    employeeId: e.id,
    year,
    eligibleFrom,
    eligible: eligibleFrom <= day(0),
    carriedOver,
    carryUsed,
    carryExpired,
    entitlement,
    adjustments,
    taken,
    collective,
    pending,
    remaining,
    expiresOn: yEnd,
    carryForwardNext: Math.max(0, Math.min(5, remaining)),
    ledger,
  };
}

/** Usage of a non-balance policy this year (or this month for monthly ones). */
export function policyUsage(
  employeeId: string,
  policy: LeavePolicy,
): { used: number; pending: number; limit: number | null } {
  const t = today();
  const from =
    policy.period === "month"
      ? ymd(new Date(t.getFullYear(), t.getMonth(), 1))
      : policy.period === "employment"
        ? "1900-01-01"
        : `${t.getFullYear()}-01-01`;
  let used = 0;
  let pending = 0;
  for (const r of leaveRequests) {
    if (r.employeeId !== employeeId || r.policyId !== policy.id || r.startDate < from) continue;
    if (r.status === "approved") used += r.days;
    if (r.status === "pending") pending += r.days;
  }
  return {
    used,
    pending,
    limit: policy.period === "event" ? policy.entitlement : policy.entitlement,
  };
}

export function touchLeave() {
  bumpVersion();
}
