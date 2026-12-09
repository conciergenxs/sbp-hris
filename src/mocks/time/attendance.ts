/**
 * Attendance records. Punches are generated per (employee, day) from a
 * stable random stream and cached, so any date can be opened instantly and
 * always shows the same data. Everything that can change during the session
 * (shift overrides, leave approvals, overtime, manual adjustments, imports)
 * is applied when a record is read, so the view is always current. Today is
 * shown as of the attendance clock (`attendanceNow()`, the end of the day), so
 * it reads as a complete day; the app's featured accounts follow the demo
 * clock instead.
 */
import { attendanceNowMs, day, demoNow, demoNowMs, monthKey, parseYmd } from "@/mocks/dates";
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
  employedOn,
  historyStart,
  historyStartMonth,
  hrApproverFor,
  isoAt,
  rngFor,
  toMin,
} from "@/mocks/time/util";
import { addMockFileDescriber } from "@/mocks/files";
import { checksFor, fixAt, type GeoFix } from "@/mocks/time/geo";
import { fetchPhoto, selfiePhoto } from "@/mocks/time/photos";
import { liveDay, liveFlagged } from "@/mocks/app/attendance";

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
  | "GPS and selfie"
  | "Face recognition terminal"
  | "Attendance machine import"
  | "Manual adjustment";

/** What the AI checks decided when the selfie was taken. */
export type CheckResult = "passed" | "flagged";
export type CheckFlag = "face" | "location";

export interface PunchReview {
  status: "pending" | "accepted" | "rejected";
  byId: string | null;
  at: string | null;
  note: string | null;
}

export interface Punch {
  at: string;
  method: Method;
  /** Where the phone was (GPS and selfie only). */
  location: GeoFix | null;
  /** The employee's note on the punch. */
  note: string | null;
  /** Face terminal name, or the import source. */
  device: string | null;
  /** Live selfie taken after the scan. */
  selfie: string | null;
  /** Selfie face against the employee's registered photo, in percent. */
  faceMatch: number | null;
  check: CheckResult | null;
  /** Which checks fell below the site threshold. */
  flags: CheckFlag[];
  /** HR review of a flagged clock-in. */
  review: PunchReview | null;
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
  /** A flagged clock-in HR rejected: kept for the record, not counted. */
  rejectedIn: Punch | null;
  status: AttStatus;
  lateMinutes: number;
  earlyMinutes: number;
  workMinutes: number;
  overtimeMinutes: number;
  timeOff: { requestId: string; policyId: string; code: string; name: string } | null;
  holiday: string | null;
  source:
    | "GPS and selfie"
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
  /** Small stable offsets for rest-day overtime punch times. */
  jitA: number;
  jitB: number;
  /** Where in the site each punch was taken: metres from the pin, bearing, GPS accuracy. */
  inSpot: [number, number, number];
  outSpot: [number, number, number];
  inFace: number;
  outFace: number;
  /** Which check a GPS clock-in fails, if any. */
  inFlag: "face" | "location" | "both" | null;
  /** How far outside the site a location-flagged clock-in was (home or a street nearby). */
  away: "home" | "street";
  /** Index into the note lists, or -1 for no note. */
  inNote: number;
  outNote: number;
  /** How HR settled a flagged clock-in once reviewed. */
  verdict: "accepted" | "rejected";
  reviewAfter: number;
  device: string;
}

/** Share of GPS clock-ins whose selfie fails a check: a handful a day across the group. */
const FLAG_RATE = 0.03;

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

  const qrShare =
    branch.kind === "office"
      ? 0.9
      : branch.kind === "warehouse"
        ? 0.62
        : branch.kind === "workshop"
          ? 0.55
          : 0.42;
  const pickMethod = (): Method =>
    r.next() < qrShare ? "GPS and selfie" : "Face recognition terminal";
  // Inside the site: mostly near the pin, sometimes out by the gate.
  const radius = checksFor(branch.id).radius;
  const spot = (): [number, number, number] => [
    radius * (0.08 + r.next() * 0.72),
    r.int(0, 359),
    r.int(5, 24),
  ];
  // Today carries a few more, so the review queue and the map have examples.
  const inFlag = r.chance(date === day(0) ? FLAG_RATE * 2.5 : FLAG_RATE)
    ? r.weighted([
        ["location", 55],
        ["face", 35],
        ["both", 10],
      ] as const)
    : null;
  const faceFail = inFlag === "face" || inFlag === "both";
  const raw: Raw = {
    outcome,
    inDelta,
    outDelta,
    inMethod: pickMethod(),
    outMethod: pickMethod(),
    jitA: r.int(0, 359),
    jitB: r.int(0, 359),
    inSpot: spot(),
    outSpot: spot(),
    inFace: faceFail ? 41 + r.next() * 38 : 87 + r.next() * 12.4,
    outFace: 87 + r.next() * 12.4,
    inFlag,
    away: r.chance(0.3) ? "home" : "street",
    inNote: r.chance(0.07) ? r.int(0, 99) : -1,
    outNote: r.chance(0.06) ? r.int(0, 99) : -1,
    verdict: r.chance(0.85) ? "accepted" : "rejected",
    reviewAfter: r.int(12, 240),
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
  log.push({ at: demoNow().toISOString(), by, action });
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

// ── Clock-in reviews ───────────────────────────────────────────────────────
/** HR decisions on flagged clock-ins taken during the session, by record id. */
export const reviewDecisions = new Map<string, PunchReview>();

/** Nobody clocks in later than 2 hours after shift start; past that it's an absence. */
const NO_SHOW_AFTER_MS = 2 * 3_600_000;

/** Days tracked in the employee app keep clock-in open until 4 hours after the shift. */
const LIVE_GRACE_MS = 4 * 3_600_000;

/** Flagged clock-ins this recent are still waiting for HR, unless decided. */
const PENDING_WINDOW_MS = 18 * 3_600_000;

const ACCEPT_NOTES = [
  null,
  null,
  "Confirmed with the shift supervisor.",
  "Low light at the gate; face confirmed on CCTV.",
  "Supplier visit approved by the supervisor.",
];
const REJECT_NOTES = [
  "Clock-in was not taken at the site.",
  "Face does not match the registered photo.",
  "Selfie taken away from the site. Submit a correction with your supervisor's note.",
];

/** Notes employees leave on a punch, in their own words. */
const IN_NOTES = [
  "Macet di tol Jakarta–Tangerang",
  "Antar anak sekolah dulu",
  "Hujan deras, motor mogok sebentar",
  "Masuk sesuai jadwal tukar shift",
  "Kereta KRL tertahan di Duri",
];
const OUT_NOTES = [
  "Pulang sesuai jadwal",
  "Lanjut lembur sesuai SPL",
  "Izin pulang, sudah lapor supervisor",
  "Serah terima shift ke tim malam",
];
const AWAY_NOTES = [
  "Kunjungan ke supplier di Pasar Pagi",
  "Antar sampel ke klien dulu",
  "Meeting di Head Office pagi ini",
  "Ban motor bocor, absen dari bengkel",
  "Ambil dokumen di kantor pajak",
];

export function selfiePath(employeeId: string, date: string, kind: "in" | "out"): string {
  return `/files/selfies/${employeeId}/${date}/${kind}`;
}

// ── Derivation ─────────────────────────────────────────────────────────────
function punch(
  e: Employee,
  date: string,
  minutes: number,
  method: Method,
  raw: Raw,
  kind: "in" | "out",
  nowMs: number,
): Punch {
  const at = isoAt(date, minutes);
  const empty: Punch = {
    at,
    method,
    location: null,
    note: null,
    device: null,
    selfie: null,
    faceMatch: null,
    check: null,
    flags: [],
    review: null,
  };
  if (method === "Face recognition terminal") return { ...empty, device: raw.device };
  if (method === "Attendance machine import")
    return { ...empty, device: "Fingerprint machine (imported)" };
  if (method !== "GPS and selfie") return empty;

  const face = Math.round((kind === "in" ? raw.inFace : raw.outFace) * 10) / 10;
  const flag = kind === "in" ? raw.inFlag : null;
  const flags: CheckFlag[] = flag === "both" ? ["face", "location"] : flag ? [flag] : [];
  const away = flags.includes("location");
  const [m, bearing, acc] = kind === "in" ? raw.inSpot : raw.outSpot;
  const meters = away
    ? raw.away === "home"
      ? 1800 + ((raw.jitA * 37) % 7200)
      : checksFor(e.branchId).radius + 60 + ((raw.jitB * 13) % 520)
    : m;
  const location = fixAt(e.branchId, meters, bearing, away ? acc + 6 : acc, raw.jitA);
  const noteIdx = kind === "in" ? raw.inNote : raw.outNote;
  const note = away
    ? AWAY_NOTES[raw.jitB % AWAY_NOTES.length]!
    : noteIdx >= 0
      ? (kind === "in" ? IN_NOTES : OUT_NOTES)[
          noteIdx % (kind === "in" ? IN_NOTES : OUT_NOTES).length
        ]!
      : null;
  let review: PunchReview | null = null;
  if (flags.length) {
    const id = `${e.id}|${date}`;
    const decided = reviewDecisions.get(id);
    const ms = new Date(at).getTime();
    if (decided) review = decided;
    else if (ms >= nowMs - PENDING_WINDOW_MS)
      review = { status: "pending", byId: null, at: null, note: null };
    else {
      const rr = rngFor("review", e.id, date);
      review = {
        status: raw.verdict,
        byId: hrApproverFor(e).id,
        at: new Date(Math.min(ms + raw.reviewAfter * 60_000, nowMs - 60_000)).toISOString(),
        note: raw.verdict === "accepted" ? rr.pick(ACCEPT_NOTES) : rr.pick(REJECT_NOTES),
      };
    }
  }
  return {
    ...empty,
    location,
    note,
    selfie: selfiePath(e.id, date, kind),
    faceMatch: face,
    check: flags.length ? "flagged" : "passed",
    flags,
    review,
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
    rejectedIn: null,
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

export function deriveRecord(
  e: Employee,
  date: string,
  nowMs = attendanceNowMs(),
): AttendanceRecord {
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
      const inMin = toMin(ot.startTime) - 6 - (raw.jitA % 9);
      const outMin = toMin(ot.endTime) + (raw.jitB % 11);
      rec.clockIn = punch(e, date, inMin, raw.inMethod, raw, "in", nowMs);
      rec.clockOut = punch(e, date, outMin, raw.outMethod, raw, "out", nowMs);
      rec.source = raw.inMethod === "GPS and selfie" ? "GPS and selfie" : "Attendance machine";
      maskFuture(rec, nowMs);
      dropRejected(rec);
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
  // Punched in the employee app: those punches are the day.
  const live = override ? null : liveDay(e.id, date);
  if (live) {
    inMin = null;
    outMin = null;
    inMethod = "GPS and selfie";
    outMethod = "GPS and selfie";
    rec.source = live.in || live.out ? "GPS and selfie" : null;
  } else if (override) {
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
      if (ot && ot.dayType === "Workday") outDelta = ot.minutes + (raw.jitB % 12);
      outMin = outcome === "noOut" ? null : span.end + outDelta;
    }
    inMethod = raw.inMethod;
    outMethod = raw.outMethod;
    rec.source = inMethod === "GPS and selfie" ? "GPS and selfie" : "Attendance machine";
  }

  if (live) {
    rec.clockIn = live.in && livePunch(rec.id, live.in);
    rec.clockOut = live.out;
  } else {
    if (inMin !== null) rec.clockIn = punch(e, date, inMin, inMethod, raw, "in", nowMs);
    if (outMin !== null) rec.clockOut = punch(e, date, outMin, outMethod, raw, "out", nowMs);
    maskFuture(rec, nowMs);
  }
  dropRejected(rec);

  const startMs = new Date(isoAt(date, span.start)).getTime();
  const endMs = new Date(isoAt(date, span.end)).getTime();
  // The presenter's own day runs on the demo clock; everyone else's is closed.
  if (live) nowMs = demoNowMs();
  if (!rec.clockIn) {
    if (rec.rejectedIn) {
      rec.status = nowMs < endMs ? "Not clocked in" : "Absent";
      rec.note = rec.note ?? "Clock-in rejected at review. Waiting for an attendance correction.";
    } else if (rec.clockOut) {
      rec.status = "No clock out";
      rec.note = rec.note ?? "Clock-out without a clock-in";
    } else if (nowMs < startMs) rec.status = "Scheduled";
    else if (nowMs < (live ? endMs + LIVE_GRACE_MS : Math.min(endMs, startMs + NO_SHOW_AFTER_MS)))
      rec.status = "Not clocked in";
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

/** An app clock-in with HR's latest decision on it, if it was flagged. */
function livePunch(id: string, p: Punch): Punch {
  if (!p.flags.length) return p;
  return { ...p, review: reviewDecisions.get(id) ?? p.review };
}

/** A rejected clock-in no longer counts; the record keeps it for reference. */
function dropRejected(rec: AttendanceRecord) {
  if (rec.clockIn?.review?.status === "rejected") {
    rec.rejectedIn = rec.clockIn;
    rec.clockIn = null;
  }
}

function maskFuture(rec: AttendanceRecord, nowMs: number) {
  if (rec.clockIn && new Date(rec.clockIn.at).getTime() > nowMs) rec.clockIn = null;
  if (rec.clockOut && new Date(rec.clockOut.at).getTime() > nowMs) rec.clockOut = null;
}

/** Earliest date with complete attendance, time off and overtime on record. */
export const ATTENDANCE_START = () => historyStart();

/**
 * `nowMs`: the moment today is shown at. The dashboard shows the whole day;
 * the employee app passes the demo clock so a manager's team view matches
 * the phone's time.
 */
export function attendanceForDate(
  date: string,
  list: Employee[] = employees,
  nowMs = attendanceNowMs(),
): AttendanceRecord[] {
  if (date > day(0)) {
    // Future days only show the roster (scheduled shifts).
    return list.filter((e) => employedOn(e, date)).map((e) => deriveRecord(e, date));
  }
  const now = nowMs;
  return list.filter((e) => employedOn(e, date)).map((e) => deriveRecord(e, date, now));
}

export function attendanceRecord(
  employeeId: string,
  date: string,
  nowMs = attendanceNowMs(),
): AttendanceRecord | undefined {
  const e = employeeById(employeeId);
  if (!e || !employedOn(e, date)) return undefined;
  return deriveRecord(e, date, nowMs);
}

/** Every day of a month up to today for one employee. */
export function employeeMonth(
  employeeId: string,
  monthKey: string,
  nowMs = attendanceNowMs(),
): AttendanceRecord[] {
  const e = employeeById(employeeId);
  if (!e) return [];
  const [y, m] = monthKey.split("-").map(Number);
  const last = new Date(y!, m!, 0).getDate();
  const from = `${monthKey}-01`;
  const to = `${monthKey}-${String(last).padStart(2, "0")}`;
  const now = nowMs;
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
  /** GPS clock-ins that failed a check and went a check and went to HR review. */
  flaggedClockIns: number;
  /** Flagged clock-ins HR rejected. */
  rejectedClockIns: number;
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
    flaggedClockIns: 0,
    rejectedClockIns: 0,
    attendanceRate: 0,
  };
  for (const a of rows) {
    r.overtimeMinutes += a.overtimeMinutes;
    if (a.clockIn?.check === "flagged" || a.rejectedIn) r.flaggedClockIns++;
    if (a.rejectedIn) r.rejectedClockIns++;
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

/** Everything that punched today, up to the attendance clock. */
export function todaysPunches() {
  const t = day(0);
  const now = attendanceNowMs();
  const startMs = parseYmd(t).getTime();
  const out: { record: AttendanceRecord; kind: "Clock in" | "Clock out"; punch: Punch }[] = [];
  for (const e of employees) {
    if (!employedOn(e, t)) continue;
    const rec = deriveRecord(e, t, now);
    for (const [kind, p] of [
      ["Clock in", rec.clockIn],
      ["Clock out", rec.clockOut],
    ] as const) {
      if (!p) continue;
      const ms = new Date(p.at).getTime();
      if (ms >= startMs && ms <= now) out.push({ record: rec, kind, punch: p });
    }
  }
  return out.sort((a, b) => b.punch.at.localeCompare(a.punch.at));
}

/** Flagged clock-ins still waiting for HR, oldest first: yesterday's and today's. */
export function pendingReviews(list: Employee[] = employees): AttendanceRecord[] {
  const now = attendanceNowMs();
  const out: AttendanceRecord[] = [];
  for (const e of list) {
    for (const d of [day(-1), day(0)]) {
      if (!employedOn(e, d)) continue;
      const raw = rawFor(e, d);
      if (!raw.inFlag && !liveFlagged(e.id, d)) continue;
      const rec = deriveRecord(e, d, now);
      if (rec.clockIn?.review?.status === "pending") out.push(rec);
    }
  }
  return out.sort((a, b) => a.clockIn!.at.localeCompare(b.clockIn!.at));
}

/** HR settles a flagged clock-in. A rejected one no longer counts for the day. */
export function decideReview(
  employeeId: string,
  date: string,
  status: "accepted" | "rejected",
  note: string | null,
  by: string,
) {
  const id = `${employeeId}|${date}`;
  const at = demoNow().toISOString();
  reviewDecisions.set(id, { status, byId: by, at, note });
  const log = attendanceLogs.get(id) ?? [];
  log.push({
    at,
    by,
    action:
      status === "accepted"
        ? "Flagged clock-in accepted"
        : `Flagged clock-in rejected: ${note ?? ""}`.trim(),
  });
  attendanceLogs.set(id, log);
  bumpVersion();
}

/** Flagged clock-ins HR rejected between two dates (for seeding corrections). */
export function rejectedClockIns(from: string, to: string): AttendanceRecord[] {
  const out: AttendanceRecord[] = [];
  const dates = dateRange(from, to);
  for (const e of employees) {
    for (const d of dates) {
      if (!employedOn(e, d) || !rawFor(e, d).inFlag) continue;
      const rec = deriveRecord(e, d);
      if (rec.rejectedIn) out.push(rec);
    }
  }
  return out;
}

// Selfies are drawn on demand from the same stable stream as the punch.
addMockFileDescriber((path) => {
  const m = /^\/files\/selfies\/([^/]+)\/(\d{4}-\d{2}-\d{2})\/(in|out)$/.exec(path);
  if (!m) return null;
  const e = employeeById(m[1]);
  if (!e) return null;
  const date = m[2]!;
  const kind = m[3] as "in" | "out";
  const raw = rawFor(e, date);
  const flag = kind === "in" ? raw.inFlag : null;
  const url = selfiePhoto(e.id, e.gender, flag, `${e.id}|${date}|${kind}`);
  return { kind: "custom", build: () => fetchPhoto(url) };
});
