/**
 * Time & Attendance API: attendance, live attendance, schedules, overtime,
 * time off and the company calendar. Reads used by other modules (Home,
 * Payroll, Employees, Insights) are grouped at the bottom.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { applyStep, type InboxStatus } from "@/mocks/inbox";
import { attendanceNow, day, monthKey as monthKeyAt, parseYmd, today } from "@/mocks/dates";
import { branchById, branches } from "@/mocks/data/company";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { accounts } from "@/mocks/data/users";
import {
  attendanceForDate,
  attendanceRecord,
  attendanceOverrides,
  decideReview,
  deriveRecord,
  pendingReviews,
  employeeMonth,
  employeeRange,
  lockedMonths,
  recapFor,
  recapBetween,
  setAttendanceOverride,
  todaysPunches,
  type AttendanceRecord,
  type MonthlyRecap,
} from "@/mocks/time/attendance";
import {
  calendarEvents,
  eventsBetween,
  nextHolidays,
  type CalendarEvent,
} from "@/mocks/time/holidays";
import {
  annualBalance,
  balanceAdjustments,
  countLeaveDays,
  leavePolicies,
  leaveOn,
  leaveRequests,
  policyById,
  policyUsage,
  type AnnualBalance,
  type LeavePolicy,
  type LeaveRequest,
} from "@/mocks/time/leave";
import "@/mocks/time/leave-transactions";
import {
  calcOvertime,
  dayTypeFor,
  limitCheck,
  overtimePlans,
  overtimeRequests,
  type OvertimeCalc,
  type OvertimePlan,
  type OvertimeRequest,
} from "@/mocks/time/overtime";
import {
  applyCorrection,
  applyShiftChange,
  correctionRequests,
  shiftChangeRequests,
  type CorrectionRequest,
  type ShiftChangeRequest,
} from "@/mocks/time/requests";
import {
  patterns,
  rosterOverrides,
  customShift,
  setRosterShift,
  shiftByCode,
  shiftCodeFor,
  shiftFor,
  shifts,
  shiftSpan,
  type SchedulePattern,
  type Shift,
} from "@/mocks/time/shifts";
import {
  approvalLine,
  approveAllSteps,
  bumpVersion,
  dateRange,
  employedOn,
  fromMin,
  round1,
  toMin,
} from "@/mocks/time/util";
import { overtimePay } from "@/mocks/time/overtime-source";
import { checksFor, siteCenter, type GeoFix, type SiteChecks } from "@/mocks/time/geo";
import { approvedOvertime, attendanceInput } from "@/mocks/time/payroll-feed";
import { bumpInputs } from "@/mocks/payroll/period";
import { afterOvertimeDecision, overtimeLeaveDays } from "@/mocks/time/overtime-extra";

export type {
  AttendanceRecord,
  MonthlyRecap,
  CalendarEvent,
  LeavePolicy,
  LeaveRequest,
  AnnualBalance,
  OvertimeRequest,
  OvertimePlan,
  OvertimeCalc,
  CorrectionRequest,
  ShiftChangeRequest,
  Shift,
  SchedulePattern,
};
export type {
  AttStatus,
  AttendanceReview,
  AttendanceReviewEntry,
  Punch,
  Method,
  CheckFlag,
  PunchReview,
} from "@/mocks/time/attendance";
export type { SiteChecks, GeoFix };
export type { DayType } from "@/mocks/time/overtime";
export { OT_LIMITS } from "@/mocks/time/overtime";

type Decision = "approved" | "rejected";

/** Admin decision from a module page: approving settles every remaining layer. */
function adminDecide(
  r: { status: InboxStatus; steps: import("@/mocks/inbox").InboxStep[] },
  by: string,
  decision: Decision,
  note?: string,
) {
  if (r.status !== "pending") fail("This request has already been processed.");
  if (decision === "rejected") {
    if (!note?.trim()) fail("Add a note so the employee knows why.");
    r.status = applyStep(r.steps, by, "rejected", note);
  } else {
    approveAllSteps(r.steps, by, note);
    r.status = "approved";
  }
}

function validTime(t: string | null | undefined): boolean {
  return !t || /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

// ── Attendance ─────────────────────────────────────────────────────────────

export function listAttendance(date: string) {
  return mockRequest(() => attendanceForDate(date));
}

export function getAttendance(employeeId: string, date: string) {
  return mockRequest(() => must(attendanceRecord(employeeId, date), "Attendance record"));
}

export interface AdjustInput {
  employeeId: string;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  note: string;
}

export function adjustAttendance(input: AdjustInput, by: string) {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (lockedMonths.has(input.date.slice(0, 7)))
      fail("This period is locked for payroll. Unlock it before editing.");
    if (input.date > day(0)) fail("You can't record attendance for a future date.");
    if (!validTime(input.clockIn) || !validTime(input.clockOut))
      fail("Use the 24-hour format, for example 08:05.");
    if (!input.clockIn && !input.clockOut) fail("Enter a clock-in or clock-out time.");
    if (!input.note.trim()) fail("Add a reason for the adjustment.");
    setAttendanceOverride(
      e.id,
      input.date,
      {
        clockIn: input.clockIn,
        clockOut: input.clockOut,
        method: "Manual adjustment",
        source: "Manual adjustment",
        note: input.note.trim(),
      },
      by,
      `Adjusted to ${input.clockIn ?? "-"} to ${input.clockOut ?? "-"}`,
    );
    return deriveRecord(e, input.date);
  });
}

export function bulkMarkPresent(employeeIds: string[], date: string, note: string, by: string) {
  return mockRequest(() => {
    if (lockedMonths.has(date.slice(0, 7)))
      fail("This period is locked for payroll. Unlock it before editing.");
    let n = 0;
    for (const id of employeeIds) {
      const e = employeeById(id);
      if (!e) continue;
      const s = shiftFor(e, date);
      if (s.kind !== "work") continue;
      setAttendanceOverride(
        id,
        date,
        {
          clockIn: s.start,
          clockOut: s.end,
          method: "Manual adjustment",
          source: "Manual adjustment",
          note,
        },
        by,
        `Set to scheduled hours ${s.start} to ${s.end}`,
      );
      n++;
    }
    return n;
  }, 250);
}

export interface ImportRow {
  line: number;
  employeeCode: string;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  employeeId: string | null;
  employeeName: string | null;
  problem: string | null;
}

/** Parses an attendance machine export (CSV: employee ID, date, clock in, clock out). */
export function parseAttendanceCsv(text: string): ImportRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows: ImportRow[] = [];
  lines.forEach((l, i) => {
    const cols = l.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (i === 0 && /employee|nik|id/i.test(cols[0] ?? "") && !/\d{3}/.test(cols[0] ?? "")) return;
    const [code = "", rawDate = "", cin = "", cout = ""] = cols;
    let date = rawDate;
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(rawDate);
    if (dmy) date = `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
    const e = employees.find((x) => x.employeeId.toLowerCase() === code.toLowerCase());
    const norm = (t: string) => (t ? (t.length === 4 ? `0${t}` : t.slice(0, 5)) : null);
    const ci = norm(cin);
    const co = norm(cout);
    let problem: string | null = null;
    if (!e) problem = "Employee ID not found";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) problem = "Date not recognised";
    else if (date > day(0)) problem = "Date is in the future";
    else if (lockedMonths.has(date.slice(0, 7))) problem = "Period is locked";
    else if (!employedOn(e, date)) problem = "Not employed on this date";
    else if (!validTime(ci) || !validTime(co) || (!ci && !co)) problem = "Time not recognised";
    rows.push({
      line: i + 1,
      employeeCode: code,
      date,
      clockIn: ci,
      clockOut: co,
      employeeId: e?.id ?? null,
      employeeName: e?.fullName ?? null,
      problem,
    });
  });
  return rows;
}

/** A ready-to-edit template filled with yesterday's machine punches for one site. */
export function attendanceTemplateCsv(branchId: string): string {
  const d = day(-1);
  const lines = ["employee_id,date,clock_in,clock_out"];
  for (const e of employees) {
    if (e.branchId !== branchId || !employedOn(e, d)) continue;
    const s = shiftFor(e, d);
    if (s.kind !== "work") continue;
    const r = deriveRecord(e, d);
    const t = (iso: string | undefined) => (iso ? new Date(iso).toTimeString().slice(0, 5) : "");
    lines.push(`${e.employeeId},${d},${t(r.clockIn?.at) || s.start},${t(r.clockOut?.at) || s.end}`);
    if (lines.length > 40) break;
  }
  return lines.join("\n");
}

export function importAttendance(rows: ImportRow[], by: string, fileName: string) {
  return mockRequest(() => {
    let applied = 0;
    for (const r of rows) {
      if (r.problem || !r.employeeId) continue;
      setAttendanceOverride(
        r.employeeId,
        r.date,
        {
          clockIn: r.clockIn,
          clockOut: r.clockOut,
          method: "Attendance machine import",
          source: "Machine import",
          note: `Imported from ${fileName}`,
        },
        by,
        `Imported from ${fileName}`,
      );
      applied++;
    }
    return applied;
  }, 600);
}

export function listAttendanceRecap(monthKey: string) {
  return mockRequest(() => {
    const [y, m] = monthKey.split("-").map(Number);
    const first = `${monthKey}-01`;
    const last = `${monthKey}-${String(new Date(y!, m!, 0).getDate()).padStart(2, "0")}`;
    return employees
      .filter((e) => e.joinDate <= last && (!e.resignDate || e.resignDate > first))
      .map((e) => recapFor(e.id, monthKey));
  }, 150);
}

/** Per-employee recap for any period (a day range or a whole month). */
export function listAttendanceRecapBetween(from: string, to: string) {
  return mockRequest(
    () =>
      employees
        .filter((e) => e.joinDate <= to && (!e.resignDate || e.resignDate > from))
        .map((e) => recapBetween(e.id, from, to)),
    150,
  );
}

export function getEmployeeRange(employeeId: string, from: string, to: string) {
  return mockRequest(() => ({
    days: employeeRange(employeeId, from, to),
    recap: recapBetween(employeeId, from, to),
  }));
}

export function getEmployeeMonth(employeeId: string, monthKey: string) {
  return mockRequest(() => ({
    days: employeeMonth(employeeId, monthKey),
    recap: recapFor(employeeId, monthKey),
  }));
}

export function listLockedMonths() {
  return mockRequest(() => [...lockedMonths].sort());
}

export function setMonthLock(monthKey: string, locked: boolean) {
  return mockRequest(() => {
    if (monthKey > monthKeyAt(0)) fail("You can only lock past or current periods.");
    if (locked) lockedMonths.add(monthKey);
    else lockedMonths.delete(monthKey);
    bumpVersion();
  });
}

// Corrections
export function listCorrections() {
  return mockRequest(() => correctionRequests);
}

export function createCorrection(
  input: {
    employeeId: string;
    date: string;
    clockIn: string | null;
    clockOut: string | null;
    reason: string;
    category: CorrectionRequest["category"];
  },
  by: string,
) {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (input.date > day(0)) fail("Corrections can only be filed for today or earlier.");
    if (lockedMonths.has(input.date.slice(0, 7))) fail("This period is locked for payroll.");
    if (!validTime(input.clockIn) || !validTime(input.clockOut))
      fail("Use the 24-hour format, for example 08:05.");
    if (!input.clockIn && !input.clockOut) fail("Enter at least one time.");
    if (!input.reason.trim()) fail("Add a reason.");
    const rec = deriveRecord(e, input.date);
    const hhmm = (iso?: string) => (iso ? new Date(iso).toTimeString().slice(0, 5) : null);
    const req: CorrectionRequest = {
      id: newId("cor"),
      employeeId: e.id,
      date: input.date,
      originalIn: hhmm(rec.clockIn?.at),
      originalOut: hhmm(rec.clockOut?.at),
      clockIn: input.clockIn,
      clockOut: input.clockOut,
      reason: input.reason.trim(),
      category: input.category,
      attachmentName: null,
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: approvalLine(e.id).map((approverId) => ({ approverId, status: "waiting" as const })),
      filedBy: by,
    };
    // Talenta: an admin's request on the employee's behalf is approved at once;
    // the employee's own request goes through their approval line.
    if (by !== e.id && accounts.some((a) => a.employeeId === by)) {
      approveAllSteps(req.steps, by, "Filed by HR on the employee's behalf");
      req.status = "approved";
      correctionRequests.unshift(req);
      applyCorrection(req, by);
    } else correctionRequests.unshift(req);
    bumpVersion();
    return req;
  });
}

export function decideCorrection(id: string, by: string, decision: Decision, note?: string) {
  return mockRequest(() => {
    const r = must(
      correctionRequests.find((x) => x.id === id),
      "Request",
    );
    const turn = r.steps.find((s) => s.status === "waiting")?.approverId;
    if (turn !== by && !accounts.some((a) => a.employeeId === by && a.role === "super-admin"))
      fail("Only the approver whose turn it is, or a Super Admin, can decide on this request.");
    adminDecide(r, by, decision, note);
    if (r.status === "approved") applyCorrection(r, by);
    bumpVersion();
  });
}

// ── Live attendance ────────────────────────────────────────────────────────

export interface LiveEvent {
  id: string;
  employeeId: string;
  kind: "Clock in" | "Clock out";
  at: string;
  date: string;
  shiftCode: string;
  status: AttendanceRecord["status"];
  lateMinutes: number;
  punch: NonNullable<AttendanceRecord["clockIn"]>;
}

/** A site's attendance area: its pin, radius and face threshold. */
export interface SiteArea {
  branchId: string;
  name: string;
  lat: number;
  lng: number;
  checks: SiteChecks;
}

function siteAreas(): SiteArea[] {
  return branches.map((b) => ({
    branchId: b.id,
    name: b.name,
    ...siteCenter(b.id),
    checks: checksFor(b.id),
  }));
}

export function liveAttendance() {
  return mockRequest(() => {
    const events: LiveEvent[] = todaysPunches().map(({ record, kind, punch }) => ({
      id: `${record.id}|${kind}`,
      employeeId: record.employeeId,
      kind,
      at: punch.at,
      date: record.date,
      shiftCode: record.shiftCode,
      status: record.status,
      lateMinutes: record.lateMinutes,
      punch,
    }));
    const records = attendanceForDate(day(0));
    return {
      events,
      records,
      /** Days with a punch outside the area waiting for HR, oldest first. */
      queue: pendingReviews(),
      sites: siteAreas(),
      /** The attendance clock the feed was built at. */
      generatedAt: attendanceNow().toISOString(),
    };
  }, 200);
}

/** Every site's attendance area. */
export function listSiteAreas() {
  return mockRequest(siteAreas);
}

/** Pass thresholds for the selfie checks at a site. */
export function siteChecks(branchId: string) {
  return mockRequest(() => checksFor(branchId));
}

/** Who decides on a flagged clock-in: the employee's approval line, or a Super Admin. */
export function clockInApprovers(employeeId: string): string[] {
  return approvalLine(employeeId);
}

export function canReviewClockIn(employeeId: string, by: string): boolean {
  return (
    accounts.some((a) => a.employeeId === by && a.role === "super-admin") ||
    approvalLine(employeeId).includes(by)
  );
}

/**
 * Decision on a day whose clock-in or clock-out was outside the area. It
 * covers the whole attendance; rejecting needs a reason the employee sees.
 */
export function reviewClockIn(
  employeeId: string,
  date: string,
  decision: "accepted" | "rejected",
  note: string,
  by: string,
) {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    const rec = deriveRecord(e, date);
    if (!rec.review) fail("This attendance doesn't need a review.");
    if (rec.review.status !== "pending") fail("This attendance has already been reviewed.");
    if (decision === "rejected" && !note.trim()) fail("Add a reason so the employee knows why.");
    // Talenta's live attendance request: the employee's approval line decides;
    // a Super Admin can decide on their behalf.
    if (!canReviewClockIn(e.id, by))
      fail("Only the employee's approvers or a Super Admin can decide on this attendance.");
    decideReview(e.id, date, decision, note.trim() || null, by);
    return deriveRecord(e, date);
  });
}

// ── Schedules ──────────────────────────────────────────────────────────────

export function listShifts() {
  return mockRequest(() =>
    shifts
      .filter((s) => !s.custom)
      .map((s) => ({
        ...s,
        employeesToday: employees.filter((e) => e.active && shiftCodeFor(e, day(0)) === s.code)
          .length,
      })),
  );
}

export function createShift(input: Omit<Shift, "kind" | "active">) {
  return mockRequest(() => {
    const code = input.code.trim().toUpperCase();
    if (!/^[A-Z0-9]{1,5}$/.test(code)) fail("Use up to 5 letters or digits for the code.");
    if (shifts.some((s) => s.code === code)) fail(`A shift with code ${code} already exists.`);
    if (!input.name.trim()) fail("Enter a shift name.");
    if (!validTime(input.start) || !validTime(input.end))
      fail("Use the 24-hour format, for example 07:00.");
    if (input.start === input.end) fail("Start and end can't be the same.");
    const s: Shift = { ...input, code, name: input.name.trim(), kind: "work", active: true };
    shifts.splice(shifts.length - 2, 0, s);
    bumpVersion();
    return s;
  });
}

export function setShiftActive(code: string, active: boolean) {
  return mockRequest(() => {
    const s = must(shiftByCode(code), "Shift");
    if (s.kind !== "work") fail("System shifts can't be deactivated.");
    const inUse = employees.some(
      (e) => e.active && dateRange(day(0), day(13)).some((d) => shiftCodeFor(e, d) === code),
    );
    if (!active && inUse)
      fail("This shift is rostered in the next two weeks. Reassign those days first.");
    s.active = active;
    bumpVersion();
  });
}

export function listPatterns() {
  return mockRequest(() =>
    patterns.map((p) => ({
      ...p,
      employees: employees.filter((e) => e.active && e.scheduleId === p.id).length,
      sites: [
        ...new Set(
          employees.filter((e) => e.active && e.scheduleId === p.id).map((e) => e.branchId),
        ),
      ],
    })),
  );
}

export interface RosterRow {
  employeeId: string;
  departmentId: string;
  scheduleId: string;
  cells: { date: string; code: string; overridden: boolean; timeOff: string | null }[];
}

export function getRoster(branchId: string, from: string, days = 7) {
  return mockRequest(() => {
    const dates = dateRange(from, ymdAdd(from, days - 1));
    const rows: RosterRow[] = employees
      .filter((e) => e.branchId === branchId && e.active)
      .map((e) => ({
        employeeId: e.id,
        departmentId: e.departmentId,
        scheduleId: e.scheduleId,
        cells: dates.map((d) => {
          const leave = leaveOn(e.id, d);
          return {
            date: d,
            code: shiftCodeFor(e, d),
            overridden: rosterOverrides.has(`${e.id}|${d}`),
            timeOff: leave ? (policyById(leave.policyId)?.code ?? null) : null,
          };
        }),
      }));
    return { dates, rows };
  }, 120);
}

function ymdAdd(date: string, n: number) {
  const d = parseYmd(date);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function assignRoster(employeeIds: string[], dates: string[], code: string, by: string) {
  const s = must(shiftByCode(code), "Shift");
  if (!s.active) fail("This shift is inactive.");
  if (!employeeIds.length || !dates.length) fail("Pick at least one employee and one date.");
  let n = 0;
  for (const id of employeeIds) {
    for (const d of dates) {
      if (d < day(0)) continue;
      if (attendanceOverrides.has(`${id}|${d}`)) continue;
      setRosterShift(id, d, code, by, "Assigned in scheduler");
      n++;
    }
  }
  if (!n) fail("Past dates keep the shift they were worked on. Pick today or a later date.");
  return n;
}

export function assignShift(employeeIds: string[], dates: string[], code: string, by: string) {
  return mockRequest(() => assignRoster(employeeIds, dates, code, by));
}

/** Hours typed in by HR (e.g. a livestream slot), for the ticked days. */
export function assignCustomShift(
  employeeIds: string[],
  dates: string[],
  start: string,
  end: string,
  by: string,
) {
  return mockRequest(() => {
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!hhmm.test(start) || !hhmm.test(end)) fail("Enter the start and end time.");
    let span = toMin(end) - toMin(start);
    if (span <= 0) span += 1440;
    if (span < 60) fail("A shift is at least 1 hour.");
    if (span > 12 * 60) fail("A shift is at most 12 hours.");
    return assignRoster(employeeIds, dates, customShift(start, end).code, by);
  });
}

export function listShiftChanges() {
  return mockRequest(() => shiftChangeRequests);
}

export function createShiftChange(
  input: {
    employeeId: string;
    date: string;
    toShift: string;
    reason: string;
    swapWithId: string | null;
  },
  by: string,
  /** HR changing someone's shift on their behalf: approved at once (Talenta). */
  opts?: { approveNow?: boolean },
) {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (input.date < day(0)) fail("Shift changes can only be requested for today or later.");
    const from = shiftCodeFor(e, input.date);
    if (from === input.toShift) fail("The employee is already on that shift.");
    if (!input.reason.trim()) fail("Add a reason.");
    const req: ShiftChangeRequest = {
      id: newId("scr"),
      employeeId: e.id,
      date: input.date,
      fromShift: from,
      toShift: input.toShift,
      reason: input.reason.trim(),
      swapWithId: input.swapWithId,
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: approvalLine(e.id).map((approverId) => ({ approverId, status: "waiting" as const })),
      filedBy: by,
    };
    if (opts?.approveNow) {
      const now = new Date().toISOString();
      req.status = "approved";
      req.steps = [{ approverId: by, status: "approved", actedAt: now, note: "Changed by HR" }];
    }
    shiftChangeRequests.unshift(req);
    if (req.status === "approved") applyShiftChange(req, by);
    bumpVersion();
    return req;
  });
}

export function decideShiftChange(id: string, by: string, decision: Decision, note?: string) {
  return mockRequest(() => {
    const r = must(
      shiftChangeRequests.find((x) => x.id === id),
      "Request",
    );
    adminDecide(r, by, decision, note);
    if (r.status === "approved") applyShiftChange(r, by);
    bumpVersion();
  });
}

// ── Overtime ───────────────────────────────────────────────────────────────

export interface OvertimeRow extends OvertimeRequest {
  amount: number;
  hourlyRate: number;
}

export function listOvertime() {
  return mockRequest(() =>
    overtimeRequests.map((r): OvertimeRow => {
      const c = calcOvertime(employeeById(r.employeeId)!, r.date, r.minutes, r.dayType);
      // Overtime taken as leave isn't paid.
      const amount = r.compensation === "Overtime leave" ? 0 : c.total;
      return { ...r, amount, hourlyRate: c.hourlyRate };
    }),
  );
}

export function getOvertime(id: string) {
  return mockRequest(() => {
    const r = must(
      overtimeRequests.find((x) => x.id === id),
      "Overtime request",
    );
    const e = employeeById(r.employeeId)!;
    return {
      request: r,
      calc: calcOvertime(e, r.date, r.minutes, r.dayType),
      limits: limitCheck(e, r.date, r.minutes, r.dayType, r.id),
      history: overtimeHistoryOf(e.id, r.id),
    };
  });
}

export interface OvertimeHistory {
  /** First day counted (the start of the month two months back). */
  since: string;
  submitted: number;
  approved: number;
  rejected: number;
  approvedMinutes: number;
  /** Approved overtime paid out (overtime taken as leave isn't paid). */
  approvedPay: number;
  thisMonthMinutes: number;
  recent: (OvertimeRequest & { amount: number })[];
}

/**
 * The employee's other overtime requests, for the approver: how often they
 * ask, how much was approved and paid, and the latest few.
 */
function overtimeHistoryOf(employeeId: string, excludeId: string): OvertimeHistory {
  const e = employeeById(employeeId)!;
  const since = `${monthKeyAt(-2)}-01`;
  const thisMonth = monthKeyAt(0);
  const amountOf = (x: OvertimeRequest) =>
    x.compensation === "Overtime leave" ? 0 : calcOvertime(e, x.date, x.minutes, x.dayType).total;
  const mine = overtimeRequests.filter((x) => x.employeeId === employeeId && x.id !== excludeId);
  const inPeriod = mine.filter((x) => x.date >= since);
  const approved = inPeriod.filter((x) => x.status === "approved");
  return {
    since,
    submitted: inPeriod.length,
    approved: approved.length,
    rejected: inPeriod.filter((x) => x.status === "rejected").length,
    approvedMinutes: approved.reduce((t, x) => t + x.minutes, 0),
    approvedPay: approved.reduce((t, x) => t + amountOf(x), 0),
    thisMonthMinutes: approved
      .filter((x) => x.date.startsWith(thisMonth))
      .reduce((t, x) => t + x.minutes, 0),
    recent: [...mine]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5)
      .map((x) => ({ ...x, amount: amountOf(x) })),
  };
}

/** Synchronous calculation preview for the request form. */
export function previewOvertime(
  employeeId: string,
  date: string,
  start: string,
  end: string,
  breakMinutes: number,
) {
  const e = employeeById(employeeId);
  if (!e || !date || !validTime(start) || !validTime(end) || !start || !end) return null;
  let gross = toMin(end) - toMin(start);
  if (gross <= 0) gross += 1440;
  const minutes = Math.max(0, gross - breakMinutes);
  const dayType = dayTypeFor(e, date);
  const shift = shiftFor(e, date);
  return {
    minutes,
    dayType,
    shift,
    calc: calcOvertime(e, date, minutes, dayType),
    limits: limitCheck(e, date, minutes, dayType),
  };
}

export interface OvertimeInput {
  employeeId: string;
  date: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  reason: string;
  approveNow: boolean;
  /**
   * Talenta's admin form books overtime before and/or after the shift, so the
   * worked minutes aren't simply end minus start. Set it to override.
   */
  minutes?: number;
  compensation?: OvertimeRequest["compensation"];
  attachmentName?: string | null;
}

export function createOvertime(input: OvertimeInput, by: string) {
  return mockRequest(() => {
    const base = previewOvertime(
      input.employeeId,
      input.date,
      input.startTime,
      input.endTime,
      input.breakMinutes,
    );
    if (!base) fail("Fill in the employee, date and times.");
    const emp = employeeById(input.employeeId)!;
    const p =
      input.minutes === undefined
        ? base
        : {
            ...base,
            minutes: input.minutes,
            calc: calcOvertime(emp, input.date, input.minutes, base.dayType),
            limits: limitCheck(emp, input.date, input.minutes, base.dayType),
          };
    const compensation = input.compensation ?? "Paid overtime";
    if (compensation === "Overtime leave" && overtimeLeaveDays(p.minutes) === 0)
      fail("Overtime leave needs at least 4 hours; every 4 hours becomes half a day of leave.");
    if (p.minutes < 30) fail("Overtime must be at least 30 minutes.");
    if (p.dayType !== "Workday" && p.minutes > 11 * 60)
      fail("Rest-day overtime is capped at 11 hours.");
    if (!input.reason.trim()) fail("Add the reason for the overtime.");
    if (lockedMonths.has(input.date.slice(0, 7)))
      fail("This period is locked for payroll. Overtime for it can't be added.");
    if (
      overtimeRequests.some(
        (r) =>
          r.employeeId === input.employeeId &&
          r.date === input.date &&
          (r.status === "pending" || r.status === "approved"),
      )
    )
      fail("This employee already has overtime on that date.");
    const steps = approvalLine(input.employeeId).map((approverId) => ({
      approverId,
      status: "waiting" as const,
    }));
    const req: OvertimeRequest = {
      id: newId("ot"),
      employeeId: input.employeeId,
      date: input.date,
      dayType: p.dayType,
      startTime: input.startTime,
      endTime: input.endTime,
      breakMinutes: input.breakMinutes,
      minutes: p.minutes,
      reason: input.reason.trim(),
      compensation,
      attachmentName: input.attachmentName ?? null,
      planId: null,
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps,
      filedBy: by,
    };
    if (input.approveNow) {
      approveAllSteps(req.steps, by, "Requested by admin");
      req.status = "approved";
    }
    overtimeRequests.unshift(req);
    afterOvertimeDecision(req, by);
    bumpVersion();
    if (req.status === "approved") bumpInputs(employeeById(req.employeeId)!.entityId);
    return req;
  });
}

export function decideOvertime(id: string, by: string, decision: Decision, note?: string) {
  return mockRequest(() => {
    const r = must(
      overtimeRequests.find((x) => x.id === id),
      "Overtime request",
    );
    adminDecide(r, by, decision, note);
    afterOvertimeDecision(r, by);
    bumpVersion();
    if (r.status === "approved") bumpInputs(employeeById(r.employeeId)!.entityId);
  });
}

export function cancelOvertime(id: string) {
  return mockRequest(() => {
    const r = must(
      overtimeRequests.find((x) => x.id === id),
      "Overtime request",
    );
    if (r.status !== "pending") fail("Only requests waiting for approval can be cancelled.");
    r.status = "cancelled";
    bumpVersion();
  });
}

export function listPlans() {
  return mockRequest(() => overtimePlans);
}

export function createPlan(
  input: {
    name: string;
    date: string;
    branchId: string;
    startTime: string;
    minutes: number;
    employeeIds: string[];
    reason: string;
    /** Per-employee planned minutes (Talenta plans each row); falls back to `minutes`. */
    minutesByEmployee?: Record<string, number>;
    /** Up to 5 people told about the plan. */
    notifyIds?: string[];
  },
  by: string,
) {
  return mockRequest(() => {
    const planned = (id: string) => input.minutesByEmployee?.[id] ?? input.minutes;
    if (!input.name.trim()) fail("Name the plan.");
    if (input.date < day(0)) fail("Plans are for today or later.");
    if (!input.employeeIds.length) fail("Add at least one employee.");
    if (input.employeeIds.length > 500) fail("A plan can have at most 500 employees.");
    if ((input.notifyIds?.length ?? 0) > 5) fail("Send the plan to at most 5 people.");
    if (input.employeeIds.some((id) => planned(id) < 30 || planned(id) > 240))
      fail("Planned overtime must be between 30 minutes and 4 hours for each employee.");
    if (!validTime(input.startTime)) fail("Use the 24-hour format, for example 15:30.");
    const plan: OvertimePlan = {
      id: newId("otp"),
      name: input.name.trim(),
      date: input.date,
      branchId: input.branchId,
      startTime: input.startTime,
      minutes: input.minutes,
      employeeIds: input.employeeIds,
      reason: input.reason.trim(),
      createdBy: by,
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: approvalLine(by).map((approverId) => ({ approverId, status: "waiting" as const })),
      claims: Object.fromEntries(input.employeeIds.map((id) => [id, "Not yet claimed" as const])),
      minutesByEmployee: input.minutesByEmployee,
      notifyIds: input.notifyIds,
    };
    overtimePlans.unshift(plan);
    bumpVersion();
    return plan;
  });
}

export function decidePlan(id: string, by: string, decision: Decision, note?: string) {
  return mockRequest(() => {
    const p = must(
      overtimePlans.find((x) => x.id === id),
      "Overtime plan",
    );
    adminDecide(p, by, decision, note);
    bumpVersion();
  });
}

export function cancelPlanAssignment(planId: string, employeeId: string) {
  return mockRequest(() => {
    const p = must(
      overtimePlans.find((x) => x.id === planId),
      "Overtime plan",
    );
    // Talenta: only assignments not yet claimed, or whose claim was rejected.
    const claim = p.claims[employeeId];
    if (claim && claim !== "Not yet claimed" && claim !== "Rejected")
      fail("Claimed overtime can't be cancelled from the plan.");
    p.employeeIds = p.employeeIds.filter((x) => x !== employeeId);
    delete p.claims[employeeId];
    if (!p.employeeIds.length) p.status = "cancelled";
    bumpVersion();
  });
}

export interface OvertimeMonthRow {
  employeeId: string;
  requests: number;
  workdayHours: number;
  restDayHours: number;
  holidayHours: number;
  hours: number;
  amount: number;
  maxWeekHours: number;
}

function overtimeMonth(monthKey: string): OvertimeMonthRow[] {
  const map = new Map<string, OvertimeMonthRow & { weeks: Map<string, number> }>();
  for (const r of overtimeRequests) {
    if (r.status !== "approved" || !r.date.startsWith(monthKey)) continue;
    const e = employeeById(r.employeeId);
    if (!e) continue;
    const row = map.get(r.employeeId) ?? {
      employeeId: r.employeeId,
      requests: 0,
      workdayHours: 0,
      restDayHours: 0,
      holidayHours: 0,
      hours: 0,
      amount: 0,
      maxWeekHours: 0,
      weeks: new Map(),
    };
    const h = r.minutes / 60;
    row.requests++;
    row.hours += h;
    if (r.dayType === "Workday") {
      row.workdayHours += h;
      const d = parseYmd(r.date);
      const wk = `${d.getFullYear()}-${Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / (7 * 86_400_000))}`;
      row.weeks.set(wk, (row.weeks.get(wk) ?? 0) + h);
    } else if (r.dayType === "Rest day") row.restDayHours += h;
    else row.holidayHours += h;
    if (r.compensation !== "Overtime leave")
      row.amount += calcOvertime(e, r.date, r.minutes, r.dayType).total;
    map.set(r.employeeId, row);
  }
  return [...map.values()].map(({ weeks, ...row }) => ({
    ...row,
    hours: round1(row.hours),
    workdayHours: round1(row.workdayHours),
    restDayHours: round1(row.restDayHours),
    holidayHours: round1(row.holidayHours),
    maxWeekHours: round1(Math.max(0, ...weeks.values())),
  }));
}

export function listOvertimeMonth(monthKey: string) {
  return mockRequest(() => overtimeMonth(monthKey));
}

// ── Time off ───────────────────────────────────────────────────────────────

export function listLeavePolicies() {
  return mockRequest(() =>
    leavePolicies.map((p) => ({
      ...p,
      requestsThisYear: leaveRequests.filter(
        (r) =>
          r.policyId === p.id &&
          r.startDate >= `${today().getFullYear()}-01-01` &&
          r.status === "approved",
      ).length,
    })),
  );
}

export function listLeaveRequests() {
  return mockRequest(() => leaveRequests);
}

export interface BalanceRow {
  employeeId: string;
  eligibleFrom: string;
  eligible: boolean;
  entitlement: number;
  carriedOver: number;
  carryExpired: number;
  adjustments: number;
  taken: number;
  /** Cuti bersama days included in `taken`. */
  collective: number;
  pending: number;
  remaining: number;
  carryForwardNext: number;
  sickDays: number;
}

export function listBalances() {
  return mockRequest(
    () =>
      employees
        .filter((e) => e.active)
        .map((e): BalanceRow => {
          const b = annualBalance(e.id);
          return {
            employeeId: e.id,
            eligibleFrom: b.eligibleFrom,
            eligible: b.eligible,
            entitlement: b.entitlement,
            carriedOver: b.carriedOver,
            carryExpired: b.carryExpired,
            adjustments: b.adjustments,
            // Carry-forward days used count as taken, so Beginning − Taken − Expired = Remaining.
            taken: b.taken + b.carryUsed,
            collective: b.collective,
            pending: b.pending,
            remaining: b.remaining,
            carryForwardNext: b.carryForwardNext,
            sickDays: policyUsage(e.id, policyById("lp-sick")!).used,
          };
        }),
    150,
  );
}

/**
 * What one time off request does to the employee's balance, in the same
 * three steps for every policy and status: before, this request, after.
 * - Annual leave: the annual balance (approved days are already deducted).
 * - Monthly or once-in-employment allowances: what's left of the allowance.
 * - Per-event allowances (marriage, maternity…): the allowance for the event.
 * - No fixed limit (sick, unpaid): days taken this year instead of a balance.
 */
export interface RequestBalance {
  kind: "balance" | "allowance" | "event" | "open";
  /** Days available before this request (null for "open"). */
  before: number | null;
  days: number;
  /** Days left once this request counts (null for "open"). */
  after: number | null;
  /** Whether this request takes days: approved, or will on approval. */
  deducts: boolean;
  /** Annual leave in other requests still waiting. */
  otherPending: number;
  /** Allowance text for per-event and open policies. */
  limit: number | null;
  period: "year" | "month" | "event" | "employment";
  /** Days of this policy taken this year, this request included when approved ("open"). */
  takenThisYear: number;
  /** Leave year the request falls in (annual leave is a balance per calendar year). */
  year: string;
}

export function getRequestBalance(requestId: string) {
  return mockRequest((): RequestBalance => {
    const r = must(
      leaveRequests.find((x) => x.id === requestId),
      "Time off request",
    );
    const p = must(policyById(r.policyId), "Policy");
    const taken = r.status === "approved";
    const counts = taken || r.status === "pending";
    const base = {
      days: r.days,
      deducts: counts,
      otherPending: 0,
      limit: p.entitlement,
      period: p.period,
      takenThisYear: 0,
      year: r.startDate.slice(0, 4),
    };
    if (p.tracksBalance && base.year !== String(today().getFullYear())) {
      // Another year (usually next January): that year's entitlement plus what
      // carries forward, less the other leave already booked in it.
      const b = annualBalance(r.employeeId);
      const yStart = `${base.year}-01-01`;
      const m = parseYmd(b.eligibleFrom).getMonth();
      const entitlement =
        b.eligibleFrom <= yStart
          ? 12
          : b.eligibleFrom.slice(0, 4) === base.year
            ? Math.floor((12 * (12 - m)) / 12)
            : 0;
      const sameYear = leaveRequests.filter(
        (x) =>
          x.employeeId === r.employeeId &&
          x.policyId === r.policyId &&
          x.id !== r.id &&
          x.startDate.startsWith(base.year),
      );
      const sum = (s: string) =>
        sameYear.filter((x) => x.status === s).reduce((t, x) => t + x.days, 0);
      const before = Math.max(0, entitlement + b.carryForwardNext - sum("approved"));
      return {
        ...base,
        kind: "balance",
        before,
        after: counts ? Math.max(0, before - r.days) : before,
        otherPending: sum("pending"),
      };
    }
    if (p.tracksBalance) {
      const b = annualBalance(r.employeeId);
      const before = taken ? b.remaining + r.days : b.remaining;
      return {
        ...base,
        kind: "balance",
        before,
        after: r.status === "pending" ? before - r.days : b.remaining,
        otherPending: Math.max(0, b.pending - (r.status === "pending" ? r.days : 0)),
      };
    }
    const u = policyUsage(r.employeeId, p);
    if (p.entitlement === null)
      return {
        ...base,
        kind: "open",
        before: null,
        after: null,
        takenThisYear: u.used + (r.status === "pending" ? r.days : 0),
      };
    if (p.period === "event")
      return {
        ...base,
        kind: "event",
        before: p.entitlement,
        after: counts ? Math.max(0, p.entitlement - r.days) : p.entitlement,
      };
    const before = Math.max(0, p.entitlement - (u.used - (taken ? r.days : 0)));
    return {
      ...base,
      kind: "allowance",
      before,
      after: counts ? Math.max(0, before - r.days) : before,
    };
  });
}

function balancesFor(employeeId: string) {
  const e = must(employeeById(employeeId), "Employee");
  const annual = annualBalance(e.id);
  const others = leavePolicies
    .filter((p) => p.id !== "lp-annual" && (!p.gender || p.gender === e.gender))
    .map((p) => ({ policy: p, ...policyUsage(e.id, p) }));
  return { annual, others };
}

export function getBalanceDetail(employeeId: string) {
  return mockRequest(() => balancesFor(employeeId));
}

export interface LeaveInput {
  employeeId: string;
  policyId: string;
  startDate: string;
  endDate: string;
  halfDay: "morning" | "afternoon" | null;
  reason: string;
  delegateId: string | null;
  attachmentName: string | null;
  approveNow: boolean;
}

/** Synchronous check used by the request form. */
export function previewLeave(
  employeeId: string,
  policyId: string,
  start: string,
  end: string,
  halfDay: boolean,
) {
  const e = employeeById(employeeId);
  const p = policyById(policyId);
  if (!e || !p || !start || !end || end < start) return null;
  const days = countLeaveDays(e, p, start, end, halfDay);
  let available: number | null = null;
  if (p.tracksBalance) {
    const b = annualBalance(e.id);
    available = b.remaining - b.pending;
  } else if (p.entitlement !== null) {
    const u = policyUsage(e.id, p);
    available =
      p.period === "year"
        ? null
        : p.period === "month" || p.period === "employment"
          ? p.entitlement - u.used - u.pending
          : p.entitlement;
  }
  const overlap = leaveRequests.find(
    (r) =>
      r.employeeId === e.id &&
      (r.status === "pending" || r.status === "approved") &&
      !(end < r.startDate || start > r.endDate),
  );
  return {
    days,
    available,
    afterRequest: available === null ? null : available - days,
    enough: available === null || available - days >= 0,
    overlap: overlap ?? null,
    overMax: p.maxPerRequest !== null && days > p.maxPerRequest,
  };
}

export function createLeaveRequest(input: LeaveInput, by: string) {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    const p = must(policyById(input.policyId), "Policy");
    if (p.gender && p.gender !== e.gender)
      fail(`${p.name} applies to ${p.gender.toLowerCase()} employees only.`);
    const pv = previewLeave(e.id, p.id, input.startDate, input.endDate, !!input.halfDay);
    if (!pv) fail("Pick valid dates.");
    if (pv.days <= 0) fail("These dates fall on days off. Pick working days.");
    if (pv.overlap) fail("This overlaps another request for the same employee.");
    if (pv.overMax) fail(`${p.name} allows at most ${p.maxPerRequest} days per request.`);
    if (!pv.enough)
      fail(`Not enough balance: ${pv.available} days available, ${pv.days} requested.`);
    if (p.attachment === "required" && !input.attachmentName)
      fail(`${p.name} needs a supporting document.`);
    if (!input.reason.trim()) fail("Add a reason.");
    const req: LeaveRequest = {
      id: newId("lv"),
      employeeId: e.id,
      policyId: p.id,
      startDate: input.startDate,
      endDate: input.endDate,
      days: pv.days,
      halfDay: input.halfDay,
      reason: input.reason.trim(),
      delegateId: input.delegateId,
      attachmentName: input.attachmentName,
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: approvalLine(e.id).map((approverId) => ({ approverId, status: "waiting" as const })),
      filedBy: by,
    };
    if (input.approveNow) {
      approveAllSteps(req.steps, by, "Filed and approved by HR");
      req.status = "approved";
    }
    leaveRequests.unshift(req);
    bumpVersion();
    return req;
  });
}

export function decideLeave(id: string, by: string, decision: Decision, note?: string) {
  return mockRequest(() => {
    const r = must(
      leaveRequests.find((x) => x.id === id),
      "Time off request",
    );
    adminDecide(r, by, decision, note);
    bumpVersion();
  });
}

export function cancelLeave(id: string) {
  return mockRequest(() => {
    const r = must(
      leaveRequests.find((x) => x.id === id),
      "Time off request",
    );
    if (r.status !== "pending" && !(r.status === "approved" && r.startDate > day(0)))
      fail("Only pending or upcoming requests can be cancelled.");
    r.status = "cancelled";
    bumpVersion();
  });
}

export function adjustBalance(
  input: { employeeIds: string[]; days: number; reason?: string; effectiveDate: string },
  by: string,
) {
  return mockRequest(() => {
    if (!input.employeeIds.length) fail("Pick at least one employee.");
    if (!input.days || Math.abs(input.days) > 30 || Math.round(input.days * 2) !== input.days * 2)
      fail("Enter a whole or half number of days between -30 and 30.");
    const batchId = newId("trx");
    for (const id of input.employeeIds) {
      balanceAdjustments.push({
        batchId,
        id: newId("adj"),
        employeeId: id,
        policyId: "lp-annual",
        days: input.days,
        reason: input.reason?.trim() || "Balance adjustment",
        effectiveDate: input.effectiveDate,
        by,
        at: new Date().toISOString(),
      });
    }
    bumpVersion();
    return input.employeeIds.length;
  });
}

export function listAdjustments() {
  return mockRequest(() => [...balanceAdjustments].sort((a, b) => b.at.localeCompare(a.at)));
}

export interface OffEntry {
  employeeId: string;
  requestId: string;
  policyId: string;
  policyName: string;
  code: string;
  color: string;
  startDate: string;
  endDate: string;
  days: number;
}

function offBetween(from: string, to: string): OffEntry[] {
  return leaveRequests
    .filter((r) => r.status === "approved" && r.endDate >= from && r.startDate <= to)
    .map((r) => {
      const p = policyById(r.policyId)!;
      return {
        employeeId: r.employeeId,
        requestId: r.id,
        policyId: p.id,
        policyName: p.name,
        code: p.code,
        color: p.color,
        startDate: r.startDate,
        endDate: r.endDate,
        days: r.days,
      };
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function listWhosOff(from: string, to: string) {
  return mockRequest(() => offBetween(from, to));
}

// ── Calendar ───────────────────────────────────────────────────────────────

export interface CalendarOff extends OffEntry {
  /** Dates in the requested range the employee is actually away (skips their rest days for workday-counted leave). */
  dates: string[];
}

export function listCalendar(from: string, to: string) {
  return mockRequest(() => {
    const off: CalendarOff[] = offBetween(from, to).map((o) => {
      const e = employeeById(o.employeeId);
      const byCalendar = policyById(o.policyId)?.countBy === "calendar";
      const lo = o.startDate > from ? o.startDate : from;
      const hi = o.endDate < to ? o.endDate : to;
      const dates = e
        ? dateRange(lo, hi).filter((d) => byCalendar || shiftFor(e, d).kind === "work")
        : [];
      return { ...o, dates };
    });
    return { events: eventsBetween(from, to), off: off.filter((o) => o.dates.length > 0) };
  });
}

export function createEvent(
  input: {
    name: string;
    date: string;
    endDate: string;
    kind: CalendarEvent["kind"];
    branchIds: string[] | null;
    note: string;
    /** Collective leave (cuti bersama): deducts annual leave. Defaults to true. */
    deductsLeave?: boolean;
    /** Company events only: "09:00–11:00". */
    time?: string;
  },
  by: string,
) {
  return mockRequest(() => {
    if (!input.name.trim()) fail("Name the event.");
    if (input.name.length > 60) fail("Keep the name under 60 characters.");
    if (!input.date || input.endDate < input.date)
      fail("The end date must be on or after the start date.");
    if (input.kind === "national") fail("National holidays come from the government calendar.");
    const ev: CalendarEvent = {
      id: newId("evt"),
      name: input.name.trim(),
      date: input.date,
      endDate: input.endDate || input.date,
      kind: input.kind,
      branchIds: input.branchIds?.length ? input.branchIds : null,
      note: input.note.trim() || undefined,
      createdBy: by,
      ...(input.kind === "collective" ? { deductsLeave: input.deductsLeave ?? true } : {}),
      ...(input.kind === "event" && input.time ? { time: input.time } : {}),
    };
    calendarEvents.push(ev);
    calendarEvents.sort((a, b) => a.date.localeCompare(b.date));
    bumpVersion();
    return ev;
  });
}

export function deleteEvent(id: string) {
  return mockRequest(() => {
    const i = calendarEvents.findIndex((e) => e.id === id);
    if (i < 0) fail("Event not found.");
    if (calendarEvents[i]!.kind === "national") fail("National holidays can't be deleted.");
    calendarEvents.splice(i, 1);
    bumpVersion();
  });
}

// ── Reads for other modules ────────────────────────────────────────────────

export interface AttendanceSummary {
  date: string;
  scheduled: number;
  present: number;
  onTime: number;
  late: number;
  earlyOut: number;
  absent: number;
  notClockedInYet: number;
  timeOff: number;
  dayOff: number;
  holiday: number;
  /** Flagged clock-ins waiting for HR review. */
  needsReview: number;
  attendanceRate: number;
}

function summarize(records: AttendanceRecord[], date: string): AttendanceSummary {
  const s: AttendanceSummary = {
    date,
    scheduled: 0,
    present: 0,
    onTime: 0,
    late: 0,
    earlyOut: 0,
    absent: 0,
    notClockedInYet: 0,
    timeOff: 0,
    dayOff: 0,
    holiday: 0,
    needsReview: 0,
    attendanceRate: 0,
  };
  for (const r of records) {
    if (r.status === "Day off") s.dayOff++;
    else if (r.status === "Holiday") s.holiday++;
    else {
      s.scheduled++;
      if (r.status === "Time off") s.timeOff++;
      else if (r.status === "Absent") s.absent++;
      else if (r.status === "Not clocked in" || r.status === "Scheduled") s.notClockedInYet++;
      if (r.clockIn) s.present++;
      if (r.status === "On time") s.onTime++;
      if (r.status === "Late") s.late++;
      if (r.status === "Early out") s.earlyOut++;
    }
  }
  const expected = s.scheduled - s.timeOff - s.notClockedInYet;
  s.attendanceRate = expected > 0 ? Math.round((s.present / expected) * 1000) / 10 : 100;
  return s;
}

/** Today's attendance counts for the given companies (all companies when empty). */
export function attendanceSummaryToday(entityIds: string[] = []) {
  return mockRequest(() => {
    const list = entityIds.length
      ? employees.filter((e) => entityIds.includes(e.entityId))
      : employees;
    const s = summarize(attendanceForDate(day(0), list), day(0));
    s.needsReview = pendingReviews(list).length;
    return s;
  });
}

/** Approved time off overlapping a date range (inclusive). */
export function whosOff(fromDate: string, toDate: string) {
  return mockRequest(() => offBetween(fromDate, toDate));
}

/** Next public and company holidays from today. */
export function upcomingHolidays(n = 5) {
  return mockRequest(() => nextHolidays(n));
}

/** One employee's attendance for a month (`YYYY-MM`): daily rows and a recap. */
export function employeeAttendance(employeeId: string, month: string) {
  return mockRequest(() => ({
    days: employeeMonth(employeeId, month),
    recap: recapFor(employeeId, month),
  }));
}

/** One employee's days and recap for any period (the profile's Time tab). */
export function employeeAttendanceBetween(employeeId: string, from: string, to: string) {
  return mockRequest(() => ({
    days: employeeRange(employeeId, from, to),
    recap: recapBetween(employeeId, from, to),
  }));
}

/** Annual leave balance (with history) and usage of every other policy. */
export function employeeTimeOffBalances(employeeId: string) {
  return mockRequest(() => balancesFor(employeeId));
}

export interface PayrollTimeInput {
  employeeId: string;
  overtimeHours: number;
  overtimePay: number;
  absentDays: number;
  lateMinutes: number;
  unpaidLeaveDays: number;
}

/**
 * Synchronous form for other mock stores. Reads the same feed Payroll's
 * engine reads, so these figures are the payslip figures: overtime from the
 * approved requests (paid with the shared calculation) and the attendance
 * recap for absence, lateness and unpaid leave.
 */
export function payrollInputsSync(monthKey: string): PayrollTimeInput[] {
  const ot = approvedOvertime(monthKey);
  const [y, m] = monthKey.split("-").map(Number);
  const first = `${monthKey}-01`;
  const last = `${monthKey}-${String(new Date(y!, m!, 0).getDate()).padStart(2, "0")}`;
  return employees
    .filter((e) => e.joinDate <= last && (!e.resignDate || e.resignDate > first))
    .map((e) => {
      const a = attendanceInput(e.id, monthKey);
      const list = ot.get(e.id) ?? [];
      return {
        employeeId: e.id,
        overtimeHours: round1(list.reduce((s, o) => s + o.hours, 0)),
        overtimePay: overtimePay(e, list).amount,
        absentDays: a.absentDays,
        lateMinutes: a.lateMinutes,
        unpaidLeaveDays: a.unpaidLeaveDays,
      };
    });
}

/** Per-employee time inputs for a payroll month: overtime, absence, lateness, unpaid leave. */
export function payrollInputs(monthKey: string) {
  return mockRequest(() => payrollInputsSync(monthKey), 200);
}

// Helpers the UI uses directly (pure lookups, no store access).
export { shiftByCode, patterns as schedulePatterns };
export function siteName(id: string) {
  return branchById(id)?.name ?? "";
}
export function sitesList() {
  return branches;
}
export function shiftOn(e: Employee, date: string) {
  return shiftFor(e, date);
}
export { fromMin, toMin };

/** Calculator: overtime pay for an employee, day type and number of hours. */
export function calcOvertimeFor(
  employeeId: string,
  dayType: import("@/mocks/time/overtime").DayType,
  hours: number,
) {
  const e = employeeById(employeeId);
  if (!e) return null;
  return calcOvertime(e, day(0), Math.round(hours * 60), dayType);
}
