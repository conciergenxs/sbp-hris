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
 *   overtime plan from Nadia to claim and one already paid.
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
import { cashAdvances, loans, type CashAdvance, type Loan } from "@/mocks/finance/store";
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
          startTime: "15:30",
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
          startTime: "15:30",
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
          startTime: "15:30",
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

  // ── Wulan: a disbursed cash advance to settle, and a settled one ──
  const wulan = employeeById("emp-007");
  if (wulan && !cashAdvances.some((c) => c.id === "ca-app-wulan")) {
    const fin = people.financeManager().id;
    const useDate = day(-2);
    const lines = [
      { type: "Transport", description: "Kereta Argo Parahyangan pulang pergi", amount: 500_000 },
      { type: "Accommodation", description: "Hotel 1 malam di Bandung", amount: 750_000 },
      { type: "Meals", description: "Makan dan transport lokal", amount: 350_000 },
    ];
    const open: CashAdvance = {
      id: "ca-app-wulan",
      code: `CA/${useDate.slice(2, 4)}${useDate.slice(5, 7)}/101`,
      employeeId: wulan.id,
      category: "Customer visit",
      purpose: "Rekonsiliasi piutang dengan distributor Bandung",
      destination: "Bandung",
      useDate,
      dueDate: ymd(addDays(parseYmd(useDate), SETTLEMENT_DUE_DAYS["Customer visit"])),
      lines,
      amount: lines.reduce((s, l) => s + l.amount, 0),
      status: "Disbursed",
      steps: approvedSteps([wulan.managerId, fin], day(-6)),
      submittedAt: at(-7, 9, 40),
      disbursedAt: at(-4, 14, 5),
      disbursedBy: people.payroll().id,
      settlement: null,
    };
    const oldUse = day(-46);
    const oldLines = [
      { type: "Transport", description: "Taksi dan tol ke Pabrik BTP", amount: 300_000 },
      { type: "Meals", description: "Makan siang tim audit", amount: 250_000 },
    ];
    const actualLines = [
      { type: "Transport", description: "Taksi dan tol ke Pabrik BTP", amount: 265_000 },
      { type: "Meals", description: "Makan siang tim audit", amount: 210_000 },
    ];
    const old: CashAdvance = {
      id: "ca-app-wulan-old",
      code: `CA/${oldUse.slice(2, 4)}${oldUse.slice(5, 7)}/102`,
      employeeId: wulan.id,
      category: "Operational",
      purpose: "Audit stok bahan baku Pabrik BTP",
      destination: "Laksana Business Park, Tangerang",
      useDate: oldUse,
      dueDate: ymd(addDays(parseYmd(oldUse), SETTLEMENT_DUE_DAYS.Operational)),
      lines: oldLines,
      amount: 550_000,
      status: "Settled",
      steps: approvedSteps([wulan.managerId, fin], day(-50)),
      submittedAt: at(-52, 10, 15),
      disbursedAt: at(-48, 13, 0),
      disbursedBy: people.payroll().id,
      settlement: {
        submittedAt: at(-43, 16, 20),
        lines: actualLines,
        actual: 475_000,
        variance: 75_000,
        resolution: "Returned to company",
        payrollMonth: null,
        receiptPath: docPath("ca-settlement", "ca-app-wulan-old"),
      },
    };
    cashAdvances.unshift(open, old);
    cashAdvances.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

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
  }

  // ── Wulan: a cash advance approved and waiting for its transfer, and a
  //    rejected one, so Kasbon shows every state ──
  if (wulan && !cashAdvances.some((c) => c.id === "ca-app-wulan-show")) {
    const fin = people.financeManager().id;
    const showDate = day(6);
    const showLines = [
      {
        type: "Booth and exhibition",
        description: "Sewa meja dan backdrop booth",
        amount: 1_200_000,
      },
      { type: "Transport", description: "Kirim contoh produk ke JIExpo", amount: 400_000 },
      { type: "Meals", description: "Makan tim jaga booth 2 hari", amount: 500_000 },
    ];
    const show: CashAdvance = {
      id: "ca-app-wulan-show",
      code: `CA/${day(-2).slice(2, 4)}${day(-2).slice(5, 7)}/104`,
      employeeId: wulan.id,
      category: "Trade show",
      purpose: "Pameran Jakarta Jewellery Fair",
      destination: "JIExpo Kemayoran",
      useDate: showDate,
      dueDate: ymd(addDays(parseYmd(showDate), SETTLEMENT_DUE_DAYS["Trade show"])),
      lines: showLines,
      amount: showLines.reduce((s, l) => s + l.amount, 0),
      status: "Approved",
      steps: approvedSteps([wulan.managerId, fin], day(-1)),
      submittedAt: at(-2, 10, 20),
      disbursedAt: null,
      disbursedBy: null,
      settlement: null,
    };
    const rejUse = day(-24);
    const rejLines = [{ type: "Meals", description: "Makan malam tim closing", amount: 650_000 }];
    const rejected: CashAdvance = {
      id: "ca-app-wulan-rej",
      code: `CA/${rejUse.slice(2, 4)}${rejUse.slice(5, 7)}/103`,
      employeeId: wulan.id,
      category: "Operational",
      purpose: "Makan malam tim closing Oktober",
      destination: "",
      useDate: rejUse,
      dueDate: ymd(addDays(parseYmd(rejUse), SETTLEMENT_DUE_DAYS.Operational)),
      lines: rejLines,
      amount: 650_000,
      status: "Rejected",
      steps: [
        {
          approverId: wulan.managerId ?? fin,
          status: "rejected",
          actedAt: `${day(-26)}T03:40:00.000Z`,
          note: "Ajukan lewat reimburse makan lembur saja, ya.",
        },
        ...(wulan.managerId ? [{ approverId: fin, status: "waiting" as const }] : []),
      ],
      submittedAt: at(-27, 15, 10),
      disbursedAt: null,
      disbursedBy: null,
      settlement: null,
    };
    cashAdvances.unshift(show, rejected);
    cashAdvances.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  bumpVersion();
}
