/**
 * Finance API: reimbursements, cash advances and employee loans.
 */
import { runFor } from "@/mocks/payroll/store";
import "@/mocks/finance/docs";
import { fail, mockRequest, must } from "@/mocks/runtime";
import { day, monthDiff, monthKey } from "@/mocks/dates";
import { employeeById, employees } from "@/mocks/data/employees";
import { levelById } from "@/mocks/data/company";
import type { InboxStep } from "@/mocks/inbox";
import { bumpInputs, openPayrollMonth, runStatusFor } from "@/mocks/payroll/period";
import {
  CASH_ADVANCE_CATEGORIES,
  EXPENSE_LINE_TYPES,
  MAX_INSTALLMENT_SHARE,
  loanPolicies,
  loanPolicyById,
  policyLimit,
  reimbursementPolicies,
  reimbursementPolicyById,
  type CashAdvanceCategory,
  type LoanPolicy,
  type ReimbursementPolicy,
} from "@/mocks/finance/policies";
import {
  balancesFor,
  cashAdvanceOverdue,
  cashAdvances,
  createCashAdvance as storeCreateCa,
  createLoan as storeCreateLoan,
  createReimbursement as storeCreateReimb,
  installmentsOf,
  loanSummary,
  loans,
  reimbursementPayoutDate,
  reimbursementStatus,
  reimbursements,
  scheduleFor,
  settleCashAdvance,
  type CashAdvance,
  type CashAdvanceStatus,
  type ExpenseLine,
  type Installment,
  type Loan,
  type LoanStatus,
  type ReimbursementBalance,
  type ReimbursementRequest,
  type ReimbursementStatus,
} from "@/mocks/finance/store";
import { decideCashAdvance, decideLoan, decideReimbursement } from "@/mocks/finance/approvals";
import { loanAgreementPath } from "@/mocks/finance/docs";

export type {
  ReimbursementPolicy,
  LoanPolicy,
  ReimbursementStatus,
  ReimbursementBalance,
  CashAdvanceStatus,
  CashAdvanceCategory,
  ExpenseLine,
  LoanStatus,
  Installment,
};
export {
  reimbursementPolicies,
  loanPolicies,
  CASH_ADVANCE_CATEGORIES,
  EXPENSE_LINE_TYPES,
  MAX_INSTALLMENT_SHARE,
};

const stepsDone = (steps: InboxStep[]) => steps.filter((s) => s.status === "approved").length;

// ── Reimbursement ───────────────────────────────────────────────────────

export interface ReimbursementRow extends Omit<ReimbursementRequest, "status"> {
  status: ReimbursementStatus;
  policyName: string;
  payrollStatus: string | null;
  /** The payroll run that pays (or paid) this claim, once it exists. */
  payrollRunId: string | null;
  /** The Friday transfer that pays (or paid) an approved claim; reimbursements skip payroll. */
  payoutDate: string | null;
}

function reimbRow(r: ReimbursementRequest): ReimbursementRow {
  const e = employeeById(r.employeeId);
  const status = reimbursementStatus(r);
  const rs = r.payrollMonth && e ? runStatusFor(e.entityId, r.payrollMonth) : null;
  return {
    ...r,
    status,
    policyName: reimbursementPolicyById(r.policyId)?.name ?? r.policyId,
    payrollStatus: rs,
    payrollRunId: (r.payrollMonth && e && runFor(e.entityId, r.payrollMonth)?.id) || null,
    payoutDate: r.status === "Approved" ? reimbursementPayoutDate(r) : null,
  };
}

export function listReimbursements(): Promise<ReimbursementRow[]> {
  return mockRequest(() => reimbursements.map(reimbRow));
}

export function getBalances(employeeId: string): Promise<ReimbursementBalance[]> {
  return mockRequest(() => balancesFor(employeeId));
}

export interface BalanceRow {
  employeeId: string;
  entityId: string;
  levelId: string;
  balances: ReimbursementBalance[];
  totalLimit: number;
  totalUsed: number;
}

export function listBalances(): Promise<BalanceRow[]> {
  return mockRequest(() =>
    employees
      .filter((e) => e.active)
      .map((e) => {
        const balances = balancesFor(e.id);
        const capped = balances.filter((b) => b.limit !== null);
        return {
          employeeId: e.id,
          entityId: e.entityId,
          levelId: e.levelId,
          balances,
          totalLimit: capped.reduce((s, b) => s + (b.limit ?? 0), 0),
          totalUsed: balances.reduce((s, b) => s + b.used, 0),
        };
      }),
  );
}

export function createReimbursement(input: {
  employeeId: string;
  policyId: string;
  expenseDate: string;
  amount: number;
  description: string;
  merchant: string;
  receiptCount: number;
}): Promise<ReimbursementRow> {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    const p = must(reimbursementPolicyById(input.policyId), "Policy");
    const limit = policyLimit(p, e.levelId);
    if (limit === null) fail(`${e.fullName}'s job level isn't eligible for ${p.name}.`);
    if (!(input.amount > 0)) fail("Enter the claim amount.");
    if (p.maxPerRequest && input.amount > p.maxPerRequest)
      fail(
        `${p.name} claims are capped at Rp ${p.maxPerRequest.toLocaleString("id-ID")} per request.`,
      );
    const bal = balancesFor(e.id).find((b) => b.policyId === p.id);
    if (bal?.remaining !== null && bal?.remaining !== undefined && input.amount > bal.remaining)
      fail(
        `The remaining ${p.name.toLowerCase()} balance is Rp ${bal.remaining.toLocaleString("id-ID")}.`,
      );
    if (!input.expenseDate || input.expenseDate > day(0))
      fail("The expense date can't be in the future.");
    if (!input.description.trim()) fail("Describe the expense.");
    if (!input.merchant.trim()) fail("Enter the merchant on the receipt.");
    if (input.receiptCount < 1) fail("Attach at least one receipt.");
    return reimbRow(
      storeCreateReimb({
        ...input,
        description: input.description.trim(),
        merchant: input.merchant.trim(),
      }),
    );
  }, 400);
}

export function decideReimbursementRequest(
  id: string,
  by: string,
  decision: "approved" | "rejected",
  note?: string,
): Promise<void> {
  return mockRequest(() => {
    if (decision === "rejected" && !note?.trim()) fail("Add a reason for rejecting.");
    decideReimbursement(id, by, decision, note);
  });
}

export function cancelReimbursement(id: string): Promise<void> {
  return mockRequest(() => {
    const r = must(
      reimbursements.find((x) => x.id === id),
      "Reimbursement",
    );
    if (r.status !== "Pending") fail("Only requests waiting for approval can be cancelled.");
    r.status = "Cancelled";
    r.steps = r.steps.map((s) =>
      s.status === "waiting" ? { ...s, status: "cancelled" as const } : s,
    );
  });
}

// ── Cash advance ────────────────────────────────────────────────────────

export interface CashAdvanceRow extends CashAdvance {
  overdue: boolean;
  approvalsDone: number;
}

const caRow = (c: CashAdvance): CashAdvanceRow => ({
  ...c,
  overdue: cashAdvanceOverdue(c),
  approvalsDone: stepsDone(c.steps),
});

export function listCashAdvances(): Promise<CashAdvanceRow[]> {
  return mockRequest(() => cashAdvances.map(caRow));
}

export function createCashAdvance(input: {
  employeeId: string;
  category: CashAdvanceCategory;
  purpose: string;
  destination: string;
  useDate: string;
  lines: ExpenseLine[];
}): Promise<CashAdvanceRow> {
  return mockRequest(() => {
    must(employeeById(input.employeeId), "Employee");
    if (!input.purpose.trim()) fail("Enter the purpose.");
    if (!input.useDate) fail("Choose the date of use.");
    const lines = input.lines.filter((l) => l.amount > 0);
    if (!lines.length) fail("Add at least one expense line with an amount.");
    if (lines.some((l) => !l.description.trim())) fail("Describe every expense line.");
    if (
      cashAdvances.some(
        (c) =>
          c.employeeId === input.employeeId && c.status === "Disbursed" && cashAdvanceOverdue(c),
      )
    )
      fail("This employee has an overdue cash advance. Settle it before requesting a new one.");
    return caRow(
      storeCreateCa({
        ...input,
        purpose: input.purpose.trim(),
        destination: input.destination.trim(),
        lines,
      }),
    );
  }, 400);
}

export function decideCashAdvanceRequest(
  id: string,
  by: string,
  decision: "approved" | "rejected",
  note?: string,
): Promise<void> {
  return mockRequest(() => {
    if (decision === "rejected" && !note?.trim()) fail("Add a reason for rejecting.");
    decideCashAdvance(id, by, decision, note);
  });
}

export function disburseCashAdvance(id: string, by: string): Promise<void> {
  return mockRequest(() => {
    const c = must(
      cashAdvances.find((x) => x.id === id),
      "Cash advance",
    );
    if (c.status !== "Approved") fail("Only approved cash advances can be disbursed.");
    c.status = "Disbursed";
    c.disbursedAt = new Date().toISOString();
    c.disbursedBy = by;
  }, 300);
}

export function submitSettlement(
  id: string,
  lines: ExpenseLine[],
  returned: boolean,
): Promise<CashAdvanceRow> {
  return mockRequest(() => {
    const c = must(
      cashAdvances.find((x) => x.id === id),
      "Cash advance",
    );
    if (c.status !== "Disbursed") fail("Only disbursed cash advances can be settled.");
    if (lines.some((l) => l.amount < 0)) fail("Amounts can't be negative.");
    if (lines.some((l) => l.amount > 0 && !l.description.trim()))
      fail("Describe every expense line.");
    settleCashAdvance(
      c,
      lines.filter((l) => l.amount > 0 || l.description.trim()),
      returned,
    );
    return caRow(c);
  }, 400);
}

export function cancelCashAdvance(id: string): Promise<void> {
  return mockRequest(() => {
    const c = must(
      cashAdvances.find((x) => x.id === id),
      "Cash advance",
    );
    if (c.status !== "Pending" && c.status !== "Approved")
      fail("Only requests that haven't been disbursed can be cancelled.");
    c.status = "Cancelled";
  });
}

// ── Loans ───────────────────────────────────────────────────────────────

export interface LoanRow extends Omit<Loan, "status"> {
  status: LoanStatus;
  policyName: string;
  paidCount: number;
  paidPrincipal: number;
  remaining: number;
  monthlyInstallment: number;
  nextInstallment: Installment | null;
  endMonth: string | null;
  totalInterest: number;
  agreementPath: string;
}

function loanRow(l: Loan): LoanRow {
  const s = loanSummary(l);
  const sched = scheduleFor(l, l.startMonth ?? monthKey(1));
  return {
    ...l,
    status: s.status,
    policyName: loanPolicyById(l.policyId)?.name ?? l.policyId,
    paidCount: s.paidCount,
    paidPrincipal: s.paidPrincipal,
    remaining: s.remaining,
    monthlyInstallment: sched[0]?.total ?? 0,
    nextInstallment: s.nextInstallment,
    endMonth: s.endMonth,
    totalInterest: sched.reduce((x, r) => x + r.interest, 0),
    agreementPath: loanAgreementPath(l.id),
  };
}

export function listLoans(): Promise<LoanRow[]> {
  return mockRequest(() => loans.map(loanRow));
}

export function getLoan(id: string): Promise<LoanRow & { schedule: Installment[] }> {
  return mockRequest(() => {
    const l = must(
      loans.find((x) => x.id === id),
      "Loan",
    );
    const sched = l.startMonth
      ? installmentsOf(l)
      : scheduleFor(l, openPayrollMonth(employeeById(l.employeeId)!.entityId)).map((r) => ({
          ...r,
          status: "Scheduled" as const,
        }));
    return { ...loanRow(l), schedule: sched };
  });
}

/** Installment plan preview for the create form. */
export function previewSchedule(
  policyId: string,
  principal: number,
  tenor: number,
  startMonth: string,
) {
  const p = loanPolicyById(policyId);
  if (!p || !(principal > 0) || !(tenor > 0)) return [];
  return scheduleFor(
    { principal, tenor, annualRate: p.annualRate, interestType: p.interestType },
    startMonth,
  );
}

export function loanStartMonth(employeeId: string): string {
  const e = employeeById(employeeId);
  return e ? openPayrollMonth(e.entityId) : monthKey(0);
}

export function createLoan(input: {
  employeeId: string;
  policyId: string;
  principal: number;
  tenor: number;
  purpose: string;
}): Promise<LoanRow> {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    const p = must(loanPolicyById(input.policyId), "Loan policy");
    if (!(input.principal > 0)) fail("Enter the loan amount.");
    if (input.principal > p.maxAmount)
      fail(`${p.name} is limited to Rp ${p.maxAmount.toLocaleString("id-ID")}.`);
    if (input.tenor < p.minTenor || input.tenor > p.maxTenor)
      fail(`Choose a tenor between ${p.minTenor} and ${p.maxTenor} months.`);
    const tenure = monthDiff(e.joinDate.slice(0, 7), monthKey(0));
    if (tenure < p.minTenureMonths)
      fail(`${p.name} needs at least ${p.minTenureMonths} months of service.`);
    if (!input.purpose.trim()) fail("Enter the purpose of the loan.");
    const existing = loans
      .filter((l) => l.employeeId === e.id && (l.status === "Active" || l.status === "Pending"))
      .map(loanRow)
      .filter((l) => l.status === "Active" || l.status === "Pending");
    const existingMonthly = existing.reduce((s, l) => s + l.monthlyInstallment, 0);
    const monthly = previewSchedule(p.id, input.principal, input.tenor, monthKey(1))[0]?.total ?? 0;
    if (existingMonthly + monthly > e.basicSalary * MAX_INSTALLMENT_SHARE)
      fail(
        `Total installments would exceed ${MAX_INSTALLMENT_SHARE * 100}% of basic salary. Lower the amount or extend the tenor.`,
      );
    void levelById;
    return loanRow(storeCreateLoan({ ...input, purpose: input.purpose.trim() }));
  }, 400);
}

export function decideLoanRequest(
  id: string,
  by: string,
  decision: "approved" | "rejected",
  note?: string,
): Promise<void> {
  return mockRequest(() => {
    if (decision === "rejected" && !note?.trim()) fail("Add a reason for rejecting.");
    decideLoan(id, by, decision, note);
  });
}

export function settleLoanEarly(id: string, note: string): Promise<void> {
  return mockRequest(() => {
    const l = must(
      loans.find((x) => x.id === id),
      "Loan",
    );
    if (loanSummary(l).status !== "Active") fail("Only active loans can be settled.");
    const e = employeeById(l.employeeId)!;
    l.closedFrom = openPayrollMonth(e.entityId);
    l.closedNote = note.trim() || "Remaining balance repaid by bank transfer";
    bumpInputs(e.entityId);
  });
}

export function terminateLoan(id: string, note: string): Promise<void> {
  return mockRequest(() => {
    const l = must(
      loans.find((x) => x.id === id),
      "Loan",
    );
    if (loanSummary(l).status !== "Active") fail("Only active loans can be terminated.");
    if (!note.trim()) fail("Add a reason.");
    const e = employeeById(l.employeeId)!;
    l.status = "Terminated";
    l.closedFrom = openPayrollMonth(e.entityId);
    l.closedNote = note.trim();
    bumpInputs(e.entityId);
  });
}
