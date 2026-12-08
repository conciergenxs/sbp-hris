/**
 * Employee app API for Kehadiran and Jadwal: the QR-then-selfie clock-in,
 * my attendance month and day, my corrections and my shift changes.
 *
 * Punches go into the app punch store (`src/mocks/app/attendance.ts`), which
 * the attendance generator reads first, so Beranda's Today card, Time ›
 * Attendance and Live attendance (with its Needs review queue) all see them.
 * Corrections and shift changes use the Time module's own create functions,
 * so they land in the dashboard Inbox with the normal approval chain.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import { attendanceNowMs, day, parseYmd } from "@/mocks/dates";
import { branchById } from "@/mocks/data/company";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { deriveRecord, type Punch } from "@/mocks/time/attendance";
import { putLivePunch } from "@/mocks/app/attendance";
import { correctionRequests, shiftChangeRequests } from "@/mocks/time/requests";
import { shiftByCode, shiftCodeFor, shiftFor, rosterOverrides } from "@/mocks/time/shifts";
import { holidayOn } from "@/mocks/time/holidays";
import { leaveOn } from "@/mocks/time/leave";
import { stations, stationById, type Station } from "@/mocks/time/stations";
import { bumpVersion, rngFor } from "@/mocks/time/util";
import { registerMockFile } from "@/mocks/files";
import { appNow } from "@/lib/app/clock";
import { todayCardSync, type TodayCard } from "@/lib/api/app";
import {
  createCorrection,
  createShiftChange,
  type CorrectionRequest,
  type ShiftChangeRequest,
} from "@/lib/api/time";

// ── Clock-in: pre-checks ───────────────────────────────────────────────────

/** Error catalogue (spec T6). The app maps each code to copy. */
export type ClockError =
  | "notSbp" // E1
  | "expired" // E2
  | "inactive" // E3
  | "otherSite" // E5
  | "tooEarly" // E8
  | "tooLate" // E9
  | "outClosed" // E10
  | "dayOff" // E11
  | "onLeave" // E12
  | "alreadyDone"; // E14

export interface StationLite {
  id: string;
  code: string;
  name: string;
  siteName: string;
}

export type Precheck =
  | {
      ok: true;
      kind: "in" | "out";
      card: TodayCard;
      siteName: string;
      stations: StationLite[];
      /** Clock-out before the shift end (minus grace): minutes early. */
      earlyMinutes: number;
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

function lite(s: Station): StationLite {
  return {
    id: s.id,
    code: s.code,
    name: s.name,
    siteName: branchById(s.branchId)?.name ?? "",
  };
}

/**
 * `forceOut`: the employee chose "Clock out anyway" without a clock-in, so an
 * open day records a clock-out only (the record shows no clock-in).
 */
function precheckSync(employeeId: string, forceOut = false): Precheck {
  const e = must(employeeById(employeeId), "Employee");
  const card = todayCardSync(employeeId);
  const siteName = branchById(e.branchId)?.name ?? "";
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
  if (kind === "out") {
    const end = atTime(card.date, shift.end).getTime();
    const now = appNow().getTime();
    if (now > end + 4 * 3_600_000) return no("outClosed");
    const early = Math.round((end - now) / 60_000);
    if (early > shift.graceOut) earlyMinutes = early;
  }
  return {
    ok: true,
    kind,
    card,
    siteName,
    stations: stations.filter((s) => s.branchId === e.branchId && s.active).map(lite),
    earlyMinutes,
  };
}

/** What the scanner should do right now: clock in, clock out, or why not. */
export function clockPrecheck(employeeId: string, forceOut = false) {
  return mockRequest(() => precheckSync(employeeId, forceOut), 0);
}

// ── Clock-in: station validation ───────────────────────────────────────────

const QR_URL = /^https?:\/\/people\.sbpgroup\.id\/clock\/([A-Za-z0-9-]+)\?k=([0-9A-Fa-f]+)$/;
const CODE = /^([A-Za-z]{3})\s*-?\s*(\d{1,2})$/;

export type StationCheck =
  | { ok: true; station: StationLite; scannedAt: string }
  | { ok: false; error: ClockError; vars: Record<string, string> };

function checkStationSync(employeeId: string, input: string, typed: boolean): StationCheck {
  const e = must(employeeById(employeeId), "Employee");
  const raw = input.trim();
  let code: string | null = null;
  let token: string | null = null;
  const url = QR_URL.exec(raw);
  if (url) {
    code = url[1]!.toUpperCase();
    token = url[2]!.toUpperCase();
  } else {
    const m = CODE.exec(raw);
    if (m) code = `${m[1]!.toUpperCase()}-${m[2]!.padStart(2, "0")}`;
  }
  if (!code) return { ok: false, error: typed ? "inactive" : "notSbp", vars: {} };
  const s = stations.find((x) => x.code === code);
  if (!s || !s.active) return { ok: false, error: "inactive", vars: { code } };
  if (token && token !== s.qrToken.toUpperCase())
    return { ok: false, error: "expired", vars: { station: s.name } };
  if (s.branchId !== e.branchId)
    return {
      ok: false,
      error: "otherSite",
      vars: {
        site: branchById(s.branchId)?.name ?? "",
        mine: branchById(e.branchId)?.name ?? "",
      },
    };
  return { ok: true, station: lite(s), scannedAt: appNow().toISOString() };
}

/** Validates a scanned QR payload, or a station code typed from the poster. */
export function checkStation(employeeId: string, input: string, typed = false) {
  return mockRequest(() => checkStationSync(employeeId, input, typed), 0);
}

// ── Clock-in: submit ───────────────────────────────────────────────────────

export interface PunchInput {
  employeeId: string;
  kind: "in" | "out";
  stationId: string;
  selfie: Blob;
  note: string;
  /** The selfie was too dark to see a face (measured on the phone). */
  dark: boolean;
}

export interface PunchResult {
  kind: "in" | "out";
  at: string;
  check: "passed" | "flagged";
  flags: ("face" | "background")[];
  lateMinutes: number;
  earlyMinutes: number;
  workMinutes: number;
  /** A clock-out recorded without any clock-in that day. */
  noClockIn: boolean;
  station: StationLite;
  shift: { code: string; name: string; start: string; end: string };
  selfie: string;
}

let punchSeq = 0;

/**
 * Records a clock-in or clock-out at server time. The face and background
 * checks run here: a selfie too dark to show a face can't be matched, so it
 * goes to HR review (the dashboard's Needs review queue) instead of passing.
 */
export function submitPunch(input: PunchInput): Promise<PunchResult> {
  return mockRequest(() => {
    const pre = precheckSync(input.employeeId, input.kind === "out");
    if (!pre.ok) fail(pre.error);
    if (pre.kind !== input.kind) fail("alreadyDone");
    const e = must(employeeById(input.employeeId), "Employee");
    const s = must(stationById(input.stationId), "Station");
    const date = day(0);
    // Server time. Never ahead of the attendance clock, so the dashboard's
    // live feed (which stops at that clock) always includes the punch.
    const now = new Date(Math.min(appNow().getTime(), attendanceNowMs()));
    const path = `/files/selfies/app/${e.id}/${date}/${input.kind}-${++punchSeq}`;
    const blob = input.selfie;
    registerMockFile(path, { kind: "custom", build: () => blob });

    const r = rngFor("app-punch", e.id, date, input.kind);
    const flags: PunchResult["flags"] = input.kind === "in" && input.dark ? ["face"] : [];
    const punch: Punch = {
      at: now.toISOString(),
      method: "QR and selfie",
      stationId: s.id,
      device: null,
      selfie: path,
      faceMatch: Math.round((flags.length ? 48 + r.next() * 20 : 90 + r.next() * 8) * 10) / 10,
      backgroundMatch: Math.round((78 + r.next() * 18) * 10) / 10,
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
      station: lite(s),
      shift: { code: shift.code, name: shift.name, start: shift.start, end: shift.end },
      selfie: path,
    };
  }, 1500);
}

// ── Attendance corrections ─────────────────────────────────────────────────

export type CorrectionCategory = CorrectionRequest["category"];

export const CORRECTION_CATEGORIES: CorrectionCategory[] = [
  "Forgot to clock in",
  "Forgot to clock out",
  "Clock-in rejected",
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

export async function submitCorrection(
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

export function cancelCorrection(id: string, employeeId: string) {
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

/** Colleagues I could swap with: same site and department. */
export function swapCandidates(employeeId: string) {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    return employees
      .filter(
        (x) =>
          x.active &&
          x.id !== e.id &&
          x.branchId === e.branchId &&
          x.departmentId === e.departmentId,
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, 60);
}

/** Shifts I can ask for under my schedule pattern. */
export function eligibleShifts(e: Pick<Employee, "scheduleId">): string[] {
  switch (e.scheduleId) {
    case "sch-factory-day":
      return ["FD", "FDS", "OFF"];
    case "sch-office-sat":
      return ["OF6", "OSAT", "OFF"];
    default:
      return ["OFC", "OFCF", "OFF"];
  }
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

export function submitShiftChange(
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

export function cancelShiftChange(id: string, employeeId: string) {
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
