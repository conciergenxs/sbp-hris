import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Lock,
  Plus,
  RefreshCw,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import {
  PageHeader,
  Panel,
  Metric,
  LoadingBlock,
  EmptyState,
  Segmented,
} from "@/components/app/page";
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
  generateBankFile,
  getRun,
  lockPayrollRun,
  markRunPaid,
  publishPayslips,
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
import { departmentById, departments, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { titleNode } from "@/lib/title-case";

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
  const [sheet, setSheet] = useState<PayslipRow | null>(null);
  const [adjOpen, setAdjOpen] = useState<{ open: boolean; employeeId?: string }>({ open: false });
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [confirm, setConfirm] = useState<null | "submit" | "lock" | "publish" | "paid">(null);
  const [tab, setTab] = useState<"employees" | "adjustments" | "summary" | "bank" | "activity">(
    "employees",
  );

  const recalc = useMutation(recalculateRun);
  const bank = useMutation(generateBankFile);
  const removeAdj = useMutation(removeRunAdjustment);

  const r = run.data;
  const rows = r?.payslips;

  const deptRows = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        headcount: number;
        earnings: number;
        overtime: number;
        net: number;
        cost: number;
      }
    >();
    for (const p of rows ?? []) {
      const x = map.get(p.departmentId) ?? {
        id: p.departmentId,
        headcount: 0,
        earnings: 0,
        overtime: 0,
        net: 0,
        cost: 0,
      };
      x.headcount++;
      x.earnings += p.totals.earnings;
      x.overtime += p.totals.overtime;
      x.net += p.totals.net;
      x.cost += p.totals.employerCost;
      map.set(p.departmentId, x);
    }
    return [...map.values()].sort((a, b) => b.cost - a.cost);
  }, [rows]);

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
            <Link to="/payroll">Back to payroll runs</Link>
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

  const downloadBank = async () => {
    const res = await withToast(
      bank.run(r.id, actor),
      (f) => `Bank file ready: ${num(f.count)} transfers, ${idr(f.total)}`,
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
    r.lockedAt ? fmtDateTimeShort(r.lockedAt) : null,
    r.publishedAt ? fmtDateTimeShort(r.publishedAt) : null,
    r.paidAt
      ? fmtDateTimeShort(r.paidAt)
      : prog.current === 4 && r.bankFileGeneratedAt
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
            <Send /> Submit for approval
          </Button>
        );
      case "approve":
        return (
          <>
            <Button variant="outline" onClick={() => setDecision("rejected")}>
              Reject
            </Button>
            <Button onClick={() => setDecision("approved")}>
              <Check /> Approve
            </Button>
          </>
        );
      case "lock":
        return (
          <Button onClick={() => setConfirm("lock")}>
            <Lock /> Lock run
          </Button>
        );
      case "publish":
        return (
          <Button onClick={() => setConfirm("publish")}>
            <Send /> Publish payslips
          </Button>
        );
      case "bank":
        return (
          <Button onClick={downloadBank} disabled={bank.pending}>
            <Download /> {bank.pending ? "Generating" : "Download bank file"}
          </Button>
        );
      case "paid":
        return (
          <Button onClick={() => setConfirm("paid")}>
            <CheckCircle2 /> Mark as paid
          </Button>
        );
      default:
        return null;
    }
  })();

  const lockedOrPaid = r.status === "Locked" || r.status === "Paid";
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
        lockedOrPaid &&
          !r.publishedAt &&
          prog.action !== "publish" && {
            label: "Publish payslips",
            onSelect: () => setConfirm("publish"),
          },
        lockedOrPaid &&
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
          {p.adjustments.length ? <StatusBadge tone="warning">Adjusted</StatusBadge> : null}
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
      cell: (p) => idr(p.tax.pph21),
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
          { label: "Payroll runs", to: "/payroll" },
          { label: `${fmtMonth(r.month)}, ${ent.code}` },
        ]}
        title={`${fmtMonth(r.month)} payroll`}
        description={`${ent.legalName}, payday ${fmtDateDay(r.paymentDate)}`}
        actions={
          <>
            {menu}
            {primary}
          </>
        }
      />

      <Panel className="mb-6" bodyClassName="px-6 py-4">
        <Stepper
          steps={RUN_STEPS.map((label, i) => ({
            label,
            state: prog.states[i]!,
            meta: stepMeta[i],
          }))}
        />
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

      <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="Employees"
          value={num(t?.headcount ?? 0)}
          foot={t ? `${num(t.joiners)} joined, ${num(t.leavers)} leaving` : null}
        />
        <Metric
          label="Gross earnings"
          value={idrShort(t?.earnings ?? 0)}
          foot={t ? `Overtime ${idrShort(t.overtime)}` : null}
        />
        <Metric
          label="Net pay"
          value={idrShort(t?.net ?? 0)}
          foot={t ? `${idr(t.net)} ${r.status === "Paid" ? "transferred" : "to transfer"}` : null}
        />
        <Metric
          label="Employer cost"
          value={idrShort(t?.employerCost ?? 0)}
          foot={t ? `Company BPJS ${idrShort(t.bpjsCompany)}` : null}
        />
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: "employees", label: "Employees", count: rows?.length },
          { value: "adjustments", label: "Adjustments", count: r.adjustmentList.length },
          { value: "summary", label: "Summary" },
          { value: "bank", label: "Bank transfer" },
          { value: "activity", label: "Approval and activity" },
        ]}
      />

      {tab === "employees" ? (
        <Panel flush>
          <DataTable
            rows={rows}
            loading={run.loading}
            columns={columns}
            rowKey={(p) => p.employeeId}
            searchText={(p) => `${p.name} ${p.employeeCode}`}
            searchPlaceholder="Search employees"
            onRowClick={setSheet}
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
            exportName={`salary-detail-${ent.code}-${r.month}`}
            emptyTitle="No employees in this run"
            pageSize={25}
          />
        </Panel>
      ) : null}

      {tab === "adjustments" ? (
        <Panel
          title="One-off adjustments"
          actions={
            r.editable ? (
              <Button size="sm" variant="outline" onClick={() => setAdjOpen({ open: true })}>
                <Plus /> Add adjustment
              </Button>
            ) : null
          }
          flush
        >
          <DataTable
            rows={r.adjustmentList}
            columns={[
              {
                key: "emp",
                header: "Employee",
                cell: (a) => <EmployeeCell employeeId={a.employeeId} />,
                sort: (a) => employeeById(a.employeeId)?.fullName,
              },
              {
                key: "kind",
                header: "Type",
                cell: (a) => a.kind,
                sort: (a) => a.kind,
              },
              {
                key: "label",
                header: "Description",
                cell: (a) => (
                  <span className="block max-w-[22rem] truncate" title={a.note || undefined}>
                    {titleNode(a.label)}
                    {a.note ? <span className="text-muted-foreground">, {a.note}</span> : null}
                  </span>
                ),
                csv: (a) => [a.label, a.note].filter(Boolean).join(": "),
              },
              {
                key: "tax",
                header: "Taxable",
                cell: (a) => (a.taxable ? "Yes" : "No"),
                hideOnMobile: true,
              },
              {
                key: "by",
                header: "Added",
                align: "right",
                cell: (a) => fmtDate(a.createdAt),
                sort: (a) => a.createdAt,
                hideOnMobile: true,
              },
              {
                key: "amount",
                header: "Amount",
                align: "right",
                cell: (a) => `${a.kind === "Deduction" ? "-" : ""}${idr(a.amount)}`,
                sort: (a) => a.amount,
              },
              {
                key: "rm",
                header: "",
                align: "right",
                cell: (a) =>
                  r.editable ? (
                    <RowMenu
                      items={[
                        {
                          label: "Remove adjustment",
                          destructive: true,
                          disabled: removeAdj.pending,
                          onSelect: () =>
                            withToast(
                              removeAdj.run(r.id, a.id, actor),
                              "Adjustment removed. Run recalculated",
                            ),
                        },
                      ]}
                    />
                  ) : null,
              },
            ]}
            rowKey={(a) => a.id}
            emptyTitle="No adjustments in this run"
            emptyDescription={
              r.editable ? "Add a bonus or a one-off deduction." : "Nothing was adjusted."
            }
          />
        </Panel>
      ) : null}

      {tab === "summary" && t ? (
        <div className="space-y-7">
          <Panel title="Totals" flush>
            <dl className="grid divide-y sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
              {[
                ["Basic salary", t.basic],
                ["Allowances", t.allowances],
                ["Overtime", t.overtime],
                ["Reimbursements", t.reimbursement],
                ["Gross earnings", t.earnings],
                ["PPh 21", t.pph21],
                ["BPJS, employee share", t.bpjsEmployee],
                ["Loan installments", t.loans],
                ["Total deductions", t.deductions],
                ["Net pay", t.net],
                ["BPJS, company share", t.bpjsCompany],
                ["Employer cost", t.employerCost],
              ].map(([label, v]) => (
                <div
                  key={label as string}
                  className="flex items-center justify-between gap-4 border-b px-6 py-2.5 text-sm"
                >
                  <dt className="text-muted-foreground">{titleNode(label)}</dt>
                  <dd className="font-medium text-foreground tabular">{idr(v as number)}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="By department" flush>
            <DataTable
              rows={deptRows}
              columns={[
                {
                  key: "d",
                  header: "Department",
                  cell: (d) => (
                    <span className="text-foreground">
                      {departmentById(d.id)?.name}{" "}
                      <span className="text-muted-foreground">
                        {departmentById(d.id)?.costCenter}
                      </span>
                    </span>
                  ),
                  sort: (d) => departmentById(d.id)?.name,
                  csv: (d) => `${departmentById(d.id)?.name} (${departmentById(d.id)?.costCenter})`,
                },
                {
                  key: "h",
                  header: "Employees",
                  align: "right",
                  cell: (d) => num(d.headcount),
                  sort: (d) => d.headcount,
                },
                {
                  key: "e",
                  header: "Gross",
                  align: "right",
                  cell: (d) => idr(d.earnings),
                  sort: (d) => d.earnings,
                },
                {
                  key: "o",
                  header: "Overtime",
                  align: "right",
                  cell: (d) => idr(d.overtime),
                  sort: (d) => d.overtime,
                  hideOnMobile: true,
                },
                {
                  key: "n",
                  header: "Net pay",
                  align: "right",
                  cell: (d) => idr(d.net),
                  sort: (d) => d.net,
                  hideOnMobile: true,
                },
                {
                  key: "c",
                  header: "Employer cost",
                  align: "right",
                  cell: (d) => <span className="font-medium text-foreground">{idr(d.cost)}</span>,
                  sort: (d) => d.cost,
                },
              ]}
              rowKey={(d) => d.id}
              exportName={`payroll-by-department-${ent.code}-${r.month}`}
            />
          </Panel>
        </div>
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
              {lockedOrPaid ? (
                <Button
                  variant="outline"
                  onClick={downloadBank}
                  disabled={bank.pending}
                  className="w-full"
                >
                  <Download /> Download bank file
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">Available after the run is locked.</p>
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
        title="Submit for approval?"
        description={`${num(t?.headcount ?? 0)} employees, net pay ${idr(t?.net ?? 0)}. The run can't be changed while it waits for the payroll supervisor, HC manager and finance manager.`}
        confirmLabel="Submit for approval"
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
        open={confirm === "lock"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Lock ${fmtMonth(r.month)} payroll for ${ent.code}?`}
        description="Every payslip is frozen. Later changes go into next month's run."
        confirmLabel="Lock run"
        onConfirm={async () =>
          (
            await withToast(
              lockPayrollRun(r.id, actor).then(() => invalidate()),
              "Payroll locked",
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm === "publish"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="Publish payslips?"
        description={`${num(t?.headcount ?? 0)} employees will see their ${fmtMonth(r.month)} payslip in the employee app and get an email.`}
        confirmLabel="Publish payslips"
        onConfirm={async () =>
          (
            await withToast(
              publishPayslips(r.id, actor).then((n) => (invalidate(), n)),
              (n) => `${num(n)} payslips published`,
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm === "paid"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="Mark as paid?"
        description={`Confirm the bank has processed ${num(t?.headcount ?? 0)} transfers totalling ${idr(t?.net ?? 0)}. PPh 21 and BPJS for this period become due.`}
        confirmLabel="Mark as paid"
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
