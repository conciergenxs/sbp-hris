import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Plus } from "lucide-react";
import { PageHeader, Panel, Metric, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
import {
  BulkDecision,
  DetailSheet,
  FactList,
  ReasonDialog,
  RequestStatus,
  RowAction,
} from "@/components/finance/shared";
import { employeeById } from "@/mocks/data/employees";
import { monthKey } from "@/mocks/dates";

export const Route = createFileRoute("/_app/finance/loans")({
  component: Page,
});

const STATUSES = ["Pending", "Active", "Paid off", "Rejected", "Terminated"] as const;
const statusLabel = (s: string) => (s === "Pending" ? "Waiting approval" : s);

type View = "all" | "Pending" | "Active";

function Page() {
  const scope = useScope();
  const actor = useSession().employee.id;
  const list = useApi(() => listLoans(), []);
  const rows = useMemo(
    () => (list.data ? scope.byEmployee(list.data) : undefined),
    [list.data, scope],
  );
  const [view, setView] = useState<View>("all");
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  const active = (rows ?? []).filter((r) => r.status === "Active");
  const pending = (rows ?? []).filter((r) => r.status === "Pending");
  const thisMonth = monthKey(0);
  const deductThisMonth = active.reduce(
    (s, r) => s + (r.nextInstallment?.month === thisMonth ? r.nextInstallment.total : 0),
    0,
  );
  const shown = useMemo(
    () => (view === "all" ? rows : rows?.filter((r) => r.status === view)),
    [rows, view],
  );
  const toggle = (v: View) => setView((x) => (x === v ? "all" : v));

  const columns: Column<LoanRow>[] = [
    {
      key: "code",
      header: "Loan",
      cell: (r) => <span className="font-medium text-foreground">{r.code}</span>,
      sort: (r) => r.submittedAt,
      csv: (r) => r.code,
    },
    {
      key: "emp",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    {
      key: "principal",
      header: "Principal",
      align: "right",
      cell: (r) => idr(r.principal),
      sort: (r) => r.principal,
      hideOnMobile: true,
    },
    {
      key: "inst",
      header: "Monthly",
      align: "right",
      cell: (r) => idr(r.monthlyInstallment),
      sort: (r) => r.monthlyInstallment,
      hideOnMobile: true,
    },
    {
      key: "progress",
      header: "Repaid",
      align: "right",
      cell: (r) => (
        <span className="text-foreground">
          {num(r.paidCount)} <span className="text-muted-foreground">of {num(r.tenor)}</span>
        </span>
      ),
      sort: (r) => r.paidCount / r.tenor,
      csv: (r) => `${r.paidCount}/${r.tenor}`,
      hideOnMobile: true,
    },
    {
      key: "remaining",
      header: "Remaining",
      align: "right",
      cell: (r) =>
        r.status === "Active" ? idr(r.remaining) : <span className="text-muted-foreground">-</span>,
      sort: (r) => r.remaining,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <RequestStatus status={r.status} />,
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) =>
        r.status === "Pending" ? (
          <RowAction onClick={() => setViewing(r.id)}>Review</RowAction>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Employee loans"
        description="Repaid through payroll. Installments are capped at 30% of basic salary."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New loan
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Waiting approval"
          tone={pending.length ? "warning" : undefined}
          value={num(pending.length)}
          foot={idr(pending.reduce((s, r) => s + r.principal, 0))}
          onClick={() => toggle("Pending")}
          active={view === "Pending"}
        />
        <Metric
          label="Active loans"
          value={num(active.length)}
          foot={`${idr(active.reduce((s, r) => s + r.remaining, 0))} outstanding`}
          onClick={() => toggle("Active")}
          active={view === "Active"}
        />
        <Metric
          label={`Deducted in ${fmtMonth(thisMonth)}`}
          value={idrShort(deductThisMonth)}
          foot="This month's payroll"
        />
      </div>
      <Panel flush>
        <DataTable
          rows={shown}
          loading={list.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => setViewing(r.id)}
          selectable
          bulkActions={(sel, clear) => (
            <BulkDecision
              selected={sel}
              clear={clear}
              noun={["loan", "loans"]}
              decide={(r, d, note) => decideLoanRequest(r.id, actor, d, note)}
            />
          )}
          searchText={(r) => `${r.code} ${employeeById(r.employeeId)?.fullName} ${r.purpose}`}
          searchPlaceholder="Search loans"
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
        onDecided={(id) => {
          const next = pending.find((r) => r.id !== id);
          setViewing(next ? next.id : null);
        }}
      />
      <NewLoanDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

function LoanSheet({
  id,
  onOpenChange,
  onDecided,
}: {
  id: string | null;
  onOpenChange: (v: boolean) => void;
  onDecided: (id: string) => void;
}) {
  const actor = useSession().employee.id;
  const d = useApi(() => (id ? getLoan(id) : Promise.resolve(null)), [id]);
  const [action, setAction] = useState<"settle" | "terminate" | "reject" | null>(null);
  const [busy, setBusy] = useState(false);
  const l = d.data && d.data.id === id ? d.data : null;
  const approve = async () => {
    if (!l) return;
    setBusy(true);
    const res = await withToast(
      decideLoanRequest(l.id, actor, "approved").then(() => invalidate()),
      `${l.code} approved`,
    );
    setBusy(false);
    if (res.ok) onDecided(l.id);
  };
  return (
    <>
      <DetailSheet
        open={!!id}
        onOpenChange={onOpenChange}
        wide
        title={l?.code ?? "Loan"}
        status={l ? <RequestStatus status={l.status} /> : null}
        description={l ? `${l.policyName}, requested ${fmtDateTime(l.submittedAt)}` : null}
        primary={
          l?.status === "Pending" ? (
            <Button onClick={approve} disabled={busy}>
              <Check /> {busy ? "Approving" : "Approve"}
            </Button>
          ) : l?.status === "Active" ? (
            <Button variant="outline" onClick={() => setAction("settle")}>
              Settle early
            </Button>
          ) : null
        }
        secondary={
          l?.status === "Pending" ? (
            <Button variant="outline" onClick={() => setAction("reject")} disabled={busy}>
              Reject
            </Button>
          ) : null
        }
        menu={[
          l?.status === "Active" && {
            label: "Terminate loan",
            destructive: true,
            onSelect: () => setAction("terminate"),
          },
          l &&
            l.status !== "Pending" &&
            l.status !== "Rejected" && { label: "Loan agreement (PDF)", href: l.agreementPath },
        ]}
      >
        {!l ? (
          <LoadingBlock />
        ) : (
          <>
            <EmployeeCell employeeId={l.employeeId} size={36} />
            <dl className="grid grid-cols-3 divide-x rounded-lg border">
              {[
                ["Principal", idr(l.principal)],
                ["Monthly", idr(l.monthlyInstallment)],
                ["Remaining", l.status === "Active" ? idr(l.remaining) : "-"],
              ].map(([label, value]) => (
                <div key={label} className="px-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 text-sm font-medium text-foreground tabular">{value}</dd>
                </div>
              ))}
            </dl>
            <FactList
              items={[
                { label: "Purpose", value: l.purpose },
                { label: "Tenor", value: plural(l.tenor, "month") },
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
            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">Installments</h3>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="h-9 px-3 text-left font-medium">No.</th>
                      <th className="h-9 px-3 text-left font-medium">Payroll</th>
                      <th className="h-9 px-3 text-right font-medium">Installment</th>
                      <th className="h-9 px-3 text-right font-medium">Balance after</th>
                      <th className="h-9 px-3 text-left font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {l.schedule.map((s) => (
                      <tr key={s.no}>
                        <td className="h-10 px-3 tabular text-muted-foreground">{s.no}</td>
                        <td className="h-10 whitespace-nowrap px-3">{fmtMonth(s.month)}</td>
                        <td className="h-10 whitespace-nowrap px-3 text-right tabular">
                          {idr(s.total)}
                        </td>
                        <td className="h-10 whitespace-nowrap px-3 text-right tabular text-muted-foreground">
                          {idr(s.balanceAfter)}
                        </td>
                        <td className="h-10 whitespace-nowrap px-3">
                          {["Deducted", "Scheduled", "Cancelled", "Settled early"].includes(
                            s.status,
                          ) ? (
                            <span className="text-muted-foreground">{s.status}</span>
                          ) : (
                            <PayrollStatus status={s.status} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section>
              <h3 className="mb-3 text-sm font-semibold text-foreground">Approval</h3>
              <ApprovalChain steps={l.steps} roles={[]} />
            </section>
          </>
        )}
      </DetailSheet>
      {l ? (
        <>
          <ReasonDialog
            open={action === "reject"}
            onOpenChange={(v) => !v && setAction(null)}
            title={`Reject ${l.code}?`}
            description={`${employeeById(l.employeeId)?.fullName} sees this reason.`}
            confirmLabel="Reject loan"
            destructive
            onConfirm={async (note) => {
              const res = await withToast(
                decideLoanRequest(l.id, actor, "rejected", note).then(() => invalidate()),
                `${l.code} rejected`,
              );
              if (res.ok) onDecided(l.id);
              return res.ok;
            }}
          />
          <ReasonDialog
            open={action === "settle"}
            onOpenChange={(v) => !v && setAction(null)}
            title={`Settle ${l.code} early?`}
            description={`${employeeById(l.employeeId)?.fullName} repays the remaining ${idr(l.remaining)}. Payroll stops deducting from the next open run.`}
            label="Note"
            required={false}
            confirmLabel="Settle loan"
            onConfirm={async (note) =>
              (
                await withToast(
                  settleLoanEarly(l.id, note).then(() => invalidate()),
                  `${l.code} settled`,
                )
              ).ok
            }
          />
          <ReasonDialog
            open={action === "terminate"}
            onOpenChange={(v) => !v && setAction(null)}
            title={`Terminate ${l.code}?`}
            description="Remaining installments are cancelled."
            confirmLabel="Terminate loan"
            destructive
            onConfirm={async (note) =>
              (
                await withToast(
                  terminateLoan(l.id, note).then(() => invalidate()),
                  `${l.code} terminated`,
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
