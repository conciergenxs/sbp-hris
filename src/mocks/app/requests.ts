/**
 * Opening state for the Ajukan screens (cuti, lembur, reimburse, kasbon,
 * pinjaman, resign) on the featured accounts, so every flow has something
 * real to show on first open:
 *
 * - Dewi Nugroho: an approved overtime plan to claim, one coming up, one
 *   already claimed and paid, and a running emergency loan.
 * - Doni Pratama: a running employee loan and one paid off.
 * - Wulan Santoso: a disbursed cash advance waiting for its settlement, one
 *   approved and waiting for its transfer, a settled and a rejected one; an
 *   overtime plan from Nadia to claim, one already paid, and two approved
 *   claims this month.
 * - Hendra Saputra: a vehicle loan.
 *
 * Nothing here is pending, so the Inbox's opening queue is unchanged. The
 * records go into the owning stores (time, finance) exactly as the
 * dashboard would write them, so the dashboard shows them too.
 */
import "@/mocks/inbox-sources";
import { addDays, at, day, monthKey, parseYmd, today, ymd } from "@/mocks/dates";
import { employeeById, people } from "@/mocks/data/employees";
import {
  dayTypeFor,
  overtimePlans,
  overtimeRequests,
  type OvertimePlan,
} from "@/mocks/time/overtime";
import { approvalLine, bumpVersion } from "@/mocks/time/util";
import { shiftFor } from "@/mocks/time/shifts";
import { loans, type Loan } from "@/mocks/finance/store";
import { SETTLEMENT_DUE_DAYS } from "@/mocks/finance/policies";
import { docPath } from "@/mocks/files";
import type { InboxStep } from "@/mocks/inbox";

let done = false;

function approvedSteps(ids: (string | null | undefined)[], onDay: string): InboxStep[] {
  return ids
    .filter((x, i, a): x is string => !!x && a.indexOf(x) === i)
    .map((approverId, i) => ({
      approverId,
      status: "approved" as const,
      actedAt: `${onDay}T0${2 + i}:${10 + i * 7}:00.000Z`,
    }));
}

/** Workdays for `employeeId` going back from yesterday, skipping dates that already have overtime. */
function freeWorkdays(employeeId: string, back: number): string[] {
  const e = employeeById(employeeId);
  if (!e) return [];
  const out: string[] = [];
  for (let i = 1; i <= back; i++) {
    const d = ymd(addDays(today(), -i));
    if (shiftFor(e, d).kind !== "work") continue;
    if (overtimeRequests.some((r) => r.employeeId === e.id && r.date === d)) continue;
    out.push(d);
  }
  return out;
}

function nextWorkday(employeeId: string, from: number): string | null {
  const e = employeeById(employeeId);
  if (!e) return null;
  for (let i = from; i < from + 10; i++) {
    const d = ymd(addDays(today(), i));
    if (shiftFor(e, d).kind === "work") return d;
  }
  return null;
}

function plan(p: Omit<OvertimePlan, "steps" | "submittedAt" | "status">, approvedOn: string) {
  if (overtimePlans.some((x) => x.id === p.id)) return;
  overtimePlans.unshift({
    ...p,
    submittedAt: `${approvedOn}T01:30:00.000Z`,
    status: "approved",
    steps: approvedSteps(approvalLine(p.createdBy), approvedOn),
  });
}

/**
 * A plan already worked, claimed and approved: the plan plus the overtime
 * request the claim created, so Lembur ditugaskan has a history too.
 */
function workedPlan(
  p: Omit<OvertimePlan, "steps" | "submittedAt" | "status" | "claims">,
  employeeId: string,
  breakMinutes = 0,
) {
  const e = employeeById(employeeId);
  if (!e || overtimePlans.some((x) => x.id === p.id)) return;
  const approvedOn = ymd(addDays(parseYmd(p.date), -2));
  plan({ ...p, claims: { [e.id]: "Approved" } }, approvedOn);
  const [h, m] = p.startTime.split(":").map(Number);
  const endMin = h! * 60 + m! + p.minutes + breakMinutes;
  const endTime = `${String(Math.floor(endMin / 60) % 24).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
  const claimedOn = ymd(addDays(parseYmd(p.date), 1));
  overtimeRequests.unshift({
    id: `ot-${p.id}`,
    employeeId: e.id,
    date: p.date,
    dayType: dayTypeFor(e, p.date),
    startTime: p.startTime,
    endTime,
    breakMinutes,
    minutes: p.minutes,
    reason: p.name,
    compensation: "Paid overtime",
    attachmentName: null,
    planId: p.id,
    submittedAt: `${claimedOn}T02:05:00.000Z`,
    status: "approved",
    steps: approvedSteps(approvalLine(e.id), ymd(addDays(parseYmd(claimedOn), 1))),
    filedBy: e.id,
  });
}

/** Overtime the employee filed herself, already approved. */
function filedOvertime(
  employeeId: string,
  date: string,
  startTime: string,
  minutes: number,
  reason: string,
) {
  const e = employeeById(employeeId);
  if (!e || overtimeRequests.some((r) => r.employeeId === e.id && r.date === date)) return;
  const [h, m] = startTime.split(":").map(Number);
  const endMin = h! * 60 + m! + minutes;
  const endTime = `${String(Math.floor(endMin / 60) % 24).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
  const filedOn = ymd(addDays(parseYmd(date), 1));
  overtimeRequests.unshift({
    id: `ot-app-filed-${e.id}-${date}`,
    employeeId: e.id,
    date,
    dayType: dayTypeFor(e, date),
    startTime,
    endTime,
    breakMinutes: 0,
    minutes,
    reason,
    compensation: "Paid overtime",
    attachmentName: null,
    planId: null,
    submittedAt: `${filedOn}T02:40:00.000Z`,
    status: "approved",
    steps: approvedSteps(approvalLine(e.id), ymd(addDays(parseYmd(filedOn), 1))),
    filedBy: e.id,
  });
}

function loan(l: Omit<Loan, "steps" | "submittedAt" | "closedFrom" | "closedNote">) {
  const e = employeeById(l.employeeId);
  if (!e || loans.some((x) => x.id === l.id)) return;
  const [y, m] = (l.startMonth ?? monthKey(0)).split("-").map(Number);
  const submitted = ymd(new Date(y!, m! - 2, 18));
  loans.unshift({
    ...l,
    submittedAt: `${submitted}T03:20:00.000Z`,
    steps: approvedSteps(
      [e.managerId, people.hcManager().id, people.financeManager().id],
      ymd(addDays(parseYmd(submitted), 2)),
    ),
    closedFrom: null,
    closedNote: null,
  });
}

export function seedRequestsState() {
  if (done) return;
  done = true;

  // ── Dewi: overtime plans from her line leader, and an emergency loan ──
  const dewi = employeeById("emp-161");
  if (dewi?.managerId) {
    const [claimable] = freeWorkdays(dewi.id, 7);
    if (claimable)
      plan(
        {
          id: "otp-app-dewi-1",
          name: "Kejar order ekspor gelang",
          date: claimable,
          branchId: dewi.branchId,
          startTime: "15:00",
          minutes: 120,
          employeeIds: [dewi.id],
          reason: "Pengiriman ekspor ke Singapura ditutup hari Jumat",
          createdBy: dewi.managerId,
          claims: { [dewi.id]: "Not yet claimed" },
        },
        ymd(addDays(parseYmd(claimable), -1)),
      );
    const upcoming = nextWorkday(dewi.id, 2);
    if (upcoming)
      plan(
        {
          id: "otp-app-dewi-2",
          name: "Stock opname akhir tahun",
          date: upcoming,
          branchId: dewi.branchId,
          startTime: "15:00",
          minutes: 90,
          employeeIds: [dewi.id],
          reason: "Hitung stok bahan baku sebelum tutup buku",
          createdBy: dewi.managerId,
          claims: { [dewi.id]: "Not yet claimed" },
        },
        day(-1),
      );
    // Worked and paid earlier: the history under "Sudah diklaim".
    const earlier = freeWorkdays(dewi.id, 30).find((d) => d < day(-12));
    if (earlier)
      workedPlan(
        {
          id: "otp-app-dewi-3",
          name: "Produksi pesanan Natal",
          date: earlier,
          branchId: dewi.branchId,
          startTime: "15:00",
          minutes: 150,
          employeeIds: [dewi.id],
          reason: "Pesanan toko Natal harus dikirim akhir minggu",
          createdBy: dewi.managerId,
        },
        dewi.id,
      );
    loan({
      id: "ln-app-dewi",
      code: `LN/${monthKey(-3).slice(2, 4)}${monthKey(-3).slice(5, 7)}/101`,
      employeeId: dewi.id,
      policyId: "lp-emergency",
      principal: 3_000_000,
      tenor: 6,
      annualRate: 0,
      interestType: "None",
      purpose: "Biaya rumah sakit orang tua",
      startMonth: monthKey(-2),
      status: "Active",
    });
  }

  // ── Doni: a running employee loan and one paid off ──
  if (employeeById("emp-076")) {
    loan({
      id: "ln-app-doni",
      code: `LN/${monthKey(-5).slice(2, 4)}${monthKey(-5).slice(5, 7)}/102`,
      employeeId: "emp-076",
      policyId: "lp-employee",
      principal: 6_000_000,
      tenor: 12,
      annualRate: 0,
      interestType: "None",
      purpose: "Biaya sekolah anak",
      startMonth: monthKey(-4),
      status: "Active",
    });
    loan({
      id: "ln-app-doni-old",
      code: `LN/${monthKey(-14).slice(2, 4)}${monthKey(-14).slice(5, 7)}/061`,
      employeeId: "emp-076",
      policyId: "lp-emergency",
      principal: 1_500_000,
      tenor: 3,
      annualRate: 0,
      interestType: "None",
      purpose: "Perbaikan rumah setelah banjir",
      startMonth: monthKey(-13),
      status: "Active",
    });
  }

  // ── Hendra: a vehicle loan ──
  if (employeeById("emp-118")) {
    loan({
      id: "ln-app-hendra",
      code: `LN/${monthKey(-9).slice(2, 4)}${monthKey(-9).slice(5, 7)}/103`,
      employeeId: "emp-118",
      policyId: "lp-vehicle",
      principal: 18_000_000,
      tenor: 24,
      annualRate: 3,
      interestType: "Flat",
      purpose: "Uang muka mobil",
      startMonth: monthKey(-8),
      status: "Active",
    });
  }

  const wulan = employeeById("emp-007");
  // ── Wulan: overtime planned by Nadia for the month-end close ──
  if (wulan?.managerId) {
    const days = freeWorkdays(wulan.id, 40);
    const end = shiftFor(wulan, days[0] ?? day(-1)).end || "17:00";
    if (days[0])
      plan(
        {
          id: "otp-app-wulan-1",
          name: "Closing laporan keuangan November",
          date: days[0],
          branchId: wulan.branchId,
          startTime: end,
          minutes: 150,
          employeeIds: [wulan.id],
          reason: "Laporan konsolidasi diserahkan ke direksi tanggal 10",
          createdBy: wulan.managerId,
          claims: { [wulan.id]: "Not yet claimed" },
        },
        ymd(addDays(parseYmd(days[0]), -1)),
      );
    const past = days.find((d) => d < day(-20));
    if (past)
      workedPlan(
        {
          id: "otp-app-wulan-2",
          name: "Rekonsiliasi bank akhir kuartal",
          date: past,
          branchId: wulan.branchId,
          startTime: end,
          minutes: 120,
          employeeIds: [wulan.id],
          reason: "Mutasi rekening tiga bank belum cocok dengan buku besar",
          createdBy: wulan.managerId,
        },
        wulan.id,
      );

    // This month's own claims, already approved, so Lembur opens with hours.
    const month = day(0).slice(0, 7);
    const dec = freeWorkdays(wulan.id, 31).filter((d) => d.startsWith(month) && d !== days[0]);
    const [a, b] = [dec[1], dec[dec.length - 1]];
    if (a) filedOvertime(wulan.id, a, end, 90, "Kirim ulang invoice distributor yang tertunda");
    if (b && b !== a)
      workedPlan(
        {
          id: "otp-app-wulan-3",
          name: "Tutup buku November",
          date: b,
          branchId: wulan.branchId,
          startTime: end,
          minutes: 180,
          employeeIds: [wulan.id],
          reason: "Jurnal penyesuaian harus masuk sebelum laporan bulanan dikunci",
          createdBy: wulan.managerId,
        },
        wulan.id,
      );
  }

  bumpVersion();
}
