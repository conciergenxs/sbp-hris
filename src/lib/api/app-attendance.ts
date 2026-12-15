/**
 * Employee app API for Kehadiran and Jadwal: the location-then-selfie clock-in,
 * my attendance month and day, my corrections and my shift changes.
 *
 * Punches go into the app punch store (`src/mocks/app/attendance.ts`), which
 * the attendance generator reads first, so Beranda's Today card, Time ›
 * Attendance and Live attendance (with its Needs review queue) all see them.
 * Corrections and shift changes use the Time module's own create functions,
 * so they land in the dashboard Inbox with the normal approval chain.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import { DEMO_START, attendanceNowMs, day, parseYmd, setDemoClock } from "@/mocks/dates";
import { branchById } from "@/mocks/data/company";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { deriveRecord, type CheckFlag, type Punch } from "@/mocks/time/attendance";
import { liveDays, putLivePunch } from "@/mocks/app/attendance";
import { correctionRequests, shiftChangeRequests } from "@/mocks/time/requests";
import { calcOvertime, overtimeRequests } from "@/mocks/time/overtime";
import { overtimeEligible } from "@/mocks/time/overtime-source";
import { shiftByCode, shiftCodeFor, shiftFor, rosterOverrides } from "@/mocks/time/shifts";
import { holidayOn } from "@/mocks/time/holidays";
import { leaveOn } from "@/mocks/time/leave";
import { checksFor, fixAt, mobileSetup, siteCenter, type GeoFix } from "@/mocks/time/geo";
import { bumpVersion, hrApproverFor, rngFor } from "@/mocks/time/util";
import { registerMockFile } from "@/mocks/files";
import { appNow } from "@/lib/app/clock";
import { todayCardSync, type TodayCard } from "@/lib/api/app";
import {
  createCorrection,
  createOvertime,
  createShiftChange,
  type CorrectionRequest,
  type ShiftChangeRequest,
} from "@/lib/api/time";
import { synced } from "@/lib/sync";

// ── Clock-in: pre-checks ───────────────────────────────────────────────────

/** Error catalogue (spec T6). The app maps each code to copy. */
export type ClockError =
  | "noLocation" // GPS off or denied
  | "noteRequired" // outside the area without a note
  | "tooEarly" // E8
  | "tooLate" // E9
  | "outClosed" // E10
  | "dayOff" // E11
  | "onLeave" // E12
  | "alreadyDone"; // E14

/** The employee's site as the app draws it: the pin and the attendance radius. */
export interface SiteArea {
  branchId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  radius: number;
}

export type Precheck =
  | {
      ok: true;
      kind: "in" | "out";
      card: TodayCard;
      site: SiteArea;
      /** Clock-out before the shift end (minus grace): minutes early. */
      earlyMinutes: number;
      /** Minutes after the shift start before a clock-in counts as late. */
      graceIn: number;
      /** Mobile set up: a selfie must be taken before sending. */
      selfieRequired: boolean;
      /**
       * Clocking out 30+ minutes after the shift, eligible, with no overtime
       * on record for today: the time it could be claimed from (the shift
       * end). The app offers "Clock out with overtime".
       */
      overtimeFrom: string | null;
    }
  | { ok: false; error: ClockError; vars: Record<string, string> };

const hhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

function atTime(date: string, t: string) {
  const d = parseYmd(date);
  const [h, m] = t.split(":").map(Number);
  d.setHours(h!, m!, 0, 0);
  return d;
}

function siteArea(branchId: string): SiteArea {
  const b = branchById(branchId);
  return {
    branchId,
    name: b?.name ?? "",
    address: b?.address ?? "",
    ...siteCenter(branchId),
    radius: checksFor(branchId).radius,
  };
}

/**
 * `forceOut`: the employee chose "Clock out anyway" without a clock-in, so an
 * open day records a clock-out only (the record shows no clock-in).
 */
function precheckSync(employeeId: string, forceOut = false): Precheck {
  const e = must(employeeById(employeeId), "Employee");
  const card = todayCardSync(employeeId);
  const no = (error: ClockError, vars: Record<string, string> = {}): Precheck => ({
    ok: false,
    error,
    vars,
  });
  switch (card.state) {
    case "leave":
      return no("onLeave");
    case "off":
    case "holiday":
      return no("dayOff");
    case "scheduled":
      return no("tooEarly", { time: card.windowOpensAt ? hhmm(new Date(card.windowOpensAt)) : "" });
    case "missed":
      return no("tooLate");
    case "done":
      return no("alreadyDone", { time: card.clockOut ? hhmm(new Date(card.clockOut.at)) : "" });
  }
  const kind = card.state === "open" && !forceOut ? "in" : "out";
  const shift = shiftFor(e, card.date);
  let earlyMinutes = 0;
  let overtimeFrom: string | null = null;
  if (kind === "out") {
    // A late clock-in moves the end of the day back by the minutes late.
    const end = atTime(card.date, shift.end).getTime() + card.lateMinutes * 60_000;
    const now = appNow().getTime();
    if (now > end + 4 * 3_600_000) return no("outClosed");
    const early = Math.round((end - now) / 60_000);
    if (early > shift.graceOut) earlyMinutes = early;
    if (!!card.clockIn && overtimeOpen(e, card.date) && now - end >= OT_MIN_MINUTES * 60_000)
      overtimeFrom = hhmm(new Date(end));
  }
  return {
    ok: true,
    kind,
    card,
    site: siteArea(e.branchId),
    earlyMinutes,
    graceIn: shift.graceIn,
    selfieRequired: mobileSetup.selfieRequired,
    overtimeFrom,
  };
}

/** Overtime is claimed in blocks of at least 30 minutes. */
const OT_MIN_MINUTES = 30;

/** Can claim overtime today: eligible, and nothing pending or approved for the day. */
function overtimeOpen(e: Employee, date: string) {
  return (
    overtimeEligible(e) &&
    !overtimeRequests.some(
      (r) =>
        r.employeeId === e.id &&
        r.date === date &&
        (r.status === "pending" || r.status === "approved"),
    )
  );
}

/** What the clock-in screen should do right now: clock in, clock out, or why not. */
export function clockPrecheck(employeeId: string, forceOut = false) {
  return mockRequest(() => precheckSync(employeeId, forceOut), 0);
}

// ── Clock-in: location ─────────────────────────────────────────────────────

/**
 * The phone's position. The demo has no real GPS at the factory, so it places
 * the phone just inside the site (or, with `outside`, a couple of kilometres
 * away) and judges it against the site's radius like the server would.
 */
export function locateMe(employeeId: string, outside = false): Promise<GeoFix> {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    const r = rngFor("app-gps", e.id, day(0), String(outside));
    const radius = checksFor(e.branchId).radius;
    const meters = outside ? 1900 + r.int(0, 900) : radius * (0.15 + r.next() * 0.35);
    return fixAt(e.branchId, meters, r.int(0, 359), r.int(6, 14), r.int(0, 9));
  }, 1400);
}

// ── Clock-in: submit ───────────────────────────────────────────────────────

export interface PunchInput {
  employeeId: string;
  kind: "in" | "out";
  location: GeoFix;
  /** Optional unless Mobile set up requires it. */
  selfie: Blob | null;
  note: string;
  /** The selfie was too dark to see a face (measured on the phone). Kept for the record only. */
  dark?: boolean;
  /**
   * "Clock out with overtime": the same punch also files an overtime request
   * from the shift end to the clock-out, with this reason. It goes through
   * the normal approval line; the day itself stays a plain clock-out.
   */
  overtime?: ClockOutOvertime;
}

/** Overtime filed with a clock-out: it runs from `startTime` to the clock-out. */
export interface ClockOutOvertime {
  startTime: string;
  breakMinutes: number;
  reason: string;
  attachmentName: string | null;
}

export interface PunchResult {
  kind: "in" | "out";
  at: string;
  check: "passed" | "flagged";
  flags: CheckFlag[];
  lateMinutes: number;
  earlyMinutes: number;
  workMinutes: number;
  /** A clock-out recorded without any clock-in that day. */
  noClockIn: boolean;
  site: SiteArea;
  location: GeoFix;
  note: string | null;
  shift: { code: string; name: string; start: string; end: string };
  selfie: string | null;
  /** The overtime filed with the clock-out, waiting for approval. */
  overtime: { id: string; minutes: number; pay: number } | null;
}

let punchSeq = 0;

/**
 * Records a clock-in or clock-out at server time. Only a punch outside the
 * site's radius goes to review (as Talenta); the employee must say why in the
 * note. The selfie is optional unless Mobile set up requires it.
 */
async function submitPunchAction(input: PunchInput): Promise<PunchResult> {
  const result = await recordPunch(input);
  if (!input.overtime) return result;
  const out = new Date(result.at);
  const r = await createOvertime(
    {
      employeeId: input.employeeId,
      date: day(0),
      startTime: input.overtime.startTime,
      endTime: hhmm(out),
      breakMinutes: input.overtime.breakMinutes,
      reason: input.overtime.reason,
      attachmentName: input.overtime.attachmentName,
      approveNow: false,
    },
    input.employeeId,
  );
  const e = must(employeeById(input.employeeId), "Employee");
  // Overtime claimed at clock-out goes to HR alone: the hours are already on record.
  const live = overtimeRequests.find((x) => x.id === r.id);
  if (live) live.steps = [{ approverId: hrApproverFor(e).id, status: "waiting" }];
  bumpVersion();
  return {
    ...result,
    overtime: {
      id: r.id,
      minutes: r.minutes,
      pay: calcOvertime(e, r.date, r.minutes, r.dayType).total,
    },
  };
}

function recordPunch(input: PunchInput): Promise<PunchResult> {
  return mockRequest(() => {
    const pre = precheckSync(input.employeeId, input.kind === "out");
    if (!pre.ok) fail(pre.error);
    if (pre.kind !== input.kind) fail("alreadyDone");
    const note = input.note.trim();
    if (!input.location.inside && !note) fail("noteRequired");
    const e = must(employeeById(input.employeeId), "Employee");
    const date = day(0);
    // Server time. Never ahead of the attendance clock, so the dashboard's
    // live feed (which stops at that clock) always includes the punch.
    const now = new Date(Math.min(appNow().getTime(), attendanceNowMs()));
    if (mobileSetup.selfieRequired && !input.selfie) fail("selfieRequired");
    const blob = input.selfie;
    const path = blob ? `/files/selfies/app/${e.id}/${date}/${input.kind}-${++punchSeq}` : null;
    if (path && blob) registerMockFile(path, { kind: "custom", build: () => blob });

    const r = rngFor("app-punch", e.id, date, input.kind);
    const flags: CheckFlag[] = [];
    if (!input.location.inside) flags.push("location");
    const punch: Punch = {
      at: now.toISOString(),
      method: "GPS and selfie",
      location: input.location,
      note: note || null,
      device: null,
      selfie: path,
      faceMatch:
        path && mobileSetup.faceRecognition
          ? Math.round((input.dark ? 48 + r.next() * 20 : 90 + r.next() * 8) * 10) / 10
          : null,
      check: flags.length ? "flagged" : "passed",
      flags,
      review: flags.length ? { status: "pending", byId: null, at: null, note: null } : null,
    };
    const before = deriveRecord(e, date);
    putLivePunch(e.id, date, input.kind, punch, {
      in: before.clockIn,
      out: before.clockOut,
    });
    bumpVersion();
    const rec = deriveRecord(e, date);
    const shift = shiftFor(e, date);
    return {
      kind: input.kind,
      at: punch.at,
      check: punch.check!,
      flags,
      lateMinutes: rec.lateMinutes,
      earlyMinutes: rec.earlyMinutes,
      workMinutes: rec.workMinutes,
      noClockIn: input.kind === "out" && !rec.clockIn,
      site: pre.site,
      location: input.location,
      note: punch.note,
      shift: { code: shift.code, name: shift.name, start: shift.start, end: shift.end },
      selfie: path,
      overtime: null,
    };
  }, 1500);
}

// ── Presenter: scenes of the working day ──────────────────────────────────

/**
 * The points of the day the presenter can jump to: before the shift, late
 * without a clock-in, working, past the end of the shift, clocked out.
 */
export type DemoScene = "before" | "late" | "working" | "over" | "done";

export const DEMO_SCENES: DemoScene[] = ["before", "late", "working", "over", "done"];

/**
 * Puts today's attendance and the demo clock at a scene: the app's punches
 * for today (and any overtime claimed with them) are replaced, then the
 * clock is set. Clocked in 8 minutes before the shift in the later scenes.
 */
export function applyDemoScene(employeeId: string, scene: DemoScene) {
  const e = must(employeeById(employeeId), "Employee");
  const date = day(0);
  const shift = shiftFor(e, date);
  const start = atTime(date, shift.start).getTime();
  let end = atTime(date, shift.end).getTime();
  if (end <= start) end += 24 * 3_600_000;
  const min = 60_000;
  const site = checksFor(e.branchId);
  const punch = (ms: number, n: number): Punch => ({
    at: new Date(ms).toISOString(),
    method: "GPS and selfie",
    location: fixAt(e.branchId, site.radius * 0.3, 40 + n * 90, 8, n),
    note: null,
    device: null,
    selfie: null,
    faceMatch: null,
    check: "passed",
    flags: [],
    review: null,
  });
  // Overtime claimed at a clock-out earlier in the demo goes with the punches.
  for (let i = overtimeRequests.length - 1; i >= 0; i--) {
    const r = overtimeRequests[i]!;
    if (r.employeeId === e.id && r.date === date && r.filedBy === e.id)
      overtimeRequests.splice(i, 1);
  }
  const inAt = start - 8 * min;
  const live: { in: Punch | null; out: Punch | null } = { in: null, out: null };
  let now: number;
  switch (scene) {
    case "before":
      now = Math.min(atTime(date, DEMO_START).getTime(), start - 20 * min);
      break;
    case "late":
      now = start + 42 * min;
      break;
    case "working":
      live.in = punch(inAt, 0);
      now = start + 195 * min;
      break;
    case "over":
      live.in = punch(inAt, 0);
      now = end + 123 * min;
      break;
    case "done":
      live.in = punch(inAt, 0);
      live.out = punch(end + 6 * min, 1);
      now = end + 12 * min;
      break;
  }
  liveDays.set(`${e.id}|${date}`, live);
  setDemoClock(now);
  bumpVersion();
}

// ── Attendance corrections ─────────────────────────────────────────────────

export type CorrectionCategory = CorrectionRequest["category"];

export const CORRECTION_CATEGORIES: CorrectionCategory[] = [
  "Forgot to clock in",
  "Forgot to clock out",
  "Attendance rejected",
  "Machine offline",
  "Wrong time recorded",
];

export function myCorrections(employeeId: string) {
  return mockRequest(() =>
    correctionRequests
      .filter((c) => c.employeeId === employeeId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
  );
}

export function getCorrection(id: string) {
  return mockRequest(() =>
    must(
      correctionRequests.find((c) => c.id === id),
      "Correction",
    ),
  );
}

async function submitCorrectionAction(
  input: {
    employeeId: string;
    date: string;
    clockIn: string | null;
    clockOut: string | null;
    reason: string;
    category: CorrectionCategory;
    attachments: string[];
  },
  by: string,
) {
  const req = await createCorrection(input, by);
  const live = correctionRequests.find((c) => c.id === req.id);
  if (live && input.attachments.length) {
    live.attachmentName = input.attachments.join(", ");
    req.attachmentName = live.attachmentName;
  }
  return req;
}

function cancelCorrectionAction(id: string, employeeId: string) {
  return mockRequest(() => {
    const r = must(
      correctionRequests.find((c) => c.id === id && c.employeeId === employeeId),
      "Correction",
    );
    if (r.status !== "pending") fail("Only pending requests can be cancelled.");
    r.status = "cancelled";
    bumpVersion();
  });
}

// ── Schedule ───────────────────────────────────────────────────────────────

export interface ScheduleDay {
  date: string;
  code: string;
  name: string;
  kind: "work" | "off" | "holiday";
  start: string;
  end: string;
  breakStart: string | null;
  breakEnd: string | null;
  graceIn: number;
  color: string;
  holiday: string | null;
  /** Approved time off on this day: the policy id. */
  timeOff: string | null;
  /** Changed by an approved shift change or the scheduler. */
  changed: boolean;
  /** A pending change-shift request for this day. */
  pending: { id: string; toShift: string } | null;
}

function scheduleDay(e: Employee, date: string): ScheduleDay {
  const s = shiftFor(e, date);
  const leave = leaveOn(e.id, date);
  const pend = shiftChangeRequests.find(
    (r) => r.employeeId === e.id && r.date === date && r.status === "pending",
  );
  return {
    date,
    code: s.code,
    name: s.name,
    kind: s.kind,
    start: s.start,
    end: s.end,
    breakStart: s.breakStart,
    breakEnd: s.breakEnd,
    graceIn: s.graceIn,
    color: s.color,
    holiday: s.kind === "holiday" ? (holidayOn(date, e.branchId)?.name ?? null) : null,
    timeOff: leave && leave.status === "approved" ? leave.policyId : null,
    changed: rosterOverrides.has(`${e.id}|${date}`),
    pending: pend ? { id: pend.id, toShift: pend.toShift } : null,
  };
}

function addDays(date: string, n: number) {
  const d = parseYmd(date);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** My shifts for `days` days from `from`. */
export function mySchedule(employeeId: string, from: string, days: number) {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    return Array.from({ length: days }, (_, i) => scheduleDay(e, addDays(from, i)));
  }, 60);
}

/** My team (same manager, else same department at my site) on the same shift that day. */
export function shiftmates(employeeId: string, date: string) {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    const code = shiftCodeFor(e, date);
    const team = (x: Employee) =>
      e.managerId
        ? x.managerId === e.managerId
        : x.branchId === e.branchId && x.departmentId === e.departmentId;
    return employees.filter(
      (x) => x.active && x.id !== e.id && team(x) && shiftCodeFor(x, date) === code,
    );
  }, 60);
}

/** What an employee can switch a day to: the same four shifts as Time › Schedules. */
export function eligibleShifts(_e: Pick<Employee, "scheduleId">): string[] {
  return ["OFC", "PG", "SG", "ML"];
}

export function myShiftChanges(employeeId: string) {
  return mockRequest(() =>
    shiftChangeRequests
      .filter((r) => r.employeeId === employeeId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
  );
}

export function getShiftChange(id: string) {
  return mockRequest(() =>
    must(
      shiftChangeRequests.find((r) => r.id === id),
      "Shift change",
    ),
  );
}

function submitShiftChangeAction(
  input: {
    employeeId: string;
    date: string;
    toShift: string;
    reason: string;
    swapWithId: string | null;
  },
  by: string,
): Promise<ShiftChangeRequest> {
  if (!shiftByCode(input.toShift)) return Promise.reject(new Error("Shift"));
  return createShiftChange(input, by);
}

function cancelShiftChangeAction(id: string, employeeId: string) {
  return mockRequest(() => {
    const r = must(
      shiftChangeRequests.find((x) => x.id === id && x.employeeId === employeeId),
      "Shift change",
    );
    if (r.status !== "pending") fail("Only pending requests can be cancelled.");
    r.status = "cancelled";
    bumpVersion();
  });
}

// Shared with the other open tabs (see src/lib/sync.ts).
export const submitPunch = synced("submitPunch", submitPunchAction);
export const submitCorrection = synced("submitCorrection", submitCorrectionAction);
export const cancelCorrection = synced("cancelCorrection", cancelCorrectionAction);
export const submitShiftChange = synced("submitShiftChange", submitShiftChangeAction);
export const cancelShiftChange = synced("cancelShiftChange", cancelShiftChangeAction);
