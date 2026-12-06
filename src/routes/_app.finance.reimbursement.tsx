import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Receipt,
  ThumbsDown,
  ThumbsUp,
  Wallet,
  XCircle,
} from "lucide-react";
import { PageHeader, Panel, Metric, DetailList, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { fmtDate, fmtDateTime, fmtMonth, idr, idrShort, num, plural } from "@/lib/format";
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
import { ConfirmDialog, DecisionDialog } from "@/components/payroll/decision-dialog";
import { ReceiptPicker } from "@/components/finance/shared";
import { employeeById } from "@/mocks/data/employees";
import { jobLevels, levelById } from "@/mocks/data/company";
import { day, monthKey } from "@/mocks/dates";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/finance/reimbursement")({
  component: Page,
});

const STATUSES = ["Pending", "Approved", "Paid", "Rejected", "Cancelled"] as const;
const statusLabel = (s: string) => (s === "Pending" ? "Waiting approval" : s);

function Page() {
  const scope = useScope();
  const [tab, setTab] = useState("requests");
  const [creating, setCreating] = useState(false);
  const list = useApi(() => listReimbursements(), []);
  const rows = useMemo(
    () => (list.data ? scope.byEmployee(list.data) : undefined),
    [list.data, scope],
  );

  const year = String(new Date().getFullYear());
  const pending = (rows ?? []).filter((r) => r.status === "Pending");
  const approved = (rows ?? []).filter((r) => r.status === "Approved");
  const paidYtd = (rows ?? []).filter((r) => r.status === "Paid" && r.expenseDate.startsWith(year));
  const sum = (xs: ReimbursementRow[]) => xs.reduce((s, r) => s + r.amount, 0);

  return (
    <>
      <PageHeader
        title="Reimbursement"
        description="Medical, optical, dental, transport, phone and business trip claims against yearly limits by job level. Approved claims are paid with the next payroll."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New request
          </Button>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Waiting approval"
          icon={Clock}
          tone={pending.length ? "warning" : undefined}
          value={num(pending.length)}
          foot={idr(sum(pending))}
        />
        <Metric
          label="Approved for payroll"
          icon={CheckCircle2}
          value={idrShort(sum(approved))}
          foot={plural(approved.length, "claim")}
        />
        <Metric
          label={`Paid in ${year}`}
          icon={Wallet}
          value={idrShort(sum(paidYtd))}
          foot={plural(paidYtd.length, "claim")}
        />
        <Metric
          label="Claims this month"
          icon={Receipt}
          value={num((rows ?? []).filter((r) => r.requestDate.startsWith(monthKey(0))).length)}
          foot={fmtMonth(monthKey(0))}
        />
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="requests">Requests</TabsTrigger>
          <TabsTrigger value="balances">Balances</TabsTrigger>
          <TabsTrigger value="policies">Policies</TabsTrigger>
        </TabsList>
        <TabsContent value="requests">
          <Requests rows={rows} loading={list.loading} />
        </TabsContent>
        <TabsContent value="balances">
          <Balances />
        </TabsContent>
        <TabsContent value="policies">
          <Policies />
        </TabsContent>
      </Tabs>
      <NewRequestDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

function Requests({ rows, loading }: { rows?: ReimbursementRow[]; loading: boolean }) {
  const actor = useSession().employee.id;
  const [viewing, setViewing] = useState<string | null>(null);
  const [decision, setDecision] = useState<{
    row: ReimbursementRow;
    d: "approved" | "rejected";
  } | null>(null);
  const [cancelling, setCancelling] = useState<ReimbursementRow | null>(null);
  const current = rows?.find((r) => r.id === viewing) ?? null;

  const columns: Column<ReimbursementRow>[] = [
    {
      key: "code",
      header: "Request",
      cell: (r) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-foreground">{r.code}</p>
          <p className="text-xs text-muted-foreground">{fmtDate(r.requestDate)}</p>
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
      key: "policy",
      header: "Benefit",
      cell: (r) => (
        <div className="min-w-[10rem]">
          <p className="text-foreground">{r.policyName}</p>
          <p className="line-clamp-1 text-xs text-muted-foreground">{r.description}</p>
        </div>
      ),
      sort: (r) => r.policyName,
      csv: (r) => r.policyName,
      hideOnMobile: true,
    },
    {
      key: "exp",
      header: "Expense date",
      cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.expenseDate)}</span>,
      sort: (r) => r.expenseDate,
      hideOnMobile: true,
    },
    {
      key: "amt",
      header: "Amount",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => <span className="font-medium text-foreground">{idr(r.amount)}</span>,
      sort: (r) => r.amount,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <div className="whitespace-nowrap">
          <PayrollStatus status={statusLabel(r.status)} />
          {r.payrollMonth && (r.status === "Approved" || r.status === "Paid") ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fmtMonth(r.payrollMonth)} payroll
            </p>
          ) : null}
        </div>
      ),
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
      <Panel flush>
        <DataTable
          rows={rows}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => setViewing(r.id)}
          searchText={(r) => `${r.code} ${employeeById(r.employeeId)?.fullName} ${r.description}`}
          searchPlaceholder="Search request, employee or description"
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

      <Sheet open={!!current} onOpenChange={(v) => !v && setViewing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {current ? (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  {current.code} <PayrollStatus status={statusLabel(current.status)} />
                </SheetTitle>
                <SheetDescription>
                  {current.policyName}, submitted {fmtDateTime(current.submittedAt)}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-6 px-4 pb-6">
                <EmployeeCell employeeId={current.employeeId} />
                <p className="text-2xl font-semibold text-foreground">{idr(current.amount)}</p>
                <DetailList
                  items={[
                    { label: "Description", value: current.description },
                    { label: "Expense date", value: fmtDate(current.expenseDate) },
                    { label: "Merchant", value: current.receipts[0]?.merchant ?? "-" },
                    {
                      label: "Payment",
                      value: current.payrollMonth ? (
                        <span>
                          {fmtMonth(current.payrollMonth)} payroll
                          {current.payrollStatus
                            ? `, run ${current.payrollStatus.toLowerCase()}`
                            : ", run not started"}
                        </span>
                      ) : current.status === "Pending" ? (
                        "With the next payroll after approval"
                      ) : (
                        "-"
                      ),
                    },
                  ]}
                />
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">Receipts</h3>
                  <ul className="space-y-1.5">
                    {current.receipts.map((rc) => (
                      <li key={rc.path}>
                        <a
                          href={rc.path}
                          className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted"
                        >
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          <span className="min-w-0 flex-1 truncate text-foreground">{rc.name}</span>
                          <span className="text-xs text-muted-foreground">{idr(rc.amount)}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-foreground">Approval</h3>
                  <ApprovalChain steps={current.steps} roles={[]} />
                </div>
                {current.status === "Pending" ? (
                  <div className="flex flex-wrap gap-2 border-t pt-4">
                    <Button onClick={() => setDecision({ row: current, d: "approved" })}>
                      <ThumbsUp /> Approve
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setDecision({ row: current, d: "rejected" })}
                    >
                      <ThumbsDown /> Reject
                    </Button>
                    <Button
                      variant="ghost"
                      className="ml-auto text-danger"
                      onClick={() => setCancelling(current)}
                    >
                      <XCircle /> Cancel request
                    </Button>
                  </div>
                ) : null}
                {current.payrollMonth && current.status === "Paid" ? (
                  <p className="text-sm text-muted-foreground">
                    Paid as a non-taxable earning on the {fmtMonth(current.payrollMonth)} payslip.{" "}
                    <Link to="/payroll" className="font-medium text-plum hover:underline">
                      Go to payroll
                    </Link>
                  </p>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <DecisionDialog
        open={!!decision}
        onOpenChange={(v) => !v && setDecision(null)}
        decision={decision?.d ?? "approved"}
        subject={decision ? `${decision.row.code}, ${idr(decision.row.amount)}` : ""}
        onConfirm={async (note) =>
          (
            await withToast(
              decideReimbursementRequest(decision!.row.id, actor, decision!.d, note).then(() =>
                invalidate(),
              ),
              decision!.d === "approved" ? "Reimbursement approved" : "Reimbursement rejected",
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(v) => !v && setCancelling(null)}
        title="Cancel this request?"
        description={
          cancelling
            ? `${cancelling.code} for ${idr(cancelling.amount)} is withdrawn and its balance released.`
            : ""
        }
        confirmLabel="Cancel request"
        destructive
        onConfirm={async () =>
          (
            await withToast(
              cancelReimbursement(cancelling!.id).then(() => invalidate()),
              "Request cancelled",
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
      cell: (r) => (
        <EmployeeCell
          employeeId={r.employeeId}
          sub={`${entityCode(r.entityId)}, ${levelById(r.levelId)?.name}`}
        />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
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
      className: "whitespace-nowrap",
      cell: (r) => <span className="font-medium text-foreground">{idr(r.totalUsed)}</span>,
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
  if (!b || b.limit === null)
    return <span className="text-xs text-muted-foreground">Not eligible</span>;
  const share = b.limit ? Math.min(1, b.used / b.limit) : 0;
  return (
    <div
      className="min-w-[7rem]"
      title={`${idr(b.used)} of ${idr(b.limit)} used${b.pending ? `, ${idr(b.pending)} pending` : ""}`}
    >
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-foreground tabular-nums">
          {idrShort(b.used).replace("Rp", "").trim()}
        </span>
        <span className="text-muted-foreground tabular-nums">
          of {idrShort(b.limit).replace("Rp", "").trim()}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full",
            share >= 0.9 ? "bg-danger" : share >= 0.7 ? "bg-warning" : "bg-plum",
          )}
          style={{ width: `${share * 100}%` }}
        />
      </div>
    </div>
  );
}

function Policies() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {reimbursementPolicies.map((p) => (
        <Panel key={p.id} title={p.name} description={p.description}>
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-md bg-muted px-2 py-1">
              {p.taxable ? "Taxable earning" : "Non-taxable"}
            </span>
            <span className="rounded-md bg-muted px-2 py-1">
              {p.requiresReceipt ? "Receipt required" : "No receipt needed"}
            </span>
            <span className="rounded-md bg-muted px-2 py-1">Paid through payroll</span>
            {p.maxPerRequest ? (
              <span className="rounded-md bg-muted px-2 py-1">
                Up to {idr(p.maxPerRequest)} per claim
              </span>
            ) : null}
          </div>
          {p.unlimited ? (
            <p className="text-sm text-muted-foreground">
              No yearly limit. Each claim is checked against the trip's approved budget.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
              {jobLevels.map((l) => (
                <div key={l.id} className="flex justify-between gap-2 border-b border-dashed py-1">
                  <span className="text-muted-foreground">{l.name}</span>
                  <span className="whitespace-nowrap font-medium tabular-nums text-foreground">
                    {p.limits[l.id] === null || p.limits[l.id] === undefined
                      ? "-"
                      : idrShort(p.limits[l.id]!)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      ))}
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
        <div className="grid gap-4">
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
          <div className="grid gap-4 sm:grid-cols-2">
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
