/**
 * Employee app (/app) API for the Ajukan area: time off, overtime,
 * reimbursement, cash advance, loans and resignation.
 *
 * Every write goes through the owning module's store (time, finance,
 * employees) the way the dashboard's create functions do, so a request sent
 * from the phone lands in the dashboard Inbox under its category, and
 * Beranda's "Menunggu persetujuan" picks it up through `myRequests`.
 *
 * Validation runs here first with app-friendly messages: errors thrown by
 * this module carry an i18n key (`req.err.*`) as their message, so screens
 * show them in the person's language (see `requestError`).
 */
import "@/mocks/inbox-sources";
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { ApiError } from "@/lib/api-error";
import { addDays, day, monthDiff, monthKey, parseYmd, today, ymd } from "@/mocks/dates";
import { employeeById, employees, people, type Employee } from "@/mocks/data/employees";
import { eventsBetween, isHolidayKind } from "@/mocks/time/holidays";
import {
  annualBalance,
  leavePolicies,
  leaveRequests,
  policyById,
  policyUsage,
  type LeavePolicy,
  type LeaveRequest,
} from "@/mocks/time/leave";
import {
  calcOvertime,
  dayTypeFor,
  limitCheck,
  overtimePlans,
  overtimeRequests,
  type OvertimePlan,
  type OvertimeRequest,
} from "@/mocks/time/overtime";
import { overtimeEligible } from "@/mocks/time/overtime-source";
import { shiftFor, type Shift } from "@/mocks/time/shifts";
import { approvalLine, bumpVersion, dateRange, fromMin, toMin } from "@/mocks/time/util";
import { lockedMonths } from "@/mocks/time/attendance";
import {
  cancelLeave as timeCancelLeave,
  cancelOvertime as timeCancelOvertime,
  createLeaveRequest,
  createOvertime,
  previewLeave,
  previewOvertime,
} from "@/lib/api/time";
import {
  cancelCashAdvance as finCancelCashAdvance,
  cancelReimbursement as finCancelReimbursement,
  createCashAdvance,
  createLoan,
  createReimbursement,
  getLoan,
  previewSchedule,
  listCashAdvances,
  listLoans,
  listReimbursements,
  submitSettlement,
  type CashAdvanceCategory,
  type CashAdvanceRow,
  type ExpenseLine,
  type LoanRow,
  type ReimbursementRow,
} from "@/lib/api/finance";
import {
  balancesFor,
  cashAdvanceOverdue,
  cashAdvances,
  loanSummary,
  loans,
} from "@/mocks/finance/store";
import {
  MAX_INSTALLMENT_SHARE,
  SETTLEMENT_DUE_DAYS,
  loanPolicies,
  reimbursementPolicies,
  reimbursementPolicyById,
} from "@/mocks/finance/policies";
import { openPayrollMonth } from "@/mocks/payroll/period";
import {
  familyOf,
  hrFor,
  managerOf,
  nextNumber,
  resignations,
  type FamilyMember,
  type Resignation,
} from "@/mocks/employees/store";
import { cancelResignation } from "@/lib/api/employees";
import { seedAppState } from "@/mocks/app/seed";
import { synced } from "@/lib/sync";
import { activeEffect } from "@/mocks/employees/reprimand-types";

seedAppState();

export type {
  LeavePolicy,
  LeaveRequest,
  OvertimePlan,
  OvertimeRequest,
  ReimbursementRow,
  CashAdvanceRow,
  ExpenseLine,
  LoanRow,
  FamilyMember,
  Resignation,
  CashAdvanceCategory,
  Shift,
};
export { previewLeave, previewOvertime, getLoan };
export { CASH_ADVANCE_CATEGORIES, EXPENSE_LINE_TYPES } from "@/lib/api/finance";

// ── Errors ─────────────────────────────────────────────────────────────────

/** Fails with an i18n key the screen translates (see `requestError`). */
function bad(key: string, vars?: Record<string, string | number>): never {
  fail(vars ? `${key}|${JSON.stringify(vars)}` : key);
}

/**
 * The text to show for an error from this module: our own keys are
 * translated; anything else (a store message in English) falls back to the
 * generic line in Indonesian, or the message itself in English.
 */
export function requestError(
  e: unknown,
  t: (k: string, v?: Record<string, string | number>) => string,
  lang: string,
): string {
  const msg = e instanceof ApiError || e instanceof Error ? e.message : String(e);
  if (msg.startsWith("req.err.")) {
    const [key, vars] = msg.split("|");
    return t(key!, vars ? (JSON.parse(vars) as Record<string, string | number>) : undefined);
  }
  return lang === "en" && msg ? msg : t("req.err.generic");
}

// ── People ─────────────────────────────────────────────────────────────────

/** Who approves my requests, in order (the standard approval line). */
export function myApprovers(employeeId: string): Employee[] {
  return approvalLine(employeeId)
    .map((id) => employeeById(id))
    .filter((e): e is Employee => !!e);
}

/** Colleagues I can hand my approvals to while I'm away (peers and my manager). */
export function delegateCandidates(employeeId: string): Employee[] {
  const me = employeeById(employeeId);
  if (!me) return [];
  const peers = employees.filter(
    (e) => e.active && e.id !== me.id && e.managerId && e.managerId === me.managerId,
  );
  const mgr = me.managerId ? employeeById(me.managerId) : undefined;
  return [...(mgr ? [mgr] : []), ...peers].slice(0, 14);
}

/** True when the employee holds an approval step for someone (can delegate). */
export function holdsApprovals(employeeId: string): boolean {
  return employees.some((e) => e.active && e.managerId === employeeId);
}

// ════════════════════════════════════════════════════════════════════════
// Time off
// ════════════════════════════════════════════════════════════════════════

/** Block leave requests (stored beside the leave store, which has no flag yet). */
const blockLeave = new Set<string>();

export interface PolicyUse {
  policy: LeavePolicy;
  used: number;
  pending: number;
  limit: number | null;
}

function policiesFor(e: Employee): LeavePolicy[] {
  return leavePolicies.filter((p) => !p.gender || p.gender === e.gender);
}

export function leaveOverview(employeeId: string) {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    const annual = annualBalance(e.id);
    const others: PolicyUse[] = policiesFor(e)
      .filter((p) => p.id !== "lp-annual")
      .map((p) => ({ policy: p, ...policyUsage(e.id, p) }));
    const requests = [
      ...leaveRequests
        .filter((r) => r.employeeId === e.id)
        .map((r) => ({ ...r, block: blockLeave.has(r.id), archived: false })),
      ...archivedAnnualLeave(e.id, annual.ledger),
    ].sort((a, b) => b.startDate.localeCompare(a.startDate));
    return { annual, others, requests };
  });
}

/**
 * Annual leave taken before the requests on record (the balance ledger
 * entries with no request behind them), as approved history rows, so the
 * Cuti history and the balance tell the same story. Their detail screen
 * shows them as recorded by HR (`archived`), with no approval trail.
 */
function archivedAnnualLeave(
  employeeId: string,
  ledger: { date: string; source: string; days: number; ref?: string }[],
) {
  return ledger
    .filter((l) => l.source === "Time off request" && !l.ref && l.days < 0)
    .map((l) => {
      const days = -l.days;
      // Walk forward over working days (Monday to Friday) for the end date.
      const end = parseYmd(l.date);
      for (let left = days - 1; left > 0;) {
        end.setDate(end.getDate() + 1);
        if (end.getDay() !== 0 && end.getDay() !== 6) left--;
      }
      return {
        id: `archived-${employeeId}-${l.date}`,
        employeeId,
        policyId: "lp-annual",
        startDate: l.date,
        endDate: ymd(end),
        days,
        halfDay: null,
        reason: "",
        delegateId: null,
        attachmentName: null,
        submittedAt: l.date,
        status: "approved" as const,
        steps: [],
        filedBy: null,
        block: false,
        archived: true,
      };
    });
}

/** Policies I can request, with what's left of each. */
export function leaveTypes(employeeId: string) {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    const annual = annualBalance(e.id);
    return policiesFor(e).map((p) => {
      const u = policyUsage(e.id, p);
      const available = p.tracksBalance
        ? annual.remaining - annual.pending
        : p.entitlement !== null && p.period !== "year"
          ? Math.max(0, p.entitlement - (p.period === "event" ? 0 : u.used + u.pending))
          : null;
      return { policy: p, available, used: u.used };
    });
  });
}

export type DayMark =
  | { kind: "holiday"; name: string }
  | { kind: "off" }
  | { kind: "leave"; status: "pending" | "approved"; policyId: string; requestId: string };

/** What sits on each day in a range, for the leave calendar. */
export function leaveCalendarSync(
  employeeId: string,
  from: string,
  to: string,
): Record<string, DayMark> {
  const e = employeeById(employeeId);
  if (!e) return {};
  const out: Record<string, DayMark> = {};
  for (const d of dateRange(from, to)) {
    const s = shiftFor(e, d);
    if (s.kind === "off") out[d] = { kind: "off" };
  }
  for (const ev of eventsBetween(from, to)) {
    if (!isHolidayKind(ev.kind)) continue;
    if (ev.branchIds && ev.branchIds.length && !ev.branchIds.includes(e.branchId)) continue;
    for (const d of dateRange(ev.date, ev.endDate))
      if (d >= from && d <= to) out[d] = { kind: "holiday", name: ev.name };
  }
  for (const r of leaveRequests) {
    if (r.employeeId !== e.id) continue;
    if (r.status !== "pending" && r.status !== "approved") continue;
    if (r.endDate < from || r.startDate > to) continue;
    for (const d of dateRange(r.startDate, r.endDate))
      if (d >= from && d <= to && out[d]?.kind !== "holiday")
        out[d] = { kind: "leave", status: r.status, policyId: r.policyId, requestId: r.id };
  }
  return out;
}

/** Workdays in a range for the employee (used for the block leave rule). */
export function workdaysBetween(employeeId: string, from: string, to: string): number {
  const e = employeeById(employeeId);
  if (!e || to < from) return 0;
  return dateRange(from, to).filter((d) => shiftFor(e, d).kind === "work").length;
}

export const BLOCK_LEAVE_MIN_DAYS = 5;

export interface LeaveSubmit {
  employeeId: string;
  policyId: string;
  startDate: string;
  endDate: string;
  halfDay: "morning" | "afternoon" | null;
  reason: string;
  delegateId: string | null;
  attachmentName: string | null;
  block: boolean;
}

async function submitLeaveAction(input: LeaveSubmit): Promise<LeaveRequest> {
  await mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    const p = policyById(input.policyId);
    if (!p) bad("req.err.leave.type");
    if (!input.startDate || !input.endDate) bad("req.err.leave.dates");
    const pv = previewLeave(e.id, p.id, input.startDate, input.endDate, !!input.halfDay);
    if (!pv) bad("req.err.leave.dates");
    if (pv.days <= 0) bad("req.err.leave.dayOff");
    if (pv.overlap) bad("req.err.leave.overlap");
    if (pv.overMax) bad("req.err.leave.max", { n: p.maxPerRequest ?? 0 });
    if (!pv.enough) bad("req.err.leave.balance", { a: pv.available ?? 0, d: pv.days });
    if (input.block) {
      if (p.id !== "lp-annual") bad("req.err.leave.blockType");
      if (workdaysBetween(e.id, input.startDate, input.endDate) < BLOCK_LEAVE_MIN_DAYS)
        bad("req.err.leave.blockMin", { n: BLOCK_LEAVE_MIN_DAYS });
    }
    if (needsAttachment(p, pv.days) && !input.attachmentName) bad("req.err.leave.attachment");
    if (!input.reason.trim()) bad("req.err.reason");
  }, 0);
  const r = await createLeaveRequest({ ...input, approveNow: false }, input.employeeId);
  if (input.block) blockLeave.add(r.id);
  return r;
}

export function needsAttachment(p: LeavePolicy, days: number): boolean {
  return p.attachment === "required" || (p.attachment === "over-1-day" && days > 1);
}

export function getLeave(id: string) {
  return mockRequest(() => {
    // Leave HR recorded before the app: rebuilt from the balance ledger.
    const owner = /^archived-(.+?)-\d{4}-\d{2}-\d{2}$/.exec(id)?.[1];
    if (owner && employeeById(owner)) {
      const r = must(
        archivedAnnualLeave(owner, annualBalance(owner).ledger).find((x) => x.id === id),
        "Time off request",
      );
      return { request: r, policy: policyById(r.policyId)! };
    }
    const r = must(
      leaveRequests.find((x) => x.id === id),
      "Time off request",
    );
    return {
      request: { ...r, block: blockLeave.has(r.id), archived: false },
      policy: policyById(r.policyId)!,
    };
  });
}

function cancelLeaveAction(id: string) {
  return timeCancelLeave(id);
}

/** Requests whose approval was handed to me while the approver is away. */
export function delegatedToMe(employeeId: string) {
  return mockRequest(() =>
    leaveRequests
      .filter((r) => r.delegateId === employeeId && r.status !== "cancelled")
      .sort((a, b) => b.startDate.localeCompare(a.startDate)),
  );
}

// ════════════════════════════════════════════════════════════════════════
// Overtime
// ════════════════════════════════════════════════════════════════════════

export function canRequestOvertime(employeeId: string): boolean {
  const e = employeeById(employeeId);
  return !!e && overtimeEligible(e);
}

export interface OvertimeItem extends OvertimeRequest {
  amount: number;
}

function otItem(r: OvertimeRequest): OvertimeItem {
  const e = employeeById(r.employeeId)!;
  return { ...r, amount: calcOvertime(e, r.date, r.minutes, r.dayType).total };
}

/** My overtime in a month, with the summary strip figures. */
export function overtimeMonth(employeeId: string, month: string) {
  return mockRequest(() => {
    const items = overtimeRequests
      .filter((r) => r.employeeId === employeeId && r.date.startsWith(month))
      .sort((a, b) => b.date.localeCompare(a.date) || b.submittedAt.localeCompare(a.submittedAt))
      .map(otItem);
    const live = items.filter((r) => r.status === "pending" || r.status === "approved");
    const approved = items.filter((r) => r.status === "approved");
    return {
      items,
      requestedMinutes: live.reduce((s, r) => s + r.minutes, 0),
      approvedMinutes: approved.reduce((s, r) => s + r.minutes, 0),
      approvedPay: approved.reduce((s, r) => s + r.amount, 0),
      pendingPay: live.filter((r) => r.status === "pending").reduce((s, r) => s + r.amount, 0),
    };
  });
}

/**
 * All my overtime, newest first, with this month's figures for the summary
 * card (pay counts approved requests; waiting ones are shown apart).
 */
export function myOvertime(employeeId: string) {
  return mockRequest(() => {
    const items = overtimeRequests
      .filter((r) => r.employeeId === employeeId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.submittedAt.localeCompare(a.submittedAt))
      .map(otItem);
    const month = todayYmd().slice(0, 7);
    const cur = items.filter((r) => r.date.startsWith(month));
    const approved = cur.filter((r) => r.status === "approved");
    const pending = cur.filter((r) => r.status === "pending");
    return {
      month,
      items,
      approvedMinutes: approved.reduce((s, r) => s + r.minutes, 0),
      pendingMinutes: pending.reduce((s, r) => s + r.minutes, 0),
      approvedPay: approved.reduce((s, r) => s + r.amount, 0),
      pendingPay: pending.reduce((s, r) => s + r.amount, 0),
    };
  });
}

export function getOvertimeItem(id: string) {
  return mockRequest(() => {
    const r = must(
      overtimeRequests.find((x) => x.id === id),
      "Overtime request",
    );
    const e = employeeById(r.employeeId)!;
    const plan = r.planId ? (overtimePlans.find((p) => p.id === r.planId) ?? null) : null;
    return {
      request: r,
      calc: calcOvertime(e, r.date, r.minutes, r.dayType),
      limits: limitCheck(e, r.date, r.minutes, r.dayType, r.id),
      plan,
    };
  });
}

export const OVERTIME_AHEAD_DAYS = 7;

export interface OvertimeSubmit {
  employeeId: string;
  date: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  reason: string;
  attachmentName: string | null;
}

function checkOvertime(input: OvertimeSubmit, excludeDate = false) {
  const e = must(employeeById(input.employeeId), "Employee");
  if (!overtimeEligible(e)) bad("req.err.ot.eligible");
  if (!input.date) bad("req.err.ot.date");
  if (input.date > day(OVERTIME_AHEAD_DAYS)) bad("req.err.ot.ahead", { n: OVERTIME_AHEAD_DAYS });
  const p = previewOvertime(e.id, input.date, input.startTime, input.endTime, input.breakMinutes);
  if (!p) bad("req.err.ot.times");
  if (p.minutes < 30) bad("req.err.ot.min");
  if (p.dayType !== "Workday" && p.minutes > 11 * 60) bad("req.err.ot.rest");
  if (lockedMonths.has(input.date.slice(0, 7))) bad("req.err.ot.locked");
  if (
    !excludeDate &&
    overtimeRequests.some(
      (r) =>
        r.employeeId === e.id &&
        r.date === input.date &&
        (r.status === "pending" || r.status === "approved"),
    )
  )
    bad("req.err.ot.duplicate");
  if (!input.reason.trim()) bad("req.err.reason");
  return { e, p };
}

async function submitOvertimeAction(input: OvertimeSubmit) {
  await mockRequest(() => checkOvertime(input), 0);
  const r = await createOvertime({ ...input, approveNow: false }, input.employeeId);
  if (input.attachmentName) {
    const live = overtimeRequests.find((x) => x.id === r.id);
    if (live) live.attachmentName = input.attachmentName;
  }
  return r;
}

function cancelOvertimeAction(id: string) {
  return timeCancelOvertime(id);
}

export type ClaimState = "unclaimed" | "claimed" | "approved" | "declined" | "upcoming";

/** Declined plan assignments (the plan store has no state for it yet). */
const declined = new Map<string, string>();

export interface AssignedOvertime {
  plan: OvertimePlan;
  state: ClaimState;
  requestId: string | null;
  manager: Employee | null;
  endTime: string;
}

function assigned(p: OvertimePlan, employeeId: string): AssignedOvertime {
  const claim = p.claims[employeeId];
  const req = overtimeRequests.find((r) => r.planId === p.id && r.employeeId === employeeId);
  const key = `${p.id}|${employeeId}`;
  const state: ClaimState = declined.has(key)
    ? "declined"
    : claim === "Approved" || req?.status === "approved"
      ? "approved"
      : claim === "Claimed"
        ? "claimed"
        : p.date > day(0)
          ? "upcoming"
          : "unclaimed";
  return {
    plan: p,
    state,
    requestId: req?.id ?? null,
    manager: employeeById(p.createdBy) ?? null,
    endTime: fromMin(toMin(p.startTime) + (p.minutesByEmployee?.[employeeId] ?? p.minutes)),
  };
}

/** Approved overtime plans I'm on (O3). */
export function assignedOvertime(employeeId: string) {
  return mockRequest(() =>
    overtimePlans
      .filter((p) => p.status === "approved" && p.employeeIds.includes(employeeId))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((p) => assigned(p, employeeId)),
  );
}

export function unclaimedCountSync(employeeId: string): number {
  return overtimePlans.filter(
    (p) =>
      p.status === "approved" &&
      p.employeeIds.includes(employeeId) &&
      assigned(p, employeeId).state === "unclaimed",
  ).length;
}

export function getAssignedOvertime(planId: string, employeeId: string) {
  return mockRequest(() => {
    const p = must(
      overtimePlans.find((x) => x.id === planId),
      "Overtime plan",
    );
    const e = must(employeeById(employeeId), "Employee");
    return {
      ...assigned(p, employeeId),
      shift: shiftFor(e, p.date),
      dayType: dayTypeFor(e, p.date),
    };
  });
}

/** The overtime request my claim of a plan created, if any. */
export function claimOfPlan(planId: string, employeeId: string) {
  const r = overtimeRequests.find((x) => x.planId === planId && x.employeeId === employeeId);
  return r ? { startTime: r.startTime, endTime: r.endTime, minutes: r.minutes } : null;
}

/** Claim an assigned overtime after working it [N4]: creates the linked request. */
function claimPlanOvertimeAction(input: {
  planId: string;
  employeeId: string;
  minutes: number;
  breakMinutes: number;
  note: string;
  attachmentName: string | null;
}) {
  return mockRequest(() => {
    const p = must(
      overtimePlans.find((x) => x.id === input.planId),
      "Overtime plan",
    );
    const e = must(employeeById(input.employeeId), "Employee");
    const a = assigned(p, e.id);
    if (a.state === "upcoming") bad("req.err.ot.notYet");
    if (a.state !== "unclaimed") bad("req.err.ot.claimed");
    const endTime = fromMin((toMin(p.startTime) + input.minutes + input.breakMinutes) % 1440);
    const { p: pv } = checkOvertime(
      {
        employeeId: e.id,
        date: p.date,
        startTime: p.startTime,
        endTime,
        breakMinutes: input.breakMinutes,
        reason: input.note.trim() || p.name,
        attachmentName: input.attachmentName,
      },
      false,
    );
    const req: OvertimeRequest = {
      id: newId("ot"),
      employeeId: e.id,
      date: p.date,
      dayType: pv.dayType,
      startTime: p.startTime,
      endTime,
      breakMinutes: input.breakMinutes,
      minutes: pv.minutes,
      reason: input.note.trim() || p.name,
      compensation: "Paid overtime",
      attachmentName: input.attachmentName,
      planId: p.id,
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: approvalLine(e.id).map((approverId) => ({ approverId, status: "waiting" as const })),
      filedBy: e.id,
    };
    overtimeRequests.unshift(req);
    p.claims[e.id] = "Claimed";
    bumpVersion();
    return req;
  });
}

/** Decline an assigned overtime before claiming it [N4]. */
function declinePlanOvertimeAction(planId: string, employeeId: string, reason: string) {
  return mockRequest(() => {
    const p = must(
      overtimePlans.find((x) => x.id === planId),
      "Overtime plan",
    );
    const a = assigned(p, employeeId);
    if (a.state !== "unclaimed" && a.state !== "upcoming") bad("req.err.ot.claimed");
    declined.set(`${planId}|${employeeId}`, reason.trim());
    bumpVersion();
  });
}

// ════════════════════════════════════════════════════════════════════════
// Reimbursement
// ════════════════════════════════════════════════════════════════════════

/** Benefits that cover registered family members as well as the employee. */
export const FAMILY_POLICIES = ["rp-optical"];

interface ReceiptPhoto {
  name: string;
  type: string;
  url: string;
}

export interface ReimburseItem {
  /** What was paid for, in the employee's own words. */
  label: string;
  beneficiaryId: string | null;
  amount: number;
}

/** Items and photos added in the app (no store fields yet [N5]). */
const reimbMeta = new Map<string, { items: ReimburseItem[]; photos: ReceiptPhoto[] }>();

export interface BenefitBalance {
  policyId: string;
  limit: number | null;
  used: number;
  pending: number;
  remaining: number | null;
  unlimited: boolean;
  maxPerRequest: number | null;
  family: boolean;
}

function myBenefits(employeeId: string): BenefitBalance[] {
  return balancesFor(employeeId)
    .map((b) => {
      const p = reimbursementPolicyById(b.policyId)!;
      return {
        ...b,
        unlimited: p.unlimited,
        maxPerRequest: p.maxPerRequest,
        family: FAMILY_POLICIES.includes(p.id),
      };
    })
    .filter((b) => b.limit !== null || b.unlimited);
}

export function reimburseOverview(employeeId: string) {
  return mockRequest(() => ({
    balances: myBenefits(employeeId),
    requests: [] as ReimbursementRow[],
  })).then(async (o) => ({
    ...o,
    requests: (await listReimbursements())
      .filter((r) => r.employeeId === employeeId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
  }));
}

export function benefitBalances(employeeId: string) {
  return mockRequest(() => myBenefits(employeeId));
}

/** Spouse and children who can be named on a family claim. */
export function claimableFamily(employeeId: string) {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    return familyOf(e).filter((m) => m.relation === "Spouse" || m.relation === "Child");
  });
}

export interface ReimburseSubmit {
  employeeId: string;
  policyId: string;
  expenseDate: string;
  items: { label: string; beneficiaryId: string | null; amount: number }[];
  photos: ReceiptPhoto[];
}

async function submitReimbursementAction(input: ReimburseSubmit) {
  const amount = input.items.reduce((s, i) => s + i.amount, 0);
  await mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    const p = reimbursementPolicyById(input.policyId);
    if (!p) bad("req.err.re.policy");
    const bal = myBenefits(e.id).find((b) => b.policyId === p.id);
    if (!bal) bad("req.err.re.eligible");
    if (!input.expenseDate) bad("req.err.re.date");
    if (input.expenseDate > day(0)) bad("req.err.re.future");
    if (!input.photos.length) bad("req.err.re.receipt");
    if (!input.items.length || input.items.some((i) => !(i.amount > 0) || !i.label.trim()))
      bad("req.err.re.items");
    if (p.maxPerRequest && amount > p.maxPerRequest)
      bad("req.err.re.max", { max: p.maxPerRequest });
    if (bal.remaining !== null && amount > bal.remaining)
      bad("req.err.re.balance", { left: bal.remaining });
    for (const i of input.items)
      if (i.beneficiaryId) {
        if (!FAMILY_POLICIES.includes(p.id)) bad("req.err.re.family");
        if (!familyOf(e).some((m) => m.id === i.beneficiaryId)) bad("req.err.re.family");
      }
  }, 0);
  const names = input.items.map((i) => i.label.trim());
  const row = await createReimbursement({
    employeeId: input.employeeId,
    policyId: input.policyId,
    expenseDate: input.expenseDate,
    amount,
    description: [...new Set(names)].join(", "),
    merchant: [...new Set(names)].join(", "),
    receiptCount: input.photos.length,
  });
  reimbMeta.set(row.id, {
    items: input.items.map((i) => ({ ...i, label: i.label.trim() })),
    photos: input.photos,
  });
  return row;
}

export async function getReimbursement(id: string) {
  const rows = await listReimbursements();
  const r = rows.find((x) => x.id === id);
  if (!r) throw new ApiError("Reimbursement not found.", 404);
  const meta = reimbMeta.get(id);
  const e = employeeById(r.employeeId);
  // Older claims have no items: each receipt stands in for one.
  const items: ReimburseItem[] =
    meta?.items ??
    r.receipts.map((rc) => ({
      label: rc.merchant,
      beneficiaryId: null,
      amount: rc.amount,
    }));
  const people = e ? familyOf(e) : [];
  return {
    request: r,
    policy: reimbursementPolicyById(r.policyId)!,
    photos: meta?.photos ?? [],
    items: items.map((i) => ({
      ...i,
      beneficiary: i.beneficiaryId ? (people.find((m) => m.id === i.beneficiaryId) ?? null) : null,
    })),
  };
}

function cancelReimbursementAction(id: string) {
  return finCancelReimbursement(id);
}

export { reimbursementPolicies };

// ════════════════════════════════════════════════════════════════════════
// Cash advance
// ════════════════════════════════════════════════════════════════════════

/** Receipt photos attached to settlement lines, by advance id. */
const settlementPhotos = new Map<string, ReceiptPhoto[][]>();

export async function myCashAdvances(employeeId: string) {
  return (await listCashAdvances())
    .filter((c) => c.employeeId === employeeId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export async function getCashAdvance(id: string) {
  const c = (await listCashAdvances()).find((x) => x.id === id);
  if (!c) throw new ApiError("Cash advance not found.", 404);
  return { advance: c, photos: settlementPhotos.get(id) ?? [] };
}

/** Who approves a cash advance: my manager, then the Finance manager (see createCashAdvance). */
export function cashAdvanceApprovers(employeeId: string): Employee[] {
  const e = employeeById(employeeId);
  if (!e) return [];
  return [e.managerId ? employeeById(e.managerId) : undefined, people.financeManager()]
    .filter((x): x is Employee => !!x && x.id !== e.id)
    .filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
}

export function hasOverdueAdvance(employeeId: string): boolean {
  return cashAdvances.some(
    (c) => c.employeeId === employeeId && c.status === "Disbursed" && cashAdvanceOverdue(c),
  );
}

export interface CashAdvanceSubmit {
  employeeId: string;
  category: CashAdvanceCategory;
  purpose: string;
  destination: string;
  useDate: string;
  lines: ExpenseLine[];
}

async function submitCashAdvanceAction(input: CashAdvanceSubmit) {
  await mockRequest(() => {
    if (hasOverdueAdvance(input.employeeId)) bad("req.err.ca.overdue");
    if (!input.purpose.trim()) bad("req.err.ca.purpose");
    if (!input.useDate) bad("req.err.ca.date");
    if (input.useDate < day(0)) bad("req.err.ca.past");
    const lines = input.lines.filter((l) => l.amount > 0);
    if (!lines.length) bad("req.err.ca.lines");
    if (lines.some((l) => !l.description.trim())) bad("req.err.ca.lineDesc");
  }, 0);
  return createCashAdvance(input);
}

/** Days after the date of use by which the settlement is due, per category. */
export { SETTLEMENT_DUE_DAYS };

/** The payroll month a deduction or top-up would land in now (`YYYY-MM`). */
export function payrollMonthFor(employeeId: string): string {
  const e = employeeById(employeeId);
  return e ? openPayrollMonth(e.entityId) : monthKey(0);
}

function cancelCashAdvanceAction(id: string) {
  return finCancelCashAdvance(id);
}

async function settleCashAdvanceAction(
  id: string,
  lines: (ExpenseLine & { photos: ReceiptPhoto[] })[],
  returned: boolean,
) {
  await mockRequest(() => {
    const used = lines.filter((l) => l.amount > 0);
    if (!used.length) bad("req.err.ca.settleLines");
    if (used.some((l) => !l.description.trim())) bad("req.err.ca.lineDesc");
    if (used.some((l) => !l.photos.length)) bad("req.err.ca.settleReceipts");
  }, 0);
  const row = await submitSettlement(
    id,
    lines.map(({ photos: _p, ...l }) => l),
    returned,
  );
  settlementPhotos.set(
    id,
    lines.map((l) => l.photos),
  );
  return row;
}

// ════════════════════════════════════════════════════════════════════════
// Loans
// ════════════════════════════════════════════════════════════════════════

export async function myLoans(employeeId: string): Promise<LoanRow[]> {
  return (await listLoans())
    .filter((l) => l.employeeId === employeeId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export interface LoanType {
  id: string;
  maxAmount: number;
  minTenor: number;
  maxTenor: number;
  interestType: "None" | "Flat";
  annualRate: number;
  minTenureMonths: number;
  /** Long enough in service to apply. */
  eligible: boolean;
  /** Set while a reprimand that bars new loans is active: when it ends. */
  blockedUntil: string | null;
}

export interface LoanOverview {
  loans: LoanRow[];
  /** Installments may not pass this much a month (30% of basic salary). */
  maxMonthly: number;
  /** Already committed a month: active loans and requests in review. */
  usedMonthly: number;
  types: LoanType[];
}

/** Loans one can apply for, and how much a month is still free for them. */
export function loanTypes(employeeId: string): LoanType[] {
  const e = must(employeeById(employeeId), "Employee");
  const tenure = monthDiff(e.joinDate.slice(0, 7), monthKey(0));
  // A reprimand type can bar new loans while its letter is active.
  const blockedUntil = activeEffect(e.id, "no-loan")?.endDate ?? null;
  return loanPolicies.map((p) => ({
    id: p.id,
    maxAmount: p.maxAmount,
    minTenor: p.minTenor,
    maxTenor: p.maxTenor,
    interestType: p.interestType,
    annualRate: p.annualRate,
    minTenureMonths: p.minTenureMonths,
    eligible: tenure >= p.minTenureMonths && !blockedUntil,
    blockedUntil,
  }));
}

export async function loanOverview(employeeId: string): Promise<LoanOverview> {
  const rows = await myLoans(employeeId);
  const e = must(employeeById(employeeId), "Employee");
  return {
    loans: rows,
    maxMonthly: Math.floor(e.basicSalary * MAX_INSTALLMENT_SHARE),
    usedMonthly: rows
      .filter((l) => l.status === "Active" || l.status === "Pending")
      .reduce((s, l) => s + (l.nextInstallment?.total ?? l.monthlyInstallment), 0),
    types: loanTypes(employeeId),
  };
}

/** The repayment plan a request would get, starting in the open payroll month. */
export function previewLoan(
  employeeId: string,
  policyId: string,
  principal: number,
  tenor: number,
) {
  const e = employeeById(employeeId);
  if (!e) return [];
  return previewSchedule(policyId, principal, tenor, openPayrollMonth(e.entityId));
}

/** Who decides a loan request, in order: my manager, HC, then Finance. */
export function loanApprovers(employeeId: string): Employee[] {
  const e = employeeById(employeeId);
  if (!e) return [];
  // The same line the store gives a new loan (see createLoan).
  return [
    e.managerId ? employeeById(e.managerId) : undefined,
    people.hcManager(),
    people.financeManager(),
  ]
    .filter((x): x is Employee => !!x && x.id !== e.id)
    .filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
}

async function submitLoanAction(input: {
  employeeId: string;
  policyId: string;
  principal: number;
  tenor: number;
  purpose: string;
}): Promise<LoanRow> {
  await mockRequest(() => {
    const t = loanTypes(input.employeeId).find((x) => x.id === input.policyId);
    if (!t) bad("req.err.ln.type");
    if (t.blockedUntil)
      bad("req.err.ln.reprimand", { date: t.blockedUntil.split("-").reverse().join("/") });
    if (!t.eligible) bad("req.err.ln.tenure", { n: t.minTenureMonths });
    if (!(input.principal > 0)) bad("req.err.ln.amount");
    if (input.principal > t.maxAmount)
      bad("req.err.ln.max", { max: `Rp ${t.maxAmount.toLocaleString("id-ID")}` });
    if (!input.purpose.trim()) bad("req.err.ln.purpose");
  }, 0);
  const ov = await loanOverview(input.employeeId);
  const monthly =
    previewLoan(input.employeeId, input.policyId, input.principal, input.tenor)[0]?.total ?? 0;
  if (ov.usedMonthly + monthly > ov.maxMonthly)
    bad("req.err.ln.limit", {
      max: `Rp ${Math.max(0, ov.maxMonthly - ov.usedMonthly).toLocaleString("id-ID")}`,
    });
  return createLoan(input);
}

// ════════════════════════════════════════════════════════════════════════
// Resignation
// ════════════════════════════════════════════════════════════════════════

export const NOTICE_DAYS = 30;

export const RESIGN_REASONS = [
  "newJob",
  "study",
  "family",
  "relocation",
  "health",
  "career",
  "other",
] as const;
export type ResignReason = (typeof RESIGN_REASONS)[number];

const RESIGN_REASON_EN: Record<ResignReason, string> = {
  newJob: "New job",
  study: "Continuing studies",
  family: "Family",
  relocation: "Moving away",
  health: "Health",
  career: "Career change",
  other: "Other",
};

/** The employee's own reason for leaving (the store keeps only the legal reason). */
const resignMeta = new Map<
  string,
  { reason: ResignReason; note: string; earlyReason: string; letter: string | null }
>();

function currentResignation(employeeId: string): Resignation | null {
  return (
    resignations
      .filter(
        (r) =>
          r.employeeId === employeeId &&
          r.status !== "cancelled" &&
          r.status !== "rejected" &&
          r.offboarding?.status !== "Cancelled",
      )
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0] ?? null
  );
}

export interface ResignationView {
  resignation: Resignation;
  reason: ResignReason | null;
  note: string;
  earlyReason: string;
  letter: string | null;
}

function view(r: Resignation): ResignationView {
  const m = resignMeta.get(r.id);
  return {
    resignation: r,
    reason: m?.reason ?? null,
    note: m?.note ?? r.note,
    earlyReason: m?.earlyReason ?? "",
    letter: m?.letter ?? null,
  };
}

export function resignationInfo(employeeId: string) {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    const cur = currentResignation(e.id);
    const past = resignations
      .filter((r) => r.employeeId === e.id && r !== cur)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .map(view);
    const bal = annualBalance(e.id);
    const loansOpen = loans.filter(
      (l) => l.employeeId === e.id && loanSummary(l).status === "Active",
    ).length;
    return {
      current: cur ? view(cur) : null,
      past,
      noticeDays: NOTICE_DAYS,
      earliest: day(NOTICE_DAYS),
      status: e.status,
      contractEnd: e.contractEnd,
      leaveLeft: Math.max(0, bal.remaining - bal.pending),
      approvers: [managerOf(e), hrFor(e)].filter(
        (x, i, a): x is Employee =>
          !!x && x.id !== e.id && a.findIndex((y) => y?.id === x.id) === i,
      ),
      openAdvances: cashAdvances.filter(
        (c) => c.employeeId === e.id && (c.status === "Disbursed" || c.status === "Approved"),
      ).length,
      loansOpen,
    };
  });
}

export interface ResignSubmit {
  employeeId: string;
  lastDay: string;
  reason: ResignReason;
  note: string;
  earlyReason: string;
  letterName: string | null;
}

/** Resignation request from the app [N6]: pending, manager then site HR. */
function submitResignationRequestAction(input: ResignSubmit) {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (!e.active) bad("req.err.rs.inactive");
    if (currentResignation(e.id)) bad("req.err.rs.exists");
    if (!input.lastDay) bad("req.err.rs.date");
    if (input.lastDay <= day(0)) bad("req.err.rs.past");
    if (input.lastDay < day(NOTICE_DAYS) && !input.earlyReason.trim())
      bad("req.err.rs.early", { n: NOTICE_DAYS });
    const ids = [managerOf(e)?.id, hrFor(e).id].filter(
      (x, i, a): x is string => !!x && x !== e.id && a.indexOf(x) === i,
    );
    const note = [RESIGN_REASON_EN[input.reason], input.note.trim()].filter(Boolean).join(". ");
    const r: Resignation = {
      id: newId("rsg"),
      number: nextNumber("RSG", 30),
      employeeId: e.id,
      submittedAt: new Date().toISOString(),
      lastDay: input.lastDay,
      reasonKey: "voluntary",
      note: input.earlyReason.trim()
        ? `${note} (early last day: ${input.earlyReason.trim()})`
        : note,
      status: "pending",
      steps: ids.map((approverId) => ({ approverId, status: "waiting" as const })),
      source: "ESS",
      payPeriod: "This period",
      leaveBalance: Math.max(0, annualBalance(e.id).remaining),
      offboarding: null,
    };
    resignations.push(r);
    resignMeta.set(r.id, {
      reason: input.reason,
      note: input.note.trim(),
      earlyReason: input.earlyReason.trim(),
      letter: input.letterName,
    });
    return view(r);
  }, 300);
}

/** Last working day of a resignation (for list rows built from Inbox items). */
export function resignationLastDay(id: string): string | null {
  return resignations.find((r) => r.id === id)?.lastDay ?? null;
}

function withdrawResignationAction(id: string, reason: string) {
  return cancelResignation(id, reason);
}

// ── Small date helpers for the screens ───────────────────────────────────

/** `YYYY-MM` of this month and the two before it. */
export function recentMonths(n = 3): string[] {
  return Array.from({ length: n }, (_, i) => monthKey(-i));
}

export function addDaysYmd(date: string, n: number): string {
  return ymd(addDays(parseYmd(date), n));
}

export function todayYmd(): string {
  return ymd(today());
}

// Shared with the other open tabs (see src/lib/sync.ts).
export const submitLeave = synced("submitLeave", submitLeaveAction);
export const cancelLeave = synced("cancelLeave", cancelLeaveAction);
export const submitOvertime = synced("submitOvertime", submitOvertimeAction);
export const cancelOvertime = synced("cancelOvertime", cancelOvertimeAction);
export const claimPlanOvertime = synced("claimPlanOvertime", claimPlanOvertimeAction);
export const declinePlanOvertime = synced("declinePlanOvertime", declinePlanOvertimeAction);
export const submitReimbursement = synced("submitReimbursement", submitReimbursementAction);
export const cancelReimbursement = synced("cancelReimbursement", cancelReimbursementAction);
export const submitCashAdvance = synced("submitCashAdvance", submitCashAdvanceAction);
export const cancelCashAdvance = synced("cancelCashAdvance", cancelCashAdvanceAction);
export const settleCashAdvance = synced("settleCashAdvance", settleCashAdvanceAction);
export const submitLoan = synced("submitLoan", submitLoanAction);
export const submitResignationRequest = synced(
  "submitResignationRequest",
  submitResignationRequestAction,
);
export const withdrawResignation = synced("withdrawResignation", withdrawResignationAction);
