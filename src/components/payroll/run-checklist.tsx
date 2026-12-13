import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowUpRight } from "lucide-react";
import { Panel, LoadingBlock } from "@/components/app/page";
import { useApi } from "@/lib/use-api";
import { previewRun } from "@/lib/api/payroll";
import { idr, num, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

type Target =
  | "/time/overtime"
  | "/time/attendance"
  | "/time/time-off"
  | "/finance/reimbursement"
  | "/finance/loans"
  | "/employees/onboarding"
  | "/employees/offboarding"
  | "/reports"
  | "/inbox";

type Item = { label: string; value: string | null; to: Target; tab?: "payroll" };

/**
 * What feeds this run, read from Time, Finance and Employee 360, with a link to each source.
 * Requests still waiting for approval are called out: they miss this run until decided.
 */
type Props = {
  entityId: string;
  month: string;
  /** Changes whenever the run is recalculated, so the counts refresh with it. */
  version: string | null;
};

/** Requests still waiting for approval: they miss this run unless decided first. */
export function RunPendingAlert({ entityId, month, version }: Props) {
  const { data: p } = useApi(() => previewRun(entityId, month), [entityId, month, version]);
  if (!p) return null;
  const pending = [
    { n: p.pending.overtime, what: "overtime request" },
    { n: p.pending.reimbursement, what: "reimbursement" },
    { n: p.pending.attendance, what: "attendance correction" },
    { n: p.pending.timeOff, what: "time off request" },
  ].filter((x) => x.n > 0);
  if (!pending.length) return null;
  return (
    <Link
      to="/inbox"
      className="mb-6 flex items-center gap-2.5 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning hover:bg-warning-soft/80"
    >
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">
        {pending.map((x) => plural(x.n, x.what)).join(", ")} still waiting for approval. They miss
        this run unless decided before you submit.
      </span>
      <ArrowUpRight className="h-4 w-4 shrink-0" />
    </Link>
  );
}

/** What feeds this run, one tile per source with a link to it. */
export function RunInputs({ entityId, month, version }: Props) {
  const { data: p } = useApi(() => previewRun(entityId, month), [entityId, month, version]);
  if (!p) return <LoadingBlock />;

  const items: Item[] = [
    {
      label: "Approved Overtime",
      value: p.overtimeHours
        ? `${num(Math.round(p.overtimeHours))} h, ${plural(p.overtimeEmployees, "employee")}`
        : null,
      to: "/time/overtime",
    },
    {
      label: "Unpaid Absence",
      value: p.absentDays ? plural(p.absentDays, "day") : null,
      to: "/time/attendance",
    },
    {
      label: "Unpaid Leave",
      value: p.unpaidLeaveDays ? plural(p.unpaidLeaveDays, "day") : null,
      to: "/time/time-off",
    },
    {
      label: "Reimbursements",
      value: p.reimbursements.count
        ? `${num(p.reimbursements.count)}, ${idr(p.reimbursements.amount)}`
        : null,
      to: "/finance/reimbursement",
    },
    {
      label: "Loan Installments",
      value: p.loans.count ? `${num(p.loans.count)}, ${idr(p.loans.amount)}` : null,
      to: "/finance/loans",
    },
    {
      label: "New Joiners, Prorated",
      value: p.joiners ? plural(p.joiners, "employee") : null,
      to: "/employees/onboarding",
    },
    {
      label: "Leavers, Prorated",
      value: p.leavers ? plural(p.leavers, "employee") : null,
      to: "/employees/offboarding",
    },
    {
      label: "Salary Changes",
      value: p.salaryChanges ? plural(p.salaryChanges, "employee") : null,
      to: "/reports",
      tab: "payroll",
    },
  ];

  return (
    <Panel flush>
      <ul className="-mb-px grid sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <li key={it.label} className="border-b">
            <Link
              to={it.to}
              search={it.tab ? { tab: it.tab } : undefined}
              className="group flex items-start justify-between gap-3 px-6 py-3 hover:bg-muted/40"
            >
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">{it.label}</span>
                <span
                  className={cn(
                    "mt-0.5 block truncate text-sm tabular",
                    it.value ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  {it.value ?? "None"}
                </span>
              </span>
              <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
