/**
 * Generated finance documents: scanned receipts for reimbursement claims,
 * cash advance settlement reports and loan agreements.
 */
import { addMockFileDescriber, docPath, type MockFile } from "@/mocks/files";
import { entityById, positionById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { fmtDate, fmtMonth } from "@/lib/format";
import { loanPolicyById, reimbursementPolicyById } from "@/mocks/finance/policies";
import { cashAdvances, loans, reimbursements, scheduleFor } from "@/mocks/finance/store";
import { monthKey } from "@/mocks/dates";

const rp = (n: number) =>
  `${n < 0 ? "-" : ""}Rp ${new Intl.NumberFormat("id-ID").format(Math.abs(Math.round(n)))}`;

function receiptDoc(id: string, n: number): MockFile | null {
  const r = reimbursements.find((x) => x.id === id);
  const rc = r?.receipts[n - 1];
  if (!r || !rc) return null;
  const e = employeeById(r.employeeId)!;
  const p = reimbursementPolicyById(r.policyId)!;
  const ref = `${id.replace(/\W/g, "").slice(-6).toUpperCase()}${n}`;
  return {
    kind: "pdf",
    title: rc.merchant,
    subtitle: `Receipt no. INV/${rc.date.replace(/-/g, "")}/${ref}`,
    sections: [
      {
        lines: [
          `Date: ${fmtDate(rc.date)}`,
          `Customer: ${e.fullName}`,
          `Payment: ${n % 2 ? "Debit card" : "Cash"}`,
        ],
      },
      {
        heading: "Items",
        lines: [`${r.description}: ${rp(rc.amount)}`, `Total paid: ${rp(rc.amount)}`],
      },
      {
        heading: "Attached to claim",
        lines: [`${r.code}, ${p.name}, submitted ${fmtDate(r.requestDate)}`],
      },
    ],
  };
}

function settlementDoc(id: string): MockFile | null {
  const c = cashAdvances.find((x) => x.id === id);
  if (!c || !c.settlement) return null;
  const e = employeeById(c.employeeId)!;
  const ent = entityById(e.entityId)!;
  const s = c.settlement;
  return {
    kind: "pdf",
    title: "Cash advance settlement",
    subtitle: `${c.code}, ${ent.legalName}`,
    sections: [
      {
        lines: [
          `Employee: ${e.fullName} (${e.employeeId}), ${positionById(e.positionId)?.name}`,
          `Purpose: ${c.purpose}, ${c.destination}`,
          `Date of use: ${fmtDate(c.useDate)}, settled ${fmtDate(s.submittedAt)}`,
        ],
      },
      {
        heading: "Advance received",
        lines: [
          ...c.lines.map((l) => `${l.type}, ${l.description}: ${rp(l.amount)}`),
          `Total advance: ${rp(c.amount)}`,
        ],
      },
      {
        heading: "Actual expenses",
        lines: [
          ...s.lines.map((l) => `${l.type}, ${l.description}: ${rp(l.amount)}`),
          `Total spent: ${rp(s.actual)}`,
        ],
      },
      {
        heading: "Variance",
        lines: [
          `${s.variance >= 0 ? "Unspent" : "Overspent"}: ${rp(Math.abs(s.variance))}`,
          `Resolution: ${s.resolution}${s.payrollMonth ? `, ${fmtMonth(s.payrollMonth)} payroll` : ""}`,
        ],
      },
    ],
  };
}

function loanDoc(id: string): MockFile | null {
  const l = loans.find((x) => x.id === id);
  if (!l) return null;
  const e = employeeById(l.employeeId)!;
  const ent = entityById(e.entityId)!;
  const p = loanPolicyById(l.policyId)!;
  const rows = scheduleFor(l, l.startMonth ?? monthKey(1));
  const first = rows[0];
  const total = rows.reduce((s, r) => s + r.total, 0);
  return {
    kind: "pdf",
    title: "Employee loan agreement",
    subtitle: `${l.code}, ${ent.legalName}`,
    sections: [
      { lines: [ent.address] },
      {
        heading: "Parties",
        lines: [
          `Lender: ${ent.legalName}`,
          `Borrower: ${e.fullName} (${e.employeeId}), NIK ${e.nik}`,
        ],
      },
      {
        heading: "Terms",
        lines: [
          `Loan type: ${p.name}`,
          `Principal: ${rp(l.principal)}`,
          `Tenor: ${l.tenor} months, ${l.interestType === "Flat" ? `${l.annualRate}% a year flat interest` : "interest-free"}`,
          `Monthly installment: ${rp(first?.total ?? 0)}, deducted from salary from ${l.startMonth ? fmtMonth(l.startMonth) : "the first payroll after approval"}`,
          `Total repayment: ${rp(total)}`,
          `Purpose: ${l.purpose}`,
        ],
      },
      {
        heading: "Conditions",
        lines: [
          "1. Installments are deducted from monthly salary on payday until the loan is repaid.",
          "2. If employment ends, the remaining balance is deducted from the final pay and, if insufficient, repaid within 30 days.",
          "3. Early repayment is allowed at any time without penalty.",
        ],
      },
    ],
  };
}

addMockFileDescriber((path) => {
  const m = path.match(/^\/docs\/(receipt|ca-settlement|loan-agreement)\/(.+)$/);
  if (!m) return null;
  const id = decodeURIComponent(m[2]!);
  if (m[1] === "receipt") {
    const [rid, n] = id.split("~");
    return receiptDoc(rid!, Number(n ?? 1));
  }
  if (m[1] === "ca-settlement") return settlementDoc(id);
  return loanDoc(id);
});

export const loanAgreementPath = (id: string) => docPath("loan-agreement", id);
