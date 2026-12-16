/**
 * Payroll and THR runs waiting for approval (the finance manager, per
 * Settings › Approval Rules), plus recent decisions for the history tab.
 * Runs a Super Admin approved directly never went through the chain, so
 * they're left out.
 */
import { registerInboxSource, type InboxItem, type InboxStatus } from "@/mocks/inbox";
import { entityById } from "@/mocks/data/company";
import { monthKey, monthLabel } from "@/mocks/dates";
import { must } from "@/mocks/runtime";
import { fmtDate } from "@/lib/format";
import { decideRun, runById, runs, totalsOf, type PayrollRun } from "@/mocks/payroll/store";
import { decideThr, thrRunById, thrRuns, thrTotals, type ThrRun } from "@/mocks/payroll/thr";

const rp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(n))}`;

function statusOf(steps: { status: string }[]): InboxStatus {
  if (steps.some((s) => s.status === "rejected")) return "rejected";
  if (steps.every((s) => s.status === "approved")) return "approved";
  return "pending";
}

function runItem(run: PayrollRun): InboxItem | null {
  if (!run.approval || run.approval.skipped) return null;
  const ent = entityById(run.entityId)!;
  const t = totalsOf(run)!;
  return {
    id: `payroll:${run.id}`,
    sourceKey: "payroll",
    recordId: run.id,
    category: "Payroll",
    employeeId: run.approval.submittedBy,
    title: `Payroll ${monthLabel(run.month)}, ${ent.legalName}`,
    summary: `${t.headcount} employees, net pay ${rp(t.net)}, paid on ${fmtDate(run.paymentDate)}`,
    submittedAt: run.approval.submittedAt,
    status: statusOf(run.approval.steps),
    amount: t.net,
    details: [
      { label: "Company", value: ent.legalName },
      { label: "Period", value: monthLabel(run.month) },
      { label: "Employees", value: String(t.headcount) },
      { label: "Gross earnings", value: rp(t.earnings) },
      { label: "Total deductions", value: rp(t.deductions) },
      { label: "Net pay", value: rp(t.net) },
      { label: "PPh 21", value: rp(t.pph21) },
      { label: "Company BPJS", value: rp(t.bpjsCompany) },
      { label: "Employer cost", value: rp(t.employerCost) },
      { label: "Payment date", value: fmtDate(run.paymentDate) },
    ],
    steps: run.approval.steps,
    href: `/payroll/run/${run.id}`,
  };
}

function thrItem(run: ThrRun): InboxItem | null {
  if (!run.approval || run.approval.skipped || !run.approval.steps.length) return null;
  const ent = entityById(run.entityId)!;
  const t = thrTotals(run);
  return {
    id: `payroll-thr:${run.id}`,
    sourceKey: "payroll-thr",
    recordId: run.id,
    category: "Payroll",
    employeeId: run.approval.submittedBy,
    title: `${run.name}, ${ent.legalName}`,
    summary: `${t.headcount} employees, total ${rp(t.total)}, paid on ${fmtDate(run.paymentDate)}`,
    submittedAt: run.approval.submittedAt,
    status: statusOf(run.approval.steps),
    amount: t.total,
    details: [
      { label: "Company", value: ent.legalName },
      { label: "Holiday", value: run.holiday },
      { label: "Employees paid", value: String(t.headcount) },
      { label: "Full entitlement", value: String(t.full) },
      { label: "Prorated", value: String(t.prorated) },
      { label: "Total THR", value: rp(t.total) },
      { label: "Payment date", value: fmtDate(run.paymentDate) },
    ],
    steps: run.approval.steps,
    href: `/payroll/thr/${run.id}`,
  };
}

registerInboxSource({
  key: "payroll",
  category: "Payroll",
  list: () => {
    const recent = monthKey(-3);
    return runs
      .filter(
        (r) =>
          r.approval &&
          (r.month >= recent || r.status === "Waiting approval" || r.status === "Rejected"),
      )
      .map(runItem)
      .filter((x): x is InboxItem => !!x);
  },
  approve: (id, approverId, note) =>
    decideRun(must(runById(id), "Payroll run"), approverId, "approved", note),
  reject: (id, approverId, note) =>
    decideRun(must(runById(id), "Payroll run"), approverId, "rejected", note),
});

registerInboxSource({
  key: "payroll-thr",
  category: "Payroll",
  list: () => thrRuns.map(thrItem).filter((x): x is InboxItem => !!x),
  approve: (id, approverId, note) =>
    decideThr(must(thrRunById(id), "THR run"), approverId, "approved", note),
  reject: (id, approverId, note) =>
    decideThr(must(thrRunById(id), "THR run"), approverId, "rejected", note),
});
