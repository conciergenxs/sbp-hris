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
import { addDays, day, monthKey, parseYmd, today, ymd } from "@/mocks/dates";
import { employeeById, people } from "@/mocks/data/employees";
import { countLeaveDays, leaveRequests, policyById, type LeaveRequest } from "@/mocks/time/leave";
import { overtimeRequests, type OvertimeRequest } from "@/mocks/time/overtime";
import { approvalLine, bumpVersion } from "@/mocks/time/util";
import { createReimbursement, loans, type Loan } from "@/mocks/finance/store";
import { loanPolicyById } from "@/mocks/finance/policies";
import { previewOvertime } from "@/lib/api/time";
import { seedRequestsState } from "@/mocks/app/requests";
import { seedInboxState } from "@/mocks/app/seed-inbox";
import { seedAttendanceState } from "@/mocks/app/seed-attendance";
import { resetPayslipSnapshots } from "@/mocks/payroll/store";
import { payrollMonthFor } from "@/mocks/payroll/period";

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

/**
 * A settled claim for the history: approved (paid with that month's salary,
 * or still waiting for this month's payroll) or rejected with a note.
 */
function pastReimburse(
  employeeId: string,
  policyId: string,
  daysAgo: number,
  amount: number,
  merchant: string,
  description: string,
  outcome: "paid" | "approved" | "rejected",
  note?: string,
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
  const sent = day(-daysAgo + 1);
  const decided = day(-daysAgo + 3);
  row.id = `rmb-app-${employeeId}-${policyId}-${daysAgo}`;
  row.requestDate = sent;
  row.submittedAt = `${sent}T09:20:00+07:00`;
  row.decidedAt = `${decided}T10:05:00+07:00`;
  row.steps = row.steps.map((st, i) =>
    outcome === "rejected" && i > 0
      ? st
      : {
          ...st,
          status: outcome === "rejected" ? ("rejected" as const) : ("approved" as const),
          actedAt: `${decided}T${String(9 + i).padStart(2, "0")}:05:00+07:00`,
          ...(outcome === "rejected" ? { note } : {}),
        },
  );
  row.status = outcome === "rejected" ? "Rejected" : "Approved";
  // Paid with the run that was still open when it was approved.
  row.payrollMonth =
    outcome === "rejected"
      ? null
      : payrollMonthFor(employeeById(employeeId)!.entityId, decided.slice(0, 7), row.decidedAt);
}

/**
 * A loan as the store keeps it: approved by manager, HC and Finance (all, or
 * up to `approvedSteps` while it waits), repaid from `startMonth` on.
 */
function loan(
  employeeId: string,
  policyId: string,
  principal: number,
  tenor: number,
  purpose: string,
  o: {
    status: Loan["status"];
    startMonth: string | null;
    submitted: string;
    approvedSteps?: number;
    note?: string;
  },
) {
  const e = employeeById(employeeId);
  const p = loanPolicyById(policyId);
  if (!e || !p || loans.some((l) => l.employeeId === e.id && l.purpose === purpose)) return;
  const ids = [e.managerId, people.hcManager().id, people.financeManager().id].filter(
    (x, i, a): x is string => !!x && x !== e.id && a.indexOf(x) === i,
  );
  const done = o.status === "Pending" ? (o.approvedSteps ?? 0) : ids.length;
  const steps = ids.map((approverId, i) => {
    // A day per step, mid-morning Jakarta time.
    const actedAt = `${ymd(addDays(parseYmd(o.submitted), i + 1))}T0${2 + i}:15:00.000Z`;
    if (o.status === "Rejected" && i === ids.length - 1)
      return { approverId, status: "rejected" as const, actedAt, note: o.note };
    return i < done
      ? { approverId, status: "approved" as const, actedAt }
      : { approverId, status: "waiting" as const };
  });
  const n = loans.length + 1;
  loans.unshift({
    id: `ln-app-${n}`,
    code: `LN/${o.submitted.slice(2, 4)}${o.submitted.slice(5, 7)}/${String(n).padStart(3, "0")}`,
    employeeId: e.id,
    policyId: p.id,
    principal,
    tenor,
    annualRate: p.annualRate,
    interestType: p.interestType,
    purpose,
    startMonth: o.startMonth,
    status: o.status,
    steps,
    submittedAt: `${o.submitted}T02:40:00.000Z`,
    closedFrom: null,
    closedNote: null,
  });
}

export function seedAppState() {
  if (done) return;
  done = true;
  const yesterday = lastWorkday();
  const hendra = people.prodManagerDadap().id;

  // Dewi Nugroho, operator at Gudang Dadap.
  leave(
    "emp-161",
    "lp-annual",
    nextWeekday(10, 1),
    ymd(addDays(parseYmd(nextWeekday(10, 1)), 1)),
    "Acara keluarga di Garut",
    20,
  );
  overtime("emp-161", yesterday, "15:30", "18:00", "Kejar target order gelang batch 12", 15);

  // Doni Pratama, picker at Gudang Asemka.
  overtime("emp-076", yesterday, "15:30", "17:30", "Picking pesanan marketplace 12.12", 14);
  reimburse("emp-076", "rp-medical", 3, 385_000, "Klinik Pratama Glodok", "Berobat demam", 50);

  // Wulan's loans: one being repaid, one waiting on HC, one paid off.
  loan("emp-007", "lp-employee", 9_000_000, 12, "Biaya masuk sekolah anak", {
    status: "Active",
    startMonth: monthKey(-5),
    submitted: `${monthKey(-6)}-10`,
  });
  loan("emp-007", "lp-emergency", 2_500_000, 5, "Biaya rawat inap ibu di rumah sakit", {
    status: "Pending",
    startMonth: null,
    submitted: day(-1),
    approvedSteps: 1,
  });
  loan("emp-007", "lp-emergency", 2_000_000, 4, "Perbaikan atap rumah setelah banjir", {
    status: "Active",
    startMonth: monthKey(-16),
    submitted: `${monthKey(-17)}-14`,
  });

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
  // …and a year of settled claims, so the history reads like real use.
  pastReimburse("emp-007", "rp-phone", 9, 150_000, "Telkomsel", "Paket data November", "approved");
  pastReimburse(
    "emp-007",
    "rp-transport",
    24,
    180_000,
    "Pertamina",
    "BBM ke Gudang Dadap",
    "rejected",
    "Struk tidak terbaca, tolong foto ulang lalu ajukan lagi.",
  );
  pastReimburse(
    "emp-007",
    "rp-medical",
    41,
    285_000,
    "Klinik Kimia Farma",
    "Periksa batuk dan obat",
    "paid",
  );
  pastReimburse(
    "emp-007",
    "rp-optical",
    72,
    1_150_000,
    "Optik Tunggal",
    "Ganti lensa minus",
    "paid",
  );
  pastReimburse("emp-007", "rp-dental", 98, 450_000, "Audy Dental", "Scaling gigi", "paid");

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

  seedAttendanceState();
  seedRequestsState();
  seedInboxState();
  // The Inbox trim above already read payroll, so payslips computed then miss
  // the loans, claims and overtime seeded here. Recalculate from the full stores.
  resetPayslipSnapshots();
}
