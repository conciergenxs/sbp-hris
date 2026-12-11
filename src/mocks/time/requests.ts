/**
 * Attendance correction requests (forgot to clock out, a clock-in HR
 * rejected at review, machine offline) and change-shift requests.
 */
import { createRng } from "@/mocks/rng";
import { at, day, minutesAgo, parseYmd } from "@/mocks/dates";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";
import {
  deriveRecord,
  rejectedClockIns,
  setAttendanceOverride,
  type AttendanceRecord,
} from "@/mocks/time/attendance";
import { overtimeHistory } from "@/mocks/time/overtime-source";
import { setRosterShift, shiftByCode, shiftCodeFor, shiftFor } from "@/mocks/time/shifts";
import { buildSteps, clampPast, employedOn } from "@/mocks/time/util";

export interface CorrectionRequest {
  id: string;
  employeeId: string;
  date: string;
  originalIn: string | null;
  originalOut: string | null;
  clockIn: string | null;
  clockOut: string | null;
  reason: string;
  category:
    | "Forgot to clock out"
    | "Forgot to clock in"
    | "Attendance rejected"
    | "Machine offline"
    | "Wrong time recorded";
  attachmentName: string | null;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  filedBy: string | null;
}

export interface ShiftChangeRequest {
  id: string;
  employeeId: string;
  date: string;
  fromShift: string;
  toShift: string;
  reason: string;
  swapWithId: string | null;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  filedBy: string | null;
}

const hhmm = (iso: string | undefined | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

function seedCorrections(): CorrectionRequest[] {
  const rng = createRng(7070);
  const out: CorrectionRequest[] = [];
  const pool = employees.filter((e) => e.active);
  let tries = 0;
  // Most clock-ins HR rejected come back as a correction request.
  const rejected = rejectedClockIns(day(-20), day(-1)).filter(() => rng.chance(0.5));
  while (out.length < 22 + rejected.length && tries++ < 700) {
    const forced: AttendanceRecord | undefined = rejected[tries - 1];
    const e = forced ? employeeById(forced.employeeId)! : rng.pick(pool);
    const date = forced ? forced.date : day(-rng.int(1, 20));
    const offset = Math.round((parseYmd(date).getTime() - parseYmd(day(0)).getTime()) / 86_400_000);
    if (!employedOn(e, date) || out.some((c) => c.employeeId === e.id && c.date === date)) continue;
    const rec = forced ?? deriveRecord(e, date);
    const s = shiftFor(e, date);
    if (s.kind !== "work") continue;
    let category: CorrectionRequest["category"];
    let clockIn: string | null = hhmm(rec.clockIn?.at);
    let clockOut: string | null = hhmm(rec.clockOut?.at);
    const rejectedDay = rec.status === "Rejected";
    if (rec.status === "No clock out" && !rejectedDay) {
      category = "Forgot to clock out";
      clockOut = s.end;
    } else if (rec.status === "Absent" && !rejectedDay) {
      category = rng.pick(["Machine offline", "Forgot to clock in"] as const);
      clockIn = s.start;
      clockOut = s.end;
    } else if (rejectedDay) {
      category = "Attendance rejected";
      clockIn = hhmm(rec.clockIn?.at) ?? s.start;
      clockOut = clockOut ?? s.end;
    } else if (rec.status === "Late" && rec.lateMinutes < 40 && rng.chance(0.5)) {
      category = "Wrong time recorded";
      clockIn = s.start;
    } else continue;
    const reasons: Record<CorrectionRequest["category"], string[]> = {
      "Forgot to clock out": [
        "Phone battery died at the end of the shift.",
        "Left in a hurry for a family emergency and forgot to clock out.",
        "App froze when I tried to clock out.",
      ],
      "Forgot to clock in": [
        "Came in through the loading dock and forgot to clock in.",
        "Was called straight to the line by my supervisor.",
      ],
      "Attendance rejected": [
        "I was at the gate; the selfie came out dark before sunrise.",
        "Scanned at the dock because the gate queue was long. My supervisor can confirm.",
        "Was sent to the supplier in Glodok first and came to site after.",
      ],
      "Machine offline": [
        "My phone battery died before I could clock in.",
        "Power outage, the terminal did not record.",
      ],
      "Wrong time recorded": [
        "Was at the gate on time but the queue at the terminal was long.",
        "Clocked in at the gate; the app synced late.",
      ],
    };
    const recent = offset >= -4;
    let status: InboxStatus = recent
      ? rng.weighted([
          ["pending", 75],
          ["approved", 25],
        ] as const)
      : rng.weighted([
          ["approved", 75],
          ["rejected", 18],
          ["pending", 7],
        ] as const);
    if (offset < -12 && status === "pending") status = "approved";
    let submittedAt =
      recent && status === "pending" && rng.chance(0.5)
        ? minutesAgo(rng.int(30, 420))
        : at(offset + rng.int(0, 1), rng.int(8, 20), rng.int(0, 59));
    if (new Date(submittedAt).getTime() > Date.now()) submittedAt = minutesAgo(rng.int(30, 300));
    const steps = buildSteps(
      e.id,
      status,
      (i) => at(Math.min(offset + 1 + i, 0), rng.int(8, 12), rng.int(0, 59)),
      {
        approvedSteps: status === "pending" ? (rng.chance(0.3) ? 1 : 0) : 0,
        note:
          status === "rejected"
            ? rng.pick([
                "CCTV shows arrival at 08:52. Please submit the actual time.",
                "No supporting evidence. Use the attendance terminal next time.",
              ])
            : undefined,
      },
    );
    for (const st of steps)
      if (st.actedAt && new Date(st.actedAt).getTime() > Date.now())
        st.actedAt = minutesAgo(rng.int(5, 60));
    out.push({
      id: `cor-${String(out.length + 1).padStart(3, "0")}`,
      employeeId: e.id,
      date,
      originalIn: hhmm(rec.clockIn?.at),
      originalOut: hhmm(rec.clockOut?.at),
      clockIn,
      clockOut,
      reason: rng.pick(reasons[category]),
      category,
      attachmentName:
        category === "Attendance rejected" || rng.chance(0.3)
          ? rng.pick(["surat-jalan.jpg", "screenshot-app.png", "memo-supervisor.pdf"])
          : null,
      submittedAt,
      status,
      steps,
      filedBy: null,
    });
  }
  // Apply already approved corrections to the attendance record.
  for (const c of out)
    if (c.status === "approved") applyCorrection(c, c.steps[c.steps.length - 1]?.approverId ?? "");
  return out.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function applyCorrection(c: CorrectionRequest, by: string) {
  setAttendanceOverride(
    c.employeeId,
    c.date,
    {
      clockIn: c.clockIn,
      clockOut: c.clockOut,
      method: "Manual adjustment",
      source: "Correction request",
      note: c.reason,
    },
    by,
    `Correction request approved: ${c.clockIn ?? "-"} to ${c.clockOut ?? "-"}`,
  );
}

function seedShiftChanges(): ShiftChangeRequest[] {
  const rng = createRng(9191);
  // Everyone works days, so a change is a half day on a weekday, or a full
  // Saturday to make up hours. Days with overtime on file are left alone.
  const pool = employees.filter(
    (e) => e.active && (e.scheduleId === "sch-factory-day" || e.scheduleId === "sch-office-sat"),
  );
  const out: ShiftChangeRequest[] = [];
  const shortDay = [
    "Taking my child to the puskesmas in the afternoon.",
    "Accompanying my wife to her check-up.",
    "Moving house on this day.",
    "Family event in the afternoon.",
  ];
  const fullSaturday = [
    "Making up the hours from my half day last week.",
    "Covering the Saturday stock count.",
  ];
  let tries = 0;
  while (out.length < 14 && tries++ < 400) {
    const e = rng.pick(pool);
    const offset = rng.int(-18, 10);
    const date = day(offset);
    if (
      overtimeHistory(date.slice(0, 7))
        .get(e.id)
        ?.some((o) => o.date === date)
    )
      continue;
    const from = shiftCodeFor(e, date);
    const half = e.scheduleId === "sch-factory-day" ? "FDS" : "OSAT";
    const full = e.scheduleId === "sch-factory-day" ? "FD" : "OF6";
    let to: string;
    let reason: string;
    if (from === full) {
      to = half;
      reason = rng.pick(shortDay);
    } else if (from === half) {
      to = full;
      reason = rng.pick(fullSaturday);
    } else continue;
    const swap = rng.chance(0.4)
      ? (pool.find(
          (x) =>
            x.id !== e.id &&
            x.branchId === e.branchId &&
            x.scheduleId === e.scheduleId &&
            shiftCodeFor(x, date) === to,
        ) ?? null)
      : null;
    const past = offset < 0;
    let status: InboxStatus = past
      ? rng.weighted([
          ["approved", 80],
          ["rejected", 20],
        ] as const)
      : rng.weighted([
          ["pending", 70],
          ["approved", 30],
        ] as const);
    if (offset < -2 && status === "pending") status = "approved";
    const subOffset = Math.min(offset - rng.int(1, 5), 0);
    const steps = buildSteps(
      e.id,
      status,
      (i) => at(Math.min(subOffset + 1 + i, 0), rng.int(8, 16), rng.int(0, 59)),
      {
        approvedSteps: status === "pending" && rng.chance(0.3) ? 1 : 0,
        note: status === "rejected" ? "The line is short-staffed on that day." : undefined,
      },
    );
    for (const st of steps)
      if (st.actedAt && new Date(st.actedAt).getTime() > Date.now())
        st.actedAt = minutesAgo(rng.int(5, 60));
    // `swap` is still drawn above so the rest of the seed stays the same.
    void swap;
    const req: ShiftChangeRequest = {
      id: `scr-${String(out.length + 1).padStart(3, "0")}`,
      employeeId: e.id,
      date,
      fromShift: from,
      toShift: to,
      reason,
      // The app has no swap partner; a change is for the employee alone.
      swapWithId: null,
      submittedAt:
        status === "pending" && rng.chance(0.5)
          ? minutesAgo(rng.int(40, 600))
          : clampPast(at(subOffset, rng.int(8, 20), rng.int(0, 59)), 200),
      status,
      steps,
      filedBy: null,
    };
    out.push(req);
    if (status === "approved") applyShiftChange(req, steps[steps.length - 1]?.approverId ?? "");
  }
  return out.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function applyShiftChange(r: ShiftChangeRequest, by: string) {
  setRosterShift(r.employeeId, r.date, r.toShift, by, "Change-shift request approved");
  if (r.swapWithId)
    setRosterShift(r.swapWithId, r.date, r.fromShift, by, "Swap from change-shift request");
}

export const correctionRequests: CorrectionRequest[] = seedCorrections();
export const shiftChangeRequests: ShiftChangeRequest[] = seedShiftChanges();

export function shiftLabel(code: string) {
  const s = shiftByCode(code);
  return s ? `${s.name} (${s.kind === "work" ? `${s.start}–${s.end}` : "no work"})` : code;
}

export type { Employee };
