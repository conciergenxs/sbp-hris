/**
 * Finance approvals in the shared Inbox: reimbursement claims, cash
 * advances and loan requests.
 */
import { registerInboxSource, type InboxItem } from "@/mocks/inbox";
import { decideCashAdvance, decideLoan, decideReimbursement } from "@/mocks/finance/approvals";
import { fmtDate, fmtMonth } from "@/lib/format";
import { loanPolicyById, reimbursementPolicyById } from "@/mocks/finance/policies";
import {
  cashAdvances,
  loans,
  reimbursements,
  scheduleFor,
  type CashAdvance,
  type Loan,
  type ReimbursementRequest,
} from "@/mocks/finance/store";
import { monthKey } from "@/mocks/dates";

const rp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(n))}`;
const RECENT = () => monthKey(-2);

function reimbItem(r: ReimbursementRequest): InboxItem {
  const p = reimbursementPolicyById(r.policyId)!;
  return {
    id: `reimbursement:${r.id}`,
    sourceKey: "reimbursement",
    recordId: r.id,
    category: "Reimbursement",
    employeeId: r.employeeId,
    title: `${p.name} reimbursement`,
    summary: `${r.description}, ${rp(r.amount)}`,
    submittedAt: r.submittedAt,
    status:
      r.status === "Pending"
        ? "pending"
        : r.status === "Approved"
          ? "approved"
          : r.status === "Rejected"
            ? "rejected"
            : "cancelled",
    amount: r.amount,
    details: [
      { label: "Request number", value: r.code },
      { label: "Benefit", value: p.name },
      { label: "Expense date", value: fmtDate(r.expenseDate) },
      { label: "Amount", value: rp(r.amount) },
      { label: "Merchant", value: r.receipts[0]?.merchant ?? "-" },
      { label: "Receipts", value: `${r.receipts.length} file${r.receipts.length > 1 ? "s" : ""}` },
      {
        label: "Paid through",
        value: r.payrollMonth
          ? `${fmtMonth(r.payrollMonth)} payroll`
          : "Next payroll after approval",
      },
    ],
    steps: r.steps,
    href: "/finance/reimbursement",
    attachmentPath: r.receipts[0]?.path,
  };
}

function caItem(c: CashAdvance): InboxItem {
  return {
    id: `cash-advance:${c.id}`,
    sourceKey: "cash-advance",
    recordId: c.id,
    category: "Cash advance",
    employeeId: c.employeeId,
    title: `Cash advance: ${c.purpose}`,
    summary: `${c.destination}, ${fmtDate(c.useDate)}, ${rp(c.amount)}`,
    submittedAt: c.submittedAt,
    status:
      c.status === "Pending"
        ? "pending"
        : c.status === "Rejected"
          ? "rejected"
          : c.status === "Cancelled"
            ? "cancelled"
            : "approved",
    amount: c.amount,
    details: [
      { label: "Request number", value: c.code },
      { label: "Category", value: c.category },
      { label: "Destination", value: c.destination },
      { label: "Date of use", value: fmtDate(c.useDate) },
      ...c.lines.map((l) => ({ label: l.type, value: `${l.description}, ${rp(l.amount)}` })),
      { label: "Total", value: rp(c.amount) },
      { label: "Settlement due", value: fmtDate(c.dueDate) },
    ],
    steps: c.steps,
    href: "/finance/cash-advance",
  };
}

function loanItem(l: Loan): InboxItem {
  const p = loanPolicyById(l.policyId)!;
  const first = scheduleFor(l, l.startMonth ?? monthKey(1))[0];
  return {
    id: `loan:${l.id}`,
    sourceKey: "loan",
    recordId: l.id,
    category: "Loan",
    employeeId: l.employeeId,
    title: `${p.name} request`,
    summary: `${rp(l.principal)} over ${l.tenor} months, ${rp(first?.total ?? 0)} a month`,
    submittedAt: l.submittedAt,
    status: l.status === "Pending" ? "pending" : l.status === "Rejected" ? "rejected" : "approved",
    amount: l.principal,
    details: [
      { label: "Loan number", value: l.code },
      { label: "Policy", value: p.name },
      { label: "Amount", value: rp(l.principal) },
      { label: "Tenor", value: `${l.tenor} months` },
      {
        label: "Interest",
        value: l.interestType === "Flat" ? `${l.annualRate}% a year, flat` : "Interest-free",
      },
      { label: "Monthly installment", value: rp(first?.total ?? 0) },
      { label: "Purpose", value: l.purpose },
      {
        label: "First deduction",
        value: l.startMonth ? `${fmtMonth(l.startMonth)} payroll` : "Next payroll after approval",
      },
    ],
    steps: l.steps,
    href: "/finance/loans",
  };
}

registerInboxSource({
  key: "reimbursement",
  category: "Reimbursement",
  list: () =>
    reimbursements
      .filter((r) => r.status === "Pending" || r.requestDate.slice(0, 7) >= RECENT())
      .map(reimbItem),
  approve: (id, approverId, note) => decideReimbursement(id, approverId, "approved", note),
  reject: (id, approverId, note) => decideReimbursement(id, approverId, "rejected", note),
});

registerInboxSource({
  key: "cash-advance",
  category: "Cash advance",
  list: () =>
    cashAdvances
      .filter((c) => c.status === "Pending" || c.submittedAt.slice(0, 7) >= RECENT())
      .map(caItem),
  approve: (id, approverId, note) => decideCashAdvance(id, approverId, "approved", note),
  reject: (id, approverId, note) => decideCashAdvance(id, approverId, "rejected", note),
});

registerInboxSource({
  key: "loan",
  category: "Loan",
  list: () =>
    loans
      .filter((l) => l.status === "Pending" || l.submittedAt.slice(0, 7) >= RECENT())
      .map(loanItem),
  approve: (id, approverId, note) => decideLoan(id, approverId, "approved", note),
  reject: (id, approverId, note) => decideLoan(id, approverId, "rejected", note),
});
