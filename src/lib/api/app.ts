/**
 * Employee app (/app) API: sign-in, the Today card, my requests, my
 * approvals, team today, announcements and birthdays. Reads the same stores
 * as the dashboard, so an approval on one side shows on the other (within
 * the same tab). Feature areas add their own `src/lib/api/app-<area>.ts`.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import "@/mocks/inbox-sources";
import { inboxSources, type InboxItem } from "@/mocks/inbox";
import { day, demoNow, demoNowMs, parseYmd, today } from "@/mocks/dates";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { branchById, entityById, positionById } from "@/mocks/data/company";
import { attendanceForDate, attendanceRecord } from "@/mocks/time/attendance";
import { shiftFor, type Shift } from "@/mocks/time/shifts";
import { placeOf, type GeoFix } from "@/mocks/time/geo";
import { nextHolidays, type CalendarEvent } from "@/mocks/time/holidays";
import { profilePhoto } from "@/mocks/time/photos";
import { registerMockFile } from "@/mocks/files";
import { FEATURED_ACCOUNTS, findEmployeeLogin } from "@/mocks/app/accounts";
import { announcements, type Announcement } from "@/mocks/app/announcements";
import { seedAppState } from "@/mocks/app/seed";
import { liveDay } from "@/mocks/app/attendance";
import { componentActive, rankOf } from "@/mocks/payroll/config";

export type { Announcement, AnnouncementCategory } from "@/mocks/app/announcements";
export { FEATURED_ACCOUNTS } from "@/mocks/app/accounts";

seedAppState();

for (const a of announcements) {
  if (!a.attachment) continue;
  registerMockFile(a.attachment.path, () => ({
    kind: "pdf",
    title: a.title.id,
    subtitle: `${a.author}, SBP Group`,
    sections: [{ lines: a.body.id }],
  }));
}

// ── People helpers (sync, pure lookups) ──────────────────────────────────

/** The employee's face photo (used as the app avatar). */
export function photoOf(e: Pick<Employee, "id" | "gender">): string {
  return profilePhoto(e.id, e.gender);
}

export function siteOf(e: Pick<Employee, "branchId">): string {
  return branchById(e.branchId)?.name ?? "";
}

export function positionOf(e: Pick<Employee, "positionId">): string {
  return positionById(e.positionId)?.name ?? "";
}

export function companyOf(e: Pick<Employee, "entityId">): string {
  const ent = entityById(e.entityId);
  return ent?.shortName ?? "";
}

export function directReports(managerId: string): Employee[] {
  return employees.filter((e) => e.active && e.managerId === managerId);
}

export function isManager(employeeId: string): boolean {
  return employees.some((e) => e.active && e.managerId === employeeId);
}

// ── Sign-in ──────────────────────────────────────────────────────────────

/** Any active employee, by email or Employee ID, with a 6+ character password. */
export function appSignIn(idOrEmail: string, password: string): Promise<Employee> {
  return mockRequest(() => {
    const e = findEmployeeLogin(idOrEmail);
    if (!e) fail("not-found");
    if (!e.active) fail("inactive");
    if (password.length < 6) fail("wrong-password");
    return e;
  }, 450);
}

export function featuredAccounts() {
  return FEATURED_ACCOUNTS.map((a) => ({ ...a, employee: must(employeeById(a.employeeId), "x") }));
}

// ── Today card ───────────────────────────────────────────────────────────

export type TodayState =
  /** Work day, clock-in window not open yet. */
  | "scheduled"
  /** Window open, not clocked in. */
  | "open"
  /** Clocked in, passed. */
  | "in"
  /** Clocked in, flagged for HR review. */
  | "flagged"
  /** Clocked in and out. */
  | "done"
  /** Clock-in window passed without a clock-in. */
  | "missed"
  | "leave"
  | "off"
  | "holiday";

export interface TodayPunch {
  at: string;
  /** The site's name, or the street when outside it. */
  place: string | null;
  inside: boolean | null;
  check: "passed" | "flagged" | null;
}

export interface TodayCard {
  date: string;
  state: TodayState;
  shift: Pick<Shift, "code" | "name" | "start" | "end" | "kind" | "breakStart" | "breakEnd">;
  clockIn: TodayPunch | null;
  clockOut: TodayPunch | null;
  /** When the clock-in window opens (2 hours before the shift). */
  windowOpensAt: string | null;
  lateMinutes: number;
  /** Minutes after the shift start before a clock-in counts as late. */
  graceIn: number;
  timeOffName: string | null;
  holidayName: string | null;
  /**
   * What a late day costs, as a share of the monthly attendance incentive (Junior
   * Staff and Operators). Null when the incentive doesn't apply.
   */
  lateCut: number | null;
  nextShift: { date: string; name: string; start: string; end: string } | null;
}

/** The attendance incentive cut for a late day, in percent. */
const LATE_CUT = 25;

const at = (date: string, hhmm: string) => {
  const d = parseYmd(date);
  const [h, m] = hhmm.split(":").map(Number);
  d.setHours(h!, m!, 0, 0);
  return d;
};

function punchOf(
  p: { at: string; location: GeoFix | null; check: string | null } | null,
  branchId: string,
) {
  if (!p) return null;
  return {
    at: p.at,
    place: placeOf(p.location, branchId),
    inside: p.location ? p.location.inside : null,
    check: (p.check as TodayPunch["check"]) ?? null,
  };
}

export function todayCardSync(employeeId: string): TodayCard {
  const e = must(employeeById(employeeId), "Employee");
  const date = day(0);
  const shift = shiftFor(e, date);
  const rec = attendanceRecord(employeeId, date);
  const now = demoNow();

  let nextShift: TodayCard["nextShift"] = null;
  for (let i = 1; i <= 14; i++) {
    const d = day(i);
    const s = shiftFor(e, d);
    if (s.kind === "work") {
      nextShift = { date: d, name: s.name, start: s.start, end: s.end };
      break;
    }
  }

  const base: TodayCard = {
    date,
    state: "off",
    shift: {
      code: shift.code,
      name: shift.name,
      start: shift.start,
      end: shift.end,
      kind: shift.kind,
      breakStart: shift.breakStart,
      breakEnd: shift.breakEnd,
    },
    clockIn: punchOf(rec?.clockIn ?? null, e.branchId),
    clockOut: punchOf(rec?.clockOut ?? null, e.branchId),
    windowOpensAt: null,
    lateMinutes: rec?.lateMinutes ?? 0,
    graceIn: shift.graceIn,
    timeOffName: rec?.timeOff?.name ?? null,
    holidayName: rec?.holiday ?? null,
    lateCut: rankOf(e) >= 8 && componentActive("cmp-incentive") ? LATE_CUT : null,
    nextShift,
  };

  if (rec?.timeOff && !rec.clockIn) return { ...base, state: "leave" };
  if (shift.kind === "holiday" || (rec?.holiday && !rec.clockIn))
    return { ...base, state: "holiday" };
  if (shift.kind !== "work") return { ...base, state: "off" };

  const start = at(date, shift.start);
  const opens = new Date(start.getTime() - 2 * 3_600_000);
  base.windowOpensAt = opens.toISOString();

  if (rec?.clockIn && rec.clockOut) return { ...base, state: "done" };
  // Clocked out without a clock-in ("Clock out anyway"): the day is over.
  if (rec?.clockOut) return { ...base, state: "done" };
  if (rec?.clockIn) {
    // Waiting while HR reviews a punch outside the area.
    const flagged = rec.review?.status === "pending";
    return { ...base, state: flagged ? "flagged" : "in" };
  }
  if (now < opens) return { ...base, state: "scheduled" };
  // App-tracked days stay open until 4 hours after the shift; elsewhere 2 hours after the start.
  const closes = liveDay(employeeId, date)
    ? at(date, shift.end).getTime() + 4 * 3_600_000
    : start.getTime() + 2 * 3_600_000;
  if (now.getTime() > closes) return { ...base, state: "missed" };
  return { ...base, state: "open" };
}

export function getTodayCard(employeeId: string): Promise<TodayCard> {
  // No simulated delay: the card follows the clock and the presenter's scenes at once.
  return mockRequest(() => todayCardSync(employeeId), -10_000);
}

// ── Requests ─────────────────────────────────────────────────────────────

function allItems(): InboxItem[] {
  // Hiring decisions are made in the dashboard's Recruitment, not in the app.
  return inboxSources()
    .flatMap((s) => s.list())
    .filter((i) => !i.decideIn)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

/** The approver the request is waiting on, if any. */
export function waitingOn(item: Pick<InboxItem, "status" | "steps">): Employee | null {
  if (item.status !== "pending") return null;
  const step = item.steps.find((s) => s.status === "waiting");
  return step ? (employeeById(step.approverId) ?? null) : null;
}

/** Every request I raised, newest first. `pendingOnly` keeps the in-flight ones. */
export function myRequests(employeeId: string, opts: { pendingOnly?: boolean } = {}) {
  return mockRequest(() =>
    allItems().filter(
      (i) =>
        i.employeeId === employeeId &&
        // Kasbon is off the employee app; its old requests stay out of sight too.
        i.category !== "Cash advance" &&
        (!opts.pendingOnly || i.status === "pending"),
    ),
  );
}

/** Pending items whose first waiting step is mine. */
export function myApprovalsSync(employeeId: string): InboxItem[] {
  return allItems().filter(
    (i) =>
      i.status === "pending" &&
      i.steps.find((s) => s.status === "waiting")?.approverId === employeeId,
  );
}

export function myApprovals(employeeId: string) {
  return mockRequest(() => myApprovalsSync(employeeId));
}

// ── Team today (managers) ────────────────────────────────────────────────

export type TeamBucket = "present" | "late" | "notIn" | "leave" | "absent" | "off";

export interface TeamToday {
  total: number;
  counts: Record<TeamBucket, number>;
  members: { employeeId: string; bucket: TeamBucket; clockIn: string | null }[];
}

export function teamToday(managerId: string): Promise<TeamToday> {
  return mockRequest(() => {
    const team = directReports(managerId);
    const recs = attendanceForDate(day(0), team, demoNowMs());
    const counts: Record<TeamBucket, number> = {
      present: 0,
      late: 0,
      notIn: 0,
      leave: 0,
      absent: 0,
      off: 0,
    };
    const members = recs.map((r) => {
      const bucket: TeamBucket =
        r.status === "Late"
          ? "late"
          : r.status === "Time off"
            ? "leave"
            : r.status === "Absent"
              ? "absent"
              : r.status === "Day off" || r.status === "Holiday"
                ? "off"
                : r.clockIn
                  ? "present"
                  : "notIn";
      counts[bucket] += 1;
      return { employeeId: r.employeeId, bucket, clockIn: r.clockIn?.at ?? null };
    });
    return { total: team.length, counts, members };
  });
}

// ── Announcements ────────────────────────────────────────────────────────

function visibleTo(a: Announcement, e: Employee | undefined) {
  return !a.branchIds.length || (e && a.branchIds.includes(e.branchId));
}

/** Announcements for this employee: pinned first, then newest. */
export function listAnnouncements(employeeId?: string) {
  return mockRequest(() => {
    const e = employeeById(employeeId);
    return announcements
      .filter((a) => visibleTo(a, e))
      .sort(
        (a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt),
      );
  });
}

export function getAnnouncement(id: string) {
  return mockRequest(() =>
    must(
      announcements.find((a) => a.id === id),
      "Announcement",
    ),
  );
}

// ── Birthdays and holidays ───────────────────────────────────────────────

export interface AppBirthday {
  employeeId: string;
  date: string;
  isToday: boolean;
  /** Days from today (0 = today, negative = earlier this week). */
  offset: number;
}

/** Colleagues at my site with a birthday from 1 day ago to 6 days ahead. */
export function birthdaysNearMe(employeeId: string) {
  return mockRequest(() => {
    const me = must(employeeById(employeeId), "Employee");
    const t = today();
    const out: AppBirthday[] = [];
    for (const e of employees) {
      if (!e.active || e.id === me.id || e.branchId !== me.branchId) continue;
      const b = parseYmd(e.birthDate);
      const d = new Date(t.getFullYear(), b.getMonth(), b.getDate());
      const offset = Math.round((d.getTime() - t.getTime()) / 86_400_000);
      if (offset >= -1 && offset <= 6)
        out.push({ employeeId: e.id, date: day(offset), isToday: offset === 0, offset });
    }
    return out.sort((a, b) => a.offset - b.offset);
  });
}

export function nextHoliday(): Promise<CalendarEvent | null> {
  return mockRequest(() => nextHolidays(1)[0] ?? null);
}
