/**
 * Wulan's attendance story for the Kehadiran screens, so Log absen, Koreksi
 * absen and Tukar shift open with real-looking history instead of an empty
 * list: a late morning and a missed clock-out this month, corrections in
 * every state (waiting, approved, rejected), and shift changes around the
 * year-end closing.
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
  applyCorrection,
  applyShiftChange,
  correctionRequests,
  shiftChangeRequests,
  type CorrectionRequest,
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

function correction(
  offset: number | null,
  c: {
    category: CorrectionRequest["category"];
    recorded: [string | null, string | null];
    asked: [string | null, string | null];
    reason: string;
    status: InboxStatus;
    /** Hours after the day it was sent (pending ones: hours ago). */
    sentAfter: number;
    approvedSteps?: number;
    note?: string;
    attachment?: string;
  },
) {
  if (offset === null) return;
  const date = day(offset);
  if (correctionRequests.some((x) => x.employeeId === WULAN && x.date === date)) return;
  record(date, c.recorded[0], c.recorded[1]);
  const sentMs =
    c.status === "pending"
      ? Date.now() - c.sentAfter * 3_600_000
      : parseYmd(date).getTime() + c.sentAfter * 3_600_000;
  const steps = buildSteps(WULAN, c.status, (i) => at(Math.min(offset + 1 + i, -1), 9 + i, 20), {
    approvedSteps: c.approvedSteps,
    note: c.note,
  });
  const req: CorrectionRequest = {
    id: `cor-app-${date}`,
    employeeId: WULAN,
    date,
    originalIn: c.recorded[0],
    originalOut: c.recorded[1],
    clockIn: c.asked[0],
    clockOut: c.asked[1],
    reason: c.reason,
    category: c.category,
    attachmentName: c.attachment ?? null,
    submittedAt: new Date(sentMs).toISOString(),
    status: c.status,
    steps,
    filedBy: null,
  };
  correctionRequests.unshift(req);
  if (req.status === "approved") applyCorrection(req, steps[steps.length - 1]?.approverId ?? "");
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

  // ── This month: a late morning and a missed clock-out.
  correction(workdayBack(6), {
    category: "Wrong time recorded",
    recorded: ["08:52", "17:41"],
    asked: ["08:30", "17:41"],
    reason: "Sudah di lobi jam 08.25 tapi antre lift, app baru bisa clock in di lantai 5.",
    status: "rejected",
    sentAfter: 11,
    approvedSteps: 1,
    note: "CCTV lobi menunjukkan masuk pukul 08.49. Keterlambatan tetap tercatat.",
  });
  correction(workdayBack(2), {
    category: "Forgot to clock out",
    recorded: ["08:19", null],
    asked: ["08:19", "17:42"],
    reason: "Rapat dengan vendor sampai sore, lalu langsung pulang dan lupa clock out.",
    status: "pending",
    sentAfter: 20,
  });
  correction(workdayBack(5), {
    category: "Forgot to clock in",
    recorded: [null, "17:36"],
    asked: ["08:22", "17:36"],
    reason: "Langsung ikut rapat tutup buku di lantai 3, lupa clock in.",
    status: "approved",
    sentAfter: 19,
    attachment: "memo-atasan.pdf",
  });

  // ── Last month, already closed for payroll.
  const lastMonth = workdayBack(1, -(parseYmd(day(0)).getDate() - 1 + 10));
  correction(lastMonth, {
    category: "Machine offline",
    recorded: [null, null],
    asked: ["08:26", "17:44"],
    reason: "GPS HP tidak bisa mengunci lokasi di kantor sejak pagi. Sudah lapor IT.",
    status: "approved",
    sentAfter: 20,
    attachment: "screenshot-app.png",
  });

  // ── Shift changes around the year-end closing.
  const saturday = nextDay(3, 6, "OFF");
  shiftChange(saturday, {
    to: "OFC",
    reason: "Masuk Sabtu untuk tutup buku akhir tahun bersama tim Finance.",
    status: "pending",
    sentBefore: 6,
    approvedSteps: 1,
  });
  if (saturday !== null) {
    const swapBack = nextDay(saturday + 2, 3, "OFC");
    shiftChange(swapBack, {
      to: "OFF",
      reason: "Ganti hari libur karena masuk Sabtu untuk tutup buku.",
      status: "pending",
      sentBefore: 12,
    });
  }
  const pastWeekday = workdayBack(4);
  shiftChange(pastWeekday, {
    to: "OFF",
    reason: "Menghadiri wisuda TK anak di pagi hari.",
    status: "rejected",
    sentBefore: 5,
    note: "Ada audit internal di hari itu. Silakan ajukan cuti di hari lain.",
  });
  const pastSaturday = nextDay(-40, 6, "OFF");
  shiftChange(pastSaturday, {
    to: "OFC",
    reason: "Ikut stock opname akhir bulan di Gudang Asemka.",
    status: "approved",
    sentBefore: 7,
  });
  bumpVersion();
}
