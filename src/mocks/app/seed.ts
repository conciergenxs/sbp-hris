/**
 * Opening state for the app's featured accounts: a few requests still in
 * flight, so Beranda's "Menunggu persetujuan" and the manager's "Perlu
 * persetujuan" are never empty on first open. Records go into the owning
 * modules' stores (time off, overtime, reimbursement) exactly as their
 * create functions would write them, so the dashboard Inbox shows them too.
 *
 * `seedAppState()` is the one entry point for every app seed: this file's
 * pending requests, then the Ajukan screens' records (`seedRequestsState`)
 * and the Kotak masuk queue (`seedInboxState`). It runs once per page load,
 * after the Inbox has trimmed its opening queue (see
 * `src/mocks/inbox-sources.ts`), so these stay pending. The root route calls
 * it, so the dashboard has the same records from its first screen; the app's
 * API modules call it too, and every call after the first is a no-op.
 */
import "@/mocks/inbox-sources";
import { addDays, day, parseYmd, today, ymd } from "@/mocks/dates";
import { employeeById, people } from "@/mocks/data/employees";
import { countLeaveDays, leaveRequests, policyById, type LeaveRequest } from "@/mocks/time/leave";
import { overtimeRequests, type OvertimeRequest } from "@/mocks/time/overtime";
import { approvalLine, bumpVersion } from "@/mocks/time/util";
import { createReimbursement } from "@/mocks/finance/store";
import { previewOvertime } from "@/lib/api/time";
import { seedRequestsState } from "@/mocks/app/requests";
import { seedInboxState } from "@/mocks/app/seed-inbox";

let done = false;

/** Next date on/after `from` (offset days from today) that falls on `weekday` (1 = Mon). */
function nextWeekday(fromOffset: number, weekday: number): string {
  let d = addDays(today(), fromOffset);
  while (d.getDay() !== weekday) d = addDays(d, 1);
  return ymd(d);
}

/** Most recent weekday (Mon–Fri) strictly before today. */
function lastWorkday(): string {
  let d = addDays(today(), -1);
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, -1);
  return ymd(d);
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3_600_000).toISOString();
}

function leave(
  employeeId: string,
  policyId: string,
  start: string,
  end: string,
  reason: string,
  submittedHoursAgo: number,
) {
  const e = employeeById(employeeId);
  const p = policyById(policyId);
  if (!e || !p) return;
  const clash = leaveRequests.some(
    (r) =>
      r.employeeId === e.id &&
      (r.status === "pending" || r.status === "approved") &&
      !(end < r.startDate || start > r.endDate),
  );
  if (clash) return;
  const days = countLeaveDays(e, p, start, end, false);
  if (days <= 0) return;
  const req: LeaveRequest = {
    id: `lv-app-${e.id}-${start}`,
    employeeId: e.id,
    policyId: p.id,
    startDate: start,
    endDate: end,
    days,
    halfDay: null,
    reason,
    delegateId: null,
    attachmentName: null,
    submittedAt: hoursAgo(submittedHoursAgo),
    status: "pending",
    steps: approvalLine(e.id).map((approverId) => ({ approverId, status: "waiting" as const })),
    filedBy: e.id,
  };
  leaveRequests.unshift(req);
}

function overtime(
  employeeId: string,
  date: string,
  startTime: string,
  endTime: string,
  reason: string,
  submittedHoursAgo: number,
) {
  const e = employeeById(employeeId);
  if (!e) return;
  if (
    overtimeRequests.some(
      (r) => r.employeeId === e.id && r.date === date && r.status !== "rejected",
    )
  )
    return;
  const p = previewOvertime(e.id, date, startTime, endTime, 0);
  if (!p || p.minutes < 30) return;
  const req: OvertimeRequest = {
    id: `ot-app-${e.id}-${date}`,
    employeeId: e.id,
    date,
    dayType: p.dayType,
    startTime,
    endTime,
    breakMinutes: 0,
    minutes: p.minutes,
    reason,
    compensation: "Paid overtime",
    attachmentName: null,
    planId: null,
    submittedAt: hoursAgo(submittedHoursAgo),
    status: "pending",
    steps: approvalLine(e.id).map((approverId) => ({ approverId, status: "waiting" as const })),
    filedBy: e.id,
  };
  overtimeRequests.unshift(req);
}

function reimburse(
  employeeId: string,
  policyId: string,
  daysAgo: number,
  amount: number,
  merchant: string,
  description: string,
  submittedHoursAgo: number,
) {
  const row = createReimbursement({
    employeeId,
    policyId,
    expenseDate: day(-daysAgo),
    amount,
    description,
    merchant,
    receiptCount: 1,
  });
  row.id = `rmb-app-${employeeId}-${policyId}`;
  row.submittedAt = hoursAgo(submittedHoursAgo);
  row.requestDate = ymd(parseYmd(row.submittedAt.slice(0, 10)));
}

export function seedAppState() {
  if (done) return;
  done = true;
  const yesterday = lastWorkday();
  const hendra = people.prodManagerCikupa().id;

  // Dewi Nugroho, operator at Factory Cikupa.
  leave(
    "emp-161",
    "lp-annual",
    nextWeekday(10, 1),
    ymd(addDays(parseYmd(nextWeekday(10, 1)), 1)),
    "Acara keluarga di Garut",
    20,
  );
  overtime("emp-161", yesterday, "15:30", "18:00", "Kejar target order gelang batch 12", 15);

  // Doni Pratama, picker at Kapuk.
  overtime("emp-076", yesterday, "15:30", "17:30", "Picking pesanan marketplace 12.12", 14);
  reimburse("emp-076", "rp-medical", 3, 385_000, "Klinik Pratama Kapuk", "Berobat demam", 50);

  // Wulan Santoso, head office.
  leave(
    "emp-007",
    "lp-annual",
    nextWeekday(18, 1),
    ymd(addDays(parseYmd(nextWeekday(18, 1)), 2)),
    "Liburan akhir tahun bersama keluarga",
    6,
  );
  reimburse(
    "emp-007",
    "rp-transport",
    2,
    420_000,
    "Grab",
    "Antar dokumen ke kantor pajak dan bank",
    28,
  );

  // Hendra Saputra's direct reports, waiting on him.
  const reports = ["emp-119", "emp-121", "emp-250", "emp-229", "emp-233"].filter(
    (id) => employeeById(id)?.managerId === hendra,
  );
  const [dian, kevin, ujang, rini, sri] = reports;
  if (dian)
    leave(
      dian,
      "lp-annual",
      nextWeekday(8, 4),
      ymd(addDays(parseYmd(nextWeekday(8, 4)), 1)),
      "Wisuda adik di Semarang",
      3,
    );
  if (kevin)
    overtime(kevin, yesterday, "15:30", "18:30", "Setting mesin cetak untuk order baru", 9);
  if (ujang)
    overtime(ujang, yesterday, "15:30", "17:00", "Stock opname bahan baku akhir bulan", 11);
  if (rini) leave(rini, "lp-annual", nextWeekday(14, 3), nextWeekday(14, 3), "Urusan keluarga", 26);
  if (sri) reimburse(sri, "rp-optical", 5, 650_000, "Optik Melawai", "Kacamata baru", 30);

  bumpVersion();

  seedRequestsState();
  seedInboxState();
}
