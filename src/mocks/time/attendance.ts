/**
 * Attendance records. Punches are generated per (employee, day) from a
 * stable random stream and cached, so any date can be opened instantly and
 * always shows the same data. Everything that can change during the session
 * (shift overrides, leave approvals, overtime, manual adjustments, imports)
 * is applied when a record is read, so the view is always current. Today is
 * cut off at the current time: only punches that already happened show.
 */
import { day, monthKey, today } from "@/mocks/dates";
import { branchById, type Branch } from "@/mocks/data/company";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { holidayOn } from "@/mocks/time/holidays";
import { leaveOn, policyById } from "@/mocks/time/leave";
import { overtimeRequests, type OvertimeRequest } from "@/mocks/time/overtime";
import { shiftFor, shiftSpan, type Shift } from "@/mocks/time/shifts";
import {
  bumpVersion,
  currentVersion,
  dateRange,
  distanceM,
  employedOn,
  historyStart,
  historyStartMonth,
  isoAt,
  offsetCoord,
  rngFor,
  toMin,
} from "@/mocks/time/util";

export type AttStatus =
  | "On time"
  | "Late"
  | "Early out"
  | "No clock out"
  | "Absent"
  | "Time off"
  | "Day off"
  | "Holiday"
  | "Not clocked in"
  | "Scheduled";

export type Method =
  | "Mobile app"
  | "Face recognition machine"
  | "Web"
  | "Attendance machine import"
  | "Manual adjustment";

export interface Punch {
  at: string;
  method: Method;
  lat: number | null;
  lng: number | null;
  /** Metres from the site centre; null when the punch came from a fixed device. */
  distance: number | null;
  insideGeofence: boolean;
  liveness: "Passed" | "Failed" | null;
  faceMatch: number | null;
  device: string | null;
}

export interface AttendanceLog {
  at: string;
  by: string;
  action: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  shiftCode: string;
  shiftName: string;
  scheduleIn: string | null;
  scheduleOut: string | null;
  clockIn: Punch | null;
  clockOut: Punch | null;
  status: AttStatus;
  lateMinutes: number;
  earlyMinutes: number;
  workMinutes: number;
  overtimeMinutes: number;
  timeOff: { requestId: string; policyId: string; code: string; name: string } | null;
  holiday: string | null;
  source:
    | "Live attendance"
    | "Attendance machine"
    | "Manual adjustment"
    | "Correction request"
    | "Machine import"
    | null;
  edited: boolean;
  locked: boolean;
  note: string | null;
  log: AttendanceLog[];
}

// ── Raw punches ────────────────────────────────────────────────────────────
interface Raw {
  outcome: "ok" | "late" | "early" | "lateEarly" | "absent" | "noOut";
  inDelta: number;
  outDelta: number;
  inMethod: Method;
  outMethod: Method;
  inDist: number;
  outDist: number;
  inBearing: number;
  outBearing: number;
  liveIn: boolean;
  liveOut: boolean;
  faceIn: number;
  faceOut: number;
  device: string;
}

// Daily odds before the per-person factor. With the factor's mean of about
// 0.85 for absence, the floor loses roughly 1.3–1.6% of scheduled days to
// unexcused absence and the office about 0.6%.
const RATES: Record<
  Branch["kind"],
  { late: number; absent: number; early: number; noOut: number }
> = {
  office: { late: 0.045, absent: 0.007, early: 0.02, noOut: 0.008 },
  warehouse: { late: 0.065, absent: 0.016, early: 0.03, noOut: 0.012 },
  factory: { late: 0.08, absent: 0.019, early: 0.035, noOut: 0.015 },
  workshop: { late: 0.075, absent: 0.017, early: 0.03, noOut: 0.014 },
};

/** Share of late punches that pass a grace period, from the lateness mix in `rawFor`. */
function pastGrace(grace: number): number {
  const over = (lo: number, hi: number) =>
    Math.min(1, Math.max(0, (hi - Math.max(grace, lo - 1)) / (hi - lo + 1)));
  return 0.5 * over(1, 10) + 0.32 * over(11, 25) + 0.14 * over(26, 60) + 0.04 * over(61, 120);
}

/**
 * Per-day odds of an unexcused absence and of a late arrival past the grace
 * period for one person: the same model the daily records are drawn from,
 * for estimating months older than the records.
 */
export function attendanceOdds(e: Employee, grace: number): { absent: number; late: number } {
  const rate = RATES[branchById(e.branchId)!.kind];
  const f = lateFactor(e);
  const absent = rate.absent * Math.min(f, 1.6);
  return { absent, late: rate.late * f * pastGrace(grace) };
}

const DEVICES: Record<string, string[]> = {
  "br-asemka": ["Lobby face terminal"],
  "br-kapuk": ["Gate A face terminal", "Loading dock face terminal"],
  "br-cikupa": [
    "Main gate face terminal",
    "Plating hall face terminal",
    "Assembly hall face terminal",
  ],
  "br-kalideres": ["Workshop entrance terminal"],
  "br-cikarang": ["Plant gate face terminal", "Sewing hall face terminal"],
};

const propensity = new Map<string, number>();
function lateFactor(e: Employee): number {
  let p = propensity.get(e.id);
  if (p === undefined) {
    const r = rngFor("propensity", e.id);
    p = r.weighted([
      [0.3, 30],
      [0.8, 40],
      [1.4, 20],
      [3, 10],
    ] as const);
    propensity.set(e.id, p);
  }
  return p;
}

const rawCache = new Map<string, Raw>();
function rawFor(e: Employee, date: string): Raw {
  const key = `${e.id}|${date}`;
  const hit = rawCache.get(key);
  if (hit) return hit;
  const r = rngFor("att", e.id, date);
  const branch = branchById(e.branchId)!;
  const rate = RATES[branch.kind];
  const f = lateFactor(e);
  const roll = r.next();
  let outcome: Raw["outcome"] = "ok";
  let acc = rate.absent * Math.min(f, 1.6);
  if (roll < acc) outcome = "absent";
  else if (roll < (acc += rate.late * f)) outcome = r.chance(0.12) ? "lateEarly" : "late";
  else if (roll < (acc += rate.early)) outcome = "early";
  else if (roll < (acc += rate.noOut)) outcome = "noOut";

  const lateBy = r.weighted([
    [r.int(1, 10), 50],
    [r.int(11, 25), 32],
    [r.int(26, 60), 14],
    [r.int(61, 120), 4],
  ] as const);
  const inDelta =
    outcome === "late" || outcome === "lateEarly"
      ? lateBy
      : r.weighted([
          [-r.int(15, 40), 45],
          [-r.int(1, 14), 40],
          [r.int(0, 4), 15],
        ] as const);
  const outDelta =
    outcome === "early" || outcome === "lateEarly"
      ? -r.int(10, 95)
      : r.weighted([
          [r.int(0, 8), 55],
          [r.int(9, 30), 35],
          [r.int(31, 55), 10],
        ] as const);

  const mobileShare =
    branch.kind === "office"
      ? 0.68
      : branch.kind === "warehouse"
        ? 0.55
        : branch.kind === "workshop"
          ? 0.15
          : 0.25;
  const pickMethod = (): Method => {
    const x = r.next();
    if (x < mobileShare) return "Mobile app";
    if (branch.kind === "office" && x < mobileShare + 0.22) return "Web";
    return "Face recognition machine";
  };
  const dist = () =>
    r.chance(0.955) ? branch.radius * (0.04 + r.next() * 0.8) : branch.radius + r.int(25, 1400);
  const raw: Raw = {
    outcome,
    inDelta,
    outDelta,
    inMethod: pickMethod(),
    outMethod: pickMethod(),
    inDist: dist(),
    outDist: dist(),
    inBearing: r.int(0, 359),
    outBearing: r.int(0, 359),
    liveIn: r.chance(0.985),
    liveOut: r.chance(0.99),
    faceIn: 86 + r.next() * 13,
    faceOut: 86 + r.next() * 13,
    device: r.pick(DEVICES[branch.id] ?? ["Face terminal"]),
  };
  rawCache.set(key, raw);
  return raw;
}

// ── Mutable state ──────────────────────────────────────────────────────────
export interface AttendanceOverride {
  clockIn: string | null;
  clockOut: string | null;
  method: Method;
  source: NonNullable<AttendanceRecord["source"]>;
  note: string | null;
}

export const attendanceOverrides = new Map<string, AttendanceOverride>();
export const attendanceLogs = new Map<string, AttendanceLog[]>();

/** Months closed for payroll (every month before this one); records there can't be edited. */
export const lockedMonths = new Set<string>(
  (() => {
    const out: string[] = [];
    for (let off = -1; monthKey(off) >= historyStartMonth(); off--) out.push(monthKey(off));
    return out;
  })(),
);

export function setAttendanceOverride(
  employeeId: string,
  date: string,
  o: AttendanceOverride,
  by: string,
  action: string,
) {
  const id = `${employeeId}|${date}`;
  attendanceOverrides.set(id, o);
  const log = attendanceLogs.get(id) ?? [];
  log.push({ at: new Date().toISOString(), by, action });
  attendanceLogs.set(id, log);
  bumpVersion();
}

// ── Overtime index ─────────────────────────────────────────────────────────
let otVersion = -1;
let otIndex = new Map<string, OvertimeRequest>();
function otFor(employeeId: string, date: string): OvertimeRequest | undefined {
  if (otVersion !== currentVersion()) {
    otVersion = currentVersion();
    otIndex = new Map();
    for (const r of overtimeRequests) {
      if (r.status === "approved" || r.status === "pending")
        otIndex.set(`${r.employeeId}|${r.date}`, r);
    }
  }
  return otIndex.get(`${employeeId}|${date}`);
}

// ── Derivation ─────────────────────────────────────────────────────────────
function punch(
  e: Employee,
  date: string,
  minutes: number,
  method: Method,
  dist: number,
  bearing: number,
  live: boolean,
  face: number,
  device: string,
): Punch {
  const b = branchById(e.branchId)!;
  if (method === "Mobile app") {
    const c = offsetCoord(b.lat, b.lng, dist, bearing);
    const d = Math.round(distanceM(b.lat, b.lng, c.lat, c.lng));
    return {
      at: isoAt(date, minutes),
      method,
      lat: c.lat,
      lng: c.lng,
      distance: d,
      insideGeofence: d <= b.radius,
      liveness: live ? "Passed" : "Failed",
      faceMatch: live ? Math.round(face * 10) / 10 : Math.round((48 + (face - 86) * 2) * 10) / 10,
      device: null,
    };
  }
  if (method === "Web") {
    return {
      at: isoAt(date, minutes),
      method,
      lat: null,
      lng: null,
      distance: null,
      insideGeofence: true,
      liveness: null,
      faceMatch: null,
      device: "Office network (IP allow-list)",
    };
  }
  return {
    at: isoAt(date, minutes),
    method,
    lat: b.lat,
    lng: b.lng,
    distance: null,
    insideGeofence: true,
    liveness: method === "Face recognition machine" ? "Passed" : null,
    faceMatch: method === "Face recognition machine" ? Math.round(face * 10) / 10 : null,
    device:
      method === "Face recognition machine"
        ? device
        : method === "Attendance machine import"
          ? "Fingerprint machine (imported)"
          : null,
  };
}

function base(e: Employee, date: string, s: Shift): AttendanceRecord {
  const id = `${e.id}|${date}`;
  return {
    id,
    employeeId: e.id,
    date,
    shiftCode: s.code,
    shiftName: s.name,
    scheduleIn: s.kind === "work" ? s.start : null,
    scheduleOut: s.kind === "work" ? s.end : null,
    clockIn: null,
    clockOut: null,
    status: "Day off",
    lateMinutes: 0,
    earlyMinutes: 0,
    workMinutes: 0,
    overtimeMinutes: 0,
    timeOff: null,
    holiday: null,
    source: null,
    edited: attendanceOverrides.has(id),
    locked: lockedMonths.has(date.slice(0, 7)),
    note: null,
    log: attendanceLogs.get(id) ?? [],
  };
}

export function deriveRecord(e: Employee, date: string, nowMs = Date.now()): AttendanceRecord {
  const s = shiftFor(e, date);
  const rec = base(e, date, s);
  const ot = otFor(e.id, date);
  if (ot?.status === "approved") rec.overtimeMinutes = ot.minutes;
  const override = attendanceOverrides.get(rec.id);

  if (s.kind !== "work") {
    rec.status = s.kind === "holiday" ? "Holiday" : "Day off";
    if (s.kind === "holiday") rec.holiday = holidayOn(date, e.branchId)?.name ?? "Public holiday";
    // Rest-day overtime still leaves punches.
    if (ot && ot.dayType !== "Workday") {
      const raw = rawFor(e, date);
      const inMin = toMin(ot.startTime) - 6 - (raw.inBearing % 9);
      const outMin = toMin(ot.endTime) + (raw.outBearing % 11);
      rec.clockIn = punch(
        e,
        date,
        inMin,
        raw.inMethod,
        raw.inDist,
        raw.inBearing,
        true,
        raw.faceIn,
        raw.device,
      );
      rec.clockOut = punch(
        e,
        date,
        outMin,
        raw.outMethod,
        raw.outDist,
        raw.outBearing,
        true,
        raw.faceOut,
        raw.device,
      );
      rec.source = "Live attendance";
      maskFuture(rec, nowMs);
      if (rec.clockIn && rec.clockOut)
        rec.workMinutes = Math.max(0, outMin - inMin - ot.breakMinutes);
    }
    return rec;
  }

  const leave = leaveOn(e.id, date);
  if (leave && !override) {
    const p = policyById(leave.policyId);
    rec.status = "Time off";
    rec.timeOff = {
      requestId: leave.id,
      policyId: leave.policyId,
      code: p?.code ?? "",
      name: p?.name ?? "",
    };
    if (!leave.halfDay) return rec;
  }

  const span = shiftSpan(s);
  let inMin: number | null;
  let outMin: number | null;
  let inMethod: Method;
  let outMethod: Method;
  const raw = rawFor(e, date);
  if (override) {
    inMin = override.clockIn ? toMin(override.clockIn) : null;
    outMin = override.clockOut ? toMin(override.clockOut) : null;
    if (inMin !== null && span.end > 1440 && inMin < 12 * 60) inMin += 1440;
    if (outMin !== null && inMin !== null && outMin <= inMin) outMin += 1440;
    if (outMin !== null && inMin === null && span.end > 1440 && outMin < span.start) outMin += 1440;
    inMethod = override.method;
    outMethod = override.method;
    rec.source = override.source;
    rec.note = override.note;
  } else {
    // Someone who stayed on for overtime came in and clocked out that day.
    const outcome =
      ot && (raw.outcome === "absent" || raw.outcome === "noOut") ? "ok" : raw.outcome;
    if (outcome === "absent" || (leave && leave.halfDay)) {
      if (leave?.halfDay) return rec;
      inMin = null;
      outMin = null;
    } else {
      inMin = span.start + raw.inDelta;
      let outDelta = raw.outDelta;
      if (ot && ot.dayType === "Workday") outDelta = ot.minutes + (raw.outBearing % 12);
      outMin = outcome === "noOut" ? null : span.end + outDelta;
    }
    inMethod = raw.inMethod;
    outMethod = raw.outMethod;
    rec.source = inMethod === "Face recognition machine" ? "Attendance machine" : "Live attendance";
  }

  if (inMin !== null)
    rec.clockIn = punch(
      e,
      date,
      inMin,
      inMethod,
      raw.inDist,
      raw.inBearing,
      override ? true : raw.liveIn,
      raw.faceIn,
      raw.device,
    );
  if (outMin !== null)
    rec.clockOut = punch(
      e,
      date,
      outMin,
      outMethod,
      raw.outDist,
      raw.outBearing,
      override ? true : raw.liveOut,
      raw.faceOut,
      raw.device,
    );
  maskFuture(rec, nowMs);

  const startMs = new Date(isoAt(date, span.start)).getTime();
  const endMs = new Date(isoAt(date, span.end)).getTime();
  if (!rec.clockIn) {
    if (rec.clockOut) {
      rec.status = "No clock out";
      rec.note = rec.note ?? "Clock-out without a clock-in";
    } else if (nowMs < startMs) rec.status = "Scheduled";
    else if (nowMs < endMs) rec.status = "Not clocked in";
    else rec.status = "Absent";
    if (rec.timeOff) rec.status = "Time off";
    return rec;
  }
  const inAt = new Date(rec.clockIn.at).getTime();
  const late = Math.round((inAt - startMs) / 60_000);
  if (late > s.graceIn) rec.lateMinutes = late;
  if (rec.clockOut) {
    const outAt = new Date(rec.clockOut.at).getTime();
    const early = Math.round((endMs - outAt) / 60_000);
    if (early > s.graceOut) rec.earlyMinutes = early;
    let brk = 0;
    if (s.breakStart && s.breakEnd) brk = (toMin(s.breakEnd) - toMin(s.breakStart) + 1440) % 1440;
    rec.workMinutes = Math.max(0, Math.round((outAt - inAt) / 60_000) - brk);
  }
  const workingNow = !rec.clockOut && nowMs < endMs + 4 * 3_600_000;
  if (rec.lateMinutes) rec.status = "Late";
  else if (rec.earlyMinutes) rec.status = "Early out";
  else if (!rec.clockOut && !workingNow) rec.status = "No clock out";
  else rec.status = "On time";
  if (rec.status === "Late" && !rec.clockOut && !workingNow)
    rec.note = rec.note ?? "No clock-out recorded";
  if (rec.timeOff) rec.status = "Time off";
  return rec;
}

function maskFuture(rec: AttendanceRecord, nowMs: number) {
  if (rec.clockIn && new Date(rec.clockIn.at).getTime() > nowMs) rec.clockIn = null;
  if (rec.clockOut && new Date(rec.clockOut.at).getTime() > nowMs) rec.clockOut = null;
}

/** Earliest date with complete attendance, time off and overtime on record. */
export const ATTENDANCE_START = () => historyStart();

export function attendanceForDate(date: string, list: Employee[] = employees): AttendanceRecord[] {
  if (date > day(0)) {
    // Future days only show the roster (scheduled shifts).
    return list.filter((e) => employedOn(e, date)).map((e) => deriveRecord(e, date));
  }
  const now = Date.now();
  return list.filter((e) => employedOn(e, date)).map((e) => deriveRecord(e, date, now));
}

export function attendanceRecord(employeeId: string, date: string): AttendanceRecord | undefined {
  const e = employeeById(employeeId);
  if (!e || !employedOn(e, date)) return undefined;
  return deriveRecord(e, date);
}

/** Every day of a month up to today for one employee. */
export function employeeMonth(employeeId: string, monthKey: string): AttendanceRecord[] {
  const e = employeeById(employeeId);
  if (!e) return [];
  const [y, m] = monthKey.split("-").map(Number);
  const last = new Date(y!, m!, 0).getDate();
  const from = `${monthKey}-01`;
  const to = `${monthKey}-${String(last).padStart(2, "0")}`;
  const now = Date.now();
  return dateRange(from, to)
    .filter((d) => employedOn(e, d))
    .map((d) => deriveRecord(e, d, now));
}

export interface MonthlyRecap {
  employeeId: string;
  monthKey: string;
  scheduledDays: number;
  presentDays: number;
  onTimeDays: number;
  lateCount: number;
  lateMinutes: number;
  earlyOutCount: number;
  absentDays: number;
  noClockOut: number;
  leaveDays: number;
  workMinutes: number;
  overtimeMinutes: number;
  /** Night shifts (P3) worked. */
  nightShifts: number;
  attendanceRate: number;
}

export function recapFor(employeeId: string, monthKey: string): MonthlyRecap {
  const rows = employeeMonth(employeeId, monthKey).filter((r) => r.date <= day(0));
  const r: MonthlyRecap = {
    employeeId,
    monthKey,
    scheduledDays: 0,
    presentDays: 0,
    onTimeDays: 0,
    lateCount: 0,
    lateMinutes: 0,
    earlyOutCount: 0,
    absentDays: 0,
    noClockOut: 0,
    leaveDays: 0,
    workMinutes: 0,
    overtimeMinutes: 0,
    nightShifts: 0,
    attendanceRate: 0,
  };
  for (const a of rows) {
    r.overtimeMinutes += a.overtimeMinutes;
    if (a.status === "Day off" || a.status === "Holiday" || a.status === "Scheduled") continue;
    r.scheduledDays++;
    if (a.status === "Time off") {
      r.leaveDays++;
      continue;
    }
    if (a.status === "Absent") {
      r.absentDays++;
      continue;
    }
    if (a.status === "Not clocked in") continue;
    if (a.clockIn) r.presentDays++;
    if (a.clockIn && a.shiftCode === "P3") r.nightShifts++;
    if (a.status === "On time") r.onTimeDays++;
    if (a.lateMinutes) {
      r.lateCount++;
      r.lateMinutes += a.lateMinutes;
    }
    if (a.earlyMinutes) r.earlyOutCount++;
    if (a.status === "No clock out") r.noClockOut++;
    r.workMinutes += a.workMinutes;
  }
  const expected = r.scheduledDays - r.leaveDays;
  r.attendanceRate = expected > 0 ? (r.presentDays / expected) * 100 : 100;
  return r;
}

/** Everything that punched today (and last night's overnight shifts) up to now. */
export function todaysPunches() {
  const t = day(0);
  const y = day(-1);
  const now = Date.now();
  const startMs = today().getTime();
  const out: { record: AttendanceRecord; kind: "Clock in" | "Clock out"; punch: Punch }[] = [];
  for (const e of employees) {
    for (const d of [y, t]) {
      if (!employedOn(e, d)) continue;
      const rec = deriveRecord(e, d, now);
      for (const [kind, p] of [
        ["Clock in", rec.clockIn],
        ["Clock out", rec.clockOut],
      ] as const) {
        if (!p) continue;
        const ms = new Date(p.at).getTime();
        if (ms >= startMs && ms <= now) out.push({ record: rec, kind, punch: p });
      }
    }
  }
  return out.sort((a, b) => b.punch.at.localeCompare(a.punch.at));
}
