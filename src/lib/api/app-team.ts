/**
 * Employee app (/app) manager views: Tim hari ini (M3), a team member's
 * profile sheet and month (M4), and the team calendar (M5). Scope is the
 * manager's direct reports (the spec's default; the next level down is a
 * later toggle). Every read checks the person is on the manager's team.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import { directReports, positionOf, siteOf } from "@/lib/api/app";
import "@/lib/api/app-inbox";
import { addDays, day, demoNowMs, parseYmd, ymd } from "@/mocks/dates";
import { employeeById, type Employee } from "@/mocks/data/employees";
import {
  attendanceForDate,
  attendanceRecord,
  employeeMonth,
  type AttendanceRecord,
} from "@/mocks/time/attendance";
import { annualBalance, leaveRequests } from "@/mocks/time/leave";
import { shiftFor } from "@/mocks/time/shifts";
import { placeOf } from "@/mocks/time/geo";
import { eventsBetween } from "@/mocks/time/holidays";

export type TeamStatus =
  "present" | "late" | "notIn" | "leave" | "absent" | "off" | "scheduled" | "review";

export interface TeamMemberDay {
  employeeId: string;
  status: TeamStatus;
  shift: { code: string; start: string; end: string } | null;
  clockIn: string | null;
  clockOut: string | null;
  lateMinutes: number;
  /** Clock-in flagged and waiting for HR. */
  flagged: boolean;
  leavePolicyId: string | null;
}

export interface TeamDay {
  date: string;
  total: number;
  counts: Record<TeamStatus, number>;
  members: TeamMemberDay[];
}

const hhmm = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

function statusOf(r: AttendanceRecord, future: boolean): TeamStatus {
  const flagged = r.clockIn?.check === "flagged" && r.clockIn.review?.status === "pending";
  if (r.status === "Time off") return "leave";
  if (r.status === "Day off" || r.status === "Holiday") return "off";
  if (future || r.status === "Scheduled") return "scheduled";
  if (flagged) return "review";
  if (r.status === "Late") return "late";
  if (r.status === "Absent") return "absent";
  if (r.clockIn) return "present";
  return "notIn";
}

function memberDay(r: AttendanceRecord, future: boolean): TeamMemberDay {
  const e = employeeById(r.employeeId)!;
  const s = shiftFor(e, r.date);
  return {
    employeeId: r.employeeId,
    status: statusOf(r, future),
    shift: s.kind === "work" ? { code: s.code, start: s.start, end: s.end } : null,
    clockIn: hhmm(r.clockIn?.at),
    clockOut: hhmm(r.clockOut?.at),
    lateMinutes: r.lateMinutes,
    flagged: r.clockIn?.check === "flagged" && r.clockIn.review?.status === "pending",
    leavePolicyId: r.timeOff?.policyId ?? null,
  };
}

const ORDER: TeamStatus[] = [
  "review",
  "late",
  "notIn",
  "absent",
  "present",
  "scheduled",
  "leave",
  "off",
];

export function teamDay(managerId: string, date = day(0)) {
  return mockRequest((): TeamDay => {
    const team = directReports(managerId);
    const future = date > day(0);
    const members = attendanceForDate(date, team, demoNowMs())
      .map((r) => memberDay(r, future))
      .sort(
        (a, b) =>
          ORDER.indexOf(a.status) - ORDER.indexOf(b.status) ||
          (a.clockIn ?? "99").localeCompare(b.clockIn ?? "99") ||
          employeeById(a.employeeId)!.fullName.localeCompare(employeeById(b.employeeId)!.fullName),
      );
    const counts = Object.fromEntries(ORDER.map((k) => [k, 0])) as Record<TeamStatus, number>;
    for (const m of members) counts[m.status] += 1;
    return { date, total: team.length, counts, members };
  });
}

function assertTeam(managerId: string, employeeId: string): Employee {
  const e = must(employeeById(employeeId), "Employee");
  if (e.managerId !== managerId) fail("Orang ini bukan anggota tim Anda.", 403);
  return e;
}

export interface TeamMemberProfile {
  employee: Employee;
  position: string;
  site: string;
  today: TeamMemberDay | null;
  /** Where today's clock-in was: the site, or a street outside it. */
  place: string | null;
  /** Shifts for the next 7 days, from today. */
  week: { date: string; code: string; start: string; end: string; off: boolean; leave: boolean }[];
  leave: { remaining: number; entitlement: number; pending: number; expiresOn: string };
  /** Approved or pending time off from today on. */
  upcoming: {
    id: string;
    policyId: string;
    start: string;
    end: string;
    days: number;
    status: string;
  }[];
}

export function teamMember(managerId: string, employeeId: string) {
  return mockRequest((): TeamMemberProfile => {
    const e = assertTeam(managerId, employeeId);
    const rec = attendanceRecord(e.id, day(0), demoNowMs());
    const bal = annualBalance(e.id);
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = day(i);
      const s = shiftFor(e, d);
      const onLeave = leaveRequests.some(
        (r) =>
          r.employeeId === e.id &&
          r.status === "approved" &&
          r.startDate <= d &&
          r.endDate >= d &&
          !r.halfDay,
      );
      return {
        date: d,
        code: s.code,
        start: s.start,
        end: s.end,
        off: s.kind !== "work",
        leave: onLeave,
      };
    });
    const upcoming = leaveRequests
      .filter(
        (r) =>
          r.employeeId === e.id &&
          (r.status === "approved" || r.status === "pending") &&
          r.endDate >= day(0),
      )
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 3)
      .map((r) => ({
        id: r.id,
        policyId: r.policyId,
        start: r.startDate,
        end: r.endDate,
        days: r.days,
        status: r.status,
      }));
    return {
      employee: e,
      position: positionOf(e),
      site: siteOf(e),
      today: rec ? memberDay(rec, false) : null,
      place: placeOf(rec?.clockIn?.location, e.branchId),
      week,
      leave: {
        remaining: bal.remaining,
        entitlement: bal.entitlement,
        pending: bal.pending,
        expiresOn: bal.expiresOn,
      },
      upcoming,
    };
  });
}

export interface MemberMonth {
  employee: Employee;
  month: string;
  days: (TeamMemberDay & { date: string; status: TeamStatus; rejected: boolean })[];
  recap: { present: number; late: number; absent: number; leave: number; lateMinutes: number };
}

export function teamMemberMonth(managerId: string, employeeId: string, month: string) {
  return mockRequest((): MemberMonth => {
    const e = assertTeam(managerId, employeeId);
    const today = day(0);
    const days = employeeMonth(e.id, month, demoNowMs())
      .filter((r) => r.date <= today)
      .map((r) => ({ ...memberDay(r, false), date: r.date, rejected: !!r.rejectedIn }));
    const recap = { present: 0, late: 0, absent: 0, leave: 0, lateMinutes: 0 };
    for (const d of days) {
      if (d.status === "present" || d.status === "review") recap.present += 1;
      if (d.status === "late") {
        recap.present += 1;
        recap.late += 1;
        recap.lateMinutes += d.lateMinutes;
      }
      if (d.status === "absent") recap.absent += 1;
      if (d.status === "leave") recap.leave += 1;
    }
    return { employee: e, month, days: days.reverse(), recap };
  });
}

export interface TeamCalendarEntry {
  requestId: string;
  employeeId: string;
  policyId: string;
  start: string;
  end: string;
  days: number;
  status: "approved" | "pending";
}

export interface TeamCalendar {
  month: string;
  entries: TeamCalendarEntry[];
  /** date → employee ids off (approved or pending) that day. */
  byDate: Record<string, { approved: string[]; pending: string[] }>;
  holidays: { date: string; name: string }[];
}

export function teamCalendar(managerId: string, month: string) {
  return mockRequest((): TeamCalendar => {
    const team = directReports(managerId);
    const ids = new Set(team.map((e) => e.id));
    const from = `${month}-01`;
    const last = new Date(parseYmd(from).getFullYear(), parseYmd(from).getMonth() + 1, 0);
    const to = ymd(last);
    const entries: TeamCalendarEntry[] = leaveRequests
      .filter(
        (r) =>
          ids.has(r.employeeId) &&
          (r.status === "approved" || r.status === "pending") &&
          r.endDate >= from &&
          r.startDate <= to,
      )
      .map((r) => ({
        requestId: r.id,
        employeeId: r.employeeId,
        policyId: r.policyId,
        start: r.startDate,
        end: r.endDate,
        days: r.days,
        status: r.status as "approved" | "pending",
      }))
      .sort((a, b) => a.start.localeCompare(b.start));
    const byDate: TeamCalendar["byDate"] = {};
    for (const en of entries) {
      const e = employeeById(en.employeeId)!;
      for (let d = parseYmd(en.start); d <= parseYmd(en.end); d = addDays(d, 1)) {
        const k = ymd(d);
        if (k < from || k > to) continue;
        if (shiftFor(e, k).kind !== "work") continue;
        const slot = (byDate[k] ??= { approved: [], pending: [] });
        slot[en.status].push(en.employeeId);
      }
    }
    const holidays = eventsBetween(from, to)
      .filter((ev) => ev.kind !== "event")
      .flatMap((ev) => {
        const out: { date: string; name: string }[] = [];
        for (let d = parseYmd(ev.date); d <= parseYmd(ev.endDate); d = addDays(d, 1))
          out.push({ date: ymd(d), name: ev.name });
        return out;
      });
    return { month, entries, byDate, holidays };
  });
}
