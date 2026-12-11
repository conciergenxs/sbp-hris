/**
 * Opening state for Kotak masuk and Persetujuan: a believable manager queue
 * for Hendra Saputra (every request type a team sends him), and a few
 * recently decided requests for the featured staff so their notification
 * feed has approvals and a rejection with a note.
 *
 * Records go into the owning modules' stores, shaped exactly as their create
 * functions write them, so the dashboard Inbox lists them and its approve
 * path works on them. Runs once, after `seedAppState()` (which runs after
 * the Inbox trimmed its opening queue, so these stay pending).
 */
import "@/mocks/inbox-sources";
import { addDays, at, today, ymd } from "@/mocks/dates";
import { employeeById, people } from "@/mocks/data/employees";
import { attendanceRecord, setAttendanceOverride } from "@/mocks/time/attendance";
import { correctionRequests, shiftChangeRequests } from "@/mocks/time/requests";
import { shiftCodeFor } from "@/mocks/time/shifts";
import { approvalLine, bumpVersion, hrApproverFor } from "@/mocks/time/util";
import { createCashAdvance, createReimbursement } from "@/mocks/finance/store";
import { decideReimbursement } from "@/mocks/finance/approvals";
import { applyDataChange, dataChanges } from "@/mocks/employees/store";
import type { InboxStep } from "@/mocks/inbox";
import { countLeaveDays, leaveRequests, policyById } from "@/mocks/time/leave";

let done = false;

const hhmm = (iso: string | undefined | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** Most recent weekday (Mon–Fri) `n` workdays before today (n = 1: the last one). */
function workdayBack(n: number): string {
  let d = today();
  let left = n;
  while (left > 0) {
    d = addDays(d, -1);
    if (d.getDay() !== 0 && d.getDay() !== 6) left -= 1;
  }
  return ymd(d);
}

/** First date from `fromOffset` days ahead that falls on `weekday` (1 = Mon). */
function nextWeekday(fromOffset: number, weekday: number): string {
  let d = addDays(today(), fromOffset);
  while (d.getDay() !== weekday) d = addDays(d, 1);
  return ymd(d);
}

const waiting = (ids: string[]): InboxStep[] =>
  ids.map((approverId) => ({ approverId, status: "waiting" as const }));

// ── Hendra's queue ────────────────────────────────────────────────────────

function forgotClockOut(employeeId: string) {
  const e = employeeById(employeeId);
  if (!e) return;
  const date = workdayBack(1);
  if (correctionRequests.some((c) => c.employeeId === e.id && c.date === date)) return;
  const rec = attendanceRecord(e.id, date);
  const clockIn = hhmm(rec?.clockIn?.at);
  if (!clockIn) return;
  // The punch on file: clocked in on the app, no clock-out (the phone died).
  setAttendanceOverride(
    e.id,
    date,
    {
      clockIn,
      clockOut: null,
      method: "GPS and selfie",
      source: "GPS and selfie",
      note: null,
    },
    e.id,
    "Clock in by GPS and selfie; no clock-out recorded",
  );
  correctionRequests.unshift({
    id: `cor-app-${e.id}-${date}`,
    employeeId: e.id,
    date,
    originalIn: clockIn,
    originalOut: null,
    clockIn,
    clockOut: "15:36",
    reason: "HP mati setelah perbaikan mesin press line 2, jadi lupa clock out.",
    category: "Forgot to clock out",
    attachmentName: "memo-supervisor.jpg",
    submittedAt: at(0, 7, 48),
    status: "pending",
    steps: waiting(approvalLine(e.id)),
    filedBy: e.id,
  });
}

function shiftChange(employeeId: string) {
  const e = employeeById(employeeId);
  if (!e) return;
  const date = nextWeekday(3, 5); // a Friday later this week or next
  if (shiftChangeRequests.some((r) => r.employeeId === e.id && r.date === date)) return;
  const from = shiftCodeFor(e, date);
  if (from !== "FD") return;
  shiftChangeRequests.unshift({
    id: `scr-app-${e.id}-${date}`,
    employeeId: e.id,
    date,
    fromShift: from,
    toShift: "FDS",
    reason: "Mengantar anak imunisasi ke puskesmas siang hari.",
    swapWithId: null,
    submittedAt: at(-1, 16, 12),
    status: "pending",
    steps: waiting(approvalLine(e.id)),
    filedBy: e.id,
  });
}

function cashAdvance(employeeId: string) {
  if (!employeeById(employeeId)) return;
  const row = createCashAdvance({
    employeeId,
    category: "Material sourcing",
    purpose: "Survei supplier aksesoris rambut di Bandung",
    destination: "Bandung",
    useDate: nextWeekday(2, 4),
    lines: [
      { type: "Transport", description: "Tol dan BBM mobil operasional", amount: 650_000 },
      { type: "Accommodation", description: "Hotel 1 malam", amount: 550_000 },
      { type: "Meals", description: "Makan 2 hari", amount: 300_000 },
      { type: "Materials and supplies", description: "Pembelian sampel bahan", amount: 850_000 },
    ],
  });
  row.id = `ca-app-${employeeId}`;
  row.submittedAt = at(-1, 13, 25);
}

function bankChange(employeeId: string, managerId: string) {
  const e = employeeById(employeeId);
  if (!e || dataChanges.some((d) => d.id === `edc-app-${e.id}`)) return;
  const hr = hrApproverFor(e).id;
  dataChanges.unshift({
    id: `edc-app-${e.id}`,
    employeeId: e.id,
    kind: "Bank account",
    changes: [
      { field: "bank.name", label: "Bank", from: e.bank.name, to: "Bank Mandiri" },
      {
        field: "bank.accountNumber",
        label: "Account number",
        from: e.bank.accountNumber,
        to: "1270011834567",
      },
    ],
    note: "Rekening lama ditutup. Mohon gaji Desember ditransfer ke rekening Mandiri.",
    submittedAt: at(0, 8, 6),
    status: "pending",
    steps: waiting([managerId, hr]),
    attachment: `/docs/bank-book/${e.id}`,
  });
}

// ── Featured staff: recently decided requests ─────────────────────────────

/** Dewi: a correction HR rejected, with the reason. */
function rejectedCorrection(employeeId: string) {
  const e = employeeById(employeeId);
  if (!e) return;
  const date = workdayBack(4);
  if (correctionRequests.some((c) => c.employeeId === e.id && c.date === date)) return;
  const rec = attendanceRecord(e.id, date);
  const line = approvalLine(e.id);
  if (line.length < 2) return;
  correctionRequests.unshift({
    id: `cor-app-${e.id}-${date}`,
    employeeId: e.id,
    date,
    originalIn: hhmm(rec?.clockIn?.at),
    originalOut: hhmm(rec?.clockOut?.at),
    clockIn: "07:25",
    clockOut: hhmm(rec?.clockOut?.at),
    reason: "Sudah di gerbang 07:25 tapi antrean scan panjang.",
    category: "Wrong time recorded",
    attachmentName: null,
    submittedAt: at(-3, 16, 40),
    status: "rejected",
    steps: [
      { approverId: line[0]!, status: "approved", actedAt: at(-2, 8, 15) },
      {
        approverId: line[1]!,
        status: "rejected",
        actedAt: at(-1, 14, 5),
        note: "CCTV gerbang menunjukkan Anda tiba 07:41. Ajukan lagi dengan jam sebenarnya.",
      },
    ],
    filedBy: e.id,
  });
}

/** Doni: a change of shift his manager turned down before the 12.12 peak. */
function rejectedShiftChange(employeeId: string) {
  const e = employeeById(employeeId);
  if (!e) return;
  const date = nextWeekday(1, 5);
  if (shiftChangeRequests.some((r) => r.employeeId === e.id && r.date === date)) return;
  const from = shiftCodeFor(e, date);
  const line = approvalLine(e.id);
  if (from !== "FD" || !line.length) return;
  shiftChangeRequests.unshift({
    id: `scr-app-${e.id}-${date}`,
    employeeId: e.id,
    date,
    fromShift: from,
    toShift: "FDS",
    reason: "Mengantar istri kontrol kandungan sore hari.",
    swapWithId: null,
    submittedAt: at(-2, 19, 10),
    status: "rejected",
    steps: line.map((approverId, i) =>
      i === 0
        ? {
            approverId,
            status: "rejected" as const,
            actedAt: at(-1, 9, 20),
            note: "Hari itu persiapan 12.12, semua tim gudang masuk penuh. Bisa ajukan hari lain?",
          }
        : { approverId, status: "waiting" as const },
    ),
    filedBy: e.id,
  });
}

/** Wulan: a phone number change HR approved yesterday. */
function approvedPhoneChange(employeeId: string) {
  const e = employeeById(employeeId);
  if (!e || dataChanges.some((d) => d.id === `edc-app-${e.id}`)) return;
  const req = {
    id: `edc-app-${e.id}`,
    employeeId: e.id,
    kind: "Phone number" as const,
    changes: [{ field: "phone", label: "Phone number", from: e.phone, to: "0812-8830-4417" }],
    note: "Ganti nomor karena HP lama hilang.",
    submittedAt: at(-2, 9, 30),
    status: "approved" as const,
    steps: [
      {
        approverId: hrApproverFor(e).id,
        status: "approved" as const,
        actedAt: at(-1, 11, 2),
      },
    ],
    attachment: null,
  };
  dataChanges.unshift(req);
  applyDataChange(req);
}

/** Hendra: his own medical claim, approved by his manager and HR yesterday. */
function approvedClaim(employeeId: string) {
  const row = createReimbursement({
    employeeId,
    policyId: "rp-medical",
    expenseDate: workdayBack(3),
    amount: 275_000,
    description: "Periksa dan obat radang tenggorokan",
    merchant: "Klinik Medika Kosambi",
    receiptCount: 1,
  });
  row.id = `rmb-app-${employeeId}-medical`;
  row.submittedAt = at(-3, 19, 5);
  const times = [at(-2, 9, 40), at(-1, 10, 18)];
  for (const [i, step] of [...row.steps].entries()) {
    decideReimbursement(row.id, step.approverId, "approved");
    row.steps[i]!.actedAt = times[Math.min(i, 1)];
  }
}

/** Hendra's team: time off already approved, so Tim and the calendar show it. */
function approvedLeave(
  employeeId: string,
  policyId: string,
  start: string,
  end: string,
  reason: string,
  decidedAt: [string, string],
) {
  const e = employeeById(employeeId);
  const p = policyById(policyId);
  if (!e || !p) return;
  if (
    leaveRequests.some(
      (r) =>
        r.employeeId === e.id &&
        (r.status === "pending" || r.status === "approved") &&
        !(end < r.startDate || start > r.endDate),
    )
  )
    return;
  const days = countLeaveDays(e, p, start, end, false);
  if (days <= 0) return;
  leaveRequests.unshift({
    id: `lv-app-${e.id}-${start}`,
    employeeId: e.id,
    policyId: p.id,
    startDate: start,
    endDate: end,
    days,
    halfDay: null,
    reason,
    delegateId: null,
    attachmentName: policyId === "lp-sick" ? "surat-dokter.jpg" : null,
    submittedAt: at(-1, 20, 30),
    status: "approved",
    steps: approvalLine(e.id).map((approverId, i) => ({
      approverId,
      status: "approved" as const,
      actedAt: decidedAt[Math.min(i, 1)],
    })),
    filedBy: e.id,
  });
}

export function seedInboxState() {
  if (done) return;
  done = true;
  const hendra = people.prodManagerDadap().id;
  const mine = (id: string) => (employeeById(id)?.managerId === hendra ? id : null);

  const hadi = mine("emp-248");
  const ahmad = mine("emp-247");
  const lilis = mine("emp-271");
  const irfan = mine("emp-269");
  if (hadi) forgotClockOut(hadi);
  if (ahmad) shiftChange(ahmad);
  if (lilis) cashAdvance(lilis);
  if (irfan) bankChange(irfan, hendra);

  approvedClaim(hendra);
  const imam = mine("emp-122");
  const vina = mine("emp-266");
  if (imam)
    approvedLeave(imam, "lp-sick", ymd(today()), ymd(today()), "Demam sejak semalam", [
      at(0, 6, 42),
      at(0, 8, 10),
    ]);
  if (vina) {
    const mon = nextWeekday(12, 1);
    approvedLeave(
      vina,
      "lp-annual",
      mon,
      ymd(addDays(new Date(`${mon}T00:00:00`), 2)),
      "Pulang kampung ke Solo",
      [at(-3, 10, 5), at(-2, 9, 12)],
    );
  }
  rejectedCorrection("emp-161");
  rejectedShiftChange("emp-076");
  approvedPhoneChange("emp-007");
  bumpVersion();
}
