/**
 * Payroll runs: one per company per month. A run holds its status, the
 * approval chain, one-off adjustments and a snapshot of every payslip taken
 * when it was calculated, so later changes to salaries or Finance only reach
 * an open run when it's recalculated.
 */
import { addDays, dayOfMonth, monthKey, parseYmd, today, ymd } from "@/mocks/dates";
import { entities, entityById } from "@/mocks/data/company";
import { employeeById, employees, people } from "@/mocks/data/employees";
import { fail, must } from "@/mocks/runtime";
import { canDecideStep } from "@/mocks/payroll/approval";
import type { InboxStep } from "@/mocks/inbox";
import { computePayslip, type Adjustment, type Payslip } from "@/mocks/payroll/engine";
import { employmentWindow } from "@/mocks/payroll/inputs";
import {
  FROZEN,
  inputsVersion,
  setRunFrozenAtProvider,
  setRunStatusProvider,
  type RunStatus,
} from "@/mocks/payroll/period";
import { thrTaxedIn } from "@/mocks/payroll/thr";
import { approvalRules } from "@/mocks/settings/workflow";

export { canDecideStep };

export type { RunStatus };

export interface RunEvent {
  at: string;
  by: string;
  action: string;
  note?: string;
}

export interface RunTotals {
  headcount: number;
  joiners: number;
  leavers: number;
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
  basic: number;
  allowances: number;
  loans: number;
}

export interface PayrollRun {
  id: string;
  entityId: string;
  month: string;
  status: RunStatus;
  paymentDate: string;
  cutoff: { attendanceFrom: string; attendanceTo: string; payrollFrom: string; payrollTo: string };
  createdAt: string;
  createdBy: string;
  calculatedAt: string | null;
  calcVersion: number;
  inputsVersion: number;
  adjustments: Adjustment[];
  approval: { submittedAt: string; submittedBy: string; steps: InboxStep[] } | null;
  lockedAt: string | null;
  publishedAt: string | null;
  bankFileGeneratedAt: string | null;
  paidAt: string | null;
  history: RunEvent[];
  payslips: Payslip[] | null;
  totals: RunTotals | null;
}

/**
 * Who signs off a payroll run, in order: the active "Payroll" rule in
 * Settings › Approval rules (for this company, or all companies), so editing
 * that rule changes the next run submitted. Falls back to payroll
 * supervisor, HC manager and finance manager.
 */
export const APPROVERS = (entityId?: string): string[] => {
  const rule = approvalRules.find(
    (r) =>
      r.requestType === "Payroll" &&
      r.active &&
      (r.entityIds === "all" || !entityId || r.entityIds.includes(entityId)),
  );
  const ids = (rule?.steps ?? [])
    .map((s) =>
      s.kind === "specific"
        ? s.personId
        : s.kind === "finance"
          ? people.financeManager().id
          : s.kind === "hr"
            ? people.hcManager().id
            : null,
    )
    .filter((x): x is string => !!x);
  return ids.length
    ? ids
    : [people.payroll().id, people.hcManager().id, people.financeManager().id];
};

/** HR Generalist at head office who prepares payroll. */
export const preparer = () =>
  employees.find((e) => e.positionId === "pos-hr-staff" && e.branchId === "br-asemka")!;

function addMonths(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y!, m! - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Payday: the company's payroll date (Settings › Company), moved back to the
 * previous working day on weekends and public holidays.
 */
export function paydayFor(month: string, entityId?: string): string {
  const date = (entityId && entityById(entityId)?.payrollDate) || 25;
  let d = parseYmd(dayOfMonth(month, date));
  const holiday = (x: Date) =>
    (x.getMonth() === 11 && x.getDate() === 25) || (x.getMonth() === 0 && x.getDate() === 1);
  while (d.getDay() === 0 || d.getDay() === 6 || holiday(d)) d = addDays(d, -1);
  return ymd(d);
}

/** Every input (attendance, overtime, salary) uses the calendar month. */
export function cutoffFor(month: string) {
  const from = dayOfMonth(month, 1);
  const to = ymd(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
  return { attendanceFrom: from, attendanceTo: to, payrollFrom: from, payrollTo: to };
}

const iso = (date: string, hh: number, mm = 0) => {
  const d = parseYmd(date);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
};

// ── Seed ────────────────────────────────────────────────────────────────

export const runs: PayrollRun[] = [];

/** First month with payroll history in the system (January of last year). */
export const FIRST_MONTH = `${today().getFullYear() - 1}-01`;

function newRun(entityId: string, month: string, status: RunStatus): PayrollRun {
  const code = entityById(entityId)!.code.toLowerCase();
  return {
    id: `pr-${month}-${code}`,
    entityId,
    month,
    status,
    paymentDate: paydayFor(month, entityId),
    cutoff: cutoffFor(month),
    createdAt: "",
    createdBy: preparer().id,
    calculatedAt: null,
    calcVersion: 1,
    inputsVersion: 0,
    adjustments: [],
    approval: null,
    lockedAt: null,
    publishedAt: null,
    bankFileGeneratedAt: null,
    paidAt: null,
    history: [],
    payslips: null,
    totals: null,
  };
}

const BONUS_NOTES = [
  "Q3 sales target achieved",
  "Best line output, monthly award",
  "Project completion bonus",
  "Referral bonus for a successful hire",
];

function seed() {
  const prep = preparer().id;
  const [a1, a2, a3] = APPROVERS();
  for (let off = -1; ; off--) {
    const month = monthKey(off);
    if (month < FIRST_MONTH) break;
    for (const ent of entities) {
      const run = newRun(ent.id, month, "Paid");
      const pay = run.paymentDate;
      const d = (n: number, hh: number, mm = 0) => iso(ymd(addDays(parseYmd(pay), n)), hh, mm);
      run.createdAt = d(-8, 9);
      run.calculatedAt = d(-7, 10, 12);
      run.approval = {
        submittedAt: d(-6, 14),
        submittedBy: prep,
        steps: [
          { approverId: a1!, status: "approved", actedAt: d(-5, 9, 40) },
          { approverId: a2!, status: "approved", actedAt: d(-4, 11, 5) },
          {
            approverId: a3!,
            status: "approved",
            actedAt: d(-3, 16, 30),
            note: "Funds reserved in the payroll account.",
          },
        ],
      };
      run.lockedAt = d(-3, 16, 30);
      run.bankFileGeneratedAt = d(-1, 10);
      run.paidAt = d(0, 8);
      run.publishedAt = run.paidAt;
      run.history = [
        { at: run.createdAt, by: prep, action: "Run created" },
        { at: run.calculatedAt, by: prep, action: "Calculated" },
        { at: run.approval.submittedAt, by: prep, action: "Submitted for approval" },
        { at: d(-5, 9, 40), by: a1!, action: "Approved" },
        { at: d(-4, 11, 5), by: a2!, action: "Approved" },
        {
          at: d(-3, 16, 30),
          by: a3!,
          action: "Approved",
          note: "Funds reserved in the payroll account.",
        },
        { at: run.bankFileGeneratedAt, by: prep, action: "Bank transfer file generated" },
        { at: run.paidAt, by: a3!, action: "Marked as paid, payslips published" },
      ];
      // A few one-off bonuses in past runs.
      const pool = employees.filter((e) => e.entityId === ent.id && employmentWindow(e, month));
      const n = (month.charCodeAt(6) + ent.code.charCodeAt(1)) % 3;
      for (let i = 0; i < n && pool.length; i++) {
        const e = pool[(i * 37 + Number(month.slice(5)) * 11) % pool.length]!;
        run.adjustments.push({
          id: `adj-${run.id}-${i}`,
          employeeId: e.id,
          kind: "Bonus",
          label: "Performance bonus",
          amount: [500_000, 750_000, 1_000_000, 1_500_000][(i + n) % 4]!,
          taxable: true,
          note: BONUS_NOTES[(i + Number(month.slice(5))) % BONUS_NOTES.length]!,
          createdAt: run.createdAt,
          createdBy: prep,
        });
      }
      runs.push(run);
    }
  }

  // Current month: each company at a different stage.
  const month = monthKey(0);
  const start = ymd(today());
  const sbp = newRun("ent-sbp", month, "Waiting approval");
  sbp.createdAt = iso(ymd(addDays(today(), -4)), 9, 10);
  sbp.calculatedAt = iso(ymd(addDays(today(), -3)), 15, 20);
  sbp.approval = {
    submittedAt: iso(ymd(addDays(today(), -2)), 10, 5),
    submittedBy: prep,
    steps: [
      {
        approverId: a1!,
        status: "approved",
        actedAt: iso(ymd(addDays(today(), -1)), 13, 45),
        note: "Overtime matches the Time module.",
      },
      { approverId: a2!, status: "waiting" },
      { approverId: a3!, status: "waiting" },
    ],
  };
  sbp.history = [
    { at: sbp.createdAt, by: prep, action: "Run created" },
    { at: sbp.calculatedAt, by: prep, action: "Calculated" },
    { at: sbp.approval.submittedAt, by: prep, action: "Submitted for approval" },
    {
      at: sbp.approval.steps[0]!.actedAt!,
      by: a1!,
      action: "Approved",
      note: "Overtime matches the Time module.",
    },
  ];

  const bka = newRun("ent-bka", month, "Calculated");
  bka.createdAt = iso(ymd(addDays(today(), -2)), 8, 30);
  bka.calculatedAt = iso(ymd(addDays(today(), -1)), 16, 10);
  bka.history = [
    { at: bka.createdAt, by: prep, action: "Run created" },
    { at: bka.calculatedAt, by: prep, action: "Calculated" },
  ];
  const bkaPool = employees.filter(
    (e) => e.entityId === "ent-bka" && e.active && e.positionId === "pos-line-lead",
  );
  bkaPool.slice(0, 3).forEach((e, i) =>
    bka.adjustments.push({
      id: `adj-${bka.id}-${i}`,
      employeeId: e.id,
      kind: "Bonus",
      label: "Production target bonus",
      amount: 750_000,
      taxable: true,
      note: "Line output above 105% of target",
      createdAt: bka.createdAt,
      createdBy: prep,
    }),
  );

  const bdn = newRun("ent-bdn", month, "Approved");
  bdn.createdAt = iso(ymd(addDays(today(), -5)), 9, 0);
  bdn.calculatedAt = iso(ymd(addDays(today(), -5)), 11, 30);
  bdn.approval = {
    submittedAt: iso(ymd(addDays(today(), -4)), 9, 15),
    submittedBy: prep,
    steps: [
      { approverId: a1!, status: "approved", actedAt: iso(ymd(addDays(today(), -4)), 14, 0) },
      { approverId: a2!, status: "approved", actedAt: iso(ymd(addDays(today(), -3)), 10, 20) },
      {
        approverId: a3!,
        status: "approved",
        actedAt: iso(ymd(addDays(today(), -2)), 17, 5),
        note: "Approved. Transfer on the 24th because of Christmas.",
      },
    ],
  };
  bdn.history = [
    { at: bdn.createdAt, by: prep, action: "Run created" },
    { at: bdn.calculatedAt, by: prep, action: "Calculated" },
    { at: bdn.approval.submittedAt, by: prep, action: "Submitted for approval" },
    ...bdn.approval.steps.map((s) => ({
      at: s.actedAt!,
      by: s.approverId,
      action: "Approved",
      note: s.note,
    })),
  ];
  void start;
  runs.push(sbp, bka, bdn);
  runs.sort((a, b) => b.month.localeCompare(a.month) || a.entityId.localeCompare(b.entityId));
}

// ── Lookups and snapshots ───────────────────────────────────────────────

export function runById(id: string): PayrollRun | undefined {
  return runs.find((r) => r.id === id);
}

export function runFor(entityId: string, month: string): PayrollRun | undefined {
  return runs.find((r) => r.entityId === entityId && r.month === month);
}

setRunStatusProvider((entityId, month) => {
  const r = runFor(entityId, month);
  if (r) return r.status;
  return month < FIRST_MONTH ? "Paid" : null;
});

setRunFrozenAtProvider((entityId, month) => {
  const r = runFor(entityId, month);
  if (!r || !FROZEN.includes(r.status)) return null;
  return r.approval?.submittedAt ?? r.paidAt ?? null;
});

const baseline = new Map<string, Payslip | null>();

/** A payslip for a month that has no run in the system (before FIRST_MONTH). */
function baselinePayslip(employeeId: string, month: string): Payslip | null {
  const key = `${employeeId}|${month}`;
  if (baseline.has(key)) return baseline.get(key)!;
  const e = employeeById(employeeId)!;
  const p = computePayslip(e, {
    month,
    adjustments: [],
    priorPayslips: () => priorPayslips(employeeId, e.entityId, month),
    thrTaxed: thrTaxedIn(employeeId, e.entityId, month),
  });
  baseline.set(key, p);
  return p;
}

/** Same-year payslips before `month`, for the annual tax reconciliation. */
export function priorPayslips(employeeId: string, entityId: string, month: string): Payslip[] {
  const out: Payslip[] = [];
  for (let m = `${month.slice(0, 4)}-01`; m < month; m = addMonths(m, 1)) {
    const run = runFor(entityId, m);
    const p = run
      ? ensureSnapshot(run).find((x) => x.employeeId === employeeId)
      : baselinePayslip(employeeId, m);
    if (p) out.push(p);
  }
  return out;
}

export function runEmployees(entityId: string, month: string) {
  return employees
    .filter((e) => e.entityId === entityId && employmentWindow(e, month))
    .sort((a, b) => a.employeeId.localeCompare(b.employeeId));
}

function calculate(run: PayrollRun): Payslip[] {
  const out: Payslip[] = [];
  for (const e of runEmployees(run.entityId, run.month)) {
    const p = computePayslip(e, {
      month: run.month,
      adjustments: run.adjustments.filter((a) => a.employeeId === e.id),
      priorPayslips: () => priorPayslips(e.id, run.entityId, run.month),
      thrTaxed: thrTaxedIn(e.id, run.entityId, run.month),
    });
    if (p) out.push(p);
  }
  return out;
}

export function summarize(payslips: Payslip[]): RunTotals {
  const t: RunTotals = {
    headcount: payslips.length,
    joiners: 0,
    leavers: 0,
    earnings: 0,
    deductions: 0,
    net: 0,
    benefits: 0,
    employerCost: 0,
    pph21: 0,
    bpjsEmployee: 0,
    bpjsCompany: 0,
    overtime: 0,
    reimbursement: 0,
    basic: 0,
    allowances: 0,
    loans: 0,
  };
  for (const p of payslips) {
    if (p.joiner) t.joiners++;
    if (p.leaver) t.leavers++;
    t.earnings += p.totals.earnings;
    t.deductions += p.totals.deductions;
    t.net += p.totals.net;
    t.benefits += p.totals.benefits;
    t.employerCost += p.totals.employerCost;
    t.pph21 += p.totals.pph21;
    t.bpjsEmployee += p.totals.bpjsEmployee;
    t.bpjsCompany += p.totals.bpjsCompany;
    t.overtime += p.totals.overtime;
    t.reimbursement += p.totals.reimbursement;
    const basic = p.earnings.find((x) => x.code === "BASIC")?.amount ?? 0;
    t.basic += basic;
    t.loans += p.deductions.filter((x) => x.code === "LOAN").reduce((s, x) => s + x.amount, 0);
  }
  t.allowances =
    t.earnings -
    t.basic -
    t.overtime -
    t.reimbursement -
    payslips.reduce(
      (s, p) =>
        s + p.earnings.filter((x) => x.code === "PPH21_REFUND").reduce((a, x) => a + x.amount, 0),
      0,
    );
  return t;
}

export function ensureSnapshot(run: PayrollRun): Payslip[] {
  if (!run.payslips) {
    run.payslips = calculate(run);
    run.totals = summarize(run.payslips);
    if (!run.inputsVersion) run.inputsVersion = inputsVersion(run.entityId);
  }
  return run.payslips;
}

/**
 * Drop every computed payslip so the next read recalculates from the stores.
 * The opening data is assembled in stages (the Inbox trims its queue, then
 * the app seeds its loans, claims and overtime), and an early read would
 * otherwise freeze payslips that miss the later records. Called once, after
 * the last seed and before any screen reads payroll.
 */
export function resetPayslipSnapshots() {
  for (const run of runs) {
    run.payslips = null;
    run.totals = null;
    run.inputsVersion = 0;
  }
  baseline.clear();
}

export function totalsOf(run: PayrollRun): RunTotals | null {
  if (run.status === "Draft") return null;
  ensureSnapshot(run);
  return run.totals;
}

export function isStale(run: PayrollRun): boolean {
  return (
    !FROZEN.includes(run.status) &&
    run.status !== "Draft" &&
    !!run.payslips &&
    run.inputsVersion < inputsVersion(run.entityId)
  );
}

// ── Actions ─────────────────────────────────────────────────────────────

function log(run: PayrollRun, by: string, action: string, note?: string) {
  run.history.push({ at: new Date().toISOString(), by, action, note });
}

const EDITABLE: RunStatus[] = ["Draft", "Calculated", "Rejected"];

export function recalculate(run: PayrollRun, by: string, silent = false) {
  if (!EDITABLE.includes(run.status))
    fail("This run can't be recalculated after it has been submitted.");
  run.payslips = calculate(run);
  run.totals = summarize(run.payslips);
  run.calcVersion += 1;
  run.inputsVersion = inputsVersion(run.entityId);
  run.calculatedAt = new Date().toISOString();
  if (run.status === "Draft" || run.status === "Rejected") run.status = "Calculated";
  if (!silent) log(run, by, "Recalculated");
}

export function createRun(
  entityId: string,
  month: string,
  paymentDate: string,
  by: string,
): PayrollRun {
  if (runFor(entityId, month)) fail("A payroll run already exists for this company and period.");
  const prev = runFor(entityId, addMonths(month, -1));
  if (prev && !FROZEN.includes(prev.status))
    fail("Submit the previous month's run for approval before starting this one.");
  const run = newRun(entityId, month, "Draft");
  run.paymentDate = paymentDate;
  run.createdAt = new Date().toISOString();
  run.createdBy = by;
  log(run, by, "Run created");
  recalculate(run, by, true);
  log(run, by, "Calculated");
  runs.unshift(run);
  runs.sort((a, b) => b.month.localeCompare(a.month) || a.entityId.localeCompare(b.entityId));
  return run;
}

export function addAdjustment(run: PayrollRun, adj: Omit<Adjustment, "id" | "createdAt">) {
  if (!EDITABLE.includes(run.status))
    fail("Adjustments can only be added before the run is submitted.");
  if (
    !run.payslips?.some((p) => p.employeeId === adj.employeeId) &&
    !runEmployees(run.entityId, run.month).some((e) => e.id === adj.employeeId)
  )
    fail("This employee isn't in this payroll run.");
  run.adjustments.push({
    ...adj,
    id: `adj-${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
  });
  log(run, adj.createdBy, `Adjustment added: ${adj.label}`);
  recalculate(run, adj.createdBy, true);
}

export function removeAdjustment(run: PayrollRun, adjustmentId: string, by: string) {
  if (!EDITABLE.includes(run.status))
    fail("Adjustments can only be changed before the run is submitted.");
  const a = must(
    run.adjustments.find((x) => x.id === adjustmentId),
    "Adjustment",
  );
  run.adjustments = run.adjustments.filter((x) => x.id !== adjustmentId);
  log(run, by, `Adjustment removed: ${a.label}`);
  recalculate(run, by, true);
}

export function submitRun(run: PayrollRun, by: string, note?: string) {
  if (run.status !== "Calculated") fail("Only a calculated run can be submitted for approval.");
  if (isStale(run))
    fail("Inputs changed since the last calculation. Recalculate before submitting.");
  run.status = "Waiting approval";
  run.approval = {
    submittedAt: new Date().toISOString(),
    submittedBy: by,
    steps: APPROVERS(run.entityId).map((approverId) => ({
      approverId,
      status: "waiting" as const,
    })),
  };
  log(run, by, "Submitted for approval", note);
}

export function markBankFile(run: PayrollRun, by: string) {
  if (run.status !== "Approved" && run.status !== "Paid")
    fail("The run must be fully approved before generating the bank file.");
  run.bankFileGeneratedAt = new Date().toISOString();
  log(run, by, "Bank transfer file generated");
}

/** Paying the run publishes every payslip to the employee app. */
export function markPaid(run: PayrollRun, by: string) {
  if (run.status !== "Approved") fail("Only an approved run can be marked as paid.");
  if (!run.bankFileGeneratedAt)
    fail("Generate the bank transfer file before marking the run as paid.");
  run.status = "Paid";
  run.paidAt = new Date().toISOString();
  if (!run.publishedAt) run.publishedAt = run.paidAt;
  log(run, by, "Marked as paid, payslips published");
}

export function decideRun(
  run: PayrollRun,
  approverId: string,
  decision: "approved" | "rejected",
  note?: string,
) {
  if (run.status !== "Waiting approval" || !run.approval)
    fail("This run isn't waiting for approval.");
  const steps = run.approval.steps;
  const idx = steps.findIndex((s) => s.status === "waiting");
  if (idx === -1) fail("This run isn't waiting for approval.");
  if (!canDecideStep(steps, approverId))
    fail("Only Super Admin or the approver whose turn it is can decide this run.");
  steps[idx] = { ...steps[idx]!, status: decision, actedAt: new Date().toISOString(), note };
  log(run, approverId, decision === "approved" ? "Approved" : "Rejected", note);
  if (decision === "rejected") {
    run.status = "Rejected";
    return;
  }
  if (steps.every((s) => s.status === "approved")) {
    run.status = "Approved";
    run.lockedAt = new Date().toISOString();
  }
}

seed();
