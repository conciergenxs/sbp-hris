/**
 * Tax and BPJS compliance: monthly PPh 21 and BPJS payment records per
 * company, e-Bupot 21 export rows and the annual 1721-A1 per employee.
 */
import type { Sheet } from "@/lib/xlsx";
import { ptkpFor } from "@/mocks/employees/ptkp";
import { dayOfMonth, monthKey, today, ymd } from "@/mocks/dates";
import { entities, entityById } from "@/mocks/data/company";
import { employeeById, people } from "@/mocks/data/employees";
import { fail } from "@/mocks/runtime";
import { DEADLINES, PTKP_ANNUAL, TAX_OBJECT_CODE, BIAYA_JABATAN } from "@/mocks/payroll/statutory";
import { ensureSnapshot, runFor, runs, FIRST_MONTH, type PayrollRun } from "@/mocks/payroll/store";
import type { Payslip } from "@/mocks/payroll/engine";
import { thrPaidIn, thrRuns } from "@/mocks/payroll/thr";

export type StatutoryType = "PPh 21" | "BPJS Kesehatan" | "BPJS Ketenagakerjaan";
export const STATUTORY_TYPES: StatutoryType[] = [
  "PPh 21",
  "BPJS Ketenagakerjaan",
  "BPJS Kesehatan",
];

export interface StatutoryPayment {
  entityId: string;
  month: string;
  type: StatutoryType;
  paidAt: string | null;
  reference: string | null;
  paidBy: string | null;
}

function nextMonth(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y!, m!, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function dueDate(type: StatutoryType, month: string): string {
  return dayOfMonth(
    nextMonth(month),
    type === "PPh 21" ? DEADLINES.pph21PayDay : DEADLINES.bpjsPayDay,
  );
}

function hashRef(s: string, len: number, alphabet = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ"): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  let out = "";
  for (let i = 0; out.length < len; i++) {
    h ^= s.charCodeAt(i % s.length) + i;
    h = Math.imul(h, 16777619) >>> 0;
    out += alphabet[h % alphabet.length];
  }
  return out;
}

export function referenceFor(type: StatutoryType, entityId: string, month: string): string {
  const k = `${type}|${entityId}|${month}`;
  if (type === "PPh 21") return `NTPN ${hashRef(k, 16)}`;
  if (type === "BPJS Kesehatan") return `VA ${hashRef(k, 16, "0123456789")}`;
  return `Kode iuran ${hashRef(k, 13, "0123456789")}`;
}

export const payments: StatutoryPayment[] = [];

(function seed() {
  const last = monthKey(-1);
  const t = ymd(today());
  for (const run of runs) {
    if (run.status !== "Paid" || run.month < FIRST_MONTH) continue;
    for (const type of STATUTORY_TYPES) {
      const due = dueDate(type, run.month);
      let paidOn: string | null = dayOfMonth(nextMonth(run.month), type === "PPh 21" ? 12 : 7);
      // Last month: BPJS paid at head office and the textile plant; the rest still due.
      if (run.month === last) {
        if (type === "PPh 21") paidOn = null;
        else if (!(run.entityId === "ent-sbp" || run.entityId === "ent-btg")) paidOn = null;
        else if (paidOn > t) paidOn = t;
      }
      payments.push({
        entityId: run.entityId,
        month: run.month,
        type,
        paidAt: paidOn && paidOn <= due ? `${paidOn}T03:30:00.000Z` : null,
        reference: paidOn ? referenceFor(type, run.entityId, run.month) : null,
        paidBy: paidOn ? people.payroll().id : null,
      });
    }
  }
})();

export function paymentFor(
  entityId: string,
  month: string,
  type: StatutoryType,
): StatutoryPayment | undefined {
  return payments.find((p) => p.entityId === entityId && p.month === month && p.type === type);
}

export type PaymentState = "Paid" | "Due" | "Overdue" | "Awaiting payroll";

export function paymentState(entityId: string, month: string, type: StatutoryType): PaymentState {
  const p = paymentFor(entityId, month, type);
  if (p?.paidAt) return "Paid";
  const run = runFor(entityId, month);
  if (!run || run.status !== "Paid") return "Awaiting payroll";
  return ymd(today()) > dueDate(type, month) ? "Overdue" : "Due";
}

export function recordPayment(
  entityId: string,
  month: string,
  type: StatutoryType,
  paidOn: string,
  reference: string,
  by: string,
) {
  const run = runFor(entityId, month);
  if (!run || run.status !== "Paid")
    fail("Pay the payroll for this period before recording the deposit.");
  if (!reference.trim()) fail("Enter the payment reference.");
  let p = paymentFor(entityId, month, type);
  if (!p) {
    p = { entityId, month, type, paidAt: null, reference: null, paidBy: null };
    payments.push(p);
  }
  if (p.paidAt) fail("This payment is already recorded.");
  p.paidAt = `${paidOn}T03:30:00.000Z`;
  p.reference = reference.trim();
  p.paidBy = by;
}

// ── Amounts from payslips ───────────────────────────────────────────────

export function line(p: Payslip, code: string): number {
  return [...p.earnings, ...p.deductions, ...p.benefits]
    .filter((x) => x.code === code)
    .reduce((s, x) => s + x.amount, 0);
}

export function bpjsTkOf(p: Payslip) {
  const jhtCo = line(p, "JHT_CO");
  const jhtEe = line(p, "JHT_EE");
  const jpCo = line(p, "JP_CO");
  const jpEe = line(p, "JP_EE");
  const jkk = line(p, "JKK");
  const jkm = line(p, "JKM");
  const wage = line(p, "BASIC") + line(p, "POS");
  return {
    wage,
    jhtCo,
    jhtEe,
    jpCo,
    jpEe,
    jkk,
    jkm,
    company: jhtCo + jpCo + jkk + jkm,
    employee: jhtEe + jpEe,
    total: jhtCo + jhtEe + jpCo + jpEe + jkk + jkm,
  };
}

export function bpjsKesOf(p: Payslip) {
  const co = line(p, "KES_CO");
  const ee = line(p, "KES_EE");
  const wage = line(p, "BASIC") + line(p, "POS");
  return { wage, base: Math.min(wage, 12_000_000), co, ee, total: co + ee };
}

export function amountFor(run: PayrollRun, type: StatutoryType): number {
  const ps = ensureSnapshot(run);
  if (type === "PPh 21") return ps.reduce((s, p) => s + p.totals.pph21, 0);
  if (type === "BPJS Kesehatan") return ps.reduce((s, p) => s + bpjsKesOf(p).total, 0);
  return ps.reduce((s, p) => s + bpjsTkOf(p).total, 0);
}

// ── e-Bupot 21 ──────────────────────────────────────────────────────────

/**
 * The month's e-Bupot 21 (BPMP, permanent employees): one row per employee
 * for the tax team to import into Coretax. Coretax works out the rate itself.
 */
export function eBupotSheet(run: PayrollRun): { filename: string; sheet: Sheet } {
  const ent = entityById(run.entityId)!;
  const [y, m] = run.month.split("-");
  const header = [
    "Masa Pajak",
    "Tahun Pajak",
    "NPWP Pemotong",
    "Status",
    "NIK/NPWP Penerima",
    "Nama",
    "Status PTKP",
    "Kode Objek Pajak",
    "Fasilitas",
    "Penghasilan Bruto",
    "PPh Dipotong",
    "Tanggal Pemotongan",
  ];
  const rows = ensureSnapshot(run).map((p) => {
    const e = employeeById(p.employeeId)!;
    // One bukti potong per employee per month: THR paid this month and its tax go in too.
    const thr = thrPaidIn(p.employeeId, run.entityId, run.month);
    return [
      Number(m),
      Number(y),
      ent.npwp.replace(/\D/g, ""),
      "Normal",
      e.nik,
      e.fullName,
      p.ptkp,
      TAX_OBJECT_CODE,
      "Tanpa Fasilitas",
      p.tax.monthlyGross + thr.amount,
      p.tax.pph21 + thr.pph21,
      run.paymentDate,
    ];
  });
  return {
    filename: `e-Bupot21-${ent.code}-${run.month}.xlsx`,
    sheet: { name: `BPMP ${run.month}`, rows: [header, ...rows] },
  };
}

// ── 1721-A1 ─────────────────────────────────────────────────────────────

export interface A1 {
  year: number;
  entityId: string;
  employeeId: string;
  periodFrom: string;
  periodTo: string;
  months: number;
  salary: number;
  allowances: number;
  overtime: number;
  insurance: number;
  bonusThr: number;
  gross: number;
  biayaJabatan: number;
  pension: number;
  neto: number;
  ptkp: string;
  ptkpAmount: number;
  pkp: number;
  annualTax: number;
  withheld: number;
}

/** Employees with payroll in a company during a tax year. */
export function a1Employees(entityId: string, year: number): string[] {
  const ids = new Set<string>();
  for (const run of runs)
    if (run.entityId === entityId && run.month.startsWith(`${year}-`) && run.status === "Paid")
      for (const p of ensureSnapshot(run)) ids.add(p.employeeId);
  return [...ids].sort();
}

export function computeA1(entityId: string, employeeId: string, year: number): A1 | null {
  const slips: Payslip[] = [];
  for (const run of runs) {
    if (run.entityId !== entityId || !run.month.startsWith(`${year}-`) || run.status !== "Paid")
      continue;
    const p = ensureSnapshot(run).find((x) => x.employeeId === employeeId);
    if (p) slips.push(p);
  }
  if (!slips.length) return null;
  slips.sort((a, b) => a.month.localeCompare(b.month));
  const e = employeeById(employeeId)!;
  const sum = (f: (p: Payslip) => number) => slips.reduce((s, p) => s + f(p), 0);
  const salary = sum((p) => line(p, "BASIC") - line(p, "ABS"));
  const overtime = sum((p) => line(p, "OT"));
  const bonusThr = sum((p) => line(p, "BONUS") + p.tax.thrTaxed);
  const insurance = sum((p) => line(p, "JKK") + line(p, "JKM") + line(p, "KES_CO"));
  const gross = sum((p) => p.tax.monthlyGross);
  const allowances = gross - salary - overtime - bonusThr - insurance;
  const months = slips.length;
  const biayaJabatan = Math.min(
    Math.round((gross * BIAYA_JABATAN.rate) / 100),
    BIAYA_JABATAN.monthlyCap * months,
  );
  const pension = sum((p) => p.totals.pensionContrib);
  const neto = gross - biayaJabatan - pension;
  const ptkp = ptkpFor(e.id, Number(year)) ?? e.ptkp;
  const ptkpAmount = PTKP_ANNUAL[ptkp];
  const pkp = Math.max(0, Math.floor((neto - ptkpAmount) / 1000) * 1000);
  const withheld = sum((p) => p.totals.pph21);
  const last = slips[slips.length - 1]!;
  return {
    year,
    entityId,
    employeeId,
    periodFrom: slips[0]!.month,
    periodTo: last.month,
    months,
    salary,
    allowances,
    overtime,
    insurance,
    bonusThr,
    gross,
    biayaJabatan,
    pension,
    neto,
    ptkp,
    ptkpAmount,
    pkp,
    annualTax: last.tax.annual?.annualTax ?? withheld,
    withheld,
  };
}

export { entities, thrRuns };
