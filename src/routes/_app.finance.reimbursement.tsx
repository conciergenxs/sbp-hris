import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, FileText, Plus } from "lucide-react";
import { PageHeader, Panel, Metric, LoadingBlock, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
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
import { fmtDate, fmtDateTime, fmtMonth, idr, idrShort, num } from "@/lib/format";
import {
  cancelReimbursement,
  createReimbursement,
  decideReimbursementRequest,
  getBalances,
  listBalances,
  listReimbursements,
  reimbursementPolicies,
  type BalanceRow,
  type ReimbursementRow,
} from "@/lib/api/finance";
import {
  ApprovalChain,
  EmployeePicker,
  Field,
  MoneyInput,
  PayrollStatus,
  entityCode,
  withToast,
} from "@/components/payroll/common";
import { ConfirmDialog } from "@/components/payroll/decision-dialog";
import {
  BulkDecision,
  DetailSheet,
  FactList,
  ReasonDialog,
  ReceiptPicker,
  RequestStatus,
  RowAction,
} from "@/components/finance/shared";
import { employeeById } from "@/mocks/data/employees";
import { jobLevels } from "@/mocks/data/company";
import { day } from "@/mocks/dates";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/finance/reimbursement")({
  // `new=1`: open the request form for yourself (the Home shortcuts).
  validateSearch: (s: Record<string, unknown>): { new?: boolean } =>
    s.new === true || s.new === "1" || s.new === 1 ? { new: true } : {},
  component: Page,
});

const STATUSES = ["Pending", "Approved", "Paid", "Rejected", "Cancelled"] as const;
const statusLabel = (s: string) => (s === "Pending" ? "Waiting approval" : s);

type Tab = "requests" | "balances" | "policies";
type View = "all" | "Pending" | "Approved";

function Page() {
  const scope = useScope();
  const [tab, setTab] = useState<Tab>("requests");
  const [creating, setCreating] = useState(false);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  useEffect(() => {
    if (!search.new) return;
    setCreating(true);
    navigate({ search: {}, replace: true });
  }, [search.new, navigate]);
  const list = useApi(() => listReimbursements(), []);
  const rows = useMemo(
    () => (list.data ? scope.byEmployee(list.data) : undefined),
    [list.data, scope],
  );
  const pending = (rows ?? []).filter((r) => r.status === "Pending");

  return (
    <>
      <PageHeader
        title="Reimbursement"
        description="Approved claims are paid with the next payroll."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New request
          </Button>
        }
      />
      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-6"
        options={[
          { value: "requests", label: "Requests", count: pending.length || undefined },
          { value: "balances", label: "Balances" },
          { value: "policies", label: "Policies" },
        ]}
      />
      {tab === "requests" ? <Requests rows={rows} loading={list.loading} /> : null}
      {tab === "balances" ? <Balances /> : null}
      {tab === "policies" ? <Policies /> : null}
      <NewRequestDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

function Requests({ rows, loading }: { rows?: ReimbursementRow[]; loading: boolean }) {
  const actor = useSession().employee.id;
  const [view, setView] = useState<View>("all");
  const [viewing, setViewing] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<ReimbursementRow | null>(null);
  const [cancelling, setCancelling] = useState<ReimbursementRow | null>(null);
  const [busy, setBusy] = useState(false);
  const current = rows?.find((r) => r.id === viewing) ?? null;

  const pending = (rows ?? []).filter((r) => r.status === "Pending");
  const approved = (rows ?? []).filter((r) => r.status === "Approved");
  const sum = (xs: ReimbursementRow[]) => xs.reduce((s, r) => s + r.amount, 0);
  const shown = useMemo(
    () => (view === "all" ? rows : rows?.filter((r) => r.status === view)),
    [rows, view],
  );

  /** After a decision, move to the next request waiting approval so review keeps flowing. */
  const advance = (from: ReimbursementRow) => {
    const next = pending.find((r) => r.id !== from.id);
    setViewing(next ? next.id : null);
  };
  const approve = async (r: ReimbursementRow) => {
    setBusy(true);
    const res = await withToast(
      decideReimbursementRequest(r.id, actor, "approved").then(() => invalidate()),
      `${r.code} approved`,
    );
    setBusy(false);
    if (res.ok) advance(r);
  };

  const columns: Column<ReimbursementRow>[] = [
    {
      key: "code",
      header: "Request",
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
      key: "policy",
      header: "Benefit",
      cell: (r) => r.policyName,
      sort: (r) => r.policyName,
      csv: (r) => r.policyName,
      hideOnMobile: true,
    },
    {
      key: "date",
      header: "Submitted",
      align: "right",
      cell: (r) => fmtDate(r.requestDate),
      sort: (r) => r.requestDate,
      hideOnMobile: true,
    },
    {
      key: "amt",
      header: "Amount",
      align: "right",
      cell: (r) => idr(r.amount),
      sort: (r) => r.amount,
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
      <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="Waiting approval"
          tone={pending.length ? "warning" : undefined}
          value={num(pending.length)}
          foot={idr(sum(pending))}
          onClick={() => setView((v) => (v === "Pending" ? "all" : "Pending"))}
          active={view === "Pending"}
        />
        <Metric
          label="Approved, to pay"
          value={num(approved.length)}
          foot={`${idr(sum(approved))} in the next payroll`}
          onClick={() => setView((v) => (v === "Approved" ? "all" : "Approved"))}
          active={view === "Approved"}
        />
      </div>
      <Panel flush>
        <DataTable
          rows={shown}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => setViewing(r.id)}
          selectable
          bulkActions={(sel, clear) => (
            <BulkDecision
              selected={sel}
              clear={clear}
              noun={["request", "requests"]}
              decide={(r, d, note) => decideReimbursementRequest(r.id, actor, d, note)}
            />
          )}
          searchText={(r) => `${r.code} ${employeeById(r.employeeId)?.fullName} ${r.description}`}
          searchPlaceholder="Search requests"
          filters={[
            {
              key: "status",
              label: "Statuses",
              options: STATUSES.map((s) => ({ value: s, label: statusLabel(s) })),
              match: (r, v) => r.status === v,
            },
            {
              key: "policy",
              label: "Benefits",
              options: reimbursementPolicies.map((p) => ({ value: p.id, label: p.name })),
              match: (r, v) => r.policyId === v,
            },
          ]}
          initialSort={{ key: "code", dir: "desc" }}
          exportName="reimbursements"
          emptyTitle="No reimbursement requests"
        />
      </Panel>

      <DetailSheet
        open={!!current}
        onOpenChange={(v) => !v && setViewing(null)}
        title={current?.code}
        status={current ? <RequestStatus status={current.status} /> : null}
        description={
          current ? `${current.policyName}, submitted ${fmtDateTime(current.submittedAt)}` : null
        }
        primary={
          current?.status === "Pending" ? (
            <Button onClick={() => approve(current)} disabled={busy}>
              <Check /> {busy ? "Approving" : "Approve"}
            </Button>
          ) : null
        }
        secondary={
          current?.status === "Pending" ? (
            <Button variant="outline" onClick={() => setRejecting(current)} disabled={busy}>
              Reject
            </Button>
          ) : null
        }
        menu={[
          current?.status === "Pending" && {
            label: "Cancel request",
            destructive: true,
            onSelect: () => setCancelling(current),
          },
        ]}
      >
        {current ? (
          <>
            <div className="flex items-center justify-between gap-4">
              <EmployeeCell employeeId={current.employeeId} size={36} />
              <p className="text-xl font-semibold text-foreground tabular">{idr(current.amount)}</p>
            </div>
            <FactList
              items={[
                { label: "Description", value: current.description },
                { label: "Expense date", value: fmtDate(current.expenseDate) },
                { label: "Merchant", value: current.receipts[0]?.merchant ?? "-" },
                {
                  label: "Payment",
                  value: current.payrollMonth ? (
                    current.status === "Paid" ? (
                      <Link to="/payroll" className="text-plum hover:underline">
                        {fmtMonth(current.payrollMonth)} payslip, non-taxable
                      </Link>
                    ) : (
                      `${fmtMonth(current.payrollMonth)} payroll${
                        current.payrollStatus
                          ? `, run ${current.payrollStatus.toLowerCase()}`
                          : ", run not started"
                      }`
                    )
                  ) : current.status === "Pending" ? (
                    "Next payroll after approval"
                  ) : (
                    "-"
                  ),
                },
              ]}
            />
            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">Receipts</h3>
              <ul className="divide-y rounded-lg border">
                {current.receipts.map((rc) => (
                  <li key={rc.path}>
                    <a
                      href={rc.path}
                      className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted"
                    >
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-foreground">{rc.name}</span>
                      <span className="text-muted-foreground tabular">{idr(rc.amount)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-3 text-sm font-semibold text-foreground">Approval</h3>
              <ApprovalChain steps={current.steps} roles={[]} />
            </section>
          </>
        ) : null}
      </DetailSheet>

      <ReasonDialog
        open={!!rejecting}
        onOpenChange={(v) => !v && setRejecting(null)}
        title={`Reject ${rejecting?.code ?? ""}?`}
        description={
          rejecting
            ? `${employeeById(rejecting.employeeId)?.fullName} sees this reason. ${idr(rejecting.amount)} returns to their balance.`
            : ""
        }
        confirmLabel="Reject request"
        destructive
        onConfirm={async (note) => {
          const r = rejecting!;
          const res = await withToast(
            decideReimbursementRequest(r.id, actor, "rejected", note).then(() => invalidate()),
            `${r.code} rejected`,
          );
          if (res.ok) advance(r);
          return res.ok;
        }}
      />
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(v) => !v && setCancelling(null)}
        title={`Cancel ${cancelling?.code ?? ""}?`}
        description={
          cancelling
            ? `The ${idr(cancelling.amount)} request is withdrawn and its balance released.`
            : ""
        }
        confirmLabel="Cancel request"
        destructive
        onConfirm={async () =>
          (
            await withToast(
              cancelReimbursement(cancelling!.id).then(() => invalidate()),
              `${cancelling!.code} cancelled`,
            )
          ).ok
        }
      />
    </>
  );
}

const SHOWN = ["rp-medical", "rp-optical", "rp-dental", "rp-transport", "rp-phone"];

function Balances() {
  const scope = useScope();
  const data = useApi(() => listBalances(), []);
  const rows = useMemo(
    () => (data.data ? scope.byEmployee(data.data) : undefined),
    [data.data, scope],
  );
  const columns: Column<BalanceRow>[] = [
    {
      key: "emp",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    ...SHOWN.map((pid): Column<BalanceRow> => ({
      key: pid,
      header: reimbursementPolicies.find((p) => p.id === pid)!.name.replace(" outpatient", ""),
      cell: (r) => <BalanceCell b={r.balances.find((b) => b.policyId === pid)} />,
      sort: (r) => r.balances.find((b) => b.policyId === pid)?.used ?? 0,
      csv: (r) => {
        const b = r.balances.find((x) => x.policyId === pid);
        return b ? `${b.used}/${b.limit ?? ""}` : "";
      },
      hideOnMobile: pid !== "rp-medical",
    })),
    {
      key: "used",
      header: "Used this year",
      align: "right",
      cell: (r) => idr(r.totalUsed),
      sort: (r) => r.totalUsed,
    },
  ];
  return (
    <Panel flush>
      <DataTable
        rows={rows}
        loading={data.loading}
        columns={columns}
        rowKey={(r) => r.employeeId}
        searchText={(r) =>
          `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId}`
        }
        searchPlaceholder="Search employee"
        filters={[
          {
            key: "co",
            label: "Companies",
            options: scope.entityIds.map((id) => ({ value: id, label: entityCode(id) })),
            match: (r, v) => r.entityId === v,
          },
          {
            key: "lv",
            label: "Levels",
            options: jobLevels.map((l) => ({ value: l.id, label: l.name })),
            match: (r, v) => r.levelId === v,
          },
        ]}
        initialSort={{ key: "used", dir: "desc" }}
        exportName={`reimbursement-balances-${new Date().getFullYear()}`}
      />
    </Panel>
  );
}

function BalanceCell({ b }: { b?: { used: number; limit: number | null; pending: number } }) {
  if (!b || b.limit === null) return <span className="text-muted-foreground">-</span>;
  const share = b.limit ? b.used / b.limit : 0;
  const short = (v: number) => idrShort(v).replace("Rp", "").trim();
  return (
    <span
      className="tabular"
      title={`${idr(b.used)} of ${idr(b.limit)} used${b.pending ? `, ${idr(b.pending)} pending` : ""}`}
    >
      <span
        className={
          share >= 0.9 ? "text-danger" : b.used ? "text-foreground" : "text-muted-foreground"
        }
      >
        {b.used ? short(b.used) : "0"}
      </span>
      <span className="text-muted-foreground"> / {short(b.limit)}</span>
    </span>
  );
}

function Policies() {
  const limited = reimbursementPolicies.filter((p) => !p.unlimited);
  return (
    <div className="space-y-7">
      <Panel title="Benefits" flush>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">Benefit</TableHead>
              <TableHead>Tax</TableHead>
              <TableHead>Receipt</TableHead>
              <TableHead className="pr-5 text-right">Per claim</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reimbursementPolicies.map((p) => (
              <TableRow key={p.id} className="hover:bg-transparent">
                <TableCell className="pl-5 font-medium text-foreground">{p.name}</TableCell>
                <TableCell>{p.taxable ? "Taxable" : "Non-taxable"}</TableCell>
                <TableCell>{p.requiresReceipt ? "Required" : "Not needed"}</TableCell>
                <TableCell className="pr-5 text-right tabular">
                  {p.maxPerRequest ? idr(p.maxPerRequest) : "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
      <Panel
        title="Yearly limit by job level"
        description="Business trips have no yearly limit; each claim is checked against the trip budget."
        flush
      >
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">Level</TableHead>
              {limited.map((p) => (
                <TableHead key={p.id} className="text-right last:pr-5">
                  {p.name.replace(" outpatient", "")}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobLevels.map((l) => (
              <TableRow key={l.id} className="hover:bg-transparent">
                <TableCell className="pl-5 text-foreground">{l.name}</TableCell>
                {limited.map((p) => (
                  <TableCell key={p.id} className="text-right tabular last:pr-5">
                    {p.limits[l.id] === null || p.limits[l.id] === undefined ? (
                      <span className="text-muted-foreground">-</span>
                    ) : (
                      idr(p.limits[l.id]!)
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </div>
  );
}

function NewRequestDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const s = useSession();
  const scope = useScope();
  const [employeeId, setEmployeeId] = useState("");
  const [policyId, setPolicyId] = useState("rp-medical");
  const [expenseDate, setExpenseDate] = useState(day(-2));
  const [amount, setAmount] = useState<number | "">("");
  const [merchant, setMerchant] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const create = useMutation(createReimbursement);
  const balances = useApi(
    () => (employeeId ? getBalances(employeeId) : Promise.resolve([])),
    [employeeId],
  );

  useEffect(() => {
    if (open) {
      setEmployeeId(s.employee.id);
      setPolicyId("rp-medical");
      setExpenseDate(day(-2));
      setAmount("");
      setMerchant("");
      setDescription("");
      setFiles([]);
      setTried(false);
    }
  }, [open, s.employee.id]);

  const policy = reimbursementPolicies.find((p) => p.id === policyId)!;
  const bal = balances.data?.find((b) => b.policyId === policyId);
  const over =
    bal && bal.remaining !== null && typeof amount === "number" && amount > bal.remaining;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New reimbursement request</DialogTitle>
          <DialogDescription>
            Goes to the employee's manager and HC for approval, then into the next payroll.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field label="Employee" error={tried && !employeeId ? "Choose an employee." : null}>
            <EmployeePicker
              value={employeeId}
              onChange={setEmployeeId}
              filter={(e) => scope.visibleEmployee(e)}
            />
          </Field>
          <Field label="Benefit">
            <Select value={policyId} onValueChange={setPolicyId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {reimbursementPolicies.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {employeeId ? (
            balances.loading && !balances.data ? (
              <LoadingBlock className="py-4" />
            ) : bal ? (
              <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm">
                {bal.limit === null && !policy.unlimited ? (
                  <p className="text-danger">
                    This employee's job level isn't eligible for {policy.name.toLowerCase()}.
                  </p>
                ) : policy.unlimited ? (
                  <p className="text-muted-foreground">
                    No yearly limit. {idr(bal.used)} claimed this year.
                  </p>
                ) : (
                  <p className="text-muted-foreground">
                    Remaining{" "}
                    <span className="font-semibold text-foreground">{idr(bal.remaining ?? 0)}</span>{" "}
                    of {idr(bal.limit ?? 0)} this year
                    {bal.pending ? `, ${idr(bal.pending)} waiting approval` : ""}.
                  </p>
                )}
              </div>
            ) : null
          ) : null}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Expense date" htmlFor="exp-date">
              <Input
                id="exp-date"
                type="date"
                value={expenseDate}
                max={day(0)}
                onChange={(e) => setExpenseDate(e.target.value)}
              />
            </Field>
            <Field
              label="Amount"
              htmlFor="amt"
              error={
                tried && !amount
                  ? "Enter the amount."
                  : over
                    ? "More than the remaining balance."
                    : null
              }
            >
              <MoneyInput
                id="amt"
                value={amount}
                onChange={setAmount}
                invalid={(tried && !amount) || !!over}
              />
            </Field>
          </div>
          <Field
            label="Merchant"
            htmlFor="merchant"
            error={tried && !merchant.trim() ? "Enter the merchant." : null}
          >
            <Input
              id="merchant"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder={policy.merchants[0]}
            />
          </Field>
          <Field
            label="Description"
            htmlFor="desc"
            error={tried && !description.trim() ? "Describe the expense." : null}
          >
            <Textarea
              id="desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <Field
            label="Receipts"
            error={tried && !files.length ? "Attach at least one receipt." : null}
          >
            <ReceiptPicker files={files} onChange={setFiles} invalid={tried && !files.length} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={create.pending}
            onClick={async () => {
              setTried(true);
              if (
                !employeeId ||
                !amount ||
                !merchant.trim() ||
                !description.trim() ||
                !files.length
              )
                return;
              const r = await withToast(
                create.run({
                  employeeId,
                  policyId,
                  expenseDate,
                  amount: Number(amount),
                  description,
                  merchant,
                  receiptCount: files.length,
                }),
                (x) => `${x.code} submitted for approval`,
              );
              if (r.ok) onOpenChange(false);
            }}
          >
            {create.pending ? "Submitting" : "Submit request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
