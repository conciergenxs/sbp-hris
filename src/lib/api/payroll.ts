/**
 * Payroll API: runs, payslips, components, salaries, THR, tax and BPJS,
 * reports, and read helpers for other modules (Home, employee profile).
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import type { Sheet } from "@/lib/xlsx";
import { lockedMonths } from "@/mocks/time/attendance";
import { bumpVersion } from "@/mocks/time/util";
import { addDays, day, monthKey, monthLabel, today, parseYmd, ymd } from "@/mocks/dates";
import { THR, THR_HOLIDAYS } from "@/mocks/payroll/statutory";
import { fmtDate } from "@/lib/format";
import {
  branchById,
  departmentById,
  entities,
  entityById,
  jobLevels,
  levelById,
} from "@/mocks/data/company";
import { employeeById, employees } from "@/mocks/data/employees";
import { visibleInboxSources, type InboxStep } from "@/mocks/inbox";
import {
  addAdjustment,
  createRun,
  decideRun,
  ensureSnapshot,
  isStale,
  markPaid,
  markBankFile,
  paydayFor,
  cutoffFor,
  recalculate,
  removeAdjustment,
  runById,
  runEmployees,
  runFor,
  runs,
  submitRun,
  skipRunApproval,
  totalsOf,
  FIRST_MONTH,
  type PayrollRun,
  type RunEvent,
  type RunTotals,
} from "@/mocks/payroll/store";
import type { Adjustment, Payslip, PayLine } from "@/mocks/payroll/engine";
import { FROZEN, bumpInputs, openPayrollMonth, type RunStatus } from "@/mocks/payroll/period";
import {
  components,
  POSITION_ALLOWANCE,
  type ComponentMethod,
  type PayrollComponent,
  ENTITY_IDS,
  PAYROLL_SETTINGS,
  COMPANY_BANK,
} from "@/mocks/payroll/config";
import {
  addSalaryChange,
  currentSalary,
  salaryHistory,
  type SalaryChange,
  type SalaryReason,
} from "@/mocks/payroll/salary";
import { inputFor } from "@/mocks/payroll/inputs";
import { financeInputsFor } from "@/mocks/finance/store";
import {
  calculateThr,
  decideThr,
  markThrPaid,
  markThrBankFile,
  setThrAmount,
  submitThr,
  skipThrApproval,
  computeThrLines,
  thrRunById,
  thrRuns,
  thrTotals,
  type ThrLine,
  type ThrRun,
} from "@/mocks/payroll/thr";
import {
  a1Employees,
  amountFor,
  bpjsKesOf,
  bpjsTkOf,
  computeA1,
  dueDate,
  eBupotSheet,
  line,
  paymentFor,
  paymentState,
  recordPayment,
  STATUTORY_TYPES,
  type A1,
  type PaymentState,
  type StatutoryType,
} from "@/mocks/payroll/compliance";
import {
  a1Path,
  payslipPath,
  runTransferRows,
  thrSlipPath,
  thrTransferRows,
  bcaPayrollFile,
  type BcaPayrollFile,
} from "@/mocks/payroll/docs";

export type {
  Payslip,
  PayLine,
  Adjustment,
  RunStatus,
  RunTotals,
  RunEvent,
  PayrollComponent,
  ComponentMethod,
  SalaryChange,
  SalaryReason,
  ThrLine,
  A1,
  PaymentState,
  StatutoryType,
};
export { PAYROLL_SETTINGS, STATUTORY_TYPES };
export { SALARY_REASONS } from "@/mocks/payroll/salary";

// ── Runs ────────────────────────────────────────────────────────────────

export interface RunSummary {
  id: string;
  entityId: string;
  month: string;
  status: RunStatus;
  paymentDate: string;
  totals: RunTotals | null;
  stale: boolean;
  steps: InboxStep[];
  /** Approved directly by a Super Admin, without the chain. */
  skipped: boolean;
  submittedAt: string | null;
  calculatedAt: string | null;
  lockedAt: string | null;
  publishedAt: string | null;
  bankFileAt: string | null;
  paidAt: string | null;
  adjustments: number;
}

function summary(r: PayrollRun): RunSummary {
  return {
    id: r.id,
    entityId: r.entityId,
    month: r.month,
    status: r.status,
    paymentDate: r.paymentDate,
    totals: totalsOf(r),
    stale: isStale(r),
    steps: r.approval?.steps ?? [],
    skipped: !!r.approval?.skipped,
    submittedAt: r.approval?.submittedAt ?? null,
    calculatedAt: r.calculatedAt,
    lockedAt: r.lockedAt,
    publishedAt: r.publishedAt,
    bankFileAt: r.bankFileAt,
    paidAt: r.paidAt,
    adjustments: r.adjustments.length,
  };
}

export function listRuns(year?: number): Promise<RunSummary[]> {
  return mockRequest(() =>
    runs.filter((r) => !year || r.month.startsWith(`${year}-`)).map(summary),
  );
}

export function runYears(): Promise<number[]> {
  return mockRequest(() =>
    [...new Set(runs.map((r) => Number(r.month.slice(0, 4))))].sort((a, b) => b - a),
  );
}

export interface PayslipRow extends Payslip {
  pdfPath: string;
  adjustments: Adjustment[];
}

export interface RunDetail extends RunSummary {
  cutoff: PayrollRun["cutoff"];
  createdAt: string;
  createdBy: string;
  submittedBy: string | null;
  history: RunEvent[];
  adjustmentList: Adjustment[];
  payslips: PayslipRow[];
  editable: boolean;
  /** The company's run for the month before, to compare against (null when there's none). */
  previous: { month: string; totals: RunTotals } | null;
}

export function getRun(id: string): Promise<RunDetail> {
  return mockRequest(() => {
    const r = must(runById(id), "Payroll run");
    const ps = r.status === "Draft" ? [] : ensureSnapshot(r);
    return {
      ...summary(r),
      cutoff: r.cutoff,
      createdAt: r.createdAt,
      createdBy: r.createdBy,
      submittedBy: r.approval?.submittedBy ?? null,
      history: [...r.history].reverse(),
      adjustmentList: r.adjustments,
      payslips: ps.map((p) => ({
        ...p,
        pdfPath: payslipPath(r, p.employeeId),
        adjustments: r.adjustments.filter((a) => a.employeeId === p.employeeId),
      })),
      editable: ["Draft", "Calculated", "Rejected"].includes(r.status),
      previous: (() => {
        const p = runFor(r.entityId, addMonthsKey(r.month, -1));
        const pt = p && p.status !== "Draft" ? totalsOf(p) : null;
        return p && pt ? { month: p.month, totals: pt } : null;
      })(),
    };
  });
}

export interface RunPreview {
  entityId: string;
  month: string;
  paymentDate: string;
  cutoff: PayrollRun["cutoff"];
  exists: string | null;
  blocker: string | null;
  employees: number;
  joiners: number;
  leavers: number;
  overtimeHours: number;
  overtimeEmployees: number;
  absentDays: number;
  unpaidLeaveDays: number;
  reimbursements: { count: number; amount: number };
  loans: { count: number; amount: number };
  cashAdvances: { count: number; amount: number };
  salaryChanges: number;
  /** Requests from this company still waiting for approval; they miss the run until decided. */
  pending: { overtime: number; reimbursement: number; attendance: number; timeOff: number };
}

const PENDING_CATEGORIES = {
  Overtime: "overtime",
  Reimbursement: "reimbursement",
  Attendance: "attendance",
  "Time off": "timeOff",
} as const;

function pendingFor(entityId: string): RunPreview["pending"] {
  const out = { overtime: 0, reimbursement: 0, attendance: 0, timeOff: 0 };
  for (const src of visibleInboxSources())
    for (const it of src.list()) {
      const key = PENDING_CATEGORIES[it.category as keyof typeof PENDING_CATEGORIES];
      if (!key || it.status !== "pending") continue;
      if (employeeById(it.employeeId)?.entityId === entityId) out[key]++;
    }
  return out;
}

function addMonthsKey(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y!, m! - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Why a company can't start a run for a month, or null when it can. One rule for the
 * dialog and for creating the run: no second run, nothing before payroll history, no
 * month that hasn't started, and months go in order (last month submitted first).
 */
export function runBlocker(entityId: string, month: string): string | null {
  const existing = runFor(entityId, month);
  if (existing)
    return `Already run, ${existing.status === "Waiting approval" ? "waiting for approval" : existing.status.toLowerCase()}.`;
  if (month < FIRST_MONTH) return "Before payroll history starts in SBP People.";
  if (month > monthKey(0)) return `Opens on 1 ${monthLabel(month)}.`;
  const prevMonth = addMonthsKey(month, -1);
  const prev = runFor(entityId, prevMonth);
  if (!prev && prevMonth >= FIRST_MONTH) return `Run ${monthLabel(prevMonth)} first.`;
  if (prev && !FROZEN.includes(prev.status))
    return `Submit ${monthLabel(prevMonth)} for approval first.`;
  return null;
}

export function previewRun(entityId: string, month: string): Promise<RunPreview> {
  return mockRequest(() => {
    const list = runEmployees(entityId, month);
    const existing = runFor(entityId, month);
    let overtimeHours = 0;
    let overtimeEmployees = 0;
    let absentDays = 0;
    let unpaidLeaveDays = 0;
    const reimb = { count: 0, amount: 0 };
    const loansT = { count: 0, amount: 0 };
    const ca = { count: 0, amount: 0 };
    let joiners = 0;
    let leavers = 0;
    let salaryChanges = 0;
    for (const e of list) {
      const inp = inputFor(e.id, month);
      if (inp) {
        overtimeHours += inp.overtimeHours;
        if (inp.overtimeHours > 0) overtimeEmployees++;
        absentDays += inp.absentDays;
        unpaidLeaveDays += inp.unpaidLeaveDays;
      }
      if (e.joinDate.slice(0, 7) === month) joiners++;
      if (e.resignDate?.slice(0, 7) === month) leavers++;
      const f = financeInputsFor(e.id, month);
      f.reimbursements.forEach((x) => ((reimb.count += 1), (reimb.amount += x.amount)));
      f.loanInstallments.forEach((x) => ((loansT.count += 1), (loansT.amount += x.amount)));
      f.cashAdvance.forEach((x) => ((ca.count += 1), (ca.amount += x.amount)));
      if (salaryHistory(e.id).some((c) => c.effectiveMonth === month && c.reason !== "New hire"))
        salaryChanges++;
    }
    return {
      entityId,
      month,
      paymentDate: paydayFor(month, entityId),
      cutoff: cutoffFor(month),
      exists: existing?.id ?? null,
      blocker: runBlocker(entityId, month),
      employees: list.length,
      joiners,
      leavers,
      overtimeHours,
      overtimeEmployees,
      absentDays,
      unpaidLeaveDays,
      reimbursements: reimb,
      loans: loansT,
      cashAdvances: ca,
      salaryChanges,
      pending: pendingFor(entityId),
    };
  }, 250);
}

export function createPayrollRun(
  input: { entityId: string; month: string; paymentDate: string },
  by: string,
): Promise<{ id: string }> {
  return mockRequest(() => {
    if (!input.paymentDate) fail("Choose a payment date.");
    const blocked = runBlocker(input.entityId, input.month);
    if (blocked) fail(blocked);
    const r = createRun(input.entityId, input.month, input.paymentDate, by);
    return { id: r.id };
  }, 1400);
}

export function recalculateRun(id: string, by: string): Promise<RunTotals> {
  return mockRequest(() => {
    const r = must(runById(id), "Payroll run");
    recalculate(r, by);
    return r.totals!;
  }, 900);
}

export function addRunAdjustment(
  id: string,
  adj: Omit<Adjustment, "id" | "createdAt">,
): Promise<void> {
  return mockRequest(() => {
    if (!adj.label.trim()) fail("Enter a description.");
    if (!(adj.amount > 0)) fail("Enter an amount greater than zero.");
    addAdjustment(must(runById(id), "Payroll run"), adj);
  }, 400);
}

export function removeRunAdjustment(id: string, adjustmentId: string, by: string): Promise<void> {
  return mockRequest(
    () => removeAdjustment(must(runById(id), "Payroll run"), adjustmentId, by),
    300,
  );
}

export function submitRunForApproval(id: string, by: string, note?: string): Promise<void> {
  return mockRequest(() => submitRun(must(runById(id), "Payroll run"), by, note));
}

/** Super Admin only: approve the run directly instead of submitting it. */
export function skipPayrollApproval(id: string, by: string): Promise<void> {
  return mockRequest(() => skipRunApproval(must(runById(id), "Payroll run"), by));
}

export function decidePayrollRun(
  id: string,
  by: string,
  decision: "approved" | "rejected",
  note?: string,
): Promise<void> {
  return mockRequest(() => {
    if (decision === "rejected" && !note?.trim()) fail("Add a reason for rejecting.");
    decideRun(must(runById(id), "Payroll run"), by, decision, note);
  });
}

export type TransferFile = BcaPayrollFile;

/** The run's KlikBCA Bisnis Multi Payroll file (upload it in KlikBCA Bisnis with its checksum). */
export function generateBankFile(id: string, by: string): Promise<TransferFile> {
  return mockRequest(() => {
    const r = must(runById(id), "Payroll run");
    markBankFile(r, by);
    return bcaPayrollFile(
      r.entityId,
      monthLabel(r.month),
      runTransferRows(r),
      "PAYROLL",
      r.paymentDate,
    );
  }, 600);
}

/** The same file without logging a download, for the Bank Transfer tab's preview. */
export function previewBankFile(id: string): Promise<TransferFile> {
  return mockRequest(() => {
    const r = must(runById(id), "Payroll run");
    return bcaPayrollFile(
      r.entityId,
      monthLabel(r.month),
      runTransferRows(r),
      "PAYROLL",
      r.paymentDate,
    );
  });
}

/** After KlikBCA Bisnis shows every transfer succeeded: the run is paid and payslips are published. */
export function markRunPaid(id: string, by: string): Promise<void> {
  return mockRequest(() => {
    const run = must(runById(id), "Payroll run");
    markPaid(run, by);
    // Once payroll is paid, that month's attendance is locked (Talenta's data
    // locking). Unlock it from the run's menu to correct it.
    lockedMonths.add(run.month);
    bumpVersion();
  });
}

// ── Read helpers for Home and the employee profile ──────────────────────

export interface CurrentPayrollStatus {
  month: string;
  label: string;
  paymentDate: string;
  daysToPayday: number;
  companies: {
    entityId: string;
    name: string;
    runId: string | null;
    status: RunStatus | "Not started";
    headcount: number;
    net: number | null;
  }[];
  totals: { headcount: number; net: number; employerCost: number };
  /** The least advanced stage across the companies. */
  stage: RunStatus | "Not started";
}

const STAGE_ORDER: (RunStatus | "Not started")[] = [
  "Not started",
  "Rejected",
  "Draft",
  "Calculated",
  "Waiting approval",
  "Approved",
  "Paid",
];

export function currentPayrollStatus(
  entityIds: string[] = ENTITY_IDS,
): Promise<CurrentPayrollStatus> {
  return mockRequest(() => {
    const month = monthKey(0);
    const paymentDate = earliestPayday(entityIds, month);
    const companies = entities
      .filter((e) => entityIds.includes(e.id))
      .map((ent) => {
        const r = runFor(ent.id, month);
        const t = r ? totalsOf(r) : null;
        return {
          entityId: ent.id,
          name: ent.legalName,
          runId: r?.id ?? null,
          status: (r?.status ?? "Not started") as RunStatus | "Not started",
          headcount: t?.headcount ?? runEmployees(ent.id, month).length,
          net: t?.net ?? null,
        };
      });
    const totals = { headcount: 0, net: 0, employerCost: 0 };
    for (const c of companies) {
      totals.headcount += c.headcount;
      totals.net += c.net ?? 0;
      const r = c.runId ? runById(c.runId) : null;
      totals.employerCost += (r && totalsOf(r)?.employerCost) || 0;
    }
    const stage = companies.reduce<RunStatus | "Not started">(
      (acc, c) => (STAGE_ORDER.indexOf(c.status) < STAGE_ORDER.indexOf(acc) ? c.status : acc),
      "Paid",
    );
    return {
      month,
      label: monthLabel(month),
      paymentDate,
      daysToPayday: Math.round((parseYmd(paymentDate).getTime() - today().getTime()) / 86_400_000),
      companies,
      totals,
      stage,
    };
  });
}

/** A company's payday for a month: the run's own payment date once it exists. */
function paydayOf(entityId: string, month: string): string {
  return runFor(entityId, month)?.paymentDate ?? paydayFor(month, entityId);
}

/** The first payday among these companies in a month. */
function earliestPayday(entityIds: string[], month: string): string {
  const ids = entityIds.length ? entityIds : ENTITY_IDS;
  return ids.map((id) => paydayOf(id, month)).sort()[0]!;
}

/** Next payday for one company (an employee's), or the first across the group. */
export function nextPayday(
  entityId?: string,
): Promise<{ date: string; month: string; daysUntil: number }> {
  return mockRequest(() => {
    const ids = entityId ? [entityId] : ENTITY_IDS;
    let month = monthKey(0);
    let date = earliestPayday(ids, month);
    if (date < day(0)) {
      month = monthKey(1);
      date = earliestPayday(ids, month);
    }
    return {
      date,
      month,
      daysUntil: Math.round((parseYmd(date).getTime() - today().getTime()) / 86_400_000),
    };
  });
}

export interface CostPoint {
  month: string;
  label: string;
  headcount: number;
  earnings: number;
  basic: number;
  allowances: number;
  overtime: number;
  net: number;
  pph21: number;
  bpjsEmployee: number;
  bpjsCompany: number;
  employerCost: number;
}

function costPoints(months: number, entityIds: string[]): CostPoint[] {
  const out: CostPoint[] = [];
  for (let off = -(months - 1); off <= 0; off++) {
    const month = monthKey(off);
    const p: CostPoint = {
      month,
      label: monthLabel(month).replace(/(\w{3})\w* (\d{4})/, "$1 $2"),
      headcount: 0,
      earnings: 0,
      basic: 0,
      allowances: 0,
      overtime: 0,
      net: 0,
      pph21: 0,
      bpjsEmployee: 0,
      bpjsCompany: 0,
      employerCost: 0,
    };
    let any = false;
    for (const id of entityIds) {
      const r = runFor(id, month);
      const t = r ? totalsOf(r) : null;
      if (!t) continue;
      any = true;
      p.headcount += t.headcount;
      p.earnings += t.earnings;
      p.basic += t.basic;
      p.allowances += t.allowances + t.reimbursement;
      p.overtime += t.overtime;
      p.net += t.net;
      p.pph21 += t.pph21;
      p.bpjsEmployee += t.bpjsEmployee;
      p.bpjsCompany += t.bpjsCompany;
      p.employerCost += t.employerCost;
    }
    if (any) out.push(p);
  }
  return out;
}

/** Monthly payroll cost for the last `months` months (current month included once calculated). */
export function payrollCostTrend(
  months = 12,
  entityIds: string[] = ENTITY_IDS,
): Promise<CostPoint[]> {
  return mockRequest(() => costPoints(months, entityIds));
}

export interface EmployeePayslip {
  runId: string;
  month: string;
  label: string;
  status: RunStatus;
  published: boolean;
  paymentDate: string;
  earnings: number;
  deductions: number;
  net: number;
  pph21: number;
  pdfPath: string;
}

/** Payslips for one employee, newest first. `published` ones are visible to the employee. */
export function employeePayslips(employeeId: string): Promise<EmployeePayslip[]> {
  return mockRequest(() => {
    const e = employeeById(employeeId);
    if (!e) return [];
    const out: EmployeePayslip[] = [];
    for (const r of runs) {
      if (r.entityId !== e.entityId || r.status === "Draft") continue;
      const p = ensureSnapshot(r).find((x) => x.employeeId === employeeId);
      if (!p) continue;
      out.push({
        runId: r.id,
        month: r.month,
        label: monthLabel(r.month),
        status: r.status,
        published: !!r.publishedAt,
        paymentDate: r.paymentDate,
        earnings: p.totals.earnings,
        deductions: p.totals.deductions,
        net: p.totals.net,
        pph21: p.totals.pph21,
        pdfPath: payslipPath(r, employeeId),
      });
    }
    return out.sort((a, b) => b.month.localeCompare(a.month));
  });
}

// ── Components, salary structure, salaries ──────────────────────────────

export function listComponents(): Promise<PayrollComponent[]> {
  return mockRequest(() => components);
}

export function updateComponent(
  id: string,
  patch: { amount?: number | null; active?: boolean },
): Promise<void> {
  return mockRequest(() => {
    const c = must(
      components.find((x) => x.id === id),
      "Component",
    );
    if (patch.active === false && c.statutory) fail("Statutory components can't be switched off.");
    if (patch.amount !== undefined && patch.amount !== null && !(patch.amount >= 0))
      fail("Enter a valid amount.");
    if (patch.amount !== undefined) c.amount = patch.amount;
    if (patch.active !== undefined) c.active = patch.active;
    ENTITY_IDS.forEach(bumpInputs);
  });
}

export function createComponent(input: {
  name: string;
  type: "Allowance" | "Deduction";
  method: ComponentMethod;
  /** fixed: monthly amount. daily: amount per day present. */
  amount: number;
  /** level: amount per job level id (blank levels get nothing). */
  levelAmounts?: Record<string, number>;
  /** percent: share of basic salary. */
  percent?: number;
  taxable: boolean;
  prorate: boolean;
  levelIds: string[];
}): Promise<PayrollComponent> {
  return mockRequest(() => {
    const name = input.name.trim();
    if (!name) fail("Enter a component name.");
    if (components.some((c) => c.name.toLowerCase() === name.toLowerCase()))
      fail("A component with this name already exists.");
    const m = input.method;
    const levelAmounts = Object.fromEntries(
      Object.entries(input.levelAmounts ?? {}).filter(([, v]) => v > 0),
    );
    if ((m === "fixed" || m === "daily") && !(input.amount > 0))
      fail("Enter an amount greater than zero.");
    if (m === "level" && !Object.keys(levelAmounts).length)
      fail("Enter an amount for at least one job level.");
    if (m === "percent" && !((input.percent ?? 0) > 0 && (input.percent ?? 0) <= 100))
      fail("Enter a percentage between 0 and 100.");
    const who = input.levelIds.length
      ? input.levelIds.map((l) => levelById(l)?.name).join(", ")
      : "every employee";
    const code = name
      .toUpperCase()
      .replace(/[^A-Z]+/g, "_")
      .slice(0, 10)
      .replace(/_$/, "");
    const c: PayrollComponent = {
      id: `cmp-${Date.now().toString(36)}`,
      code,
      name,
      type: input.type,
      basis:
        m === "daily"
          ? "Daily"
          : m === "percent"
            ? "Formula"
            : m === "one-time"
              ? "One-time"
              : "Fixed",
      rule:
        m === "fixed"
          ? `Same amount every month for ${who}`
          : m === "daily"
            ? `Per day present, for ${who}`
            : m === "level"
              ? "Set per job level"
              : m === "percent"
                ? `${input.percent}% of basic salary, for ${who}`
                : "Entered per run as an adjustment",
      amount: m === "fixed" || m === "daily" ? input.amount : null,
      method: m,
      levelAmounts: m === "level" ? levelAmounts : undefined,
      percent: m === "percent" ? input.percent : undefined,
      taxable: input.taxable,
      bpjsBase: false,
      prorate: input.prorate,
      builtIn: false,
      statutory: false,
      active: true,
      levelIds: m === "level" ? Object.keys(levelAmounts) : input.levelIds,
      glAccount: input.type === "Allowance" ? "6102" : "2105",
      createdAt: new Date().toISOString(),
    };
    components.push(c);
    ENTITY_IDS.forEach(bumpInputs);
    return c;
  });
}

/** How much a component paid in the latest fully calculated month, across companies in view. */
export function componentUsage(
  id: string,
  entityIds: string[] = ENTITY_IDS,
): Promise<{ month: string; employees: number; total: number } | null> {
  return mockRequest(() => {
    const c = components.find((x) => x.id === id);
    if (!c) return null;
    // One-time amounts land on payslips as adjustments.
    const code = c.code === "BONUS" ? "ADJ" : c.code;
    const month = monthKey(-1);
    let employees = 0;
    let total = 0;
    for (const run of runs) {
      if (run.month !== month || !entityIds.includes(run.entityId) || run.status === "Draft")
        continue;
      for (const p of ensureSnapshot(run)) {
        const lines = [...p.earnings, ...p.deductions, ...p.benefits].filter(
          (l) => l.code === code && (code !== "ADJ" || c.type !== "Deduction"),
        );
        const sum = lines.reduce((a, l) => a + l.amount, 0);
        if (sum) {
          employees++;
          total += sum;
        }
      }
    }
    return { month, employees, total };
  });
}

export function deleteComponent(id: string): Promise<void> {
  return mockRequest(() => {
    const c = must(
      components.find((x) => x.id === id),
      "Component",
    );
    if (c.builtIn) fail("Built-in components can't be deleted.");
    components.splice(components.indexOf(c), 1);
    ENTITY_IDS.forEach(bumpInputs);
  });
}

export interface LevelBand {
  levelId: string;
  name: string;
  grade: string;
  min: number;
  mid: number;
  max: number;
  positionAllowance: number;
  headcount: number;
  average: number;
  lowest: number;
  highest: number;
  belowBand: number;
  aboveBand: number;
}

export function salaryStructure(entityIds: string[] = ENTITY_IDS): Promise<LevelBand[]> {
  return mockRequest(() =>
    jobLevels.map((l) => {
      const list = employees
        .filter((e) => e.active && e.levelId === l.id && entityIds.includes(e.entityId))
        .map((e) => currentSalary(e.id));
      const sum = list.reduce((s, x) => s + x, 0);
      return {
        levelId: l.id,
        name: l.name,
        grade: l.grade,
        min: l.salaryMin,
        mid: Math.round((l.salaryMin + l.salaryMax) / 2),
        max: l.salaryMax,
        positionAllowance: POSITION_ALLOWANCE[l.id] ?? 0,
        headcount: list.length,
        average: list.length ? Math.round(sum / list.length) : 0,
        lowest: list.length ? Math.min(...list) : 0,
        highest: list.length ? Math.max(...list) : 0,
        belowBand: list.filter((x) => x < l.salaryMin).length,
        aboveBand: list.filter((x) => x > l.salaryMax).length,
      };
    }),
  );
}

export interface SalaryRow {
  employeeId: string;
  entityId: string;
  levelId: string;
  basic: number;
  positionAllowance: number;
  compaRatio: number;
  bandMin: number;
  bandMax: number;
  lastChange: SalaryChange | null;
  pendingChange: SalaryChange | null;
}

export function listSalaries(): Promise<SalaryRow[]> {
  return mockRequest(() => {
    const now = monthKey(0);
    return employees
      .filter((e) => e.active)
      .map((e) => {
        const lvl = levelById(e.levelId)!;
        const hist = salaryHistory(e.id);
        const basic = currentSalary(e.id);
        const applied = hist.filter((c) => c.effectiveMonth <= now);
        return {
          employeeId: e.id,
          entityId: e.entityId,
          levelId: e.levelId,
          basic,
          positionAllowance: POSITION_ALLOWANCE[e.levelId] ?? 0,
          compaRatio: basic / ((lvl.salaryMin + lvl.salaryMax) / 2),
          bandMin: lvl.salaryMin,
          bandMax: lvl.salaryMax,
          lastChange: applied[applied.length - 1] ?? null,
          pendingChange: hist.find((c) => c.effectiveMonth > now) ?? null,
        };
      });
  });
}

export function getSalaryHistory(employeeId: string): Promise<SalaryChange[]> {
  return mockRequest(() => [...salaryHistory(employeeId)].reverse());
}

export function earliestSalaryMonth(employeeId: string): string {
  const e = employeeById(employeeId);
  return e ? openPayrollMonth(e.entityId) : monthKey(0);
}

export function updateSalary(
  input: {
    employeeId: string;
    amount: number;
    effectiveMonth: string;
    reason: SalaryReason;
    note: string;
  },
  by: string,
): Promise<SalaryChange> {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (!(input.amount > 0)) fail("Enter the new basic salary.");
    const open = openPayrollMonth(e.entityId);
    if (input.effectiveMonth < open)
      fail(`Payroll is closed until ${monthLabel(open)}. Choose ${monthLabel(open)} or later.`);
    const branch = branchById(e.branchId);
    if (branch && input.amount < branch.umk)
      fail(`Basic salary can't be below the ${branch.city} minimum wage (UMK).`);
    const hist = salaryHistory(e.id);
    const prev =
      [...hist].reverse().find((c) => c.effectiveMonth <= input.effectiveMonth) ??
      hist[hist.length - 1];
    if (prev && prev.amount === input.amount)
      fail("The new salary is the same as the current one.");
    const row = addSalaryChange({
      employeeId: e.id,
      effectiveMonth: input.effectiveMonth,
      amount: input.amount,
      previous: prev?.amount ?? null,
      reason: input.reason,
      note: input.note.trim(),
      createdBy: by,
    });
    bumpInputs(e.entityId);
    return row;
  });
}

// ── THR ─────────────────────────────────────────────────────────────────

export interface ThrRunSummary {
  id: string;
  entityId: string;
  name: string;
  kind: ThrRun["kind"];
  yearLabel: string;
  holiday: string;
  paymentDate: string;
  status: RunStatus;
  totals: ReturnType<typeof thrTotals>;
  steps: InboxStep[];
  /** Approved directly by a Super Admin, without the chain. */
  skipped: boolean;
  calculatedAt: string | null;
  paidAt: string | null;
  bankFileAt: string | null;
}

function thrSummary(r: ThrRun): ThrRunSummary {
  return {
    id: r.id,
    entityId: r.entityId,
    name: r.name,
    kind: r.kind,
    yearLabel: r.yearLabel,
    holiday: r.holiday,
    paymentDate: r.paymentDate,
    status: r.status,
    totals: thrTotals(r),
    steps: r.approval?.steps ?? [],
    skipped: !!r.approval?.skipped,
    calculatedAt: r.calculatedAt,
    paidAt: r.paidAt,
    bankFileAt: r.bankFileAt,
  };
}

export function listThrRuns(): Promise<ThrRunSummary[]> {
  return mockRequest(() =>
    [...thrRuns]
      .sort((a, b) => b.holiday.localeCompare(a.holiday) || a.entityId.localeCompare(b.entityId))
      .map(thrSummary),
  );
}

export interface ThrDetail extends ThrRunSummary {
  lines: (ThrLine & { slipPath: string })[];
  history: ThrRun["history"];
}

export function getThrRun(id: string): Promise<ThrDetail> {
  return mockRequest(() => {
    const r = must(thrRunById(id), "THR run");
    return {
      ...thrSummary(r),
      lines: (r.lines ?? []).map((l) => ({ ...l, slipPath: thrSlipPath(r, l.employeeId) })),
      history: [...r.history].reverse(),
    };
  });
}

const thrOp =
  <A extends unknown[]>(fn: (r: ThrRun, ...a: A) => void, delay = 0) =>
  (id: string, ...a: A) =>
    mockRequest(() => fn(must(thrRunById(id), "THR run"), ...a), delay);

export const calculateThrRun = thrOp((r, by: string) => calculateThr(r, by), 900);
export const setThrLineAmount = thrOp((r, employeeId: string, amount: number, by: string) =>
  setThrAmount(r, employeeId, amount, by),
);
export const submitThrRun = thrOp((r, by: string) => submitThr(r, by));
/** Super Admin only: approve the THR run directly instead of submitting it. */
export const skipThrRunApproval = thrOp((r, by: string) => skipThrApproval(r, by));
export const decideThrRun = thrOp(
  (r, by: string, decision: "approved" | "rejected", note?: string) => {
    if (decision === "rejected" && !note?.trim()) fail("Add a reason for rejecting.");
    decideThr(r, by, decision, note);
  },
);
export const markThrRunPaid = thrOp((r, by: string) => markThrPaid(r, by));

export interface ThrOption {
  kind: ThrRun["kind"];
  /** "Natal 2026", "Idul Fitri 1448 H". */
  name: string;
  holiday: string;
  /** Latest legal payday: 7 days before the holiday. */
  payBy: string;
  paymentDate: string;
  runId: string | null;
  employees: number;
  /** Why it can't be run now, or null. */
  blocker: string | null;
}

/** The next THR of every holiday for a company, with whether it can be run now. */
export function thrOptions(entityId: string): Promise<ThrOption[]> {
  return mockRequest(() => {
    const t = ymd(today());
    return THR_HOLIDAYS.map((h) => {
      const next = h.dates.find((d) => d.date >= t);
      if (!next) return null;
      const run = thrRuns.find(
        (r) => r.entityId === entityId && r.kind === h.kind && r.holiday === next.date,
      );
      const payBy = ymd(addDays(parseYmd(next.date), -THR.payDaysBefore));
      const employees = run
        ? (run.lines ?? computeThrLines(run)).filter((l) => l.amount > 0).length
        : 0;
      return {
        kind: h.kind,
        name: `${h.label} ${next.year}`,
        holiday: next.date,
        payBy,
        paymentDate: run?.paymentDate ?? payBy,
        runId: run?.id ?? null,
        employees,
        blocker: !run
          ? `No ${h.religions.map((r) => (r === "Islam" ? "Muslim" : r)).join(" or ")} employees.`
          : run.status === "Draft"
            ? null
            : `Already run, ${run.status === "Waiting approval" ? "waiting for approval" : run.status.toLowerCase()}.`,
      };
    })
      .filter((x): x is ThrOption => !!x)
      .sort((a, b) => a.holiday.localeCompare(b.holiday));
  });
}

/** The THR run's KlikBCA Bisnis Multi Payroll file. */
export function generateThrBankFile(id: string, by: string): Promise<TransferFile> {
  return mockRequest(() => {
    const r = must(thrRunById(id), "THR run");
    markThrBankFile(r, by);
    return bcaPayrollFile(
      r.entityId,
      r.name.replace(/^THR /, ""),
      thrTransferRows(r),
      "THR",
      r.paymentDate,
    );
  }, 600);
}

export function previewThrBankFile(id: string): Promise<TransferFile> {
  return mockRequest(() => {
    const r = must(thrRunById(id), "THR run");
    return bcaPayrollFile(
      r.entityId,
      r.name.replace(/^THR /, ""),
      thrTransferRows(r),
      "THR",
      r.paymentDate,
    );
  });
}

/** Run THR: set the payday, then calculate. THR is due 7 days before the holiday. */
export const runThr = thrOp((r, paymentDate: string, by: string) => {
  const payBy = ymd(addDays(parseYmd(r.holiday), -THR.payDaysBefore));
  if (!paymentDate) fail("Choose a payday.");
  if (paymentDate > payBy)
    fail(`THR must be paid by ${fmtDate(payBy)}, 7 days before the holiday.`);
  r.paymentDate = paymentDate;
  calculateThr(r, by);
}, 900);

// ── Tax and BPJS ────────────────────────────────────────────────────────

export interface StatutoryRow {
  entityId: string;
  month: string;
  type: StatutoryType;
  runId: string | null;
  runStatus: RunStatus | null;
  headcount: number;
  amount: number;
  dueDate: string;
  state: PaymentState;
  paidAt: string | null;
  reference: string | null;
  /** PPh 21: gross base; BPJS: company and employee shares. */
  base: number;
  company: number;
  employee: number;
}

export function statutorySummary(month: string): Promise<StatutoryRow[]> {
  return mockRequest(() => {
    const out: StatutoryRow[] = [];
    for (const ent of entities) {
      const run = runFor(ent.id, month);
      const ps = run && run.status !== "Draft" ? ensureSnapshot(run) : [];
      for (const type of STATUTORY_TYPES) {
        const pay = paymentFor(ent.id, month, type);
        let base = 0;
        let company = 0;
        let employee = 0;
        for (const p of ps) {
          if (type === "PPh 21") {
            base += p.tax.monthlyGross;
            employee += p.totals.pph21;
          } else if (type === "BPJS Kesehatan") {
            const k = bpjsKesOf(p);
            base += k.base;
            company += k.co;
            employee += k.ee;
          } else {
            const t = bpjsTkOf(p);
            base += t.wage;
            company += t.company;
            employee += t.employee;
          }
        }
        out.push({
          entityId: ent.id,
          month,
          type,
          runId: run?.id ?? null,
          runStatus: run?.status ?? null,
          headcount: ps.length,
          amount: run && run.status !== "Draft" ? amountFor(run, type) : 0,
          dueDate: dueDate(type, month),
          state: paymentState(ent.id, month, type),
          paidAt: pay?.paidAt ?? null,
          reference: pay?.reference ?? null,
          base,
          company,
          employee,
        });
      }
    }
    return out;
  });
}

export interface TaxDetailRow {
  employeeId: string;
  ptkp: string;
  method: "TER" | "Annual";
  category: string;
  rate: number;
  gross: number;
  pph21: number;
}

export function taxDetail(entityId: string, month: string): Promise<TaxDetailRow[]> {
  return mockRequest(() => {
    const run = runFor(entityId, month);
    if (!run || run.status === "Draft") return [];
    return ensureSnapshot(run).map((p) => ({
      employeeId: p.employeeId,
      ptkp: p.ptkp,
      method: p.tax.method,
      category: p.tax.category,
      rate: p.tax.terRate,
      gross: p.tax.monthlyGross,
      pph21: p.tax.pph21,
    }));
  });
}

export interface BpjsDetailRow {
  employeeId: string;
  wage: number;
  jhtCo: number;
  jhtEe: number;
  jpCo: number;
  jpEe: number;
  jkk: number;
  jkm: number;
  tkTotal: number;
  kesBase: number;
  kesCo: number;
  kesEe: number;
  kesTotal: number;
  bpjsTk: string;
  bpjsKes: string;
}

export function bpjsDetail(entityId: string, month: string): Promise<BpjsDetailRow[]> {
  return mockRequest(() => {
    const run = runFor(entityId, month);
    if (!run || run.status === "Draft") return [];
    return ensureSnapshot(run).map((p) => {
      const tk = bpjsTkOf(p);
      const kes = bpjsKesOf(p);
      const e = employeeById(p.employeeId)!;
      return {
        employeeId: p.employeeId,
        wage: tk.wage,
        jhtCo: tk.jhtCo,
        jhtEe: tk.jhtEe,
        jpCo: tk.jpCo,
        jpEe: tk.jpEe,
        jkk: tk.jkk,
        jkm: tk.jkm,
        tkTotal: tk.total,
        kesBase: kes.base,
        kesCo: kes.co,
        kesEe: kes.ee,
        kesTotal: kes.total,
        bpjsTk: e.bpjsKetenagakerjaan,
        bpjsKes: e.bpjsKesehatan,
      };
    });
  });
}

/** The run's e-Bupot 21 (BPMP) for the tax team to import into Coretax. */
export function exportEBupot(
  entityId: string,
  month: string,
): Promise<{ filename: string; sheet: Sheet }> {
  return mockRequest(() => {
    const run = runFor(entityId, month);
    if (!run || !["Approved", "Paid"].includes(run.status))
      fail("e-Bupot can be exported once the payroll run is approved.");
    return eBupotSheet(run);
  }, 400);
}

export function recordStatutoryPayment(
  input: {
    entityId: string;
    month: string;
    type: StatutoryType;
    paidOn: string;
    reference: string;
  },
  by: string,
): Promise<void> {
  return mockRequest(() =>
    recordPayment(input.entityId, input.month, input.type, input.paidOn, input.reference, by),
  );
}

export interface A1Row extends A1 {
  pdfPath: string;
}

export function listA1(year: number, entityIds: string[] = ENTITY_IDS): Promise<A1Row[]> {
  return mockRequest(() => {
    const out: A1Row[] = [];
    for (const entityId of entityIds) {
      for (const id of a1Employees(entityId, year)) {
        const a = computeA1(entityId, id, year);
        if (a) out.push({ ...a, pdfPath: a1Path(year, entityId, id) });
      }
    }
    return out;
  }, 300);
}

/** Months that have runs, newest first (for period pickers). */
export function payrollMonths(): Promise<string[]> {
  return mockRequest(() =>
    [...new Set(runs.filter((r) => r.status !== "Draft").map((r) => r.month))].sort().reverse(),
  );
}

// ── Reports ─────────────────────────────────────────────────────────────

export interface BreakdownRow {
  key: string;
  label: string;
  sub?: string;
  headcount: number;
  earnings: number;
  overtime: number;
  net: number;
  bpjsCompany: number;
  employerCost: number;
  pph21: number;
}

export interface PayrollReport {
  month: string;
  trend: CostPoint[];
  byDepartment: BreakdownRow[];
  byCompany: BreakdownRow[];
  byBank: { bank: string; count: number; amount: number }[];
  byLevel: BreakdownRow[];
  runs: { id: string; entityId: string; status: RunStatus }[];
}

export function payrollReport(
  month: string,
  entityIds: string[] = ENTITY_IDS,
): Promise<PayrollReport> {
  return mockRequest(() => {
    const slips: Payslip[] = [];
    const rs: PayrollReport["runs"] = [];
    for (const id of entityIds) {
      const r = runFor(id, month);
      if (!r || r.status === "Draft") continue;
      rs.push({ id: r.id, entityId: r.entityId, status: r.status });
      slips.push(...ensureSnapshot(r));
    }
    const group = (
      key: (p: Payslip) => string,
      label: (k: string) => { label: string; sub?: string },
    ) => {
      const map = new Map<string, BreakdownRow>();
      for (const p of slips) {
        const k = key(p);
        const row = map.get(k) ?? {
          key: k,
          ...label(k),
          headcount: 0,
          earnings: 0,
          overtime: 0,
          net: 0,
          bpjsCompany: 0,
          employerCost: 0,
          pph21: 0,
        };
        row.headcount++;
        row.earnings += p.totals.earnings;
        row.overtime += p.totals.overtime;
        row.net += p.totals.net;
        row.bpjsCompany += p.totals.bpjsCompany;
        row.employerCost += p.totals.employerCost;
        row.pph21 += p.totals.pph21;
        map.set(k, row);
      }
      return [...map.values()].sort((a, b) => b.employerCost - a.employerCost);
    };
    const banks = new Map<string, { bank: string; count: number; amount: number }>();
    for (const p of slips) {
      const b = banks.get(p.bank.name) ?? { bank: p.bank.name, count: 0, amount: 0 };
      b.count++;
      b.amount += p.totals.net;
      banks.set(p.bank.name, b);
    }
    return {
      month,
      // Two years, so a period can be compared with the same period a year earlier.
      trend: costPoints(24, entityIds),
      byDepartment: group(
        (p) => p.departmentId,
        (k) => ({ label: departmentById(k)?.name ?? k, sub: departmentById(k)?.costCenter }),
      ),
      byCompany: group(
        (p) => p.entityId,
        (k) => ({ label: entityById(k)?.legalName ?? k, sub: entityById(k)?.code }),
      ),
      byLevel: group(
        (p) => p.levelId,
        (k) => ({ label: levelById(k)?.name ?? k, sub: levelById(k)?.grade }),
      ),
      byBank: [...banks.values()].sort((a, b) => b.amount - a.amount),
      runs: rs,
    };
  }, 200);
}

/** General-ledger journal for a payroll month (debits = credits). */
export function glJournal(
  month: string,
  entityIds: string[] = ENTITY_IDS,
): Promise<{ filename: string; content: string; lines: number }> {
  return mockRequest(() => {
    const rows: string[][] = [
      [
        "Journal date",
        "Company",
        "Account",
        "Account name",
        "Cost center",
        "Description",
        "Debit",
        "Credit",
      ],
    ];
    for (const id of entityIds) {
      const r = runFor(id, month);
      if (!r || !["Approved", "Paid"].includes(r.status)) continue;
      const ent = entityById(id)!;
      const ps = ensureSnapshot(r);
      const byCc = new Map<
        string,
        {
          salary: number;
          allowance: number;
          overtime: number;
          bonus: number;
          reimb: number;
          bpjs: number;
        }
      >();
      let pph = 0,
        bpjsPayable = 0,
        loans = 0,
        ca = 0,
        net = 0,
        other = 0;
      for (const p of ps) {
        const cc = departmentById(p.departmentId)?.costCenter ?? "CC-000";
        const x = byCc.get(cc) ?? {
          salary: 0,
          allowance: 0,
          overtime: 0,
          bonus: 0,
          reimb: 0,
          bpjs: 0,
        };
        x.salary += line(p, "BASIC") - line(p, "ABS");
        x.overtime += line(p, "OT");
        x.bonus += line(p, "BONUS");
        x.reimb += line(p, "REIMB");
        const caPaid = p.earnings.filter((l) => l.code === "CA").reduce((s, l) => s + l.amount, 0);
        x.allowance +=
          p.totals.earnings -
          line(p, "BASIC") -
          line(p, "OT") -
          line(p, "BONUS") -
          line(p, "REIMB") -
          line(p, "PPH21_REFUND") -
          caPaid;
        x.bpjs += p.totals.benefits;
        byCc.set(cc, x);
        pph += p.totals.pph21;
        bpjsPayable += p.totals.bpjsEmployee + p.totals.benefits;
        loans += line(p, "LOAN");
        ca +=
          p.deductions.filter((l) => l.code === "CA").reduce((s, l) => s + l.amount, 0) - caPaid;
        other += p.deductions
          .filter(
            (l) =>
              l.code === "ADJ" ||
              !["ABS", "LOAN", "CA", "PPH21", "JHT_EE", "JP_EE", "KES_EE"].includes(l.code),
          )
          .reduce((s, l) => s + l.amount, 0);
        net += p.totals.net;
      }
      const date = r.paymentDate;
      const push = (
        acct: string,
        name: string,
        cc: string,
        desc: string,
        dr: number,
        cr: number,
      ) => {
        if (dr === 0 && cr === 0) return;
        rows.push([
          date,
          ent.code,
          acct,
          name,
          cc,
          desc,
          dr ? String(dr) : "",
          cr ? String(cr) : "",
        ]);
      };
      const label = `Payroll ${monthLabel(month)}`;
      for (const [cc, x] of [...byCc.entries()].sort()) {
        push("6101", "Salaries and wages", cc, label, x.salary, 0);
        push("6102", "Allowances", cc, label, x.allowance, 0);
        push("6103", "Overtime", cc, label, x.overtime, 0);
        push("6105", "Bonus and incentives", cc, label, x.bonus, 0);
        push("6106", "Employee reimbursements", cc, label, x.reimb, 0);
        push("6104", "BPJS company contributions", cc, label, x.bpjs, 0);
      }
      push("2103", "PPh 21 payable", "", label, pph < 0 ? -pph : 0, pph > 0 ? pph : 0);
      push("2104", "BPJS payable", "", label, 0, bpjsPayable);
      push("1105", "Employee loans receivable", "", label, 0, loans);
      push("1106", "Cash advances to employees", "", label, ca < 0 ? -ca : 0, ca > 0 ? ca : 0);
      push("2105", "Other payroll deductions", "", label, 0, other);
      push(
        "2101",
        "Salaries payable",
        "",
        `${label}, net pay to ${COMPANY_BANK[id]!.bank} ${COMPANY_BANK[id]!.account}`,
        0,
        net,
      );
    }
    if (rows.length === 1) fail("No approved payroll for this period yet.");
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    return {
      filename: `GL-journal-payroll-${month}.csv`,
      content: rows.map((r) => r.map(esc).join(",")).join("\n"),
      lines: rows.length - 1,
    };
  }, 400);
}
