import { useMemo, useState, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Calculator, Check, CheckCircle2, Download, Send } from "lucide-react";
import { PageHeader, Panel, Metric, LoadingBlock, EmptyState } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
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
import { fmtDate, fmtDateDay, idr, idrShort, num, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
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
  RowMenu,
  RunStatusText,
  Stepper,
  downloadText,
  entityCode,
  entityName,
  withToast,
  type StepState,
} from "@/components/payroll/common";
import { ConfirmDialog, DecisionDialog } from "@/components/payroll/decision-dialog";
import { employeeById } from "@/mocks/data/employees";
import { entities, positionById } from "@/mocks/data/company";

export const Route = createFileRoute("/_app/payroll/thr")({
  validateSearch: (s: Record<string, unknown>) => ({
    run: typeof s.run === "string" ? s.run : undefined,
  }),
  component: Page,
});

const shortName = (id: string) => entities.find((e) => e.id === id)?.shortName ?? id;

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
        <span
          className={cn("font-medium", r.id === selectedId ? "text-primary" : "text-foreground")}
        >
          {r.name}
        </span>
      ),
      sort: (r) => r.holiday,
      csv: (r) => r.name,
    },
    {
      key: "co",
      header: "Company",
      cell: (r) => (
        <span>
          {shortName(r.entityId)}{" "}
          <span className="text-muted-foreground">{entityCode(r.entityId)}</span>
        </span>
      ),
      sort: (r) => r.entityId,
      csv: (r) => entityName(r.entityId),
    },
    {
      key: "pay",
      header: "Payment date",
      align: "right",
      cell: (r) => fmtDate(r.paymentDate),
      sort: (r) => r.paymentDate,
      hideOnMobile: true,
    },
    {
      key: "hc",
      header: "Employees",
      align: "right",
      cell: (r) =>
        r.status === "Draft" ? (
          <span className="text-muted-foreground">-</span>
        ) : (
          num(r.totals.headcount)
        ),
      sort: (r) => r.totals.headcount,
      hideOnMobile: true,
    },
    {
      key: "total",
      header: "Total THR",
      align: "right",
      cell: (r) =>
        r.status === "Draft" ? (
          <span className="text-muted-foreground">-</span>
        ) : (
          idr(r.totals.total)
        ),
      sort: (r) => r.totals.total,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) =>
        r.status === "Draft" ? (
          <StatusBadge tone="neutral">Not calculated</StatusBadge>
        ) : (
          <RunStatusText status={r.status} />
        ),
      sort: (r) => r.status,
    },
  ];

  return (
    <>
      <PageHeader
        title="THR"
        description={
          upcoming
            ? `Idul Fitri ${upcoming.hijriYear} H is on ${fmtDateDay(upcoming.holiday)}, in ${plural(daysTo(upcoming.holiday), "day")}. Pay by ${fmtDate(upcoming.paymentDate)}.`
            : undefined
        }
      />
      <Panel title="THR runs" flush className="mb-6">
        <DataTable
          rows={rows}
          loading={list.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => {
            void navigate({ search: { run: r.id } });
            requestAnimationFrame(() =>
              document.getElementById("thr-detail")?.scrollIntoView({ behavior: "smooth" }),
            );
          }}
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
  const [proratedOnly, setProratedOnly] = useState(false);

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
      cell: (l) => <EmployeeCell employeeId={l.employeeId} link={false} />,
      sort: (l) => employeeById(l.employeeId)?.fullName,
      csv: (l) => employeeById(l.employeeId)?.fullName,
    },
    {
      key: "pos",
      header: "Position",
      cell: (l) => (
        <span className="text-muted-foreground">
          {positionById(employeeById(l.employeeId)?.positionId ?? "")?.name}
        </span>
      ),
      sort: (l) => positionById(employeeById(l.employeeId)?.positionId ?? "")?.name,
      hideOnMobile: true,
    },
    {
      key: "svc",
      header: "Service",
      align: "right",
      cell: (l) => `${num(l.serviceMonths)} mo`,
      sort: (l) => l.serviceMonths,
      csv: (l) => l.serviceMonths,
      hideOnMobile: true,
    },
    {
      key: "wage",
      header: "Monthly wage",
      align: "right",
      cell: (l) => idr(l.wage),
      sort: (l) => l.wage,
      hideOnMobile: true,
    },
    {
      key: "basis",
      header: "Entitlement",
      cell: (l) =>
        l.factor >= 1 ? (
          <span className="text-muted-foreground">Full</span>
        ) : l.factor > 0 ? (
          <span title={l.note}>{num(Math.round(l.factor * 12))}/12 prorated</span>
        ) : (
          <span className="text-muted-foreground">Not entitled</span>
        ),
      csv: (l) => l.note,
      hideOnMobile: true,
    },
    {
      key: "amt",
      header: "THR",
      align: "right",
      cell: (l) => <span className="font-medium text-foreground">{idr(l.amount)}</span>,
      sort: (l) => l.amount,
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (l) => (
        <RowMenu
          items={[
            r.status === "Calculated" && { label: "Adjust amount", onSelect: () => setEditing(l) },
            r.status !== "Draft" && l.amount > 0 && { label: "THR slip (PDF)", href: l.slipPath },
          ]}
        />
      ),
    },
  ];

  const editable = r.status === "Draft" || r.status === "Calculated" || r.status === "Rejected";
  const stage =
    r.status === "Draft" || r.status === "Calculated" || r.status === "Rejected"
      ? 0
      : r.status === "Waiting approval"
        ? 1
        : r.status === "Approved"
          ? 2
          : 3;
  const waitingIdx = r.steps.findIndex((x) => x.status === "waiting");
  const waitingOn = waitingIdx >= 0 ? employeeById(r.steps[waitingIdx]!.approverId) : null;
  const steps = ["Calculate", "Approve", "Pay"].map((label, i) => ({
    label,
    state: (r.status === "Rejected" && i === 1
      ? "rejected"
      : i < stage
        ? "done"
        : i === stage
          ? "current"
          : "todo") as StepState,
    meta:
      i === 0
        ? r.calculatedAt
          ? `Calculated ${fmtDate(r.calculatedAt)}`
          : "Not calculated"
        : i === 1
          ? r.status === "Waiting approval" && waitingOn
            ? `${waitingOn.fullName}, ${waitingIdx + 1} of ${r.steps.length}`
            : r.status === "Rejected"
              ? "Rejected"
              : null
          : `Pay by ${fmtDate(r.paymentDate)}`,
  }));
  const shownLines = proratedOnly ? lines?.filter((l) => l.factor > 0 && l.factor < 1) : lines;

  const primary =
    r.status === "Draft" || r.status === "Rejected" ? (
      <Button
        disabled={calc.pending}
        onClick={() => withToast(calc.run(r.id, actor), "THR calculated")}
      >
        <Calculator />{" "}
        {calc.pending ? "Calculating" : r.status === "Draft" ? "Calculate THR" : "Recalculate"}
      </Button>
    ) : r.status === "Calculated" ? (
      <Button onClick={() => setConfirm("submit")}>
        <Send /> Submit for approval
      </Button>
    ) : r.status === "Waiting approval" ? (
      <>
        <Button variant="outline" onClick={() => setDecision("rejected")}>
          Reject
        </Button>
        <Button onClick={() => setDecision("approved")}>
          <Check /> Approve
        </Button>
      </>
    ) : r.status === "Approved" ? (
      r.bankFileGeneratedAt ? (
        <Button onClick={() => setConfirm("paid")}>
          <CheckCircle2 /> Mark as paid
        </Button>
      ) : (
        <Button onClick={downloadBank} disabled={bank.pending}>
          <Download /> {bank.pending ? "Generating" : "Download bank file"}
        </Button>
      )
    ) : null;

  return (
    <section id="thr-detail" className="scroll-mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-foreground">
            {r.name}, {shortName(r.entityId)}
          </h2>
          <p className="text-sm text-muted-foreground">
            Holiday {fmtDateDay(r.holiday)}, paid {fmtDate(r.paymentDate)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RowMenu
            variant="outline"
            label="More THR actions"
            items={[
              editable &&
                r.status === "Calculated" && {
                  label: "Recalculate",
                  onSelect: () => withToast(calc.run(r.id, actor), "THR recalculated"),
                  disabled: calc.pending,
                },
              (r.status === "Paid" || (r.status === "Approved" && !!r.bankFileGeneratedAt)) && {
                label: "Download bank file",
                onSelect: downloadBank,
                disabled: bank.pending,
              },
            ]}
          />
          {primary}
        </div>
      </div>

      <Panel bodyClassName="px-6 py-4">
        <Stepper steps={steps} className="max-w-3xl" />
      </Panel>

      {r.status === "Draft" ? (
        <Panel>
          <EmptyState
            title="Not calculated yet"
            description="Calculate to list everyone employed on the holiday with their entitlement."
          />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            <Metric
              label="Employees paid"
              value={num(r.totals.headcount)}
              foot={`${num(r.totals.full)} full, ${num(r.totals.prorated)} prorated`}
            />
            <Metric
              label="Prorated"
              value={num(r.totals.prorated)}
              foot="Under 12 months of service"
              onClick={() => setProratedOnly((v) => !v)}
              active={proratedOnly}
            />
            <Metric label="Total THR" value={idrShort(r.totals.total)} foot={idr(r.totals.total)} />
          </div>
          <Panel flush>
            <DataTable
              rows={shownLines}
              columns={columns}
              rowKey={(l) => l.employeeId}
              searchText={(l) =>
                `${employeeById(l.employeeId)?.fullName} ${employeeById(l.employeeId)?.employeeId}`
              }
              searchPlaceholder="Search employees"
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
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Approval">
              <ApprovalChain steps={r.steps} />
            </Panel>
            <Panel title="Rules applied">
              <ul className="list-disc space-y-1.5 pl-4 text-sm text-muted-foreground">
                <li>12 months of service or more: 1 month's wage (Permenaker 6/2016).</li>
                <li>1 to 11 months: months of service ÷ 12 × monthly wage.</li>
                <li>Monthly wage is basic salary plus position allowance.</li>
                <li>PPh 21 is withheld with the payment month's salary (TER).</li>
              </ul>
            </Panel>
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
        title={`Submit ${r.name} for approval?`}
        description={`${num(r.totals.headcount)} employees, total ${idr(r.totals.total)}. The payroll supervisor, HC manager and finance manager approve in turn.`}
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
    </section>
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
