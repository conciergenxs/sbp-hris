/**
 * Wulan's attendance story for the Kehadiran screens, so Log absen, Koreksi
 * absen and Tukar shift open with real-looking history instead of an empty
 * list: a late morning, a missed clock-in and a missed clock-out this month
 * (no corrections filed yet, so the demo can file one), and shift changes
 * around the year-end closing.
 *
 * Records go into the Time module's own stores (attendance overrides,
 * correction and change-shift requests, the roster), exactly as their
 * create and approve functions would leave them, so the dashboard sees the
 * same thing. Called once from `seedAppState()`.
 */
import { at, day, parseYmd } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { attendanceOverrides } from "@/mocks/time/attendance";
import {
  applyShiftChange,
  correctionRequests,
  shiftChangeRequests,
  type ShiftChangeRequest,
} from "@/mocks/time/requests";
import { shiftCodeFor, shiftFor } from "@/mocks/time/shifts";
import { buildSteps, bumpVersion } from "@/mocks/time/util";
import type { InboxStatus } from "@/mocks/inbox";

const WULAN = "emp-007";

/** Offset (days from today) of the n-th working day before today, n = 1 is the latest. */
function workdayBack(n: number, from = 0): number | null {
  const e = employeeById(WULAN);
  if (!e) return null;
  let seen = 0;
  for (let k = from - 1; k > from - 60; k--) {
    if (shiftFor(e, day(k)).kind === "work") seen++;
    if (seen === n) return k;
  }
  return null;
}

/** Offset of the first day on/after `from` days that is `weekday` (0 = Sun) and has shift `code`. */
function nextDay(from: number, weekday: number, code?: string): number | null {
  const e = employeeById(WULAN);
  if (!e) return null;
  for (let k = from; k < from + 28; k++) {
    const d = day(k);
    if (parseYmd(d).getDay() !== weekday) continue;
    if (!code || shiftCodeFor(e, d) === code) return k;
  }
  return null;
}

/** The recorded punches for a day, kept by the app as if it had come from the phone. */
function record(date: string, clockIn: string | null, clockOut: string | null) {
  attendanceOverrides.set(`${WULAN}|${date}`, {
    clockIn,
    clockOut,
    method: "GPS and selfie",
    source: "GPS and selfie",
    note: null,
  });
}

function shiftChange(
  offset: number | null,
  s: {
    to: string;
    reason: string;
    status: InboxStatus;
    /** Days before the date it was sent. */
    sentBefore: number;
    approvedSteps?: number;
    note?: string;
  },
) {
  const e = employeeById(WULAN);
  if (offset === null || !e) return;
  const date = day(offset);
  if (shiftChangeRequests.some((x) => x.employeeId === WULAN && x.date === date)) return;
  const sentOffset = Math.min(offset - s.sentBefore, 0);
  const steps = buildSteps(WULAN, s.status, (i) => at(Math.min(sentOffset + 1 + i, 0), 10 + i, 5), {
    approvedSteps: s.approvedSteps,
    note: s.note,
  });
  for (const st of steps)
    if (st.actedAt && new Date(st.actedAt).getTime() > Date.now())
      st.actedAt = new Date(Date.now() - 40 * 60_000).toISOString();
  const sent = at(sentOffset, 16, 12);
  const req: ShiftChangeRequest = {
    id: `scr-app-${date}`,
    employeeId: WULAN,
    date,
    fromShift: shiftCodeFor(e, date),
    toShift: s.to,
    reason: s.reason,
    swapWithId: null,
    submittedAt:
      new Date(sent).getTime() > Date.now()
        ? new Date(Date.now() - 5 * 3_600_000).toISOString()
        : sent,
    status: s.status,
    steps,
    filedBy: null,
  };
  shiftChangeRequests.unshift(req);
  if (req.status === "approved") applyShiftChange(req, steps[steps.length - 1]?.approverId ?? "");
}

export function seedAttendanceState() {
  if (!employeeById(WULAN)) return;

  // ── No corrections yet, so the demo starts clean. Any the Time module's
  // random seed gave Wulan are taken out, with what an approved one changed.
  for (let i = correctionRequests.length - 1; i >= 0; i--) {
    const c = correctionRequests[i]!;
    if (c.employeeId !== WULAN) continue;
    correctionRequests.splice(i, 1);
    attendanceOverrides.delete(`${WULAN}|${c.date}`);
  }

  // ── This month: a late morning, and a missed clock-out and clock-in that
  // Absensi offers to correct.
  const late = workdayBack(6);
  if (late !== null) record(day(late), "08:52", "17:41");
  const noOut = workdayBack(2);
  if (noOut !== null) record(day(noOut), "08:19", null);
  const noIn = workdayBack(5);
  if (noIn !== null) record(day(noIn), null, "17:36");

  // ── Shift changes around the year-end closing: from her normal office
  // hours to another working shift, never to or from a day off.
  const stockTake = nextDay(3, 2, "OFC");
  shiftChange(stockTake, {
    to: "PG",
    reason: "Ikut stock opname akhir tahun di Gudang Asemka, mulai jam 7 pagi.",
    status: "pending",
    sentBefore: 6,
    approvedSteps: 1,
  });
  const closing = nextDay(8, 4, "OFC");
  shiftChange(closing, {
    to: "SG",
    reason: "Tutup buku akhir tahun bersama tim Finance, rekonsiliasi sampai malam.",
    status: "pending",
    sentBefore: 12,
  });
  const pastWeekday = workdayBack(4);
  shiftChange(pastWeekday, {
    to: "PG",
    reason: "Masuk lebih pagi supaya bisa menghadiri wisuda TK anak di sore hari.",
    status: "rejected",
    sentBefore: 5,
    note: "Ada rapat audit internal sampai sore di hari itu. Silakan ajukan cuti setengah hari.",
  });
  const pastStockTake = nextDay(-40, 3, "OFC");
  shiftChange(pastStockTake, {
    to: "PG",
    reason: "Ikut stock opname akhir bulan di Gudang Asemka.",
    status: "approved",
    sentBefore: 7,
  });
  bumpVersion();
}
