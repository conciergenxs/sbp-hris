/**
 * Design board for payroll. The user found Payroll confusing. What we saw:
 * the steps run Calculate → Approve → Lock → Publish → Pay (a lock after
 * approval, payslips before the money), each company row has its own next
 * button, the inputs only show inside the Run dialog, one-off amounts sit in
 * an often-empty Adjustments tab, December PPh 21 goes negative without a
 * word, and the history repeats the open month.
 *
 * Every option uses one shorter flow: Prepare → Calculate & review →
 * Approval (approval freezes the run) → Pay (bank file, mark paid; payslips
 * go out on payday and the attendance month locks).
 *
 * A. Period workspace: one card for the month across the four companies.
 * B. Guided run: a vertical stepper inside the run, one step at a time.
 * C. Hybrid: A's landing, and a run page with the review table plus a
 *    summary panel that carries the next action.
 */
import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Calculator,
  Check,
  CircleAlert,
  Download,
  Info,
  Lock,
  Search,
  Send,
  X,
} from "lucide-react";
import { LoadingBlock, Metric, Segmented, TAB_LIST, tabItem } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ApprovalSteps } from "@/components/employees/approval-steps";
import { Stepper, type StepState } from "@/components/payroll/common";
import { getRun, listRuns, type PayslipRow, type RunSummary } from "@/lib/api/payroll";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtDateTime, fmtMonth, idr, idrShort, num, plural } from "@/lib/format";
import { entities, entityById } from "@/mocks/data/company";
import { departmentName } from "@/mocks/employees/labels";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

type V = "a" | "b" | "c";
type View = "landing" | "run";

export const Route = createFileRoute("/_app/board/payroll")({
  validateSearch: (s: Record<string, unknown>): { v?: V; view?: View } => {
    const v = String(s.v ?? "");
    const view = String(s.view ?? "");
    return {
      v: v === "a" || v === "b" || v === "c" ? v : undefined,
      view: view === "landing" || view === "run" ? view : undefined,
    };
  },
  component: Board,
});

const OPTIONS: { value: V; label: string; note: string }[] = [
  {
    value: "a",
    label: "A. Period workspace",
    note: "One December card for all four companies: where each one is, what to check first, one action per row.",
  },
  {
    value: "b",
    label: "B. Guided run",
    note: "A plain list of runs; inside a run, a vertical stepper shows one step at a time.",
  },
  {
    value: "c",
    label: "C. Hybrid",
    note: "A's December card, and a run page with the review table next to a summary panel that holds the next action.",
  },
];

const VIEWS: { value: View; label: string }[] = [
  { value: "landing", label: "Payroll runs" },
  { value: "run", label: "Run in review" },
];

const MONTH = "2026-12";
const RUN_ID = "pr-2026-12-sbp";
const PREV_RUN_ID = "pr-2026-11-sbp";
const CARD = "rounded-xl border bg-card";

// ── The shorter flow ────────────────────────────────────────────────────

const FLOW = ["Prepare", "Calculate & review", "Approval", "Pay"] as const;

interface Flow {
  label: string;
  tone: "neutral" | "info" | "warning" | "success" | "danger";
  dot?: boolean;
  /** Index into FLOW of the step it's on; 4 when paid. */
  step: number;
  action: string;
}

/** Today's run statuses, read as the four-step flow. */
function flowOf(r: RunSummary | undefined): Flow {
  const s = r?.status;
  if (!r || s === "Draft")
    return { label: "Not started", tone: "neutral", step: 0, action: "Calculate" };
  if (s === "Calculated")
    return { label: "Ready to review", tone: "info", step: 1, action: "Review" };
  if (s === "Rejected") return { label: "Rejected", tone: "danger", step: 1, action: "Review" };
  if (s === "Waiting approval")
    return { label: "Waiting for approval", tone: "warning", dot: true, step: 2, action: "Review" };
  if (s === "Approved" || s === "Locked")
    return { label: "Ready to pay", tone: "success", step: 3, action: "Pay" };
  return { label: "Paid", tone: "neutral", step: 4, action: "Details" };
}

function FlowBadge({ f }: { f: Flow }) {
  return (
    <StatusBadge tone={f.tone} dot={f.dot}>
      {f.label}
    </StatusBadge>
  );
}

function flowStates(current: number): StepState[] {
  return FLOW.map((_, i) => (i < current ? "done" : i === current ? "current" : "todo"));
}

// ── Inputs to check before calculating ─────────────────────────────────

interface CheckItem {
  label: string;
  value: string;
  note: string;
  href: string;
  todo: boolean;
}

/** Still open: these would be left out of December if nobody acts. */
const TO_CHECK: CheckItem[] = [
  {
    label: "Attendance outside the area",
    value: "40 days",
    note: "Rejected days are paid as absent",
    href: "/time/attendance?tab=review",
    todo: true,
  },
  {
    label: "Attendance requests",
    value: "3 waiting",
    note: "Corrections change worked days",
    href: "/time/attendance?tab=corrections",
    todo: true,
  },
  {
    label: "Overtime requests",
    value: "5 waiting",
    note: "Only approved overtime is paid",
    href: "/time/overtime",
    todo: true,
  },
  {
    label: "Time off requests",
    value: "4 waiting",
    note: "Unpaid leave is deducted",
    href: "/time/time-off",
    todo: true,
  },
  {
    label: "Reimbursements",
    value: "7 waiting",
    note: "Approved claims are paid in this run",
    href: "/finance/reimbursement",
    todo: true,
  },
  {
    label: "Loans",
    value: "2 waiting",
    note: "First installment starts after approval",
    href: "/finance/loans",
    todo: true,
  },
];

/** Already in: picked up automatically when the run calculates. */
const INCLUDED: CheckItem[] = [
  {
    label: "New joiners",
    value: "2",
    note: "Prorated",
    href: "/employees?tab=active",
    todo: false,
  },
  {
    label: "Leavers",
    value: "6",
    note: "Final pay and final tax",
    href: "/employees/offboarding",
    todo: false,
  },
  {
    label: "Salary changes",
    value: "3",
    note: "Effective 1 Dec",
    href: "/payroll/components",
    todo: false,
  },
  {
    label: "Approved overtime",
    value: "Rp 11.9M",
    note: "From the Time module",
    href: "/time/overtime",
    todo: false,
  },
  {
    label: "Approved reimbursements",
    value: "Rp 29.9M",
    note: "Non-taxable",
    href: "/finance/reimbursement",
    todo: false,
  },
  {
    label: "Loan installments",
    value: "Rp 14.1M",
    note: "Deducted from net pay",
    href: "/finance/loans",
    todo: false,
  },
];

function Checklist({
  compact,
  only,
}: {
  compact?: boolean;
  /** Show just one of the two lists. */
  only?: "todo" | "included";
}) {
  const open = TO_CHECK.length;
  return (
    <div className="space-y-5">
      <div className={only === "included" ? "hidden" : undefined}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold">To Check First</h3>
          <span className="text-[13px] text-muted-foreground">{plural(open, "item")}</span>
        </div>
        <ul className="divide-y rounded-lg border">
          {TO_CHECK.map((c) => (
            <CheckRow key={c.label} c={c} compact={compact} />
          ))}
        </ul>
      </div>
      <div className={only === "todo" ? "hidden" : undefined}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold">Included Automatically</h3>
          <span className="text-[13px] text-muted-foreground">Cut-off 21 Nov to 20 Dec</span>
        </div>
        <ul className="divide-y rounded-lg border">
          {INCLUDED.map((c) => (
            <CheckRow key={c.label} c={c} compact={compact} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function CheckRow({ c, compact }: { c: CheckItem; compact?: boolean }) {
  return (
    <li>
      <a
        href={c.href}
        className="group flex items-center gap-3 px-3.5 py-2.5 text-sm hover:bg-muted/40"
      >
        <span
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
            c.todo ? "bg-warning-soft text-warning" : "bg-success-soft text-success",
          )}
        >
          {c.todo ? (
            <CircleAlert className="h-3.5 w-3.5" />
          ) : (
            <Check className="h-3 w-3" strokeWidth={3} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{titleNode(c.label)}</span>
          {compact ? null : (
            <span className="block truncate text-[12px] text-muted-foreground">{c.note}</span>
          )}
        </span>
        <span className="shrink-0 tabular text-muted-foreground">{c.value}</span>
        {c.todo ? (
          <span className="shrink-0 text-[13px] font-medium text-primary group-hover:underline">
            Review
          </span>
        ) : null}
      </a>
    </li>
  );
}

// ── Board ───────────────────────────────────────────────────────────────

function Board() {
  const { v = "a", view = "landing" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const option = OPTIONS.find((o) => o.value === v)!;
  const runs = useApi(() => listRuns(2026), []);
  const run = useApi(() => getRun(RUN_ID), []);
  const prev = useApi(() => getRun(PREV_RUN_ID), []);
  const ready = runs.data && run.data && prev.data;

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-dashed border-primary/30 bg-card px-5 py-4">
        <Segmented
          value={v}
          onChange={(nv) => navigate({ search: { v: nv, view }, replace: true })}
          options={OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        />
        <Segmented
          value={view}
          onChange={(nview) => navigate({ search: { v, view: nview }, replace: true })}
          options={VIEWS}
        />
        <p className="min-w-0 basis-full text-[14px] text-muted-foreground">{option.note}</p>
      </div>

      {!ready ? (
        <LoadingBlock label="Loading payroll" />
      ) : view === "landing" ? (
        v === "b" ? (
          <RunList runs={runs.data!} />
        ) : (
          <PeriodWorkspace runs={runs.data!} />
        )
      ) : v === "a" ? (
        <RunTabs key="a" payslips={run.data!.payslips} prev={prev.data!.payslips} />
      ) : v === "b" ? (
        <GuidedRun
          key="b"
          payslips={run.data!.payslips}
          prev={prev.data!.payslips}
          steps={run.data!.steps}
          submittedAt={run.data!.submittedAt}
          submittedBy={run.data!.submittedBy}
        />
      ) : (
        <HybridRun key="c" payslips={run.data!.payslips} prev={prev.data!.payslips} />
      )}
    </div>
  );
}

// ── Landing A / C: the month for the whole group ───────────────────────

function PeriodWorkspace({ runs }: { runs: RunSummary[] }) {
  const dec = entities.map((e) => ({
    entity: e,
    run: runs.find((r) => r.entityId === e.id && r.month === MONTH),
  }));
  const [selected, setSelected] = useState<string[]>([]);
  const netTotal = dec.reduce((s, d) => s + (d.run?.totals?.net ?? 0), 0);
  const people = dec.reduce((s, d) => s + (d.run?.totals?.headcount ?? 0), 0);
  const notStarted = dec.filter((d) => flowOf(d.run).step === 0);
  const toSubmit = dec.filter((d) => flowOf(d.run).label === "Ready to review");

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em]">Payroll Runs</h1>
        <Button variant="outline">Off-cycle run</Button>
      </div>

      <section className={CARD}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold">December 2026 Payroll</h2>
            <p className="text-sm text-muted-foreground">
              Payday Thu, 24 Dec, in 13 days. Attendance cut-off 21 Nov to 20 Dec.
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold tabular">{idr(netTotal)}</p>
            <p className="text-sm text-muted-foreground">Net pay so far, {num(people)} employees</p>
          </div>
        </div>

        {/* Where each company is: four columns, one per step. */}
        <ol className="grid grid-cols-4 divide-x border-b">
          {FLOW.map((step, i) => {
            const here = dec.filter((d) => flowOf(d.run).step === i);
            return (
              <li key={step} className="min-w-0 px-5 py-4">
                <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold",
                      here.length ? "bg-primary text-primary-foreground" : "bg-muted",
                    )}
                  >
                    {i + 1}
                  </span>
                  {step}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {here.length ? (
                    here.map((d) => (
                      <span
                        key={d.entity.id}
                        className="rounded-md bg-muted px-2 py-0.5 text-[13px] font-medium"
                        title={d.entity.legalName}
                      >
                        {d.entity.code}
                      </span>
                    ))
                  ) : (
                    <span className="text-[13px] text-muted-foreground">None</span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 border-b lg:border-b-0 lg:border-r">
            <div className="flex flex-wrap items-center gap-2 px-5 py-3">
              <span className="mr-auto text-sm font-semibold">Companies</span>
              {selected.length ? (
                <span className="text-[13px] text-muted-foreground">
                  {num(selected.length)} selected
                </span>
              ) : null}
              <Button size="sm" variant="outline" disabled={!notStarted.length}>
                <Calculator /> Calculate {num(notStarted.length)} not started
              </Button>
              <Button size="sm" disabled={!toSubmit.length}>
                <Send /> Submit {num(toSubmit.length)} for approval
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10 pl-5" />
                  <TableHead>Company</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Net Pay</TableHead>
                  <TableHead className="w-px pr-5" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {dec.map((d) => {
                  const f = flowOf(d.run);
                  const on = selected.includes(d.entity.id);
                  return (
                    <TableRow key={d.entity.id} className="cursor-pointer">
                      <TableCell className="pl-5">
                        <Checkbox
                          checked={on}
                          onCheckedChange={(c) =>
                            setSelected((s) =>
                              c ? [...s, d.entity.id] : s.filter((x) => x !== d.entity.id),
                            )
                          }
                          aria-label={`Select ${d.entity.legalName}`}
                        />
                      </TableCell>
                      <TableCell>
                        <span className="block max-w-[15rem] truncate font-medium">
                          {d.entity.legalName}
                        </span>
                        <span className="block text-[12px] text-muted-foreground">
                          {d.run?.totals
                            ? plural(d.run.totals.headcount, "employee")
                            : "Not calculated yet"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <FlowBadge f={f} />
                      </TableCell>
                      <TableCell className="text-right tabular">
                        {d.run?.totals ? (
                          idr(d.run.totals.net)
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="pr-5 text-right">
                        <Button size="sm" variant="outline" className="h-7">
                          {f.action}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="border-t px-5 py-4">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold">Included Automatically</h3>
                <span className="text-[13px] text-muted-foreground">Cut-off 21 Nov to 20 Dec</span>
              </div>
              <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {INCLUDED.map((c) => (
                  <li key={c.label} className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-success" strokeWidth={3} />
                    <span className="min-w-0 flex-1 truncate">{titleNode(c.label)}</span>
                    <span className="tabular text-muted-foreground">{c.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="px-5 py-4">
            <Checklist compact only="todo" />
          </div>
        </div>
      </section>

      <ClosedPeriods runs={runs} />
    </div>
  );
}

/** One row per closed month, all companies together; the open month isn't repeated here. */
function ClosedPeriods({ runs }: { runs: RunSummary[] }) {
  const months = useMemo(() => {
    const by = new Map<string, RunSummary[]>();
    for (const r of runs) {
      if (r.month === MONTH) continue;
      by.set(r.month, [...(by.get(r.month) ?? []), r]);
    }
    return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
  }, [runs]);
  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="text-[16px] font-semibold">Closed Periods</h2>
        <Button size="sm" variant="outline">
          <Download /> Export
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Period</TableHead>
            <TableHead>Companies</TableHead>
            <TableHead className="text-right">Employees</TableHead>
            <TableHead className="text-right">Net Pay</TableHead>
            <TableHead className="text-right">Employer Cost</TableHead>
            <TableHead>Paid On</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-px pr-5" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {months.map(([month, rs]) => {
            const sum = (k: "net" | "employerCost" | "headcount") =>
              rs.reduce((s, r) => s + (r.totals?.[k] ?? 0), 0);
            return (
              <TableRow key={month}>
                <TableCell className="pl-5 font-medium">{fmtMonth(month)}</TableCell>
                <TableCell className="text-muted-foreground">
                  {rs
                    .map((r) => entityById(r.entityId)?.code)
                    .sort()
                    .join(", ")}
                </TableCell>
                <TableCell className="text-right tabular">{num(sum("headcount"))}</TableCell>
                <TableCell className="text-right tabular">{idr(sum("net"))}</TableCell>
                <TableCell className="text-right tabular">{idr(sum("employerCost"))}</TableCell>
                <TableCell>{fmtDate(rs[0]!.paidAt ?? rs[0]!.paymentDate)}</TableCell>
                <TableCell>
                  <StatusBadge tone="neutral">Paid</StatusBadge>
                </TableCell>
                <TableCell className="pr-5 text-right">
                  <Button size="sm" variant="outline" className="h-7">
                    Details
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

// ── Landing B: a plain list ─────────────────────────────────────────────

function RunList({ runs }: { runs: RunSummary[] }) {
  const rows = useMemo(() => {
    const dec = entities.map(
      (e) =>
        runs.find((r) => r.entityId === e.id && r.month === MONTH) ??
        ({ entityId: e.id, month: MONTH, paymentDate: "2026-12-24", totals: null } as RunSummary),
    );
    const rest = runs
      .filter((r) => r.month !== MONTH)
      .sort((a, b) => b.month.localeCompare(a.month) || a.entityId.localeCompare(b.entityId));
    return [...dec, ...rest].slice(0, 12);
  }, [runs]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em]">Payroll Runs</h1>
        <Button>
          <Calculator /> Run payroll
        </Button>
      </div>
      <section className={CARD}>
        <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3">
          <div className="relative w-52">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-9 pl-9" placeholder="Search periods" />
          </div>
          <Button variant="outline" size="sm" className="h-9">
            All companies
          </Button>
          <Button variant="outline" size="sm" className="h-9">
            All statuses
          </Button>
          <Button variant="outline" size="sm" className="ml-auto h-9">
            2026
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Period</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Step</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Net Pay</TableHead>
              <TableHead>Payday</TableHead>
              <TableHead className="w-px pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const f = flowOf(r.status ? r : undefined);
              const e = entityById(r.entityId);
              return (
                <TableRow key={`${r.entityId}-${r.month}`}>
                  <TableCell className="pl-5 font-medium">{fmtMonth(r.month)}</TableCell>
                  <TableCell>
                    <span className="block max-w-[13rem] truncate" title={e?.legalName}>
                      {e?.legalName}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {f.step < 4 ? `${f.step + 1}. ${FLOW[f.step]}` : "Done"}
                  </TableCell>
                  <TableCell>
                    <FlowBadge f={f} />
                  </TableCell>
                  <TableCell className="text-right tabular">
                    {r.totals ? idr(r.totals.net) : "-"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{fmtDate(r.paymentDate)}</TableCell>
                  <TableCell className="pr-5 text-right">
                    <Button size="sm" variant="outline" className="h-7">
                      {f.step < 4 ? "Continue" : "Details"}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="border-t px-5 py-3 text-[13px] text-muted-foreground">1–12 of 48</p>
      </section>
    </div>
  );
}

// ── Review table, shared by the three run pages ────────────────────────

interface ReviewRow {
  p: PayslipRow;
  prevNet: number | null;
  change: number | null;
  flags: string[];
}

function useReviewRows(payslips: PayslipRow[], prev: PayslipRow[]): ReviewRow[] {
  return useMemo(() => {
    const before = new Map(prev.map((x) => [x.employeeId, x.totals.net]));
    const rows = payslips.map((p): ReviewRow => {
      const prevNet = before.get(p.employeeId) ?? null;
      const change = prevNet ? (p.totals.net - prevNet) / prevNet : null;
      const flags: string[] = [];
      if (p.joiner) flags.push("Joiner");
      if (p.leaver) flags.push("Leaver");
      if (p.proration && !p.joiner && !p.leaver) flags.push("Prorated");
      if (p.attendance.absentDays) flags.push(`${p.attendance.absentDays} absent`);
      if (change !== null && Math.abs(change) >= 0.25) flags.push("Big change");
      return { p, prevNet, change, flags };
    });
    // What needs a look first: flagged rows, biggest change at the top.
    return rows.sort(
      (a, b) =>
        b.flags.length - a.flags.length || Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0),
    );
  }, [payslips, prev]);
}

const TRUE_UP_HINT =
  "December is the annual true-up: tax is recalculated for the whole year. A negative amount is tax paid earlier in the year that comes back to the employee.";

function Pph21Head() {
  return (
    <span className="inline-flex items-center gap-1">
      PPh 21
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="cursor-help text-muted-foreground">
            <Info className="h-3.5 w-3.5" />
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">{TRUE_UP_HINT}</TooltipContent>
      </Tooltip>
    </span>
  );
}

function Pph21Cell({ v }: { v: number }) {
  if (v >= 0) return <span className="tabular">{idr(v)}</span>;
  return (
    <span className="block leading-tight">
      <span className="tabular text-success">+{idr(-v)}</span>
      <span className="block text-[12px] text-muted-foreground">Refund, true-up</span>
    </span>
  );
}

function ChangeCell({ change }: { change: number | null }) {
  if (change === null) return <span className="text-muted-foreground">New</span>;
  const pctText = `${change > 0 ? "+" : ""}${Math.round(change * 100)}%`;
  return (
    <span
      className={cn(
        "tabular",
        Math.abs(change) >= 0.25 ? "font-medium text-warning" : "text-muted-foreground",
      )}
    >
      {pctText}
    </span>
  );
}

function MoneyCell({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
}) {
  return (
    <Input
      inputMode="numeric"
      aria-label={label}
      value={value ? num(value) : ""}
      placeholder="0"
      onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")) || 0)}
      className="h-8 w-24 text-right tabular"
    />
  );
}

/**
 * The employee table where HR reviews the run: flagged rows first, change vs
 * last month, and one-off amounts typed straight into the row.
 */
function ReviewTable({
  rows,
  split,
  limit = 10,
}: {
  rows: ReviewRow[];
  /** Separate bonus and deduction columns (wide layouts); otherwise one signed "One-off". */
  split?: boolean;
  limit?: number;
}) {
  const [edits, setEdits] = useState<Record<string, { bonus: number; deduction: number }>>({});
  const [flaggedOnly, setFlaggedOnly] = useState(true);
  const flagged = rows.filter((r) => r.flags.length).length;
  const shown = (flaggedOnly ? rows.filter((r) => r.flags.length) : rows).slice(0, limit);
  const set = (id: string, k: "bonus" | "deduction", n: number) =>
    setEdits((e) => ({ ...e, [id]: { ...(e[id] ?? { bonus: 0, deduction: 0 }), [k]: n } }));
  const edited = Object.values(edits).filter((e) => e.bonus || e.deduction).length;

  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3">
        <div className="relative w-52">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-9 pl-9" placeholder="Search employees" />
        </div>
        <div className={cn(TAB_LIST, "p-0.5")}>
          <button
            type="button"
            className={cn(tabItem(flaggedOnly), "h-8")}
            onClick={() => setFlaggedOnly(true)}
          >
            Flagged {num(flagged)}
          </button>
          <button
            type="button"
            className={cn(tabItem(!flaggedOnly), "h-8")}
            onClick={() => setFlaggedOnly(false)}
          >
            All {num(rows.length)}
          </button>
        </div>
        {edited ? (
          <span className="ml-auto text-[13px] text-muted-foreground">
            {plural(edited, "row")} edited, tax recalculates on save
          </span>
        ) : (
          <Button size="sm" variant="outline" className="ml-auto h-9">
            <Download /> Import one-offs
          </Button>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Employee</TableHead>
            <TableHead className="text-right">Gross</TableHead>
            {split ? (
              <>
                <TableHead className="text-right">Bonus</TableHead>
                <TableHead className="text-right">Deduction</TableHead>
              </>
            ) : (
              <TableHead className="text-right">One-off Bonus</TableHead>
            )}
            <TableHead className="text-right">
              <Pph21Head />
            </TableHead>
            <TableHead className="text-right">Net Pay</TableHead>
            <TableHead className="pr-5 text-right">vs Nov</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((r) => {
            const e = edits[r.p.employeeId] ?? { bonus: 0, deduction: 0 };
            const net = r.p.totals.net + e.bonus - e.deduction;
            return (
              <TableRow key={r.p.employeeId}>
                <TableCell className="pl-5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="min-w-0">
                      <p className="max-w-[10rem] truncate font-medium" title={r.p.name}>
                        {r.p.name}
                      </p>
                      <p className="flex flex-wrap gap-1 pt-0.5">
                        {r.flags.length ? (
                          r.flags.map((f) => (
                            <StatusBadge
                              key={f}
                              tone={f === "Big change" || f.endsWith("absent") ? "warning" : "info"}
                              className="px-1.5 py-0 text-[11px]"
                            >
                              {f}
                            </StatusBadge>
                          ))
                        ) : (
                          <span className="text-[12px] text-muted-foreground">
                            {departmentName(r.p.departmentId)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right tabular">{idr(r.p.totals.earnings)}</TableCell>
                {split ? (
                  <>
                    <TableCell className="text-right">
                      <MoneyCell
                        label={`Bonus for ${r.p.name}`}
                        value={e.bonus}
                        onChange={(n) => set(r.p.employeeId, "bonus", n)}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <MoneyCell
                        label={`Deduction for ${r.p.name}`}
                        value={e.deduction}
                        onChange={(n) => set(r.p.employeeId, "deduction", n)}
                      />
                    </TableCell>
                  </>
                ) : (
                  <TableCell className="text-right">
                    <MoneyCell
                      label={`One-off bonus for ${r.p.name}`}
                      value={e.bonus}
                      onChange={(n) => set(r.p.employeeId, "bonus", n)}
                    />
                  </TableCell>
                )}
                <TableCell className="text-right">
                  <Pph21Cell v={r.p.totals.pph21} />
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right font-medium tabular",
                    (e.bonus || e.deduction) && "text-primary",
                  )}
                >
                  {idr(net)}
                </TableCell>
                <TableCell className="pr-5 text-right">
                  <ChangeCell change={r.change} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className="border-t px-5 py-3 text-[13px] text-muted-foreground">
        1–{num(shown.length)} of {num(flaggedOnly ? flagged : rows.length)}
      </p>
    </div>
  );
}

// ── Shared pieces for the run pages ────────────────────────────────────

function RunTitle({ actions }: { actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-[13px] text-muted-foreground">Payroll runs › December 2026, SBP</p>
        <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.02em]">
          December 2026 Payroll
        </h1>
        <p className="text-sm text-muted-foreground">
          PT Sumber Bintang Perkasa, payday Thu, 24 Dec 2026
        </p>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

function totalsOf(payslips: PayslipRow[]) {
  const s = (k: keyof PayslipRow["totals"]) => payslips.reduce((t, p) => t + p.totals[k], 0);
  return {
    headcount: payslips.length,
    joiners: payslips.filter((p) => p.joiner).length,
    leavers: payslips.filter((p) => p.leaver).length,
    gross: s("earnings"),
    deductions: s("deductions"),
    pph21: s("pph21"),
    net: s("net"),
    employerCost: s("employerCost"),
    bpjsCompany: s("bpjsCompany"),
    overtime: s("overtime"),
  };
}

function PayStep({ net, count }: { net: number; count: number }) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border p-4">
        <p className="text-sm font-semibold">Bank Transfer</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          BCA bulk transfer file, {plural(count, "transfer")}, {idr(net)}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="outline">
            <Download /> Bank file
          </Button>
          <Button>
            <Check /> Mark paid
          </Button>
        </div>
      </div>
      <ul className="space-y-2.5 text-sm">
        <li className="flex gap-2.5">
          <Send className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          Payslips go out to the app on payday, Thu 24 Dec.
        </li>
        <li className="flex gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          Marking it paid locks December attendance for SBP. A Super Admin can unlock it from this
          run.
        </li>
      </ul>
    </div>
  );
}

// ── Run A: today's page, straightened ───────────────────────────────────

function RunTabs({ payslips, prev }: { payslips: PayslipRow[]; prev: PayslipRow[] }) {
  const rows = useReviewRows(payslips, prev);
  const t = totalsOf(payslips);
  const [tab, setTab] = useState<"employees" | "summary" | "activity">("employees");
  return (
    <div className="space-y-6">
      <RunTitle
        actions={
          <>
            <Button variant="outline">
              <Calculator /> Recalculate
            </Button>
            <Button>
              <Send /> Submit for approval
            </Button>
          </>
        }
      />
      <div className={cn(CARD, "px-6 py-5")}>
        <Stepper
          steps={FLOW.map((label, i) => ({
            label,
            state: flowStates(1)[i]!,
            meta: [
              "6 to check, 6 included",
              "Calculated 8 Dec, 15:20",
              "3 approvers, 1 done",
              "Payday 24 Dec",
            ][i],
          }))}
        />
      </div>
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="Employees"
          value={num(t.headcount)}
          foot={`${num(t.joiners)} joined, ${num(t.leavers)} leaving`}
        />
        <Metric
          label="Gross earnings"
          value={idrShort(t.gross)}
          foot={`Overtime ${idrShort(t.overtime)}`}
        />
        <Metric label="Net pay" value={idrShort(t.net)} foot="To transfer on payday" />
        <Metric
          label="Employer cost"
          value={idrShort(t.employerCost)}
          foot={`Company BPJS ${idrShort(t.bpjsCompany)}`}
        />
      </div>
      <div role="tablist" className={TAB_LIST}>
        {(
          [
            ["employees", `Employees ${num(t.headcount)}`],
            ["summary", "Summary"],
            ["activity", "Activity"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" className={tabItem(tab === k)} onClick={() => setTab(k)}>
            {titleNode(label)}
          </button>
        ))}
      </div>
      {tab === "employees" ? (
        <ReviewTable rows={rows} split />
      ) : tab === "summary" ? (
        <SummaryList payslips={payslips} />
      ) : (
        <p className={cn(CARD, "px-5 py-4 text-sm text-muted-foreground")}>
          Calculated by Rina Kartika on 8 Dec, 15:20. Newest first.
        </p>
      )}
    </div>
  );
}

function SummaryList({ payslips, dense }: { payslips: PayslipRow[]; dense?: boolean }) {
  const t = totalsOf(payslips);
  const items: [string, ReactNode][] = [
    ["Gross earnings", idr(t.gross)],
    ["Deductions", idr(t.deductions)],
    ["PPh 21", <Pph21Cell key="p" v={t.pph21} />],
    [
      "Net pay",
      <span key="n" className="font-semibold">
        {idr(t.net)}
      </span>,
    ],
    ["Company BPJS", idr(t.bpjsCompany)],
    ["Employer cost", idr(t.employerCost)],
  ];
  return (
    <dl className={cn(dense ? "divide-y" : cn(CARD, "divide-y"))}>
      {items.map(([k, v]) => (
        <div
          key={k}
          className={cn(
            "flex items-center justify-between gap-4 text-sm",
            dense ? "py-2" : "px-5 py-3",
          )}
        >
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right tabular">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ── Run B: guided, one step at a time ──────────────────────────────────

function GuidedRun({
  payslips,
  prev,
  steps,
  submittedAt,
  submittedBy,
}: {
  payslips: PayslipRow[];
  prev: PayslipRow[];
  steps: RunSummary["steps"];
  submittedAt: string | null;
  submittedBy: string | null;
}) {
  const session = useSession();
  const rows = useReviewRows(payslips, prev);
  const t = totalsOf(payslips);
  const [step, setStep] = useState(1);
  const states = flowStates(1);
  const meta = [
    "6 to check, 6 included",
    "Calculated 8 Dec, 15:20",
    "3 approvers, 1 done",
    "Payday Thu, 24 Dec",
  ];

  return (
    <div className="space-y-6">
      <RunTitle />
      <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <ol className={cn(CARD, "p-2")}>
            {FLOW.map((label, i) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left",
                    step === i ? "bg-magenta-soft/60" : "hover:bg-muted/50",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                      states[i] === "done" && "bg-primary text-primary-foreground",
                      states[i] === "current" && "border-2 border-primary text-primary",
                      states[i] === "todo" && "border text-muted-foreground",
                    )}
                  >
                    {states[i] === "done" ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    ) : (
                      i + 1
                    )}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block text-sm font-medium",
                        states[i] === "todo" && "text-muted-foreground",
                      )}
                    >
                      {titleNode(label)}
                    </span>
                    <span className="block truncate text-[12px] text-muted-foreground">
                      {meta[i]}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <dl className={cn(CARD, "divide-y px-4")}>
            {(
              [
                ["Employees", num(t.headcount)],
                ["Net pay", idrShort(t.net)],
                ["Employer cost", idrShort(t.employerCost)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between py-2.5 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium tabular">{v}</dd>
              </div>
            ))}
          </dl>
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                {step + 1}. {FLOW[step]}
              </h2>
              <p className="text-sm text-muted-foreground">
                {
                  [
                    "Close what's still open so it lands in December.",
                    "Check flagged rows and add one-off bonuses or deductions.",
                    "The run is frozen while it waits; a rejection sends it back to review.",
                    "Transfer the money, then mark the run paid.",
                  ][step]
                }
              </p>
            </div>
            {step === 0 ? (
              <Button>
                <Calculator /> Calculate
              </Button>
            ) : step === 1 ? (
              <div className="flex gap-2">
                <Button variant="outline">
                  <Calculator /> Recalculate
                </Button>
                <Button onClick={() => setStep(2)}>
                  <Send /> Submit for approval
                </Button>
              </div>
            ) : step === 2 ? (
              <div className="flex gap-2">
                <Button variant="outline" className="text-danger hover:text-danger">
                  <X /> Reject
                </Button>
                <Button>
                  <Check /> Approve
                </Button>
              </div>
            ) : null}
          </div>

          {step === 0 ? (
            <div className={cn(CARD, "p-5")}>
              <Checklist />
            </div>
          ) : step === 1 ? (
            <ReviewTable rows={rows} split />
          ) : step === 2 ? (
            <div className={cn(CARD, "p-5")}>
              <ApprovalSteps
                steps={steps}
                submittedAt={submittedAt ?? undefined}
                submittedById={submittedBy ?? undefined}
                me={session.employee.id}
              />
            </div>
          ) : (
            <div className={cn(CARD, "max-w-xl p-5")}>
              <PayStep net={t.net} count={t.headcount} />
            </div>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              Next: {FLOW[step + 1]} <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ── Run C: review table + summary panel with the next action ───────────

function HybridRun({ payslips, prev }: { payslips: PayslipRow[]; prev: PayslipRow[] }) {
  const rows = useReviewRows(payslips, prev);
  const t = totalsOf(payslips);
  const [step, setStep] = useState(1);
  const flagged = rows.filter((r) => r.flags.length);
  const big = rows.filter((r) => r.flags.includes("Big change")).length;
  const states = flowStates(1);

  return (
    <div className="space-y-6">
      <RunTitle />
      <ol className={cn(CARD, "grid grid-cols-4 divide-x")}>
        {FLOW.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={cn(
                "flex w-full items-center gap-2.5 px-4 py-3 text-left",
                step === i ? "bg-magenta-soft/50" : "hover:bg-muted/40",
                i === 0 && "rounded-l-xl",
                i === 3 && "rounded-r-xl",
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                  states[i] === "done" && "bg-primary text-primary-foreground",
                  states[i] === "current" && "border-2 border-primary text-primary",
                  states[i] === "todo" && "border text-muted-foreground",
                )}
              >
                {states[i] === "done" ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span
                className={cn(
                  "truncate text-sm font-medium",
                  states[i] === "todo" && "text-muted-foreground",
                )}
              >
                {titleNode(label)}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="min-w-0">
          {step === 0 ? (
            <div className={cn(CARD, "p-5")}>
              <Checklist />
            </div>
          ) : (
            <ReviewTable rows={rows} />
          )}
        </div>

        <aside className={cn(CARD, "sticky top-20 space-y-5 p-5")}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">{FLOW[step]}</p>
              <FlowBadge
                f={
                  step === 3
                    ? { label: "Ready to pay", tone: "success", step: 3, action: "" }
                    : step === 2
                      ? {
                          label: "Waiting for approval",
                          tone: "warning",
                          dot: true,
                          step: 2,
                          action: "",
                        }
                      : { label: "Ready to review", tone: "info", step: 1, action: "" }
                }
              />
            </div>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {plural(t.headcount, "employee")}, calculated {fmtDateTime("2026-12-08T15:20:00")}
            </p>
          </div>

          <SummaryList payslips={payslips} dense />

          {step === 3 ? (
            <PayStep net={t.net} count={t.headcount} />
          ) : (
            <>
              <ul className="space-y-2 text-sm">
                <li className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Flagged rows</span>
                  <span className="tabular">{num(flagged.length)}</span>
                </li>
                <li className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Changed 25% or more vs Nov</span>
                  <span className="tabular">{num(big)}</span>
                </li>
                <li className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Joiners and leavers</span>
                  <span className="tabular">
                    {num(t.joiners)} and {num(t.leavers)}
                  </span>
                </li>
              </ul>
              {step === 2 ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" className="text-danger hover:text-danger">
                    <X /> Reject
                  </Button>
                  <Button>
                    <Check /> Approve
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline">
                    <Calculator /> Recalculate
                  </Button>
                  <Button onClick={() => setStep(2)}>
                    <Send /> Submit
                  </Button>
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
