import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, Check, CheckCircle2, Download, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel, LoadingBlock, EmptyState, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { invalidate, useApi, useMutation } from "@/lib/use-api";
import { listLockedMonths, setMonthLock } from "@/lib/api/time";
import { useSession } from "@/lib/session";
import {
  fmtDate,
  fmtDateDay,
  fmtDateTime,
  fmtDayMonth,
  fmtMonth,
  fmtTime,
  idr,
  idrShort,
  num,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  decidePayrollRun,
  exportEBupot,
  generateBankFile,
  getRun,
  markRunPaid,
  recalculateRun,
  removeRunAdjustment,
  submitRunForApproval,
  type PayslipRow,
} from "@/lib/api/payroll";
import {
  ApprovalChain,
  RUN_STEPS,
  RowMenu,
  Stepper,
  downloadText,
  runProgress,
  withToast,
} from "@/components/payroll/common";
import { PayslipSheet } from "@/components/payroll/payslip-sheet";
import { AdjustmentDialog } from "@/components/payroll/adjustment-dialog";
import { ConfirmDialog, DecisionDialog } from "@/components/payroll/decision-dialog";
import { RunInputs, RunPendingAlert } from "@/components/payroll/run-checklist";
import { RunFigure, RunFigures } from "@/components/payroll/run-figures";
import { departmentById, departments, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";

export const Route = createFileRoute("/_app/payroll/run/$runId")({
  component: Page,
});

const sumCode = (p: PayslipRow, codes: string[]) =>
  p.earnings.filter((l) => codes.includes(l.code)).reduce((s, l) => s + l.amount, 0);

function Page() {
  const { runId } = Route.useParams();
  const s = useSession();
  const actor = s.employee.id;
  const run = useApi(() => getRun(runId), [runId]);
  const { data: lockedMonths } = useApi(listLockedMonths, []);
  const isSuper = s.role.key === "super-admin";
  const [sheetId, setSheet] = useState<string | null>(null);
  const [adjOpen, setAdjOpen] = useState<{ open: boolean; employeeId?: string }>({ open: false });
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [confirm, setConfirm] = useState<null | "submit" | "paid">(null);
  const [tab, setTab] = useState<"employees" | "inputs" | "bank" | "activity">("employees");
  const [flag, setFlag] = useState<Record<string, string>>({});

  const recalc = useMutation(recalculateRun);
  const bank = useMutation(generateBankFile);
  const ebupot = useMutation(exportEBupot);
  const removeAdj = useMutation(removeRunAdjustment);

  const r = run.data;
  const rows = r?.payslips;
  // Looked up on each render so the sheet follows recalculation (e.g. a removed adjustment).
  const sheet = rows?.find((p) => p.employeeId === sheetId) ?? null;

  const bankRecap = useMemo(() => {
    const map = new Map<string, { bank: string; count: number; amount: number }>();
    for (const p of rows ?? []) {
      const x = map.get(p.bank.name) ?? { bank: p.bank.name, count: 0, amount: 0 };
      x.count++;
      x.amount += p.totals.net;
      map.set(p.bank.name, x);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  }, [rows]);

  if (run.error && !r) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Payroll run not found"
        description="It may have been removed, or the link is incomplete."
        action={
          <Button asChild variant="outline">
            <Link to="/payroll">Back to Payroll Runs</Link>
          </Button>
        }
      />
    );
  }
  if (!r) return <LoadingBlock label="Loading payroll run" />;

  const ent = entityById(r.entityId)!;
  const t = r.totals;
  const waitingIdx = r.steps.findIndex((x) => x.status === "waiting");
  const waitingOn = waitingIdx >= 0 ? employeeById(r.steps[waitingIdx]!.approverId) : null;
  // Super Admin gives the final word; anyone else only acts on their own turn.
  const canDecide =
    r.status === "Waiting approval" && (isSuper || r.steps[waitingIdx]?.approverId === actor);

  const downloadBank = async () => {
    const res = await withToast(
      bank.run(r.id, actor),
      (f) => `Bank file ready: ${num(f.count)} transfers, ${idr(f.total)}`,
    );
    if (res.ok && res.value) downloadText(res.value.filename, res.value.content);
  };
  const downloadEBupot = async () => {
    const res = await withToast(
      ebupot.run(r.entityId, r.month),
      "e-Bupot file ready for upload to DJP",
    );
    if (res.ok && res.value) downloadText(res.value.filename, res.value.content);
  };
  const doRecalc = () => withToast(recalc.run(r.id, actor), "Payroll recalculated");

  const exportRegister = () => {
    const head = [
      "Employee ID",
      "Name",
      "Department",
      "Basic",
      "Allowances",
      "Overtime",
      "Gross",
      "PPh 21",
      "Deductions",
      "Net pay",
      "Employer cost",
      "Bank",
      "Account",
    ];
    const esc = (v: unknown) => {
      const x = String(v ?? "");
      return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
    };
    const body = (rows ?? []).map((p) =>
      [
        p.employeeCode,
        p.name,
        departmentById(p.departmentId)?.name,
        sumCode(p, ["BASIC"]),
        p.totals.earnings - sumCode(p, ["BASIC", "OT", "PPH21_REFUND"]),
        p.totals.overtime,
        p.totals.earnings,
        p.tax.pph21,
        p.totals.deductions,
        p.totals.net,
        p.totals.employerCost,
        p.bank.name,
        p.bank.accountNumber,
      ]
        .map(esc)
        .join(","),
    );
    downloadText(
      `salary-register-${ent.code}-${r.month}.csv`,
      [head.join(","), ...body].join("\n"),
    );
    toast.success(`Exported ${num(body.length)} payslips`);
  };

  const prog = runProgress(r);
  const lastApproval = [...r.steps].reverse().find((x) => x.status === "approved")?.actedAt;
  const stepMeta: (string | null)[] = [
    prog.current === 0
      ? r.stale
        ? "Needs recalculation"
        : r.status === "Rejected"
          ? "Fix and recalculate"
          : "Ready to submit"
      : r.calculatedAt
        ? fmtDateTimeShort(r.calculatedAt)
        : null,
    r.status === "Waiting approval" && waitingOn
      ? `${waitingOn.fullName}, ${waitingIdx + 1} of ${r.steps.length}`
      : r.status === "Rejected"
        ? "Rejected"
        : prog.current > 1 && lastApproval
          ? fmtDateTimeShort(lastApproval)
          : `${r.steps.length || 3} approvers`,
    r.paidAt
      ? `${fmtDateTimeShort(r.paidAt)}, payslips published`
      : prog.current === 2 && r.bankFileGeneratedAt
        ? "Bank file downloaded"
        : `Payday ${fmtDate(r.paymentDate).replace(/ \d{4}$/, "")}`,
  ];

  const primary = (() => {
    switch (prog.action) {
      case "calculate":
        return (
          <Button onClick={doRecalc} disabled={recalc.pending}>
            <RefreshCw className={recalc.pending ? "animate-spin" : undefined} />
            {recalc.pending ? "Recalculating" : "Recalculate"}
          </Button>
        );
      case "submit":
        return (
          <Button onClick={() => setConfirm("submit")}>
            <Send /> Submit for Approval
          </Button>
        );
      case "approve":
        return canDecide ? (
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
        );
      case "bank":
        return (
          <Button onClick={downloadBank} disabled={bank.pending}>
            <Download /> {bank.pending ? "Generating" : "Download Bank File"}
          </Button>
        );
      case "paid":
        return (
          <Button onClick={() => setConfirm("paid")}>
            <CheckCircle2 /> Mark as Paid
          </Button>
        );
      default:
        return null;
    }
  })();

  const approvedOrPaid = r.status === "Approved" || r.status === "Paid";
  const attendanceLocked = (lockedMonths ?? []).includes(r.month);
  const menu = (
    <RowMenu
      variant="outline"
      label="More run actions"
      items={[
        r.editable && { label: "Add adjustment", onSelect: () => setAdjOpen({ open: true }) },
        r.editable &&
          prog.action !== "calculate" && {
            label: "Recalculate",
            onSelect: doRecalc,
            disabled: recalc.pending,
          },
        approvedOrPaid &&
          prog.action !== "bank" && {
            label: "Download bank file",
            onSelect: downloadBank,
            disabled: bank.pending,
          },
        r.status === "Paid" &&
          isSuper && {
            label: attendanceLocked
              ? `Unlock ${fmtMonth(r.month)} attendance`
              : `Lock ${fmtMonth(r.month)} attendance`,
            onSelect: () =>
              setMonthLock(r.month, !attendanceLocked).then(() => {
                invalidate();
                toast.success(
                  attendanceLocked
                    ? `${fmtMonth(r.month)} attendance unlocked. Corrections are open again.`
                    : `${fmtMonth(r.month)} attendance locked`,
                );
              }),
          },
        // The monthly PPh 21 report file Finance uploads to Coretax DJP.
        approvedOrPaid && {
          label: "Download e-Bupot PPh 21",
          onSelect: downloadEBupot,
          disabled: ebupot.pending,
        },
        { label: "Export salary register", onSelect: exportRegister },
      ]}
    />
  );

  const columns: Column<PayslipRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (p) => (
        <div className="flex items-center gap-2">
          <EmployeeCell employeeId={p.employeeId} link={false} />
          {p.proration ? (
            <StatusBadge tone="info">
              {p.joiner ? "Joiner" : p.leaver ? "Leaver" : "Prorated"}
            </StatusBadge>
          ) : null}
        </div>
      ),
      sort: (p) => p.name,
      csv: (p) => `${p.employeeCode} ${p.name}`,
    },
    {
      key: "dept",
      header: "Department",
      cell: (p) => (
        <span className="text-muted-foreground">{departmentById(p.departmentId)?.name}</span>
      ),
      sort: (p) => departmentById(p.departmentId)?.name,
      hideOnMobile: true,
    },
    {
      key: "earn",
      header: "Gross",
      align: "right",
      cell: (p) => idr(p.totals.earnings),
      sort: (p) => p.totals.earnings,
    },
    {
      key: "ot",
      header: "Overtime",
      align: "right",
      cell: (p) =>
        p.totals.overtime ? (
          idr(p.totals.overtime)
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (p) => p.totals.overtime,
      hideOnMobile: true,
    },
    {
      key: "pph",
      header: "PPh 21",
      align: "right",
      cell: (p) => <PphCell amount={p.tax.pph21} />,
      sort: (p) => p.tax.pph21,
      hideOnMobile: true,
    },
    {
      key: "ded",
      header: "Deductions",
      align: "right",
      cell: (p) => idr(p.totals.deductions),
      sort: (p) => p.totals.deductions,
      hideOnMobile: true,
    },
    ...(r.editable || r.adjustmentList.length
      ? [
          {
            key: "adj",
            header: "Adjustment",
            cell: (p: PayslipRow) => (
              <AdjustmentCell
                row={p}
                editable={r.editable}
                onAdd={() => setAdjOpen({ open: true, employeeId: p.employeeId })}
              />
            ),
            sort: (p: PayslipRow) => adjustmentTotal(p),
            hideOnMobile: true,
          },
        ]
      : []),
    {
      key: "net",
      header: "Net pay",
      align: "right",
      cell: (p) => <span className="font-medium text-foreground">{idr(p.totals.net)}</span>,
      sort: (p) => p.totals.net,
    },
  ];

  const rejectedStep = r.steps.find((x) => x.status === "rejected");

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Payroll Runs", to: "/payroll" },
          { label: `${fmtMonth(r.month)}, ${ent.code}` },
        ]}
        title={`${fmtMonth(r.month)} Payroll`}
        description={`${ent.legalName}, payday ${fmtDateDay(r.paymentDate)}`}
        actions={
          <>
            {menu}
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
        {t ? (
          <RunFigures>
            <RunFigure
              label="Employees"
              value={num(t.headcount)}
              foot={`${num(t.joiners)} joined, ${num(t.leavers)} leaving`}
            />
            <RunFigure
              label="Gross Earnings"
              value={idr(t.earnings)}
              foot={`Overtime ${idrShort(t.overtime)}`}
            />
            <RunFigure
              label="Net Pay"
              value={idr(t.net)}
              foot={r.status === "Paid" ? "Transferred" : "To transfer"}
            />
            <RunFigure
              label="Employer Cost"
              value={idr(t.employerCost)}
              foot={`Company BPJS ${idrShort(t.bpjsCompany)}`}
            />
          </RunFigures>
        ) : null}
      </Panel>

      {r.stale && r.editable ? (
        <Alert tone="warning">
          Salaries, loans or reimbursements changed after the last calculation. Recalculate before
          submitting.
        </Alert>
      ) : r.status === "Rejected" && rejectedStep ? (
        <Alert tone="danger">
          Rejected by {employeeById(rejectedStep.approverId)?.fullName}: {rejectedStep.note}
        </Alert>
      ) : null}

      {r.editable ? (
        <RunPendingAlert entityId={r.entityId} month={r.month} version={r.calculatedAt} />
      ) : null}

      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: "employees", label: "Employees", count: rows?.length },
          // While the run can still change: what feeds it, with a link to each source.
          ...(r.editable ? [{ value: "inputs" as const, label: "Inputs" }] : []),
          { value: "bank", label: "Bank Transfer" },
          { value: "activity", label: "Approval and Activity" },
        ]}
      />

      {tab === "employees" ? (
        <DataTable
          layout="detached"
          rows={rows}
          loading={run.loading}
          columns={columns}
          rowKey={(p) => p.employeeId}
          searchText={(p) => `${p.name} ${p.employeeCode}`}
          searchPlaceholder="Search employees"
          onRowClick={(p) => setSheet(p.employeeId)}
          filters={[
            {
              key: "dept",
              label: "Departments",
              options: departments
                .filter((d) => rows?.some((p) => p.departmentId === d.id))
                .map((d) => ({ value: d.id, label: d.name })),
              match: (p, v) => p.departmentId === v,
            },
            {
              key: "flag",
              label: "Flags",
              options: [
                { value: "prorated", label: "Prorated" },
                { value: "adjusted", label: "Adjusted" },
                { value: "overtime", label: "With overtime" },
                { value: "refund", label: "Tax refund" },
              ],
              match: (p, v) =>
                v === "prorated"
                  ? !!p.proration
                  : v === "adjusted"
                    ? p.adjustments.length > 0
                    : v === "overtime"
                      ? p.totals.overtime > 0
                      : p.tax.pph21 < 0,
            },
          ]}
          filterValues={flag}
          onFilterValuesChange={setFlag}
          emptyTitle="No employees in this run"
        />
      ) : null}

      {tab === "inputs" && r.editable ? (
        <RunInputs entityId={r.entityId} month={r.month} version={r.calculatedAt} />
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
                  key: "m",
                  header: "Method",
                  cell: (b) => (
                    <span className="text-muted-foreground">
                      {b.bank === "BCA" ? "BCA to BCA, same day" : "BI-FAST from BCA"}
                    </span>
                  ),
                  csv: (b) => (b.bank === "BCA" ? "BCA" : "BI-FAST"),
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
          <Panel title="KlikBCA Bisnis bulk file">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Debit Account</dt>
                <dd className="text-foreground">BCA {ent.code} payroll</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Total</dt>
                <dd className="font-medium text-foreground tabular">{idr(t?.net ?? 0)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Last Generated</dt>
                <dd className="text-foreground">
                  {r.bankFileGeneratedAt ? fmtDateTime(r.bankFileGeneratedAt) : "-"}
                </dd>
              </div>
            </dl>
            <div className="mt-4">
              {approvedOrPaid ? (
                <Button
                  variant="outline"
                  onClick={downloadBank}
                  disabled={bank.pending}
                  className="w-full"
                >
                  <Download /> Download Bank File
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
          <Panel
            title="Approval chain"
            description={
              r.submittedAt
                ? `Submitted ${fmtDateTime(r.submittedAt)} by ${employeeById(r.submittedBy)?.fullName}`
                : undefined
            }
          >
            <ApprovalChain steps={r.steps} />
          </Panel>
          <Panel title="Activity">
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
          </Panel>
        </div>
      ) : null}

      <PayslipSheet
        payslip={sheet}
        open={!!sheet}
        onOpenChange={(v) => !v && setSheet(null)}
        paymentDate={r.paymentDate}
        onRemoveAdjustment={
          r.editable
            ? (adjId) =>
                withToast(removeAdj.run(r.id, adjId, actor), "Adjustment removed. Run recalculated")
            : undefined
        }
        onAdjust={
          r.editable
            ? (id) => {
                setSheet(null);
                setAdjOpen({ open: true, employeeId: id });
              }
            : undefined
        }
      />
      <AdjustmentDialog
        runId={r.id}
        employeeIds={(rows ?? []).map((p) => p.employeeId)}
        open={adjOpen.open}
        initialEmployeeId={adjOpen.employeeId}
        onOpenChange={(v) => setAdjOpen({ open: v })}
      />
      <DecisionDialog
        open={!!decision}
        onOpenChange={(v) => !v && setDecision(null)}
        decision={decision ?? "approved"}
        subject={`${fmtMonth(r.month)} payroll`}
        onConfirm={async (note) =>
          (
            await withToast(
              decidePayrollRun(r.id, actor, decision!, note).then(() => invalidate()),
              decision === "approved" ? "Payroll approved" : "Payroll rejected",
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm === "submit"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="Submit for Approval?"
        description={`${num(t?.headcount ?? 0)} employees, net pay ${idr(t?.net ?? 0)}. The run can't be changed while it waits for the approvers set in Settings › Approval Rules.`}
        confirmLabel="Submit for Approval"
        onConfirm={async () =>
          (
            await withToast(
              submitRunForApproval(r.id, actor).then(() => invalidate()),
              "Submitted for approval",
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm === "paid"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="Mark as paid?"
        description={`Confirm the bank has processed ${num(t?.headcount ?? 0)} transfers totalling ${idr(t?.net ?? 0)}. Every employee gets their ${fmtMonth(r.month)} payslip in the app, and PPh 21 and BPJS for this period become due.`}
        confirmLabel="Mark as Paid"
        onConfirm={async () =>
          (
            await withToast(
              markRunPaid(r.id, actor).then(() => invalidate()),
              "Payroll marked as paid",
            )
          ).ok
        }
      />
    </>
  );
}

/** One-time bonuses and allowances minus one-time deductions for this run. */
const adjustmentTotal = (p: PayslipRow) =>
  p.adjustments.reduce((a, x) => a + (x.kind === "Deduction" ? -x.amount : x.amount), 0);

/** The run's one-time amounts for one person; while editable, adds another in place. */
function AdjustmentCell({
  row,
  editable,
  onAdd,
}: {
  row: PayslipRow;
  editable: boolean;
  onAdd: () => void;
}) {
  const total = adjustmentTotal(row);
  if (row.adjustments.length)
    return (
      <span
        className={cn("whitespace-nowrap tabular", total < 0 && "text-danger")}
        title={row.adjustments.map((x) => `${x.label}: ${idr(x.amount)}`).join("\n")}
      >
        {total < 0 ? `-${idr(-total)}` : `+${idr(total)}`}
      </span>
    );
  if (!editable) return <span className="text-muted-foreground">-</span>;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onAdd();
      }}
      className="cursor-pointer text-muted-foreground hover:text-primary"
    >
      <span className="group-hover/row:hidden">-</span>
      <span className="hidden font-medium text-primary group-hover/row:inline">+ Add</span>
    </button>
  );
}

/** December's annual recalculation can return overpaid tax; show it as a refund, never "-Rp". */
function PphCell({ amount }: { amount: number }) {
  if (amount >= 0) return <>{idr(amount)}</>;
  return (
    <span
      className="whitespace-nowrap text-success"
      title="December recalculation returned overpaid tax"
    >
      Refund {idr(-amount)}
    </span>
  );
}

function Alert({ tone, children }: { tone: "warning" | "danger"; children: ReactNode }) {
  return (
    <div
      role="status"
      className={cn(
        "mb-6 flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm",
        tone === "warning" ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger",
      )}
    >
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

/** "6 Dec, 15:20": compact timestamp for stepper meta. */
function fmtDateTimeShort(v: string) {
  return `${fmtDayMonth(v)}, ${fmtTime(v)}`;
}
