import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Landmark,
  Plus,
  ThumbsDown,
  ThumbsUp,
  Wallet,
} from "lucide-react";
import { PageHeader, Panel, Metric, DetailList, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { invalidate, useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { fmtDate, fmtDateTime, fmtMonth, idr, idrShort, num, pct, plural } from "@/lib/format";
import {
  MAX_INSTALLMENT_SHARE,
  createLoan,
  decideLoanRequest,
  getLoan,
  listLoans,
  loanPolicies,
  loanStartMonth,
  previewSchedule,
  settleLoanEarly,
  terminateLoan,
  type LoanRow,
} from "@/lib/api/finance";
import {
  ApprovalChain,
  EmployeePicker,
  Field,
  MoneyInput,
  PayrollStatus,
  withToast,
} from "@/components/payroll/common";
import { DecisionDialog } from "@/components/payroll/decision-dialog";
import { ReasonDialog } from "@/components/finance/shared";
import { employeeById } from "@/mocks/data/employees";
import { monthKey } from "@/mocks/dates";

export const Route = createFileRoute("/_app/finance/loans")({
  component: Page,
});

const STATUSES = ["Pending", "Active", "Paid off", "Rejected", "Terminated"] as const;
const statusLabel = (s: string) => (s === "Pending" ? "Waiting approval" : s);

function Page() {
  const scope = useScope();
  const actor = useSession().employee.id;
  const list = useApi(() => listLoans(), []);
  const rows = useMemo(
    () => (list.data ? scope.byEmployee(list.data) : undefined),
    [list.data, scope],
  );
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ row: LoanRow; d: "approved" | "rejected" } | null>(
    null,
  );

  const active = (rows ?? []).filter((r) => r.status === "Active");
  const pending = (rows ?? []).filter((r) => r.status === "Pending");
  const thisMonth = monthKey(0);
  const deductThisMonth = active.reduce(
    (s, r) => s + (r.nextInstallment?.month === thisMonth ? r.nextInstallment.total : 0),
    0,
  );

  const columns: Column<LoanRow>[] = [
    {
      key: "code",
      header: "Loan",
      cell: (r) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-foreground">{r.code}</p>
          <p className="text-xs text-muted-foreground">{r.policyName}</p>
        </div>
      ),
      sort: (r) => r.submittedAt,
      csv: (r) => r.code,
    },
    {
      key: "emp",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[12rem]",
    },
    {
      key: "principal",
      header: "Principal",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.principal),
      sort: (r) => r.principal,
    },
    {
      key: "inst",
      header: "Monthly",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.monthlyInstallment),
      sort: (r) => r.monthlyInstallment,
      hideOnMobile: true,
    },
    {
      key: "progress",
      header: "Repaid",
      cell: (r) => (
        <div className="min-w-[8rem]">
          <div className="flex justify-between text-xs">
            <span className="text-foreground">
              {num(r.paidCount)} of {num(r.tenor)}
            </span>
            <span className="text-muted-foreground">
              {r.endMonth ? `to ${fmtMonth(r.endMonth)}` : ""}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-plum"
              style={{ width: `${(r.paidCount / r.tenor) * 100}%` }}
            />
          </div>
        </div>
      ),
      sort: (r) => r.paidCount / r.tenor,
      csv: (r) => `${r.paidCount}/${r.tenor}`,
      hideOnMobile: true,
    },
    {
      key: "remaining",
      header: "Remaining",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => (
        <span className="font-medium text-foreground">
          {r.status === "Active" ? idr(r.remaining) : "-"}
        </span>
      ),
      sort: (r) => r.remaining,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <PayrollStatus status={statusLabel(r.status)} />,
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
    {
      key: "act",
      header: "",
      cell: (r) =>
        r.status === "Pending" ? (
          <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Reject"
              onClick={() => setDecision({ row: r, d: "rejected" })}
            >
              <ThumbsDown />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-success"
              aria-label="Approve"
              onClick={() => setDecision({ row: r, d: "approved" })}
            >
              <ThumbsUp />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Employee loans"
        description="Loans repaid in monthly installments deducted through payroll. Installments are capped at 30% of basic salary."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New loan
          </Button>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Active loans"
          icon={Landmark}
          value={num(active.length)}
          foot={idr(active.reduce((s, r) => s + r.principal, 0)) + " lent"}
        />
        <Metric
          label="Outstanding balance"
          icon={Wallet}
          tone="brand"
          value={idrShort(active.reduce((s, r) => s + r.remaining, 0))}
          foot="Principal and interest still to deduct"
        />
        <Metric
          label={`Deducted in ${fmtMonth(thisMonth)}`}
          icon={CalendarClock}
          value={idrShort(deductThisMonth)}
          foot="Installments in this month's payroll"
        />
        <Metric
          label="Waiting approval"
          icon={Clock}
          tone={pending.length ? "warning" : undefined}
          value={num(pending.length)}
          foot={idr(pending.reduce((s, r) => s + r.principal, 0))}
        />
      </div>
      <Panel flush>
        <DataTable
          rows={rows}
          loading={list.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => setViewing(r.id)}
          searchText={(r) => `${r.code} ${employeeById(r.employeeId)?.fullName} ${r.purpose}`}
          searchPlaceholder="Search loan, employee or purpose"
          filters={[
            {
              key: "status",
              label: "Statuses",
              options: STATUSES.map((s) => ({ value: s, label: statusLabel(s) })),
              match: (r, v) => r.status === v,
            },
            {
              key: "policy",
              label: "Loan types",
              options: loanPolicies.map((p) => ({ value: p.id, label: p.name })),
              match: (r, v) => r.policyId === v,
            },
          ]}
          initialSort={{ key: "code", dir: "desc" }}
          exportName="employee-loans"
          emptyTitle="No loans"
        />
      </Panel>

      <LoanSheet
        id={viewing}
        onOpenChange={(v) => !v && setViewing(null)}
        onDecide={(row, d) => setDecision({ row, d })}
      />
      <NewLoanDialog open={creating} onOpenChange={setCreating} />
      <DecisionDialog
        open={!!decision}
        onOpenChange={(v) => !v && setDecision(null)}
        decision={decision?.d ?? "approved"}
        subject={decision ? `${decision.row.code}, ${idr(decision.row.principal)}` : ""}
        onConfirm={async (note) =>
          (
            await withToast(
              decideLoanRequest(decision!.row.id, actor, decision!.d, note).then(() =>
                invalidate(),
              ),
              decision!.d === "approved" ? "Loan approved" : "Loan rejected",
            )
          ).ok
        }
      />
    </>
  );
}

function LoanSheet({
  id,
  onOpenChange,
  onDecide,
}: {
  id: string | null;
  onOpenChange: (v: boolean) => void;
  onDecide: (row: LoanRow, d: "approved" | "rejected") => void;
}) {
  const d = useApi(() => (id ? getLoan(id) : Promise.resolve(null)), [id]);
  const [action, setAction] = useState<"settle" | "terminate" | null>(null);
  const l = d.data && d.data.id === id ? d.data : null;
  return (
    <>
      <Sheet open={!!id} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {!l ? (
            <LoadingBlock />
          ) : (
            <>
              <SheetHeader>
                <SheetTitle className="flex flex-wrap items-center gap-2">
                  {l.code} <PayrollStatus status={statusLabel(l.status)} />
                </SheetTitle>
                <SheetDescription>
                  {l.policyName}, requested {fmtDateTime(l.submittedAt)}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-6 px-4 pb-6">
                <EmployeeCell employeeId={l.employeeId} />
                <div className="grid grid-cols-3 gap-3 text-sm">
                  <div className="rounded-lg border px-3 py-2.5">
                    <p className="text-xs text-muted-foreground">Principal</p>
                    <p className="font-semibold text-foreground">{idrShort(l.principal)}</p>
                  </div>
                  <div className="rounded-lg border px-3 py-2.5">
                    <p className="text-xs text-muted-foreground">Monthly</p>
                    <p className="font-semibold text-foreground">
                      {idrShort(l.monthlyInstallment)}
                    </p>
                  </div>
                  <div className="rounded-lg border px-3 py-2.5">
                    <p className="text-xs text-muted-foreground">Remaining</p>
                    <p className="font-semibold text-foreground">
                      {l.status === "Active" ? idrShort(l.remaining) : "-"}
                    </p>
                  </div>
                </div>
                <DetailList
                  items={[
                    { label: "Purpose", value: l.purpose },
                    { label: "Tenor", value: `${plural(l.tenor, "month")}` },
                    {
                      label: "Interest",
                      value:
                        l.interestType === "None"
                          ? "Interest-free"
                          : `${pct(l.annualRate, 0)} flat a year, ${idr(l.totalInterest)} in total`,
                    },
                    {
                      label: "First deduction",
                      value: l.startMonth ? `${fmtMonth(l.startMonth)} payroll` : "After approval",
                    },
                    ...(l.closedNote
                      ? [
                          {
                            label: l.status === "Terminated" ? "Terminated" : "Settled early",
                            value: `${l.closedNote}${l.closedFrom ? ` (from ${fmtMonth(l.closedFrom)})` : ""}`,
                          },
                        ]
                      : []),
                  ]}
                />
                {l.status !== "Pending" && l.status !== "Rejected" ? (
                  <a
                    href={l.agreementPath}
                    className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted"
                  >
                    <FileText className="h-4 w-4 text-muted-foreground" /> Loan agreement (PDF)
                  </a>
                ) : null}
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">
                    Installment schedule
                  </h3>
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">No.</th>
                          <th className="px-3 py-2 text-left font-medium">Payroll</th>
                          <th className="px-3 py-2 text-right font-medium">Installment</th>
                          <th className="px-3 py-2 text-right font-medium">Balance after</th>
                          <th className="px-3 py-2 text-left font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {l.schedule.map((s) => (
                          <tr key={s.no}>
                            <td className="px-3 py-2 tabular-nums text-muted-foreground">{s.no}</td>
                            <td className="whitespace-nowrap px-3 py-2">{fmtMonth(s.month)}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                              {idr(s.total)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground">
                              {idr(s.balanceAfter)}
                            </td>
                            <td className="px-3 py-2">
                              <PayrollStatus status={s.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-foreground">Approval</h3>
                  <ApprovalChain steps={l.steps} roles={[]} />
                </div>
                <div className="flex flex-wrap gap-2 border-t pt-4">
                  {l.status === "Pending" ? (
                    <>
                      <Button onClick={() => onDecide(l, "approved")}>
                        <ThumbsUp /> Approve
                      </Button>
                      <Button variant="outline" onClick={() => onDecide(l, "rejected")}>
                        <ThumbsDown /> Reject
                      </Button>
                    </>
                  ) : null}
                  {l.status === "Active" ? (
                    <>
                      <Button variant="outline" onClick={() => setAction("settle")}>
                        <CheckCircle2 /> Settle early
                      </Button>
                      <Button
                        variant="ghost"
                        className="ml-auto text-danger"
                        onClick={() => setAction("terminate")}
                      >
                        <Ban /> Terminate
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      {l ? (
        <>
          <ReasonDialog
            open={action === "settle"}
            onOpenChange={(v) => !v && setAction(null)}
            title="Settle loan early?"
            description={`${employeeById(l.employeeId)?.fullName} repays the remaining ${idr(l.remaining)}. Payroll stops deducting from the next open payroll.`}
            label="Note"
            required={false}
            confirmLabel="Settle loan"
            onConfirm={async (note) =>
              (
                await withToast(
                  settleLoanEarly(l.id, note).then(() => invalidate()),
                  "Loan settled",
                )
              ).ok
            }
          />
          <ReasonDialog
            open={action === "terminate"}
            onOpenChange={(v) => !v && setAction(null)}
            title="Terminate loan?"
            description="Remaining installments are cancelled. Use this when the balance is written off or recovered through final settlement."
            confirmLabel="Terminate loan"
            destructive
            onConfirm={async (note) =>
              (
                await withToast(
                  terminateLoan(l.id, note).then(() => invalidate()),
                  "Loan terminated",
                )
              ).ok
            }
          />
        </>
      ) : null}
    </>
  );
}

function NewLoanDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const scope = useScope();
  const [employeeId, setEmployeeId] = useState("");
  const [policyId, setPolicyId] = useState("lp-employee");
  const [principal, setPrincipal] = useState<number | "">("");
  const [tenor, setTenor] = useState("12");
  const [purpose, setPurpose] = useState("");
  const [tried, setTried] = useState(false);
  const create = useMutation(createLoan);
  const loans = useApi(() => listLoans(), []);

  useEffect(() => {
    if (open) {
      setEmployeeId("");
      setPolicyId("lp-employee");
      setPrincipal("");
      setTenor("12");
      setPurpose("");
      setTried(false);
    }
  }, [open]);

  const policy = loanPolicies.find((p) => p.id === policyId)!;
  useEffect(() => {
    const t = Number(tenor);
    if (t < policy.minTenor || t > policy.maxTenor)
      setTenor(String(Math.min(policy.maxTenor, Math.max(policy.minTenor, 12))));
  }, [policy, tenor]);

  const e = employeeById(employeeId);
  const start = employeeId ? loanStartMonth(employeeId) : monthKey(0);
  const schedule = previewSchedule(policyId, Number(principal) || 0, Number(tenor), start);
  const monthly = schedule[0]?.total ?? 0;
  const existing = (loans.data ?? [])
    .filter((l) => l.employeeId === employeeId && (l.status === "Active" || l.status === "Pending"))
    .reduce((s, l) => s + l.monthlyInstallment, 0);
  const cap = e ? e.basicSalary * MAX_INSTALLMENT_SHARE : 0;
  const overCap = !!e && monthly > 0 && existing + monthly > cap;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New loan</DialogTitle>
          <DialogDescription>
            Approved by the employee's manager, HC and finance. Installments start with the next
            open payroll.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Employee" error={tried && !employeeId ? "Choose an employee." : null}>
            <EmployeePicker
              value={employeeId}
              onChange={setEmployeeId}
              filter={(x) => scope.visibleEmployee(x)}
              invalid={tried && !employeeId}
            />
          </Field>
          <Field label="Loan type" hint={policy.description}>
            <Select value={policyId} onValueChange={setPolicyId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {loanPolicies.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}, up to {idrShort(p.maxAmount)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Amount"
              htmlFor="loan-amt"
              error={
                tried && !principal
                  ? "Enter the amount."
                  : typeof principal === "number" && principal > policy.maxAmount
                    ? `Maximum ${idr(policy.maxAmount)}.`
                    : null
              }
            >
              <MoneyInput
                id="loan-amt"
                value={principal}
                onChange={setPrincipal}
                invalid={
                  (tried && !principal) ||
                  (typeof principal === "number" && principal > policy.maxAmount)
                }
              />
            </Field>
            <Field label="Tenor">
              <Select value={tenor} onValueChange={setTenor}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(
                    { length: policy.maxTenor - policy.minTenor + 1 },
                    (_, i) => policy.minTenor + i,
                  ).map((t) => (
                    <SelectItem key={t} value={String(t)}>
                      {plural(t, "month")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field
            label="Purpose"
            htmlFor="loan-purpose"
            error={tried && !purpose.trim() ? "Enter the purpose." : null}
          >
            <Textarea
              id="loan-purpose"
              rows={2}
              value={purpose}
              onChange={(x) => setPurpose(x.target.value)}
            />
          </Field>
          {monthly > 0 ? (
            <div className="space-y-2 rounded-lg border bg-muted/30 px-4 py-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Monthly installment</span>
                <span className="font-semibold text-foreground">{idr(monthly)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Schedule</span>
                <span className="text-foreground">
                  {fmtMonth(schedule[0]!.month)} to {fmtMonth(schedule[schedule.length - 1]!.month)}
                </span>
              </div>
              {policy.interestType === "Flat" ? (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    Total interest ({pct(policy.annualRate, 0)} flat)
                  </span>
                  <span className="text-foreground">
                    {idr(schedule.reduce((s, x) => s + x.interest, 0))}
                  </span>
                </div>
              ) : null}
              {e ? (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Installments vs 30% cap</span>
                  <span className={overCap ? "font-medium text-danger" : "text-foreground"}>
                    {idr(existing + monthly)} of {idr(cap)}
                  </span>
                </div>
              ) : null}
              {overCap ? (
                <p className="text-xs text-danger">
                  Over the cap. Lower the amount or choose a longer tenor.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={create.pending}
            onClick={async () => {
              setTried(true);
              if (!employeeId || !principal || !purpose.trim()) return;
              const r = await withToast(
                create.run({
                  employeeId,
                  policyId,
                  principal: Number(principal),
                  tenor: Number(tenor),
                  purpose,
                }),
                (x) => `${x.code} submitted for approval`,
              );
              if (r.ok) onOpenChange(false);
            }}
          >
            {create.pending ? "Submitting" : "Submit loan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
