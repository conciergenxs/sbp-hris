import { useMemo, useState, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  Gift,
  Pencil,
  Send,
  ThumbsDown,
  ThumbsUp,
  Users,
} from "lucide-react";
import { PageHeader, Panel, Metric, LoadingBlock, EmptyState } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { invalidate, useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { fmtDate, fmtDateDay, fmtDateTime, idr, idrShort, num } from "@/lib/format";
import {
  calculateThrRun,
  decideThrRun,
  generateThrBankFile,
  getThrRun,
  listThrRuns,
  markThrRunPaid,
  setThrLineAmount,
  submitThrRun,
  type ThrDetail,
  type ThrLine,
  type ThrRunSummary,
} from "@/lib/api/payroll";
import {
  ApprovalChain,
  Field,
  MoneyInput,
  PayrollStatus,
  downloadText,
  entityCode,
  entityName,
  withToast,
} from "@/components/payroll/common";
import { ConfirmDialog, DecisionDialog } from "@/components/payroll/decision-dialog";
import { employeeById } from "@/mocks/data/employees";
import { positionById } from "@/mocks/data/company";

export const Route = createFileRoute("/_app/payroll/thr")({
  validateSearch: (s: Record<string, unknown>) => ({
    run: typeof s.run === "string" ? s.run : undefined,
  }),
  component: Page,
});

const daysTo = (d: string) =>
  Math.round(
    (new Date(d + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) /
      86_400_000,
  );

function Page() {
  const scope = useScope();
  const navigate = useNavigate({ from: "/payroll/thr" });
  const { run: runParam } = Route.useSearch();
  const list = useApi(() => listThrRuns(), []);
  const rows = useMemo(
    () => list.data?.filter((r) => scope.entityIds.includes(r.entityId)),
    [list.data, scope.entityIds],
  );
  const next = rows
    ?.filter((r) => daysTo(r.holiday) >= 0)
    .sort(
      (a, b) =>
        a.holiday.localeCompare(b.holiday) ||
        (a.status === "Draft" ? 1 : 0) - (b.status === "Draft" ? 1 : 0),
    );
  const upcoming = next?.[0];
  const selectedId = runParam ?? upcoming?.id ?? rows?.[0]?.id;

  const columns: Column<ThrRunSummary>[] = [
    {
      key: "name",
      header: "THR run",
      cell: (r) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-foreground">{r.name}</p>
          <p className="text-xs text-muted-foreground">
            <span className="md:hidden">{entityCode(r.entityId)}, </span>Holiday{" "}
            {fmtDate(r.holiday)}
          </p>
        </div>
      ),
      sort: (r) => r.holiday,
    },
    {
      key: "co",
      header: "Company",
      cell: (r) => <span className="whitespace-nowrap">{entityName(r.entityId)}</span>,
      sort: (r) => r.entityId,
      csv: (r) => entityName(r.entityId),
      hideOnMobile: true,
    },
    {
      key: "pay",
      header: "Payment date",
      cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.paymentDate)}</span>,
      sort: (r) => r.paymentDate,
      hideOnMobile: true,
    },
    {
      key: "hc",
      header: "Employees",
      align: "right",
      cell: (r) => (r.status === "Draft" ? "-" : num(r.totals.headcount)),
      sort: (r) => r.totals.headcount,
    },
    {
      key: "total",
      header: "Total THR",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) =>
        r.status === "Draft" ? (
          <span className="text-muted-foreground">Not calculated</span>
        ) : (
          idr(r.totals.total)
        ),
      sort: (r) => r.totals.total,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <PayrollStatus status={r.status} />,
      sort: (r) => r.status,
    },
  ];

  return (
    <>
      <PageHeader
        title="THR"
        description="Religious holiday allowance (Tunjangan Hari Raya) for Idul Fitri, paid separately from salary and taxed with that month's payroll."
      />
      {upcoming ? (
        <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border bg-card px-5 py-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-plum">
            <Gift className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              Idul Fitri {upcoming.hijriYear} H falls on {fmtDateDay(upcoming.holiday)}, in{" "}
              {num(daysTo(upcoming.holiday))} days
            </p>
            <p className="text-sm text-muted-foreground">
              THR must reach employees at least 7 days before the holiday. Planned payment date{" "}
              {fmtDate(upcoming.paymentDate)}.
            </p>
          </div>
        </div>
      ) : null}
      <Panel title="THR runs" description="One run per company per holiday" flush className="mb-4">
        <DataTable
          rows={rows}
          loading={list.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate({ search: { run: r.id } })}
          emptyTitle="No THR runs yet"
          pageSize={8}
        />
      </Panel>
      {selectedId ? <ThrRunDetail id={selectedId} /> : null}
    </>
  );
}

function ThrRunDetail({ id }: { id: string }) {
  const s = useSession();
  const scope = useScope();
  const actor = s.employee.id;
  const d = useApi(() => getThrRun(id), [id]);
  const calc = useMutation(calculateThrRun);
  const bank = useMutation(generateThrBankFile);
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [confirm, setConfirm] = useState<null | "submit" | "paid">(null);
  const [editing, setEditing] = useState<ThrLine | null>(null);

  const r = d.data;
  const lines = useMemo(
    () => r?.lines.filter((l) => scope.visibleEmployee({ id: l.employeeId, entityId: r.entityId })),
    [r, scope],
  );
  if (!r) return <LoadingBlock />;

  const downloadBank = async () => {
    const res = await withToast(
      bank.run(r.id, actor),
      (f) => `Bank file ready: ${num(f.count)} transfers, ${idr(f.total)}`,
    );
    if (res.ok && res.value) downloadText(res.value.filename, res.value.content);
  };

  const columns: Column<ThrDetail["lines"][number]>[] = [
    {
      key: "emp",
      header: "Employee",
      cell: (l) => (
        <EmployeeCell
          employeeId={l.employeeId}
          sub={`${employeeById(l.employeeId)?.employeeId}, ${positionById(employeeById(l.employeeId)?.positionId ?? "")?.name}`}
        />
      ),
      sort: (l) => employeeById(l.employeeId)?.fullName,
      csv: (l) => employeeById(l.employeeId)?.fullName,
      className: "min-w-[14rem]",
    },
    {
      key: "join",
      header: "Joined",
      cell: (l) => <span className="whitespace-nowrap">{fmtDate(l.joinDate)}</span>,
      sort: (l) => l.joinDate,
      hideOnMobile: true,
    },
    {
      key: "svc",
      header: "Service",
      align: "right",
      cell: (l) => `${num(l.serviceMonths)} mo`,
      sort: (l) => l.serviceMonths,
      csv: (l) => l.serviceMonths,
    },
    {
      key: "wage",
      header: "Monthly wage",
      align: "right",
      className: "whitespace-nowrap",
      cell: (l) => idr(l.wage),
      sort: (l) => l.wage,
      hideOnMobile: true,
    },
    {
      key: "basis",
      header: "Entitlement",
      cell: (l) => (
        <span className="whitespace-nowrap text-muted-foreground" title={l.note}>
          {l.factor >= 1
            ? "Full"
            : l.factor > 0
              ? `${num(Math.round(l.factor * 12))}/12 prorated`
              : "Not entitled"}
        </span>
      ),
      csv: (l) => l.note,
      hideOnMobile: true,
    },
    {
      key: "amt",
      header: "THR",
      align: "right",
      className: "whitespace-nowrap",
      cell: (l) => <span className="font-semibold text-foreground">{idr(l.amount)}</span>,
      sort: (l) => l.amount,
    },
    {
      key: "act",
      header: "",
      cell: (l) => (
        <div className="flex justify-end gap-1">
          {r.status === "Calculated" ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Adjust THR"
              onClick={() => setEditing(l)}
            >
              <Pencil />
            </Button>
          ) : null}
          {r.status !== "Draft" && l.amount > 0 ? (
            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
              <a href={l.slipPath} aria-label="THR slip PDF">
                <FileText />
              </a>
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const editable = r.status === "Draft" || r.status === "Calculated" || r.status === "Rejected";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-foreground">
            {r.name}, {entityName(r.entityId)} <PayrollStatus status={r.status} />
          </h2>
          <p className="text-sm text-muted-foreground">
            Holiday {fmtDateDay(r.holiday)}. Paid on {fmtDate(r.paymentDate)}
            {r.calculatedAt ? `. Calculated ${fmtDateTime(r.calculatedAt)}` : ""}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable ? (
            <Button
              variant={r.status === "Draft" ? "default" : "outline"}
              disabled={calc.pending}
              onClick={() => withToast(calc.run(r.id, actor), "THR calculated")}
            >
              <Calculator />{" "}
              {calc.pending
                ? "Calculating"
                : r.status === "Draft"
                  ? "Calculate THR"
                  : "Recalculate"}
            </Button>
          ) : null}
          {r.status === "Calculated" ? (
            <Button onClick={() => setConfirm("submit")}>
              <Send /> Submit for approval
            </Button>
          ) : null}
          {r.status === "Waiting approval" ? (
            <>
              <Button variant="outline" onClick={() => setDecision("rejected")}>
                <ThumbsDown /> Reject
              </Button>
              <Button onClick={() => setDecision("approved")}>
                <ThumbsUp /> Approve
              </Button>
            </>
          ) : null}
          {r.status === "Approved" || r.status === "Paid" ? (
            <Button variant="outline" onClick={downloadBank} disabled={bank.pending}>
              <Download /> Bank transfer file
            </Button>
          ) : null}
          {r.status === "Approved" ? (
            <Button
              onClick={() => setConfirm("paid")}
              disabled={!r.bankFileGeneratedAt}
              title={!r.bankFileGeneratedAt ? "Generate the bank transfer file first" : undefined}
            >
              <CheckCircle2 /> Mark as paid
            </Button>
          ) : null}
        </div>
      </div>

      {r.status === "Draft" ? (
        <Panel>
          <EmptyState
            icon={Calculator}
            title="Not calculated yet"
            description="Calculate to list every employee employed on the holiday with their entitlement: 1 month's wage after 12 months of service, prorated from 1 month."
            action={
              <Button
                onClick={() => withToast(calc.run(r.id, actor), "THR calculated")}
                disabled={calc.pending}
              >
                <Calculator /> Calculate THR
              </Button>
            }
          />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Metric
              label="Employees paid"
              icon={Users}
              value={num(r.totals.headcount)}
              foot={`${num(r.totals.eligible - r.totals.headcount)} under 1 month of service`}
            />
            <Metric label="Full entitlement" value={num(r.totals.full)} foot="12 months or more" />
            <Metric label="Prorated" value={num(r.totals.prorated)} foot="1 to 11 months" />
            <Metric
              label="Total THR"
              tone="brand"
              value={idrShort(r.totals.total)}
              foot={idr(r.totals.total)}
            />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <Panel flush className="min-w-0">
              <DataTable
                rows={lines}
                columns={columns}
                rowKey={(l) => l.employeeId}
                searchText={(l) =>
                  `${employeeById(l.employeeId)?.fullName} ${employeeById(l.employeeId)?.employeeId}`
                }
                searchPlaceholder="Search employee"
                filters={[
                  {
                    key: "ent",
                    label: "Entitlements",
                    options: [
                      { value: "full", label: "Full (12+ months)" },
                      { value: "pro", label: "Prorated" },
                      { value: "none", label: "Not entitled" },
                    ],
                    match: (l, v) =>
                      v === "full"
                        ? l.factor === 1
                        : v === "pro"
                          ? l.factor > 0 && l.factor < 1
                          : l.amount === 0,
                  },
                ]}
                exportName={`thr-${r.id}`}
              />
            </Panel>
            <div className="space-y-4">
              <Panel title="Approval">
                <ApprovalChain steps={r.steps} />
              </Panel>
              <Panel title="Rules applied">
                <ul className="list-disc space-y-1.5 pl-4 text-sm text-muted-foreground">
                  <li>Permenaker 6/2016: 12 months of service or more gets 1 month's wage.</li>
                  <li>1 to 11 months: months of service ÷ 12 × monthly wage.</li>
                  <li>Monthly wage is basic salary plus position allowance.</li>
                  <li>PPh 21 is withheld with the salary of the payment month (TER).</li>
                </ul>
              </Panel>
            </div>
          </div>
        </>
      )}

      <ThrAmountDialog runId={r.id} line={editing} onOpenChange={(v) => !v && setEditing(null)} />
      <DecisionDialog
        open={!!decision}
        onOpenChange={(v) => !v && setDecision(null)}
        decision={decision ?? "approved"}
        subject={r.name}
        onConfirm={async (note) =>
          (
            await withToast(
              decideThrRun(r.id, actor, decision!, note).then(() => invalidate()),
              decision === "approved" ? "THR approved" : "THR rejected",
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm === "submit"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="Submit THR for approval?"
        description={`${num(r.totals.headcount)} employees, total ${idr(r.totals.total)}. Approval goes to the payroll supervisor, HC manager and finance manager.`}
        confirmLabel="Submit for approval"
        onConfirm={async () =>
          (
            await withToast(
              submitThrRun(r.id, actor).then(() => invalidate()),
              "THR submitted for approval",
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm === "paid"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="Mark THR as paid?"
        description={`Confirm the bank has processed ${num(r.totals.headcount)} transfers totalling ${idr(r.totals.total)}. THR slips become visible to employees.`}
        confirmLabel="Mark as paid"
        onConfirm={async () =>
          (
            await withToast(
              markThrRunPaid(r.id, actor).then(() => invalidate()),
              "THR marked as paid",
            )
          ).ok
        }
      />
    </div>
  );
}

function ThrAmountDialog({
  runId,
  line,
  onOpenChange,
}: {
  runId: string;
  line: ThrLine | null;
  onOpenChange: (v: boolean) => void;
}) {
  const actor = useSession().employee.id;
  const [amount, setAmount] = useState<number | "">("");
  const save = useMutation(setThrLineAmount);
  useEffect(() => {
    if (line) setAmount(line.amount);
  }, [line]);
  const e = employeeById(line?.employeeId);
  return (
    <Dialog open={!!line} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust THR</DialogTitle>
          <DialogDescription>
            {e?.fullName}: {line?.note}. Calculated amount{" "}
            {idr(line ? Math.floor(line.wage * line.factor) : 0)}.
          </DialogDescription>
        </DialogHeader>
        <Field
          label="THR amount"
          htmlFor="thr-amt"
          hint="The amount can be higher than the statutory minimum, not lower."
        >
          <MoneyInput id="thr-amt" value={amount} onChange={setAmount} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={save.pending}
            onClick={async () => {
              if (!line) return;
              if (amount === "" || Number(amount) < Math.floor(line.wage * line.factor)) {
                withToast(
                  Promise.reject(new Error("THR can't be lower than the statutory minimum.")),
                  "",
                );
                return;
              }
              const r = await withToast(
                save.run(runId, line.employeeId, Number(amount), actor),
                "THR amount updated",
              );
              if (r.ok) onOpenChange(false);
            }}
          >
            Save amount
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
