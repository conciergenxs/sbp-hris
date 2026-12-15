import { SelfRequester } from "@/components/app/self-requester";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { loanTypes, requestError, submitLoan } from "@/lib/api/app-requests";
import { translate } from "@/lib/app/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { Check, FileText, Plus, X } from "lucide-react";
import { PageHeader, Metric, LoadingBlock, Segmented } from "@/components/app/page";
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
import {
  fmtDate,
  fmtDateTime,
  fmtMonth,
  fmtRelative,
  idr,
  idrShort,
  num,
  pct,
  plural,
} from "@/lib/format";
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
import { Field, MoneyInput, withToast } from "@/components/payroll/common";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { SheetActions } from "@/components/app/sheet-actions";
import { StatusBadge } from "@/components/app/status-badge";
import { companyColumn, employeeCompanyFilter } from "@/components/app/company";
import { ApprovalSteps } from "@/components/employees/approval-steps";
import {
  Banner,
  DetailBody,
  DetailHeader,
  Facts,
  Section,
  StatGrid,
  type BannerTone,
} from "@/components/time/detail-sheet";
import { BulkDecision, ReasonDialog, RequestStatus } from "@/components/finance/shared";
import { employeeById } from "@/mocks/data/employees";
import { monthKey } from "@/mocks/dates";

export const Route = createFileRoute("/_app/finance/loans")({
  component: Page,
});

/** Installment state, as a badge like every other status column. */
function InstallmentBadge({ status }: { status: string }) {
  const tone =
    status === "Deducted"
      ? "success"
      : status === "In current run"
        ? "info"
        : status === "Cancelled"
          ? "danger"
          : "neutral";
  return <StatusBadge tone={tone}>{status}</StatusBadge>;
}

const STATUS_VIEWS = ["Pending", "Active", "Paid off", "Rejected", "Terminated"] as const;
type StatusView = (typeof STATUS_VIEWS)[number];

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

  const active = (rows ?? []).filter((r) => r.status === "Active");
  const pending = (rows ?? []).filter((r) => r.status === "Pending");
  const thisMonth = monthKey(0);
  const deducting = active.filter((r) => r.nextInstallment?.month === thisMonth);
  const deductThisMonth = deducting.reduce((s, r) => s + (r.nextInstallment?.total ?? 0), 0);

  // Status tabs; open on what needs a decision, as long as there is something to decide.
  const [view, setView] = useState<StatusView | null>(null);
  const statusView: StatusView = view ?? (rows && !pending.length ? "Active" : "Pending");
  const countOf = (v: StatusView) => (rows ?? []).filter((r) => r.status === v).length;
  const shown = rows?.filter((r) => r.status === statusView);
  const oldest = pending.reduce<string | null>(
    (o, r) => (!o || r.submittedAt < o ? r.submittedAt : o),
    null,
  );

  const columns: Column<LoanRow>[] = [
    {
      key: "emp",
      header: "Employee name",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "max-w-[200px]",
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId),
    {
      key: "policy",
      header: "Loan type",
      // The loan code is in the drawer header; the row stays one line.
      cell: (r) => <span className="whitespace-nowrap">{r.policyName}</span>,
      // Loan codes run in request order, so this sorts newest first by default.
      sort: (r) => r.submittedAt,
      csv: (r) => `${r.policyName} (${r.code})`,
    },
    {
      key: "principal",
      header: "Principal",
      align: "right",
      cell: (r) => <span className="whitespace-nowrap tabular">{idr(r.principal)}</span>,
      sort: (r) => r.principal,
      csv: (r) => r.principal,
    },
    ...(statusView === "Pending"
      ? [
          {
            key: "tenor",
            header: "Tenor",
            cell: (r: LoanRow) => (
              <span className="whitespace-nowrap">{plural(r.tenor, "month")}</span>
            ),
            sort: (r: LoanRow) => r.tenor,
            csv: (r: LoanRow) => r.tenor,
          },
          {
            key: "monthly",
            header: "Monthly installment",
            cell: (r: LoanRow) => (
              <span className="whitespace-nowrap tabular">{idr(r.monthlyInstallment)}</span>
            ),
            sort: (r: LoanRow) => r.monthlyInstallment,
            csv: (r: LoanRow) => r.monthlyInstallment,
          },
          {
            key: "requested",
            header: "Requested",
            icon: null,
            cell: (r: LoanRow) => (
              <span className="whitespace-nowrap" title={fmtDateTime(r.submittedAt)}>
                {fmtRelative(r.submittedAt)}
              </span>
            ),
            sort: (r: LoanRow) => r.submittedAt,
            csv: (r: LoanRow) => r.submittedAt.slice(0, 10),
          },
        ]
      : statusView === "Active"
        ? [
            {
              key: "remaining",
              header: "Remaining",
              cell: (r: LoanRow) => (
                <span className="whitespace-nowrap tabular">{idr(r.remaining)}</span>
              ),
              sort: (r: LoanRow) => r.remaining,
              csv: (r: LoanRow) => r.remaining,
            },
            {
              key: "paid",
              header: "Installments",
              icon: null,
              cell: (r: LoanRow) => (
                <span className="whitespace-nowrap tabular">
                  {num(r.paidCount)} of {num(r.tenor)} paid
                </span>
              ),
              sort: (r: LoanRow) => r.paidCount / Math.max(1, r.tenor),
              csv: (r: LoanRow) => `${r.paidCount}/${r.tenor}`,
            },
            {
              key: "until",
              header: "Until",
              cell: (r: LoanRow) => (
                <span className="whitespace-nowrap">{r.endMonth ? fmtMonth(r.endMonth) : "-"}</span>
              ),
              sort: (r: LoanRow) => r.endMonth ?? "",
              csv: (r: LoanRow) => r.endMonth ?? "",
            },
          ]
        : [
            {
              key: "tenor",
              header: "Tenor",
              cell: (r: LoanRow) => (
                <span className="whitespace-nowrap">{plural(r.tenor, "month")}</span>
              ),
              sort: (r: LoanRow) => r.tenor,
              csv: (r: LoanRow) => r.tenor,
            },
            {
              key: "requested",
              header: "Requested",
              icon: null,
              cell: (r: LoanRow) => (
                <span className="whitespace-nowrap">{fmtDate(r.submittedAt.slice(0, 10))}</span>
              ),
              sort: (r: LoanRow) => r.submittedAt,
              csv: (r: LoanRow) => r.submittedAt.slice(0, 10),
            },
          ]),
  ];

  return (
    <div>
      <PageHeader
        title="Loans"
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> Request loan
          </Button>
        }
      />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <Metric
            label="Waiting for approval"
            value={idrShort(pending.reduce((s, r) => s + r.principal, 0))}
            foot={oldest ? `Oldest from ${fmtRelative(oldest).toLowerCase()}` : "Nothing waiting"}
          />
          <Metric
            label="Outstanding"
            value={idrShort(active.reduce((s, r) => s + r.remaining, 0))}
            foot="Still to repay on active loans"
          />
          <Metric
            label={`Deducted in ${fmtMonth(thisMonth)}`}
            value={idrShort(deductThisMonth)}
            foot={`From ${plural(deducting.length, "employee")}' payroll`}
          />
        </div>
        <DataTable
          layout="detached"
          key={statusView}
          toolbarStart={
            <Segmented
              value={statusView}
              onChange={setView}
              options={STATUS_VIEWS.filter(
                (v) => v !== "Terminated" || countOf("Terminated") > 0,
              ).map((v) => ({
                value: v,
                label: v === "Pending" ? "Waiting for approval" : v,
                count: rows ? countOf(v) : undefined,
              }))}
            />
          }
          rows={shown}
          loading={list.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => setViewing(r.id)}
          selectable={statusView === "Pending"}
          bulkActions={(sel, clear) => (
            <BulkDecision
              selected={sel}
              clear={clear}
              noun={["loan", "loans"]}
              decide={(r, d, note) => decideLoanRequest(r.id, actor, d, note)}
            />
          )}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId} ${r.code} ${r.purpose}`;
          }}
          searchPlaceholder="Search name or ID"
          filters={[
            ...employeeCompanyFilter<LoanRow>(scope.entityIds),
            {
              key: "policy",
              label: "Loan types",
              options: loanPolicies.map((p) => ({ value: p.id, label: p.name })),
              match: (r, v) => r.policyId === v,
            },
          ]}
          initialSort={{ key: "policy", dir: "desc" }}
          exportName="employee-loans"
          emptyTitle="No loans"
        />
      </div>

      <LoanSheet
        id={viewing}
        rows={rows ?? []}
        onOpenChange={(v) => !v && setViewing(null)}
        onDecided={(id) => {
          const next = pending.find((r) => r.id !== id);
          setViewing(next ? next.id : null);
        }}
      />
      <NewLoanDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function LoanSheet({
  id,
  rows,
  onOpenChange,
  onDecided,
}: {
  id: string | null;
  rows: LoanRow[];
  onOpenChange: (v: boolean) => void;
  onDecided: (id: string) => void;
}) {
  const session = useSession();
  const actor = session.employee.id;
  const d = useApi(() => (id ? getLoan(id) : Promise.resolve(null)), [id]);
  const [action, setAction] = useState<"settle" | "terminate" | "reject" | null>(null);
  const [busy, setBusy] = useState(false);
  const l = d.data && d.data.id === id ? d.data : null;
  const e = employeeById(l?.employeeId);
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

  const others = l
    ? rows
        .filter((x) => x.employeeId === l.employeeId && x.id !== l.id)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    : [];
  const otherMonthly = others
    .filter((x) => x.status === "Active" || x.status === "Pending")
    .reduce((s, x) => s + x.monthlyInstallment, 0);
  const cap = e ? e.basicSalary * MAX_INSTALLMENT_SHARE : 0;
  const total = otherMonthly + (l?.monthlyInstallment ?? 0);

  const waitingFor = employeeById(
    l?.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId,
  );
  const mine = waitingFor?.id === actor || session.role.key === "super-admin";
  const rejectNote = l?.steps.find((x) => x.status === "rejected")?.note;
  const banner: { tone: BannerTone; text: string } | null = !l
    ? null
    : l.status === "Pending"
      ? mine
        ? { tone: "action", text: "Your approval is needed." }
        : { tone: "wait", text: `Waiting for ${waitingFor?.fullName ?? "the approver"}.` }
      : l.status === "Active"
        ? {
            tone: "info",
            text: `Repaid through payroll${l.endMonth ? ` until ${fmtMonth(l.endMonth)}` : ""}. ${plural(l.tenor - l.paidCount, "installment")} left.`,
          }
        : l.status === "Paid off"
          ? {
              tone: "done",
              text: l.closedNote
                ? `Settled early: ${l.closedNote}`
                : `Paid off${l.endMonth ? ` in ${fmtMonth(l.endMonth)}` : ""}.`,
            }
          : l.status === "Rejected"
            ? { tone: "bad", text: `Rejected${rejectNote ? `: ${rejectNote}` : "."}` }
            : {
                tone: "off",
                text: `Terminated${l.closedNote ? `: ${l.closedNote}` : "."} Remaining installments cancelled.`,
              };

  return (
    <>
      <Sheet open={!!id} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {!l || !e || !banner ? (
            <LoadingBlock />
          ) : (
            <>
              <DetailHeader
                employeeId={l.employeeId}
                badges={
                  <>
                    <RequestStatus status={l.status} />
                    <span className="text-[13px] text-muted-foreground">
                      {l.policyName}, {l.code}
                    </span>
                  </>
                }
              />
              <DetailBody>
                <Banner tone={banner.tone}>{banner.text}</Banner>

                <Facts
                  items={[
                    {
                      label: "Principal",
                      value: <span className="font-semibold tabular">{idr(l.principal)}</span>,
                    },
                    { label: "Monthly installment", value: idr(l.monthlyInstallment) },
                    { label: "Tenor", value: plural(l.tenor, "month") },
                    {
                      label: "Interest",
                      value:
                        l.interestType === "None"
                          ? "Interest-free"
                          : `${pct(l.annualRate, 0)} flat a year, ${idr(l.totalInterest)} total`,
                    },
                    {
                      label: "Repayment",
                      value: l.startMonth
                        ? `${fmtMonth(l.startMonth)} to ${fmtMonth(l.schedule[l.schedule.length - 1]?.month ?? l.startMonth)}`
                        : "Starts with the next open payroll",
                    },
                    { label: "Requested", value: fmtDateTime(l.submittedAt) },
                    { label: "Purpose", value: l.purpose, wide: true },
                    ...(l.status !== "Pending" && l.status !== "Rejected"
                      ? [
                          {
                            label: "Agreement",
                            value: (
                              <a
                                href={l.agreementPath}
                                className="inline-flex items-center gap-1 text-primary hover:underline"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                Loan agreement (PDF)
                              </a>
                            ),
                            wide: true,
                          },
                        ]
                      : []),
                  ]}
                />

                {l.status === "Pending" ? (
                  <Section
                    title="Affordability"
                    aside="Installments are capped at 30% of basic salary"
                  >
                    <StatGrid
                      columns={3}
                      items={[
                        {
                          label: "All installments",
                          value: idrShort(total),
                          foot: `Cap ${idrShort(cap)}`,
                          tone: total > cap ? "danger" : undefined,
                        },
                        {
                          label: "Share of salary",
                          value: e.basicSalary ? pct((total / e.basicSalary) * 100, 0) : "-",
                          foot: total > cap ? "Over the cap" : "Within the cap",
                          tone: total > cap ? "danger" : undefined,
                        },
                        {
                          label: "Other loans",
                          value: num(
                            others.filter((x) => x.status === "Active" || x.status === "Pending")
                              .length,
                          ),
                          foot: otherMonthly ? `${idrShort(otherMonthly)} a month` : "None running",
                        },
                      ]}
                    />
                  </Section>
                ) : l.status === "Active" ? (
                  <Section title="Repayment progress">
                    <StatGrid
                      columns={3}
                      items={[
                        {
                          label: "Paid",
                          value: `${num(l.paidCount)} of ${num(l.tenor)}`,
                          foot: `${idrShort(l.paidPrincipal)} principal`,
                        },
                        { label: "Remaining", value: idrShort(l.remaining), foot: "Principal" },
                        {
                          label: "Next deduction",
                          value: l.nextInstallment ? idrShort(l.nextInstallment.total) : "-",
                          foot: l.nextInstallment
                            ? `${fmtMonth(l.nextInstallment.month)} payroll`
                            : "None scheduled",
                        },
                      ]}
                    />
                  </Section>
                ) : null}

                <Section title="Installments" aside={plural(l.schedule.length, "month")}>
                  <div className="overflow-hidden rounded-lg border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40 text-[12px] text-muted-foreground">
                        <tr className="border-b">
                          <th className="h-9 px-4 text-left font-medium">Payroll</th>
                          <th className="h-9 px-3 font-medium">Installment</th>
                          <th className="h-9 px-3 font-medium">Balance After</th>
                          <th className="h-9 px-4 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {l.schedule.map((s) => (
                          <tr key={s.no}>
                            <td className="h-10 whitespace-nowrap px-4">
                              <span className="mr-2 text-muted-foreground tabular">{s.no}.</span>
                              {fmtMonth(s.month)}
                            </td>
                            <td className="h-10 whitespace-nowrap px-3 tabular">{idr(s.total)}</td>
                            <td className="h-10 whitespace-nowrap px-3 tabular text-muted-foreground">
                              {idr(s.balanceAfter)}
                            </td>
                            <td className="h-10 whitespace-nowrap px-4">
                              <InstallmentBadge status={s.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Section>

                {others.length ? (
                  <Section title="Loan history" aside={plural(others.length, "other loan")}>
                    <ul className="divide-y rounded-lg border">
                      {others.slice(0, 5).map((x) => (
                        <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                          <span className="w-24 shrink-0 tabular">{fmtDate(x.submittedAt)}</span>
                          <span className="min-w-0 flex-1 truncate text-muted-foreground">
                            {x.policyName}, {idr(x.principal)}
                          </span>
                          <RequestStatus status={x.status} />
                        </li>
                      ))}
                    </ul>
                  </Section>
                ) : null}

                <Section title="Approval">
                  <ApprovalSteps
                    steps={l.steps}
                    submittedAt={l.submittedAt}
                    submittedById={l.employeeId}
                    me={actor}
                  />
                </Section>
              </DetailBody>
              {l.status === "Pending" ? (
                <SheetActions>
                  <Button
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => setAction("reject")}
                    disabled={busy}
                  >
                    <X /> Reject
                  </Button>
                  <Button onClick={approve} disabled={busy}>
                    <Check /> {busy ? "Approving" : "Approve"}
                  </Button>
                </SheetActions>
              ) : l.status === "Active" ? (
                <SheetActions>
                  <Button
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => setAction("terminate")}
                  >
                    Terminate
                  </Button>
                  <Button onClick={() => setAction("settle")}>Settle early</Button>
                </SheetActions>
              ) : null}
            </>
          )}
        </SheetContent>
      </Sheet>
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

/** A sensible first tenor per loan type, like the app. */
const DEFAULT_TENOR: Record<string, number> = {
  "lp-employee": 12,
  "lp-emergency": 3,
  "lp-vehicle": 24,
};

function NewLoanDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  // Dashboard requests are always for the person signed in.
  const employeeId = useSession().employee.id;
  // The same types as the app, with service length deciding which can be picked.
  const types = useMemo(() => loanTypes(employeeId), [employeeId]);
  const firstType = types.find((x) => x.eligible)?.id ?? "lp-employee";
  const [policyId, setPolicyId] = useState(firstType);
  const [principal, setPrincipal] = useState<number | "">("");
  const [tenor, setTenor] = useState("12");
  const [purpose, setPurpose] = useState("");
  const [tried, setTried] = useState(false);
  const create = useMutation(submitLoan);
  const [error, setError] = useState<string | null>(null);
  const loans = useApi(() => listLoans(), []);

  useEffect(() => {
    if (open) {
      setPolicyId(firstType);
      setPrincipal("");
      setTenor(String(DEFAULT_TENOR[firstType] ?? 12));
      setPurpose("");
      setTried(false);
      setError(null);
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
            For yourself; approved by your manager, HC and finance. Installments start with the next
            open payroll. Other employees apply in their employee app.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field label="Employee">
            <SelfRequester />
          </Field>
          <Field label="Loan type" hint={policy.description}>
            <Select
              value={policyId}
              onValueChange={(v) => {
                setPolicyId(v);
                setTenor(String(DEFAULT_TENOR[v] ?? 12));
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {loanPolicies.map((p) => {
                  const t = types.find((x) => x.id === p.id);
                  return (
                    <SelectItem key={p.id} value={p.id} disabled={!t?.eligible}>
                      {p.name}, up to {idrShort(p.maxAmount)}
                      {t?.blockedUntil
                        ? `, not while a warning letter is active (until ${fmtDate(t.blockedUntil)})`
                        : !t?.eligible
                          ? `, after ${plural(p.minTenureMonths, "month")} of service`
                          : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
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
                <>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">All installments</span>
                    <span className={overCap ? "font-medium text-danger" : "text-foreground"}>
                      {idr(existing + monthly)},{" "}
                      {pct(((existing + monthly) / e.basicSalary) * 100, 0)} of salary
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Cap, 30% of salary</span>
                    <span className="text-foreground">{idr(cap)}</span>
                  </div>
                </>
              ) : null}
              {overCap ? (
                <p className="text-xs text-danger">
                  Over the cap. Lower the amount or choose a longer tenor.
                </p>
              ) : null}
            </div>
          ) : null}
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
              placeholder="For example: school enrolment fees"
            />
          </Field>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={create.pending}
            onClick={async () => {
              setTried(true);
              setError(null);
              if (!employeeId || !principal || !purpose.trim()) return;
              try {
                const r = await create.run({
                  employeeId,
                  policyId,
                  principal: Number(principal),
                  tenor: Number(tenor),
                  purpose,
                });
                toast.success(`${r.code} submitted for approval`);
                onOpenChange(false);
              } catch (err) {
                setError(requestError(err, (k, v) => translate("en", k, v), "en"));
              }
            }}
          >
            {create.pending ? "Submitting" : "Submit loan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
