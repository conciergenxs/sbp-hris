/**
 * Roster leave and block leave (Talenta: Time › Time off › Roster leave, and
 * Balance history › Block leave).
 */
import { fail, mockRequest } from "@/mocks/runtime";
import { day } from "@/mocks/dates";
import { employeeById, employees } from "@/mocks/data/employees";
import { attendanceRecord } from "@/mocks/time/attendance";
import { annualBalance, leaveOn, leaveRequests } from "@/mocks/time/leave";
import { dateRange } from "@/mocks/time/util";
import {
  addDays,
  addMonths,
  rosterConversions,
  rosterGrants,
  rosterMembers,
  rosterPolicy,
  type RosterConversion,
} from "@/mocks/time/roster-leave";

export { rosterPolicy } from "@/mocks/time/roster-leave";
export type { RosterConversion } from "@/mocks/time/roster-leave";

// ── Roster leave ──────────────────────────────────────────────────────────

export interface RosterRow {
  employeeId: string;
  addedOn: string;
  periodStart: string;
  carriedDays: number;
  /** Days present (and annual leave) since `periodStart`, plus the carried days. */
  workedDays: number;
  /** Whole days of leave a conversion would add now. */
  convertible: number;
  /** Days still to work for the next day of leave. */
  toNext: number;
  balance: number;
  /** Earliest expiry among the unused converted days. */
  expiresOn: string | null;
  lastConvertedOn: string | null;
}

/** Days present, plus annual leave when the policy counts it, from `from` to today. */
function workedSince(employeeId: string, from: string): number {
  const to = day(0);
  if (from > to) return 0;
  let n = 0;
  for (const d of dateRange(from, to)) {
    const r = attendanceRecord(employeeId, d);
    if (!r) continue;
    if (r.clockIn) n++;
    else if (rosterPolicy.countsAnnualLeave && leaveOn(employeeId, d)?.policyId === "lp-annual")
      n++;
  }
  return n;
}

function rosterRow(m: (typeof rosterMembers)[number]): RosterRow {
  const workedDays = m.carriedDays + workedSince(m.employeeId, m.periodStart);
  const per = rosterPolicy.daysPerLeave;
  const live = rosterGrants.filter(
    (g) => g.employeeId === m.employeeId && g.expiresOn >= day(0) && g.used < g.days,
  );
  return {
    ...m,
    workedDays,
    convertible: Math.floor(workedDays / per),
    toNext: per - (workedDays % per),
    balance: live.reduce((s, g) => s + g.days - g.used, 0),
    expiresOn: live.map((g) => g.expiresOn).sort()[0] ?? null,
  };
}

export function listRosterLeave(): Promise<RosterRow[]> {
  return mockRequest(() =>
    rosterMembers.filter((m) => employeeById(m.employeeId)?.active).map(rosterRow),
  );
}

export function listRosterConversions(): Promise<RosterConversion[]> {
  return mockRequest(() => [...rosterConversions].sort((a, b) => b.date.localeCompare(a.date)));
}

export function addRosterEmployees(ids: string[]): Promise<number> {
  return mockRequest(() => {
    let added = 0;
    for (const id of ids) {
      if (rosterMembers.some((m) => m.employeeId === id)) continue;
      rosterMembers.push({
        employeeId: id,
        addedOn: day(0),
        periodStart: day(0),
        carriedDays: 0,
        lastConvertedOn: null,
      });
      added++;
    }
    return added;
  });
}

export function removeRosterEmployee(id: string): Promise<void> {
  return mockRequest(() => {
    const i = rosterMembers.findIndex((m) => m.employeeId === id);
    if (i < 0) fail("This employee isn't on roster leave.");
    rosterMembers.splice(i, 1);
  });
}

export function convertRosterBalance(
  ids: string[],
  byId: string,
): Promise<{ employees: number; days: number; skipped: number }> {
  return mockRequest(() => {
    const today = day(0);
    const items: RosterConversion["items"] = [];
    let skipped = 0;
    for (const id of ids) {
      const m = rosterMembers.find((x) => x.employeeId === id);
      if (!m) continue;
      const row = rosterRow(m);
      if (!row.convertible) {
        skipped++;
        continue;
      }
      items.push({ employeeId: id, workedDays: row.workedDays, days: row.convertible });
      rosterGrants.push({
        employeeId: id,
        days: row.convertible,
        convertedOn: today,
        expiresOn: addMonths(today, rosterPolicy.expiryMonths),
        used: 0,
      });
      m.carriedDays = row.workedDays - row.convertible * rosterPolicy.daysPerLeave;
      m.periodStart = addDays(today, 1);
      m.lastConvertedOn = today;
    }
    if (!items.length) fail("None of the selected employees has worked enough days yet.");
    const n = rosterConversions.length + 1;
    rosterConversions.push({
      id: `rlc-${n}`,
      number: `RL-${today.slice(0, 7).replace("-", "")}-${String(n).padStart(3, "0")}`,
      date: today,
      byId,
      items,
    });
    return { employees: items.length, days: items.reduce((s, i) => s + i.days, 0), skipped };
  });
}

// ── Block leave ───────────────────────────────────────────────────────────

/** Annual leave taken as one stretch of at least this many working days. */
export const BLOCK_LEAVE_MIN_DAYS = 5;

export interface BlockLeaveTaken {
  requestId: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  days: number;
  approvedAt: string;
}

export interface BlockLeaveDue {
  employeeId: string;
  remaining: number;
}

export interface BlockLeaveSummary {
  year: number;
  taken: BlockLeaveTaken[];
  due: BlockLeaveDue[];
  nonEligible: string[];
}

export function getBlockLeave(): Promise<BlockLeaveSummary> {
  return mockRequest(() => {
    const year = Number(day(0).slice(0, 4));
    const taken: BlockLeaveTaken[] = leaveRequests
      .filter(
        (r) =>
          r.policyId === "lp-annual" &&
          r.status === "approved" &&
          r.days >= BLOCK_LEAVE_MIN_DAYS &&
          r.startDate.startsWith(String(year)),
      )
      .map((r) => ({
        requestId: r.id,
        employeeId: r.employeeId,
        startDate: r.startDate,
        endDate: r.endDate,
        days: r.days,
        approvedAt: [...r.steps].reverse().find((s) => s.actedAt)?.actedAt ?? r.submittedAt,
      }));
    const tookIt = new Set(taken.map((t) => t.employeeId));
    const due: BlockLeaveDue[] = [];
    const nonEligible: string[] = [];
    for (const e of employees) {
      if (!e.active || tookIt.has(e.id)) continue;
      const b = annualBalance(e.id);
      if (!b.eligible) nonEligible.push(e.id);
      else due.push({ employeeId: e.id, remaining: b.remaining });
    }
    return { year, taken, due, nonEligible };
  });
}
