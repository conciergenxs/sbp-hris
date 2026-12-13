/**
 * The payroll engine: one employee, one month, one payslip.
 *
 * Order of calculation
 *  1. Employment window → proration factor (calendar days).
 *  2. Fixed earnings: basic salary (salary history), position and
 *     communication allowances, prorated.
 *  3. Attendance-based earnings from `payrollInputsFor(month)`: meal and
 *     transport per day present, attendance
 *     incentive, overtime (1/173 × wage × statutory multipliers, the same
 *     per-entry calculation as Time's overtime summary).
 *  4. Finance: approved reimbursements (non-taxable), cash advance
 *     settlements; run adjustments (one-off bonus or deduction).
 *  5. Unpaid absence and unpaid leave deductions (reduce taxable pay).
 *  6. BPJS Ketenagakerjaan and Kesehatan on basic + position allowance,
 *     with the JP and Kesehatan wage caps.
 *  7. PPh 21: TER monthly; Pasal 17 annual reconciliation in December and
 *     in a leaver's last month.
 *  8. Net pay = earnings − deductions. Employer cost = earnings + company
 *     BPJS contributions.
 *
 * All statutory numbers come from ./statutory.ts.
 */
import { ptkpFor } from "@/mocks/employees/ptkp";
import { monthEnd } from "@/mocks/dates";
import { branchById, entityById } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";
import {
  BIAYA_JABATAN,
  BPJS_KES,
  BPJS_TK,
  PTKP_ANNUAL,
  TER_CATEGORY,
  jpWageCap,
  pasal17Tax,
  terRate,
  type TerCategory,
} from "@/mocks/payroll/statutory";
import {
  COMMUNICATION_ALLOWANCE,
  COMMUNICATION_ROLES,
  POSITION_ALLOWANCE,
  componentActive,
  componentAmount,
  components,
  customApplies,
  rankOf,
} from "@/mocks/payroll/config";
import { employmentWindow, inputFor, type PayrollInput } from "@/mocks/payroll/inputs";
import { salaryAt } from "@/mocks/payroll/salary";
import { financeInputsFor } from "@/mocks/finance/store";

export interface PayLine {
  code: string;
  label: string;
  amount: number;
  /** Short calculation note, e.g. "22 days × Rp 25.000". */
  note?: string;
  /** Counts toward the PPh 21 gross (earnings) or reduces it (deductions). */
  taxable?: boolean;
}

export interface Adjustment {
  id: string;
  employeeId: string;
  kind: "Bonus" | "Allowance" | "Deduction";
  label: string;
  amount: number;
  taxable: boolean;
  note: string;
  createdAt: string;
  createdBy: string;
}

export interface TaxDetail {
  method: "TER" | "Annual";
  ptkp: string;
  category: TerCategory;
  /** Monthly PPh 21 gross: taxable earnings + JKK + JKM + BPJS Kesehatan (company). */
  monthlyGross: number;
  /** THR paid this month and taxed with salary (paid separately, not in this payslip's cash). */
  thrTaxed: number;
  terRate: number;
  annual?: {
    months: number;
    annualGross: number;
    biayaJabatan: number;
    employeeContrib: number;
    neto: number;
    ptkpAmount: number;
    pkp: number;
    annualTax: number;
    withheldBefore: number;
  };
  pph21: number;
}

export interface Payslip {
  employeeId: string;
  entityId: string;
  month: string;
  employeeCode: string;
  name: string;
  departmentId: string;
  branchId: string;
  levelId: string;
  positionId: string;
  ptkp: string;
  npwp: string;
  bank: { name: string; accountNumber: string; accountHolder: string };
  basicSalaryFull: number;
  proration: {
    factor: number;
    daysEmployed: number;
    daysInMonth: number;
    from: string;
    to: string;
  } | null;
  attendance: Pick<
    PayrollInput,
    | "source"
    | "scheduledDays"
    | "presentDays"
    | "absentDays"
    | "leaveDays"
    | "unpaidLeaveDays"
    | "lateCount"
    | "lateMinutes"
    | "overtimeHours"
    | "overtime"
  >;
  earnings: PayLine[];
  deductions: PayLine[];
  benefits: PayLine[];
  tax: TaxDetail;
  totals: {
    earnings: number;
    deductions: number;
    net: number;
    benefits: number;
    employerCost: number;
    pph21: number;
    bpjsEmployee: number;
    bpjsCompany: number;
    overtime: number;
    reimbursement: number;
    /** Employee JHT + JP, which reduce annual neto. */
    pensionContrib: number;
  };
  /** Joined or left during the month. */
  joiner: boolean;
  leaver: boolean;
}

export interface EngineContext {
  month: string;
  adjustments: Adjustment[];
  /** Same-year payslips before this month, for the annual reconciliation. */
  priorPayslips: () => Payslip[];
  /** THR paid in this month, taxed together with salary. */
  thrTaxed: number;
}

const r = Math.round;
const days = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
const nf = new Intl.NumberFormat("id-ID");
const fmt = (n: number) => `Rp ${nf.format(n)}`;

export function computePayslip(e: Employee, ctx: EngineContext): Payslip | null {
  const { month } = ctx;
  const win = employmentWindow(e, month);
  const input = inputFor(e.id, month);
  if (!win || !input) return null;
  const entity = entityById(e.entityId)!;
  const branch = branchById(e.branchId);
  const rank = rankOf(e);

  const daysInMonth = Number(monthEnd(month).slice(8, 10));
  const daysEmployed = days(win.from, win.to);
  const factor = Math.min(1, daysEmployed / daysInMonth);
  const prorated = factor < 1;
  const joiner = e.joinDate.slice(0, 7) === month;
  const leaver = !!e.resignDate && e.resignDate.slice(0, 7) === month;

  const earnings: PayLine[] = [];
  const deductions: PayLine[] = [];
  const benefits: PayLine[] = [];
  const pr = (n: number) => r(n * factor);
  const prNote = prorated ? `${daysEmployed}/${daysInMonth} days` : undefined;

  // Apprentices (pemagangan) get an allowance, not a wage, and are covered
  // by BPJS JKK and JKM only (Permenaker 6/2020): no JHT, JP or Kesehatan.
  const apprentice = e.status === "Apprentice";

  // ── Fixed earnings ──
  const basicFull = salaryAt(e.id, month);
  const basic = pr(basicFull);
  earnings.push({
    code: "BASIC",
    label: apprentice ? "Apprentice allowance (uang saku)" : "Basic salary",
    amount: basic,
    taxable: true,
    note: prorated ? `${fmt(basicFull)} × ${prNote}` : undefined,
  });

  const posFull = componentActive("cmp-position") ? (POSITION_ALLOWANCE[e.levelId] ?? 0) : 0;
  const position = pr(posFull);
  if (position > 0)
    earnings.push({
      code: "POS",
      label: "Position allowance",
      amount: position,
      taxable: true,
      note: prNote,
    });

  const commFull = componentActive("cmp-comm")
    ? (COMMUNICATION_ALLOWANCE[e.levelId] ?? (COMMUNICATION_ROLES.has(e.positionId) ? 300_000 : 0))
    : 0;
  const comm = pr(commFull);
  if (comm > 0)
    earnings.push({
      code: "COMM",
      label: "Communication allowance",
      amount: comm,
      taxable: true,
      note: prNote,
    });

  // ── Attendance-based ──
  if (rank >= 6) {
    const meal = componentAmount("cmp-meal", 25_000);
    if (componentActive("cmp-meal") && input.presentDays > 0)
      earnings.push({
        code: "MEAL",
        label: "Meal allowance",
        amount: input.presentDays * meal,
        taxable: true,
        note: `${input.presentDays} days × ${fmt(meal)}`,
      });
    const trans = componentAmount("cmp-transport", 20_000);
    if (componentActive("cmp-transport") && input.presentDays > 0)
      earnings.push({
        code: "TRANS",
        label: "Transport allowance",
        amount: input.presentDays * trans,
        taxable: true,
        note: `${input.presentDays} days × ${fmt(trans)}`,
      });
  }
  if (
    rank >= 8 &&
    componentActive("cmp-incentive") &&
    !prorated &&
    input.absentDays === 0 &&
    input.lateCount === 0
  ) {
    earnings.push({
      code: "ATT",
      label: "Attendance incentive",
      amount: componentAmount("cmp-incentive", 300_000),
      taxable: true,
      note: "No absence or late arrival",
    });
  }
  // Same entries and the same per-entry calculation as Time's overtime summary.
  const overtimePay = input.overtimePay;
  if (overtimePay > 0) {
    earnings.push({
      code: "OT",
      label: "Overtime",
      amount: overtimePay,
      taxable: true,
      note: `${input.overtimeHours} h worked, ${input.overtimeWeightedHours} h weighted × ${fmt(input.overtimeHourlyRate)}/h`,
    });
  }

  // ── Custom components ──
  for (const c of components) {
    if (c.builtIn || !c.active || !customApplies(c, e)) continue;
    // One-time components are entered per run as adjustments, not here.
    const method = c.method ?? "fixed";
    let amount = 0;
    let note: string | undefined;
    if (method === "fixed") amount = c.prorate ? pr(c.amount ?? 0) : (c.amount ?? 0);
    else if (method === "daily") {
      amount = input.presentDays * (c.amount ?? 0);
      note = `${input.presentDays} days × ${fmt(c.amount ?? 0)}`;
    } else if (method === "level") {
      const full = c.levelAmounts?.[e.levelId] ?? 0;
      amount = c.prorate ? pr(full) : full;
    } else if (method === "percent") {
      amount = r((basic * (c.percent ?? 0)) / 100);
      note = `${c.percent}% of basic salary`;
    }
    if (amount <= 0) continue;
    if (c.type === "Allowance")
      earnings.push({ code: c.code, label: c.name, amount, taxable: c.taxable, note });
    if (c.type === "Deduction")
      deductions.push({ code: c.code, label: c.name, amount, taxable: c.taxable, note });
  }

  // ── Adjustments for this run ──
  for (const a of ctx.adjustments) {
    if (a.kind === "Deduction")
      deductions.push({
        code: "ADJ",
        label: a.label,
        amount: a.amount,
        note: a.note || "One-off deduction",
        taxable: a.taxable,
      });
    else
      earnings.push({
        code: a.kind === "Bonus" ? "BONUS" : "ADJ",
        label: a.label,
        amount: a.amount,
        note: a.note || undefined,
        taxable: a.taxable,
      });
  }

  // ── Finance ──
  const fin = financeInputsFor(e.id, month);
  let reimbursement = 0;
  for (const x of fin.reimbursements) {
    reimbursement += x.amount;
    earnings.push({
      code: "REIMB",
      label: `Reimbursement: ${x.label}`,
      amount: x.amount,
      note: x.ref,
      taxable: false,
    });
  }
  for (const x of fin.cashAdvance) {
    if (x.amount < 0)
      earnings.push({ code: "CA", label: x.label, amount: -x.amount, note: x.ref, taxable: false });
    else
      deductions.push({
        code: "CA",
        label: x.label,
        amount: x.amount,
        note: x.ref,
        taxable: false,
      });
  }

  // ── Unpaid absence and unpaid leave ──
  const perDay = r(basicFull / Math.max(1, input.fullMonthDays));
  if (input.absentDays > 0 && componentActive("cmp-absence")) {
    deductions.push({
      code: "ABS",
      label: "Unpaid absence",
      amount: perDay * input.absentDays,
      note: `${input.absentDays} day${input.absentDays > 1 ? "s" : ""} × ${fmt(perDay)}`,
      taxable: true,
    });
  }
  if (input.unpaidLeaveDays > 0 && componentActive("cmp-absence")) {
    deductions.push({
      code: "UNPAID",
      label: "Unpaid leave",
      amount: r(perDay * input.unpaidLeaveDays),
      note: `${input.unpaidLeaveDays} day${input.unpaidLeaveDays !== 1 ? "s" : ""} × ${fmt(perDay)}`,
      taxable: true,
    });
  }

  // ── BPJS ──
  const wage = basic + position;
  const jpBase = Math.min(wage, jpWageCap(month));
  const kesBase = Math.min(wage, BPJS_KES.wageCap);
  const full = apprentice ? 0 : 1;
  const jhtEe = full * r((wage * BPJS_TK.jht.employee) / 100);
  const jpEe = full * r((jpBase * BPJS_TK.jp.employee) / 100);
  const kesEe = full * r((kesBase * BPJS_KES.employee) / 100);
  const jhtCo = full * r((wage * BPJS_TK.jht.company) / 100);
  const jpCo = full * r((jpBase * BPJS_TK.jp.company) / 100);
  const jkk = r((wage * entity.jkkRate) / 100);
  const jkm = r((wage * BPJS_TK.jkm.company) / 100);
  const kesCo = full * r((kesBase * BPJS_KES.company) / 100);
  benefits.push(
    {
      code: "JHT_CO",
      label: "BPJS JHT (company 3.7%)",
      amount: jhtCo,
      note: `3.7% × ${fmt(wage)}`,
    },
    { code: "JP_CO", label: "BPJS JP (company 2%)", amount: jpCo, note: `2% × ${fmt(jpBase)}` },
    {
      code: "JKK",
      label: `BPJS JKK (${entity.jkkRate}%)`,
      amount: jkk,
      note: `${entity.jkkRate}% × ${fmt(wage)}`,
      taxable: true,
    },
    {
      code: "JKM",
      label: "BPJS JKM (0.3%)",
      amount: jkm,
      note: `0.3% × ${fmt(wage)}`,
      taxable: true,
    },
    {
      code: "KES_CO",
      label: "BPJS Kesehatan (company 4%)",
      amount: kesCo,
      note: `4% × ${fmt(kesBase)}`,
      taxable: true,
    },
  );

  // ── PPh 21 ──
  const taxableEarnings = earnings.filter((x) => x.taxable).reduce((s, x) => s + x.amount, 0);
  const taxableDeductions = deductions.filter((x) => x.taxable).reduce((s, x) => s + x.amount, 0);
  const monthlyGross = taxableEarnings - taxableDeductions + jkk + jkm + kesCo + ctx.thrTaxed;
  // The status on 1 January of the payroll year (a change made mid-year waits).
  const ptkp = ptkpFor(e.id, Number(month.slice(0, 4))) ?? e.ptkp;
  const category = TER_CATEGORY[ptkp];
  const rate = terRate(category, monthlyGross);
  const pensionContrib = jhtEe + jpEe;
  const tax: TaxDetail = {
    method: "TER",
    ptkp,
    category,
    monthlyGross,
    thrTaxed: ctx.thrTaxed,
    terRate: rate,
    pph21: Math.floor((monthlyGross * rate) / 100),
  };

  if (month.endsWith("-12") || leaver) {
    const prior = ctx.priorPayslips();
    const months = prior.length + 1;
    const annualGross = prior.reduce((s, p) => s + p.tax.monthlyGross, 0) + monthlyGross;
    const biayaJabatan = Math.min(
      r((annualGross * BIAYA_JABATAN.rate) / 100),
      BIAYA_JABATAN.monthlyCap * months,
    );
    const employeeContrib = prior.reduce((s, p) => s + p.totals.pensionContrib, 0) + pensionContrib;
    const neto = annualGross - biayaJabatan - employeeContrib;
    const ptkpAmount = PTKP_ANNUAL[ptkp];
    const pkp = Math.max(0, Math.floor((neto - ptkpAmount) / 1000) * 1000);
    const annualTax = pasal17Tax(pkp);
    const withheldBefore = prior.reduce((s, p) => s + p.totals.pph21, 0);
    tax.method = "Annual";
    tax.annual = {
      months,
      annualGross,
      biayaJabatan,
      employeeContrib,
      neto,
      ptkpAmount,
      pkp,
      annualTax,
      withheldBefore,
    };
    tax.pph21 = annualTax - withheldBefore;
  }

  deductions.push(
    { code: "JHT_EE", label: "BPJS JHT (employee 2%)", amount: jhtEe, note: `2% × ${fmt(wage)}` },
    { code: "JP_EE", label: "BPJS JP (employee 1%)", amount: jpEe, note: `1% × ${fmt(jpBase)}` },
    {
      code: "KES_EE",
      label: "BPJS Kesehatan (employee 1%)",
      amount: kesEe,
      note: `1% × ${fmt(kesBase)}`,
    },
  );
  for (const x of fin.loanInstallments)
    deductions.push({
      code: "LOAN",
      label: `Loan installment: ${x.label}`,
      amount: x.amount,
      note: x.ref,
    });
  const pphNote =
    tax.method === "TER"
      ? `TER ${category} ${rate}% × ${fmt(monthlyGross)}`
      : `Annual ${fmt(tax.annual!.annualTax)} − withheld ${fmt(tax.annual!.withheldBefore)}`;
  if (tax.pph21 < 0) {
    // Over-withheld during the year: refunded through pay as a non-taxable earning.
    earnings.push({
      code: "PPH21_REFUND",
      label: "PPh 21 refund (annual reconciliation)",
      amount: -tax.pph21,
      note: pphNote,
      taxable: false,
    });
  } else {
    deductions.push({
      code: "PPH21",
      label: tax.method === "Annual" ? "PPh 21 (annual reconciliation)" : "PPh 21",
      amount: tax.pph21,
      note: pphNote,
    });
  }

  const totalEarnings = earnings.reduce((s, x) => s + x.amount, 0);
  if (apprentice) {
    // Programs apprentices aren't enrolled in don't appear on the payslip.
    const skip = new Set(["JHT_EE", "JP_EE", "KES_EE", "JHT_CO", "JP_CO", "KES_CO"]);
    for (const list of [deductions, benefits])
      for (let i = list.length - 1; i >= 0; i--) if (skip.has(list[i]!.code)) list.splice(i, 1);
  }
  const totalDeductions = deductions.reduce((s, x) => s + x.amount, 0);
  const totalBenefits = benefits.reduce((s, x) => s + x.amount, 0);

  return {
    employeeId: e.id,
    entityId: e.entityId,
    month,
    employeeCode: e.employeeId,
    name: e.fullName,
    departmentId: e.departmentId,
    branchId: branch?.id ?? e.branchId,
    levelId: e.levelId,
    positionId: e.positionId,
    ptkp,
    npwp: e.npwp,
    bank: e.bank,
    basicSalaryFull: basicFull,
    proration: prorated ? { factor, daysEmployed, daysInMonth, from: win.from, to: win.to } : null,
    attendance: {
      source: input.source,
      unpaidLeaveDays: input.unpaidLeaveDays,
      lateMinutes: input.lateMinutes,
      scheduledDays: input.scheduledDays,
      presentDays: input.presentDays,
      absentDays: input.absentDays,
      leaveDays: input.leaveDays,
      lateCount: input.lateCount,
      overtimeHours: input.overtimeHours,
      overtime: input.overtime,
    },
    earnings,
    deductions,
    benefits,
    tax,
    totals: {
      earnings: totalEarnings,
      deductions: totalDeductions,
      net: totalEarnings - totalDeductions,
      benefits: totalBenefits,
      employerCost: totalEarnings + totalBenefits,
      pph21: tax.pph21,
      bpjsEmployee: jhtEe + jpEe + kesEe,
      bpjsCompany: totalBenefits,
      overtime: overtimePay,
      reimbursement,
      pensionContrib,
    },
    joiner,
    leaver,
  };
}
