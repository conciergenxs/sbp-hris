import { thrHoliday } from "@/mocks/payroll/statutory";
import { RunCards } from "@/components/payroll/run-figures";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, Calculator, Check, CheckCircle2, Download, Send } from "lucide-react";
import { EmptyState, LoadingBlock, PageHeader, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { ActionMenu } from "@/components/payroll/action-menu";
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
import { downloadXlsx } from "@/lib/xlsx";
import { useScope, useSession } from "@/lib/session";
import { fmtDate, fmtDateDay, fmtDateTime, idr, num } from "@/lib/format";
import {
  calculateThrRun,
  decideThrRun,
  generateThrXenditFile,
  getThrRun,
  markThrRunPaid,
  setThrLineAmount,
  submitThrRun,
  type ThrDetail,
  type ThrLine,
} from "@/lib/api/payroll";
import {
  ApprovalChain,
  Field,
  MoneyInput,
  RUN_STEPS,
  Stepper,
  runProgress,
  withToast,
} from "@/components/payroll/common";
import { ConfirmDialog, DecisionDialog } from "@/components/payroll/decision-dialog";
import { employeeById } from "@/mocks/data/employees";
import { entityById, positionById } from "@/mocks/data/company";

export const Route = createFileRoute("/_app/payroll/thr/$runId")({
  component: Page,
});

type Line = ThrDetail["lines"][number];

/** A THR run, laid out like a monthly payroll run: Calculate → Approve → Pay. */
function Page() {
  const { runId } = Route.useParams();
  const s = useSession();
  const scope = useScope();
  const actor = s.employee.id;
  const d = useApi(() => getThrRun(runId), [runId]);
  const calc = useMutation(calculateThrRun);
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [confirm, setConfirm] = useState<null | "submit" | "paid">(null);
  const xfile = useMutation(generateThrXenditFile);
  const [editing, setEditing] = useState<ThrLine | null>(null);
  const [tab, setTab] = useState<"employees" | "bank" | "activity">("employees");
  const [filters, setFilters] = useState<Record<string, string>>({});

  const r = d.data;
  const lines = useMemo(
    () => r?.lines.filter((l) => scope.visibleEmployee({ id: l.employeeId, entityId: r.entityId })),
    [r, scope],
  );
  const bankRecap = useMemo(() => {
    const map = new Map<string, { bank: string; count: number; amount: number }>();
    for (const l of lines ?? []) {
      if (l.net <= 0) continue;
      const name = employeeById(l.employeeId)?.bank.name ?? "-";
      const x = map.get(name) ?? { bank: name, count: 0, amount: 0 };
      x.count++;
      x.amount += l.net;
      map.set(name, x);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  }, [lines]);

  if (d.error && !r) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="THR run not found"
        description="It may have been removed, or the link is incomplete."
        action={
          <Button asChild variant="outline">
            <Link to="/payroll/thr">Back to THR</Link>
          </Button>
        }
      />
    );
  }
  if (!r) return <LoadingBlock label="Loading THR run" />;

  const ent = entityById(r.entityId)!;
  const isSuper = s.role.key === "super-admin";
  const waitingIdx = r.steps.findIndex((x) => x.status === "waiting");
  const waitingOn = waitingIdx >= 0 ? employeeById(r.steps[waitingIdx]!.approverId) : null;
  const canDecide =
    r.status === "Waiting approval" && (isSuper || r.steps[waitingIdx]?.approverId === actor);
  const prog = runProgress(r);
  const lastApproval = [...r.steps].reverse().find((x) => x.status === "approved")?.actedAt;
  const rejected = r.steps.find((x) => x.status === "rejected");

  const downloadXendit = async () => {
    const res = await withToast(
      xfile.run(r.id, actor),
      (f) => `Xendit file ready: ${num(f.count)} transfers, ${idr(f.total)}`,
    );
    if (res.ok && res.value) downloadXlsx(res.value.filename, res.value.sheet);
  };
  const doCalc = () =>
    withToast(calc.run(r.id, actor), r.status === "Draft" ? "THR calculated" : "THR recalculated");

  const stepMeta = [
    r.status === "Draft"
      ? "Not calculated yet"
      : r.status === "Rejected"
        ? "Fix and recalculate"
        : r.calculatedAt
          ? fmtDate(r.calculatedAt)
          : null,
    r.status === "Waiting approval" && waitingOn
      ? `Waiting for ${waitingOn.fullName}, ${waitingIdx + 1} of ${r.steps.length}`
      : r.status === "Rejected"
        ? "Rejected"
        : prog.current > 1 && lastApproval
          ? fmtDate(lastApproval)
          : "After you submit",
    r.paidAt
      ? `${fmtDate(r.paidAt)}, slips published`
      : r.status === "Approved"
        ? "Pay through Xendit, then mark as paid"
        : `Pay by ${fmtDate(r.paymentDate)}`,
  ];

  const primary =
    r.status === "Draft" || r.status === "Rejected" ? (
      <Button disabled={calc.pending} onClick={doCalc}>
        <Calculator />{" "}
        {calc.pending ? "Calculating" : r.status === "Draft" ? "Run THR" : "Recalculate"}
      </Button>
    ) : r.status === "Calculated" ? (
      <Button onClick={() => setConfirm("submit")}>
        <Send /> Submit for Approval
      </Button>
    ) : r.status === "Waiting approval" ? (
      canDecide ? (
        <>
          <Button variant="outline" onClick={() => setDecision("rejected")}>
            Reject
          </Button>
          <Button onClick={() => setDecision("approved")}>
            <Check /> Approve
          </Button>
        </>
      ) : (
        <span className="text-sm text-muted-foreground">
          Waiting for {waitingOn?.fullName ?? "the approver"}
        </span>
      )
    ) : r.status === "Approved" ? (
      <>
        <Button variant="outline" onClick={downloadXendit} disabled={xfile.pending}>
          <Download /> {xfile.pending ? "Preparing" : "Download Xendit File"}
        </Button>
        <Button onClick={() => setConfirm("paid")}>
          <CheckCircle2 /> Mark as Paid
        </Button>
      </>
    ) : r.status === "Paid" ? (
      // Still there after paying, e.g. to check against Xendit's report.
      <Button variant="outline" onClick={downloadXendit} disabled={xfile.pending}>
        <Download /> Download Xendit File
      </Button>
    ) : null;

  const columns: Column<Line>[] = [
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
      // One click away in Columns, so THR, PPh 21 and Net THR fit on screen.
      optional: "hidden",
    },
    {
      key: "svc",
      header: "Service",
      align: "right",
      cell: (l) => `${num(l.serviceMonths)} mo`,
      sort: (l) => l.serviceMonths,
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
      hint: "Permenaker 6/2016: 12+ months of service earn 1 × monthly wage (basic plus position allowance); 1 to 11 months are prorated. PPh 21 is withheld from the THR itself.",
      cell: (l) =>
        l.factor >= 1 ? (
          <span className="text-muted-foreground">Full</span>
        ) : l.factor > 0 ? (
          <span title={l.note}>{num(Math.round(l.factor * 12))}/12 prorated</span>
        ) : (
          <span className="text-muted-foreground">Not entitled</span>
        ),
      hideOnMobile: true,
    },
    {
      key: "amt",
      header: "THR",
      align: "right",
      cell: (l) => idr(l.amount),
      sort: (l) => l.amount,
    },
    {
      key: "pph",
      header: "PPh 21",
      align: "right",
      cell: (l) => (l.pph21 ? idr(l.pph21) : <span className="text-muted-foreground">-</span>),
      sort: (l) => l.pph21,
      hideOnMobile: true,
    },
    {
      key: "net",
      header: "Net THR",
      align: "right",
      cell: (l) => <span className="font-medium text-foreground">{idr(l.net)}</span>,
      sort: (l) => l.net,
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (l) => (
        <ActionMenu
          items={[
            r.status === "Calculated" && { label: "Adjust amount", onSelect: () => setEditing(l) },
            r.status !== "Draft" && l.amount > 0 && { label: "THR slip (PDF)", href: l.slipPath },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "THR", to: "/payroll/thr", search: { kind: r.kind } },
          { label: `${thrHoliday(r.kind).label} ${r.yearLabel}, ${ent.code}` },
        ]}
        title={r.name}
        description={`${ent.legalName}, ${thrHoliday(r.kind).label} ${fmtDateDay(r.holiday)}, pay by ${fmtDate(r.paymentDate)}`}
        actions={
          <>
            {r.status === "Calculated" ? (
              <Button variant="outline" onClick={doCalc} disabled={calc.pending}>
                {calc.pending ? "Recalculating" : "Recalculate"}
              </Button>
            ) : null}
            {primary}
          </>
        }
      />

      <Panel className="mb-6" bodyClassName="p-0">
        <div className="px-6 py-4">
          <Stepper
            steps={RUN_STEPS.map((label, i) => ({
              label,
              state: prog.states[i]!,
              meta: stepMeta[i],
            }))}
          />
        </div>
        {r.status !== "Draft" ? (
          <div className="border-t p-6">
            <RunCards
              cards={[
                {
                  label: "THR amount",
                  value: idr(r.totals.total),
                  foot: `${num(r.totals.headcount)} employees, ${num(r.totals.prorated)} prorated`,
                  info: "THR before tax: one month's wage (basic salary plus position allowance) for 12+ months of service, prorated below that. This is what the THR costs the company.",
                },
                {
                  label: "PPh 21",
                  value: idr(r.totals.pph21),
                  foot: "Withheld from THR, to the tax office",
                  info: "Income tax on the THR. The company withholds it from the THR and pays it to the tax office on employees' behalf.",
                },
                {
                  label: "Net THR",
                  value: idr(r.totals.net),
                  foot:
                    r.status === "Paid" ? "Transferred to employees" : "To transfer to employees",
                  info: "What employees receive: THR minus PPh 21. This is what goes in the Xendit file.",
                },
              ]}
            />
          </div>
        ) : null}
      </Panel>

      {r.status === "Rejected" && rejected ? (
        <div
          role="status"
          className="mb-6 flex items-center gap-2.5 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Rejected by {employeeById(rejected.approverId)?.fullName}: {rejected.note}
          </span>
        </div>
      ) : null}

      {r.status === "Draft" ? (
        <Panel>
          <EmptyState
            title="Not calculated yet"
            description={`Calculate to list every employee who celebrates ${thrHoliday(r.kind).label}, with their entitlement.`}
          />
        </Panel>
      ) : (
        <>
          <Segmented
            value={tab}
            onChange={setTab}
            className="mb-4"
            options={[
              { value: "employees", label: "Employees", count: lines?.length },
              { value: "bank", label: "Bank Transfer" },
              { value: "activity", label: "Approval and Activity" },
            ]}
          />

          {tab === "employees" ? (
            <DataTable
              layout="detached"
              rows={lines}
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
              filterValues={filters}
              onFilterValuesChange={setFilters}
            />
          ) : null}

          {tab === "bank" ? (
            <div className="grid gap-6 lg:grid-cols-3">
              <Panel title="Transfers by bank" className="lg:col-span-2" flush>
                <DataTable
                  rows={bankRecap}
                  columns={[
                    {
                      key: "b",
                      header: "Bank",
                      cell: (b) => <span className="font-medium text-foreground">{b.bank}</span>,
                      sort: (b) => b.bank,
                    },
                    {
                      key: "c",
                      header: "Transfers",
                      align: "right",
                      cell: (b) => num(b.count),
                      sort: (b) => b.count,
                    },
                    {
                      key: "a",
                      header: "Amount",
                      align: "right",
                      cell: (b) => idr(b.amount),
                      sort: (b) => b.amount,
                    },
                  ]}
                  rowKey={(b) => b.bank}
                />
              </Panel>
              <Panel title="Xendit batch file">
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Paid From</dt>
                    <dd className="text-foreground">Xendit balance, {ent.code}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Transfers</dt>
                    <dd className="text-foreground tabular">{num(r.totals.headcount)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Total</dt>
                    <dd className="font-medium text-foreground tabular">{idr(r.totals.net)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Last Downloaded</dt>
                    <dd className="text-foreground">
                      {r.xenditFileAt ? fmtDateTime(r.xenditFileAt) : "-"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4">
                  {r.status === "Approved" || r.status === "Paid" ? (
                    <Button
                      variant="outline"
                      onClick={downloadXendit}
                      disabled={xfile.pending}
                      className="w-full"
                    >
                      <Download /> Download Xendit File
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Available once every approver has approved.
                    </p>
                  )}
                </div>
              </Panel>
            </div>
          ) : null}

          {tab === "activity" ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Approval chain">
                <ApprovalChain steps={r.steps} />
              </Panel>
              <Panel title="Activity">
                {r.history.length ? (
                  <ol className="relative space-y-4 border-l pl-5">
                    {r.history.map((h, i) => (
                      <li key={i} className="relative">
                        <span className="absolute -left-[1.6rem] top-1 h-2.5 w-2.5 rounded-full border-2 border-card bg-plum" />
                        <p className="text-sm text-foreground">
                          <span className="font-medium">{h.action}</span>
                          <span className="text-muted-foreground">
                            {" "}
                            by {employeeById(h.by)?.fullName ?? "System"}
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">{fmtDateTime(h.at)}</p>
                        {h.note ? <p className="mt-1 text-xs text-foreground">{h.note}</p> : null}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-muted-foreground">No activity yet.</p>
                )}
              </Panel>
            </div>
          ) : null}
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
        title={`Submit ${r.name} for Approval?`}
        description={`${num(r.totals.headcount)} employees, THR ${idr(r.totals.total)} before tax, ${idr(r.totals.net)} to transfer. The approvers set in Settings › Approval Rules approve in turn.`}
        confirmLabel="Submit for Approval"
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
        description={`Confirm the Xendit dashboard shows all ${num(r.totals.headcount)} transfers, ${idr(r.totals.net)} in total, as completed. Every employee then gets their THR slip in the app.`}
        confirmLabel="Mark as Paid"
        onConfirm={async () =>
          (
            await withToast(
              markThrRunPaid(r.id, actor).then(() => invalidate()),
              "THR marked as paid",
            )
          ).ok
        }
      />
    </>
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
              const res = await withToast(
                save.run(runId, line.employeeId, Number(amount), actor),
                "THR amount updated",
              );
              if (res.ok) onOpenChange(false);
            }}
          >
            Save Amount
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
