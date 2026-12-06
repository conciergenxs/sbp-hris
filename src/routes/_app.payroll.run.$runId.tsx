import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { PageHeader, Panel, Metric, LoadingBlock, EmptyState } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { invalidate, useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtDateTime, fmtMonth, idr, idrShort, num } from "@/lib/format";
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
  PayrollStatus,
  RunStepper,
  downloadText,
  entityName,
  withToast,
} from "@/components/payroll/common";
import { PayslipSheet } from "@/components/payroll/payslip-sheet";
import { AdjustmentDialog } from "@/components/payroll/adjustment-dialog";
import { ConfirmDialog, DecisionDialog } from "@/components/payroll/decision-dialog";
import { branches, departmentById, departments, entityById } from "@/mocks/data/company";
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
  const [sheet, setSheet] = useState<PayslipRow | null>(null);
  const [adjOpen, setAdjOpen] = useState<{ open: boolean; employeeId?: string }>({ open: false });
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [confirm, setConfirm] = useState<null | "submit" | "lock" | "publish" | "paid">(null);
  const [tab, setTab] = useState("employees");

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

  const columns: Column<PayslipRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (p) => (
        <div>
          <EmployeeCell
            employeeId={p.employeeId}
            sub={`${p.employeeCode}, ${departmentById(p.departmentId)?.name ?? ""}`}
            link={false}
          />
          {p.proration || p.adjustments.length || p.tax.pph21 < 0 ? (
            <div className="mt-1 flex flex-wrap gap-1 pl-11">
              {p.proration ? (
                <span className="whitespace-nowrap rounded bg-info-soft px-1.5 py-0.5 text-[11px] font-medium text-info">
                  {p.joiner ? "Joiner" : p.leaver ? "Leaver" : "Prorated"}
                </span>
              ) : null}
              {p.adjustments.length ? (
                <span className="whitespace-nowrap rounded bg-amber-soft px-1.5 py-0.5 text-[11px] font-medium text-warning">
                  Adjusted
                </span>
              ) : null}
              {p.tax.pph21 < 0 ? (
                <span className="whitespace-nowrap rounded bg-success-soft px-1.5 py-0.5 text-[11px] font-medium text-success">
                  Tax refund
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      ),
      sort: (p) => p.name,
      csv: (p) => `${p.employeeCode} ${p.name}`,
      className: "min-w-[14rem]",
    },
    {
      key: "basic",
      header: "Basic",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(sumCode(p, ["BASIC"])),
      sort: (p) => sumCode(p, ["BASIC"]),
      hideOnMobile: true,
    },
    {
      key: "allow",
      header: "Allowances",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(p.totals.earnings - sumCode(p, ["BASIC", "OT", "PPH21_REFUND"])),
      sort: (p) => p.totals.earnings - sumCode(p, ["BASIC", "OT", "PPH21_REFUND"]),
      hideOnMobile: true,
    },
    {
      key: "ot",
      header: "Overtime",
      align: "right",
      className: "whitespace-nowrap",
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
      key: "earn",
      header: "Gross",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(p.totals.earnings),
      sort: (p) => p.totals.earnings,
    },
    {
      key: "pph",
      header: "PPh 21",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => (
        <span className={p.tax.pph21 < 0 ? "text-success" : undefined}>{idr(p.tax.pph21)}</span>
      ),
      sort: (p) => p.tax.pph21,
      hideOnMobile: true,
    },
    {
      key: "ded",
      header: "Deductions",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(p.totals.deductions),
      sort: (p) => p.totals.deductions,
      hideOnMobile: true,
    },
    {
      key: "net",
      header: "Net pay",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => <span className="font-semibold text-foreground">{idr(p.totals.net)}</span>,
      sort: (p) => p.totals.net,
    },
    {
      key: "pdf",
      header: "",
      cell: (p) => (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          asChild
          onClick={(e) => e.stopPropagation()}
        >
          <a href={p.pdfPath} aria-label={`Payslip PDF for ${p.name}`}>
            <FileText />
          </a>
        </Button>
      ),
    },
  ];

  const actions = (
    <>
      {r.editable ? (
        <>
          <Button variant="outline" onClick={() => setAdjOpen({ open: true })}>
            <Plus /> Adjustment
          </Button>
          <Button
            variant="outline"
            disabled={recalc.pending}
            onClick={() => withToast(recalc.run(r.id, actor), "Payroll recalculated")}
          >
            <RefreshCw className={recalc.pending ? "animate-spin" : undefined} />{" "}
            {recalc.pending ? "Recalculating" : "Recalculate"}
          </Button>
          <Button
            onClick={() => setConfirm("submit")}
            disabled={r.status !== "Calculated" || r.stale}
          >
            <Send /> Submit for approval
          </Button>
        </>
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
      {r.status === "Approved" ? (
        <Button onClick={() => setConfirm("lock")}>
          <Lock /> Lock run
        </Button>
      ) : null}
      {r.status === "Locked" || r.status === "Paid" ? (
        <>
          {!r.publishedAt ? (
            <Button variant="outline" onClick={() => setConfirm("publish")}>
              <Send /> Publish payslips
            </Button>
          ) : null}
          <Button variant="outline" onClick={downloadBank} disabled={bank.pending}>
            <Download /> {bank.pending ? "Generating" : "Bank transfer file"}
          </Button>
          {r.status === "Locked" ? (
            <Button
              onClick={() => setConfirm("paid")}
              disabled={!r.bankFileGeneratedAt}
              title={!r.bankFileGeneratedAt ? "Generate the bank transfer file first" : undefined}
            >
              <CheckCircle2 /> Mark as paid
            </Button>
          ) : null}
        </>
      ) : null}
    </>
  );

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Payroll runs", to: "/payroll" },
          { label: `${fmtMonth(r.month)}, ${ent.code}` },
        ]}
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            {fmtMonth(r.month)} payroll <PayrollStatus status={r.status} />
          </span>
        }
        description={`${ent.legalName}. Paid on ${fmtDate(r.paymentDate)}, cut-off ${fmtDate(r.cutoff.attendanceFrom)} to ${fmtDate(r.cutoff.attendanceTo)} for attendance and overtime.`}
        actions={actions}
      />

      <div className="mb-4 overflow-x-auto">
        <RunStepper status={r.status} />
      </div>

      {r.stale ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-warning">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">
            Salaries, loans or reimbursements changed after this run was calculated. Recalculate to
            include them before submitting.
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => withToast(recalc.run(r.id, actor), "Payroll recalculated")}
            disabled={recalc.pending}
          >
            <RefreshCw /> Recalculate
          </Button>
        </div>
      ) : null}
      {r.status === "Rejected" ? (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Rejected by{" "}
            {employeeById(r.steps.find((x) => x.status === "rejected")?.approverId)?.fullName}:{" "}
            {r.steps.find((x) => x.status === "rejected")?.note}. Make the corrections, recalculate
            and submit again.
          </span>
        </div>
      ) : null}
      {r.status === "Waiting approval" && waitingOn ? (
        <div className="mb-4 flex items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
          <ClockDot />
          <span className="flex-1 text-muted-foreground">
            Waiting for <span className="font-medium text-foreground">{waitingOn.fullName}</span>{" "}
            (step {waitingIdx + 1} of {r.steps.length}). Submitted {fmtDateTime(r.submittedAt)}.
          </span>
        </div>
      ) : null}

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Employees"
          icon={Users}
          value={num(t?.headcount ?? 0)}
          foot={t ? `${num(t.joiners)} joined, ${num(t.leavers)} leaving` : null}
        />
        <Metric
          label="Gross earnings"
          value={idrShort(t?.earnings ?? 0)}
          foot={t ? `Overtime ${idrShort(t.overtime)}` : null}
        />
        <Metric
          label="Total deductions"
          value={idrShort(t?.deductions ?? 0)}
          foot={t ? `Loans ${idrShort(t.loans)}` : null}
        />
        <Metric
          label="Net pay"
          icon={Wallet}
          tone="brand"
          value={idrShort(t?.net ?? 0)}
          foot={t ? idr(t.net) : null}
        />
        <Metric
          label="PPh 21"
          value={idrShort(t?.pph21 ?? 0)}
          foot={r.month.endsWith("-12") ? "Includes the annual reconciliation" : "TER monthly"}
        />
        <Metric
          label="BPJS, employee share"
          value={idrShort(t?.bpjsEmployee ?? 0)}
          foot="JHT 2%, JP 1%, Kesehatan 1%"
        />
        <Metric
          label="BPJS, company share"
          value={idrShort(t?.bpjsCompany ?? 0)}
          foot="JHT, JP, JKK, JKM, Kesehatan"
        />
        <Metric
          label="Employer cost"
          icon={Banknote}
          value={idrShort(t?.employerCost ?? 0)}
          foot="Gross plus company BPJS"
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="employees">Employees</TabsTrigger>
            <TabsTrigger value="adjustments">Adjustments ({r.adjustmentList.length})</TabsTrigger>
            <TabsTrigger value="departments">By department</TabsTrigger>
            <TabsTrigger value="bank">Bank transfer</TabsTrigger>
            <TabsTrigger value="approval">Approval and history</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="employees">
          <Panel flush>
            <DataTable
              rows={rows}
              loading={run.loading}
              columns={columns}
              rowKey={(p) => p.employeeId}
              searchText={(p) => `${p.name} ${p.employeeCode}`}
              searchPlaceholder="Search employee"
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
                  key: "branch",
                  label: "Sites",
                  options: branches
                    .filter((b) => b.entityId === r.entityId)
                    .map((b) => ({ value: b.id, label: b.name })),
                  match: (p, v) => p.branchId === v,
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
        </TabsContent>

        <TabsContent value="adjustments">
          <Panel
            title="One-off adjustments"
            description="Bonuses, allowances and deductions for this period only."
            actions={
              r.editable ? (
                <Button size="sm" onClick={() => setAdjOpen({ open: true })}>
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
                  cell: (a) => <PayrollStatus status={a.kind} />,
                  sort: (a) => a.kind,
                },
                {
                  key: "label",
                  header: "Description",
                  cell: (a) => (
                    <div>
                      <p className="text-foreground">{a.label}</p>
                      {a.note ? <p className="text-xs text-muted-foreground">{a.note}</p> : null}
                    </div>
                  ),
                  csv: (a) => a.label,
                },
                {
                  key: "tax",
                  header: "Taxable",
                  cell: (a) => (a.taxable ? "Yes" : "No"),
                  hideOnMobile: true,
                },
                {
                  key: "amount",
                  header: "Amount",
                  align: "right",
                  className: "whitespace-nowrap",
                  cell: (a) => (
                    <span className={a.kind === "Deduction" ? "text-danger" : undefined}>
                      {a.kind === "Deduction" ? "-" : ""}
                      {idr(a.amount)}
                    </span>
                  ),
                  sort: (a) => a.amount,
                },
                {
                  key: "by",
                  header: "Added",
                  cell: (a) => (
                    <span className="text-xs text-muted-foreground">
                      {employeeById(a.createdBy)?.fullName}, {fmtDate(a.createdAt)}
                    </span>
                  ),
                  hideOnMobile: true,
                },
                {
                  key: "rm",
                  header: "",
                  cell: (a) =>
                    r.editable ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-danger"
                        aria-label="Remove adjustment"
                        disabled={removeAdj.pending}
                        onClick={() =>
                          withToast(
                            removeAdj.run(r.id, a.id, actor),
                            "Adjustment removed. Run recalculated",
                          )
                        }
                      >
                        <Trash2 />
                      </Button>
                    ) : null,
                },
              ]}
              rowKey={(a) => a.id}
              emptyTitle="No adjustments in this run"
              emptyDescription={
                r.editable
                  ? "Add a bonus or a one-off deduction before submitting for approval."
                  : "Nothing was adjusted for this period."
              }
            />
          </Panel>
        </TabsContent>

        <TabsContent value="departments">
          <Panel flush>
            <DataTable
              rows={deptRows}
              columns={[
                {
                  key: "d",
                  header: "Department",
                  cell: (d) => (
                    <span className="font-medium text-foreground">
                      {departmentById(d.id)?.name}
                    </span>
                  ),
                  sort: (d) => departmentById(d.id)?.name,
                },
                {
                  key: "cc",
                  header: "Cost center",
                  cell: (d) => departmentById(d.id)?.costCenter,
                  sort: (d) => departmentById(d.id)?.costCenter,
                },
                {
                  key: "h",
                  header: "Employees",
                  align: "right",
                  className: "whitespace-nowrap",
                  cell: (d) => num(d.headcount),
                  sort: (d) => d.headcount,
                },
                {
                  key: "e",
                  header: "Gross",
                  align: "right",
                  className: "whitespace-nowrap",
                  cell: (d) => idr(d.earnings),
                  sort: (d) => d.earnings,
                },
                {
                  key: "o",
                  header: "Overtime",
                  align: "right",
                  className: "whitespace-nowrap",
                  cell: (d) => idr(d.overtime),
                  sort: (d) => d.overtime,
                  hideOnMobile: true,
                },
                {
                  key: "n",
                  header: "Net pay",
                  align: "right",
                  className: "whitespace-nowrap",
                  cell: (d) => idr(d.net),
                  sort: (d) => d.net,
                },
                {
                  key: "c",
                  header: "Employer cost",
                  align: "right",
                  className: "whitespace-nowrap",
                  cell: (d) => <span className="font-medium text-foreground">{idr(d.cost)}</span>,
                  sort: (d) => d.cost,
                },
              ]}
              rowKey={(d) => d.id}
              exportName={`payroll-by-department-${ent.code}-${r.month}`}
            />
          </Panel>
        </TabsContent>

        <TabsContent value="bank">
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel
              title="Transfer summary"
              description="Net pay by employee bank"
              className="lg:col-span-2"
              flush
            >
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
                    cell: (b) => (b.bank === "BCA" ? "BCA to BCA, same day" : "BI-FAST from BCA"),
                    csv: (b) => (b.bank === "BCA" ? "BCA" : "BI-FAST"),
                  },
                  {
                    key: "c",
                    header: "Transfers",
                    align: "right",
                    className: "whitespace-nowrap",
                    cell: (b) => num(b.count),
                    sort: (b) => b.count,
                  },
                  {
                    key: "a",
                    header: "Amount",
                    align: "right",
                    className: "whitespace-nowrap",
                    cell: (b) => idr(b.amount),
                    sort: (b) => b.amount,
                  },
                ]}
                rowKey={(b) => b.bank}
              />
            </Panel>
            <Panel title="KlikBCA Bisnis bulk file">
              <div className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                  Debit account BCA {ent.code} payroll. Upload the file in KlikBCA Bisnis under
                  Transfer Dana, Transfer Massal, then authorise with the token.
                </p>
                <p>
                  <span className="text-muted-foreground">Total:</span>{" "}
                  <span className="font-semibold tabular">{idr(t?.net ?? 0)}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {r.bankFileGeneratedAt
                    ? `Last generated ${fmtDateTime(r.bankFileGeneratedAt)}`
                    : "Not generated yet."}
                </p>
                {r.status === "Locked" || r.status === "Paid" ? (
                  <Button onClick={downloadBank} disabled={bank.pending} className="w-full">
                    <Download /> Download bank file
                  </Button>
                ) : (
                  <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                    Available once the run is approved and locked.
                  </p>
                )}
              </div>
            </Panel>
          </div>
        </TabsContent>

        <TabsContent value="approval">
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title="Approval chain"
              description={
                r.submittedAt
                  ? `Submitted ${fmtDateTime(r.submittedAt)} by ${employeeById(r.submittedBy)?.fullName}`
                  : "Payroll supervisor, then HC manager, then finance manager"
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
        </TabsContent>
      </Tabs>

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
        description={`${num(t?.headcount ?? 0)} employees, net pay ${idr(t?.net ?? 0)}. The payroll supervisor, HC manager and finance manager approve in turn. You can't change the run while it's waiting.`}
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
        title="Lock this run?"
        description="Locking freezes every payslip. Attendance, salary and finance changes after this go to next month's run."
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

function ClockDot() {
  return <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-warning" />;
}
