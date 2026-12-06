import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  FileText,
  HandCoins,
  Plus,
  ReceiptText,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from "lucide-react";
import { PageHeader, Panel, Metric, DetailList } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { invalidate, useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { fmtDate, fmtDateTime, fmtMonth, idr, idrShort, num, plural } from "@/lib/format";
import {
  CASH_ADVANCE_CATEGORIES,
  cancelCashAdvance,
  createCashAdvance,
  decideCashAdvanceRequest,
  disburseCashAdvance,
  listCashAdvances,
  submitSettlement,
  type CashAdvanceCategory,
  type CashAdvanceRow,
  type ExpenseLine,
} from "@/lib/api/finance";
import {
  ApprovalChain,
  EmployeePicker,
  Field,
  PayrollStatus,
  withToast,
} from "@/components/payroll/common";
import { ConfirmDialog, DecisionDialog } from "@/components/payroll/decision-dialog";
import { ExpenseLinesEditor } from "@/components/finance/shared";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

export const Route = createFileRoute("/_app/finance/cash-advance")({
  component: Page,
});

const STATUSES = ["Pending", "Approved", "Disbursed", "Settled", "Rejected", "Cancelled"] as const;
const statusLabel = (s: string) => (s === "Pending" ? "Waiting approval" : s);

function Page() {
  const scope = useScope();
  const actor = useSession().employee.id;
  const list = useApi(() => listCashAdvances(), []);
  const rows = useMemo(
    () => (list.data ? scope.byEmployee(list.data) : undefined),
    [list.data, scope],
  );
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [decision, setDecision] = useState<{
    row: CashAdvanceRow;
    d: "approved" | "rejected";
  } | null>(null);
  const [confirm, setConfirm] = useState<{
    row: CashAdvanceRow;
    kind: "disburse" | "cancel";
  } | null>(null);
  const [settling, setSettling] = useState<CashAdvanceRow | null>(null);
  const current = rows?.find((r) => r.id === viewing) ?? null;

  const outstanding = (rows ?? []).filter((r) => r.status === "Disbursed");
  const overdue = outstanding.filter((r) => r.overdue);
  const pending = (rows ?? []).filter((r) => r.status === "Pending");
  const toDisburse = (rows ?? []).filter((r) => r.status === "Approved");
  const sum = (xs: CashAdvanceRow[]) => xs.reduce((s, r) => s + r.amount, 0);

  const columns: Column<CashAdvanceRow>[] = [
    {
      key: "code",
      header: "Request",
      cell: (r) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-foreground">{r.code}</p>
          <p className="text-xs text-muted-foreground">{fmtDate(r.submittedAt)}</p>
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
      key: "purpose",
      header: "Purpose",
      cell: (r) => (
        <div className="min-w-[12rem]">
          <p className="line-clamp-1 text-foreground">{r.purpose}</p>
          <p className="text-xs text-muted-foreground">
            {r.category}, {r.destination}
          </p>
        </div>
      ),
      sort: (r) => r.category,
      csv: (r) => r.purpose,
      hideOnMobile: true,
    },
    {
      key: "use",
      header: "Date of use",
      cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.useDate)}</span>,
      sort: (r) => r.useDate,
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
          {r.overdue ? (
            <StatusBadge tone="danger">Settlement overdue</StatusBadge>
          ) : (
            <PayrollStatus status={statusLabel(r.status)} />
          )}
          {r.status === "Disbursed" ? (
            <p className="mt-0.5 text-xs text-muted-foreground">Settle by {fmtDate(r.dueDate)}</p>
          ) : null}
          {r.status === "Settled" && r.settlement && r.settlement.variance !== 0 ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{r.settlement.resolution}</p>
          ) : null}
        </div>
      ),
      sort: (r) => (r.overdue ? "0" : r.status),
      csv: (r) => (r.overdue ? "Settlement overdue" : r.status),
    },
    {
      key: "act",
      header: "",
      cell: (r) => (
        <div
          className="flex justify-end gap-1 whitespace-nowrap"
          onClick={(e) => e.stopPropagation()}
        >
          {r.status === "Pending" ? (
            <>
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
            </>
          ) : r.status === "Approved" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirm({ row: r, kind: "disburse" })}
            >
              Disburse
            </Button>
          ) : r.status === "Disbursed" ? (
            <Button variant="outline" size="sm" onClick={() => setSettling(r)}>
              Settle
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Cash advance"
        description="Advances for business trips, trade shows and purchases. Approved by the manager and finance, disbursed by finance, then settled with receipts. Differences go through payroll."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> Request cash advance
          </Button>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Outstanding"
          icon={HandCoins}
          value={idrShort(sum(outstanding))}
          foot={`${plural(outstanding.length, "advance")} not yet settled`}
        />
        <Metric
          label="Settlement overdue"
          icon={AlertTriangle}
          tone={overdue.length ? "danger" : undefined}
          value={num(overdue.length)}
          foot={overdue.length ? idr(sum(overdue)) : "All within the due date"}
        />
        <Metric
          label="Waiting approval"
          icon={Clock}
          tone={pending.length ? "warning" : undefined}
          value={num(pending.length)}
          foot={idr(sum(pending))}
        />
        <Metric
          label="Ready to disburse"
          icon={Banknote}
          value={num(toDisburse.length)}
          foot={idr(sum(toDisburse))}
        />
      </div>
      <Panel flush>
        <DataTable
          rows={rows}
          loading={list.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => setViewing(r.id)}
          searchText={(r) =>
            `${r.code} ${employeeById(r.employeeId)?.fullName} ${r.purpose} ${r.destination}`
          }
          searchPlaceholder="Search request, employee or purpose"
          filters={[
            {
              key: "status",
              label: "Statuses",
              options: [
                ...STATUSES.map((s) => ({ value: s, label: statusLabel(s) })),
                { value: "overdue", label: "Settlement overdue" },
              ],
              match: (r, v) => (v === "overdue" ? r.overdue : r.status === v),
            },
            {
              key: "cat",
              label: "Categories",
              options: CASH_ADVANCE_CATEGORIES.map((c) => ({ value: c, label: c })),
              match: (r, v) => r.category === v,
            },
          ]}
          initialSort={{ key: "code", dir: "desc" }}
          exportName="cash-advances"
          emptyTitle="No cash advances"
        />
      </Panel>

      <Sheet open={!!current} onOpenChange={(v) => !v && setViewing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {current ? (
            <>
              <SheetHeader>
                <SheetTitle className="flex flex-wrap items-center gap-2">
                  {current.code}{" "}
                  {current.overdue ? (
                    <StatusBadge tone="danger">Settlement overdue</StatusBadge>
                  ) : (
                    <PayrollStatus status={statusLabel(current.status)} />
                  )}
                </SheetTitle>
                <SheetDescription>
                  {current.category}, submitted {fmtDateTime(current.submittedAt)}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-6 px-4 pb-6">
                <EmployeeCell employeeId={current.employeeId} />
                <DetailList
                  items={[
                    { label: "Purpose", value: current.purpose },
                    { label: "Destination", value: current.destination },
                    { label: "Date of use", value: fmtDate(current.useDate) },
                    { label: "Settle by", value: fmtDate(current.dueDate) },
                    {
                      label: "Disbursed",
                      value: current.disbursedAt
                        ? `${fmtDateTime(current.disbursedAt)} by ${employeeById(current.disbursedBy ?? "")?.fullName ?? "Finance"}`
                        : "-",
                    },
                  ]}
                />
                <LinesTable title="Requested" lines={current.lines} total={current.amount} />
                {current.settlement ? (
                  <div className="space-y-3">
                    <LinesTable
                      title="Actual expenses"
                      lines={current.settlement.lines}
                      total={current.settlement.actual}
                    />
                    <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm">
                      <p className="font-medium text-foreground">
                        {current.settlement.variance === 0
                          ? "Settled exactly"
                          : current.settlement.variance > 0
                            ? `${idr(current.settlement.variance)} unused`
                            : `${idr(-current.settlement.variance)} spent over the advance`}
                      </p>
                      <p className="text-muted-foreground">
                        {current.settlement.resolution}
                        {current.settlement.payrollMonth
                          ? ` in the ${fmtMonth(current.settlement.payrollMonth)} payroll`
                          : ""}
                        . Settled {fmtDateTime(current.settlement.submittedAt)}.
                      </p>
                    </div>
                    <a
                      href={current.settlement.receiptPath}
                      className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted"
                    >
                      <FileText className="h-4 w-4 text-muted-foreground" /> Settlement report with
                      receipts
                    </a>
                  </div>
                ) : null}
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-foreground">Approval</h3>
                  <ApprovalChain steps={current.steps} roles={[]} />
                </div>
                <div className="flex flex-wrap gap-2 border-t pt-4">
                  {current.status === "Pending" ? (
                    <>
                      <Button onClick={() => setDecision({ row: current, d: "approved" })}>
                        <ThumbsUp /> Approve
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setDecision({ row: current, d: "rejected" })}
                      >
                        <ThumbsDown /> Reject
                      </Button>
                    </>
                  ) : null}
                  {current.status === "Approved" ? (
                    <Button onClick={() => setConfirm({ row: current, kind: "disburse" })}>
                      <Banknote /> Disburse
                    </Button>
                  ) : null}
                  {current.status === "Disbursed" ? (
                    <Button onClick={() => setSettling(current)}>
                      <ReceiptText /> Submit settlement
                    </Button>
                  ) : null}
                  {current.status === "Pending" || current.status === "Approved" ? (
                    <Button
                      variant="ghost"
                      className="ml-auto text-danger"
                      onClick={() => setConfirm({ row: current, kind: "cancel" })}
                    >
                      <XCircle /> Cancel request
                    </Button>
                  ) : null}
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <NewAdvanceDialog open={creating} onOpenChange={setCreating} />
      <SettlementDialog row={settling} onOpenChange={(v) => !v && setSettling(null)} />
      <DecisionDialog
        open={!!decision}
        onOpenChange={(v) => !v && setDecision(null)}
        decision={decision?.d ?? "approved"}
        subject={decision ? `${decision.row.code}, ${idr(decision.row.amount)}` : ""}
        onConfirm={async (note) =>
          (
            await withToast(
              decideCashAdvanceRequest(decision!.row.id, actor, decision!.d, note).then(() =>
                invalidate(),
              ),
              decision!.d === "approved" ? "Cash advance approved" : "Cash advance rejected",
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm?.kind === "disburse"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="Disburse cash advance?"
        description={
          confirm
            ? `Confirm ${idr(confirm.row.amount)} has been transferred to ${employeeById(confirm.row.employeeId)?.fullName}. The settlement is due ${fmtDate(confirm.row.dueDate)}.`
            : ""
        }
        confirmLabel="Mark as disbursed"
        onConfirm={async () =>
          (
            await withToast(
              disburseCashAdvance(confirm!.row.id, actor).then(() => invalidate()),
              "Cash advance disbursed",
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm?.kind === "cancel"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="Cancel this request?"
        description={
          confirm ? `${confirm.row.code} for ${idr(confirm.row.amount)} will be withdrawn.` : ""
        }
        confirmLabel="Cancel request"
        destructive
        onConfirm={async () =>
          (
            await withToast(
              cancelCashAdvance(confirm!.row.id).then(() => invalidate()),
              "Request cancelled",
            )
          ).ok
        }
      />
    </>
  );
}

function LinesTable({
  title,
  lines,
  total,
}: {
  title: string;
  lines: ExpenseLine[];
  total: number;
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-foreground">{title}</h3>
      <div className="divide-y rounded-lg border text-sm">
        {lines.map((l, i) => (
          <div key={i} className="flex items-start justify-between gap-3 px-3 py-2">
            <div className="min-w-0">
              <p className="text-foreground">{l.description}</p>
              <p className="text-xs text-muted-foreground">{l.type}</p>
            </div>
            <span className="whitespace-nowrap tabular-nums">{idr(l.amount)}</span>
          </div>
        ))}
        <div className="flex justify-between gap-3 bg-muted/40 px-3 py-2 font-medium text-foreground">
          <span>Total</span>
          <span className="whitespace-nowrap tabular-nums">{idr(total)}</span>
        </div>
      </div>
    </div>
  );
}

const blankLine = (): ExpenseLine => ({ type: "Transport", description: "", amount: 0 });

function NewAdvanceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const s = useSession();
  const scope = useScope();
  const [employeeId, setEmployeeId] = useState("");
  const [category, setCategory] = useState<CashAdvanceCategory>("Business trip");
  const [purpose, setPurpose] = useState("");
  const [destination, setDestination] = useState("");
  const [useDate, setUseDate] = useState(day(7));
  const [lines, setLines] = useState<ExpenseLine[]>([blankLine()]);
  const [tried, setTried] = useState(false);
  const create = useMutation(createCashAdvance);
  useEffect(() => {
    if (open) {
      setEmployeeId(s.employee.id);
      setCategory("Business trip");
      setPurpose("");
      setDestination("");
      setUseDate(day(7));
      setLines([blankLine()]);
      setTried(false);
    }
  }, [open, s.employee.id]);
  const total = lines.reduce((x, l) => x + (l.amount || 0), 0);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Request cash advance</DialogTitle>
          <DialogDescription>
            Approved by the employee's manager and the finance manager. Settle with receipts after
            use.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employee">
              <EmployeePicker
                value={employeeId}
                onChange={setEmployeeId}
                filter={(e) => scope.visibleEmployee(e)}
              />
            </Field>
            <Field label="Category">
              <Select value={category} onValueChange={(v) => setCategory(v as CashAdvanceCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CASH_ADVANCE_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field
            label="Purpose"
            htmlFor="ca-purpose"
            error={tried && !purpose.trim() ? "Enter the purpose." : null}
          >
            <Textarea
              id="ca-purpose"
              rows={2}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Supplier audit, metal findings vendor"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Destination" htmlFor="ca-dest">
              <Input
                id="ca-dest"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Surabaya"
              />
            </Field>
            <Field label="Date of use" htmlFor="ca-date">
              <Input
                id="ca-date"
                type="date"
                value={useDate}
                min={day(0)}
                onChange={(e) => setUseDate(e.target.value)}
              />
            </Field>
          </div>
          <Field
            label="Estimated expenses"
            error={tried && !total ? "Add at least one expense with an amount." : null}
          >
            <ExpenseLinesEditor lines={lines} onChange={setLines} />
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
              if (!purpose.trim() || !total) return;
              const r = await withToast(
                create.run({ employeeId, category, purpose, destination, useDate, lines }),
                (x) => `${x.code} submitted for ${idr(x.amount)}`,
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

function SettlementDialog({
  row,
  onOpenChange,
}: {
  row: CashAdvanceRow | null;
  onOpenChange: (v: boolean) => void;
}) {
  const [lines, setLines] = useState<ExpenseLine[]>([]);
  const [returned, setReturned] = useState("payroll");
  const save = useMutation(submitSettlement);
  useEffect(() => {
    if (row) {
      setLines(row.lines.map((l) => ({ ...l })));
      setReturned("payroll");
    }
  }, [row]);
  const actual = lines.reduce((s, l) => s + (l.amount || 0), 0);
  const variance = row ? row.amount - actual : 0;
  return (
    <Dialog open={!!row} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        {row ? (
          <>
            <DialogHeader>
              <DialogTitle>Settle {row.code}</DialogTitle>
              <DialogDescription>
                Enter the actual expenses from the receipts. Advance received {idr(row.amount)}.
              </DialogDescription>
            </DialogHeader>
            <ExpenseLinesEditor lines={lines} onChange={setLines} compareTo={row.amount} />
            {variance > 0 ? (
              <div className="space-y-2 rounded-lg border p-4">
                <p className="text-sm font-medium text-foreground">
                  How is the unused {idr(variance)} returned?
                </p>
                <RadioGroup value={returned} onValueChange={setReturned} className="gap-2">
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="payroll" id="ret-payroll" />
                    <Label htmlFor="ret-payroll" className="font-normal">
                      Deduct from the next payroll
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="transfer" id="ret-transfer" />
                    <Label htmlFor="ret-transfer" className="font-normal">
                      Already returned to the company account
                    </Label>
                  </div>
                </RadioGroup>
              </div>
            ) : variance < 0 ? (
              <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                The extra {idr(-variance)} is paid to the employee as a non-taxable earning in the
                next payroll.
              </p>
            ) : (
              <p className="flex items-center gap-2 rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-success" /> Expenses match the advance.
                Nothing to return.
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                disabled={save.pending}
                onClick={async () => {
                  const r = await withToast(
                    save.run(row.id, lines, returned === "transfer"),
                    (x) => `${x.code} settled. ${x.settlement?.resolution}`,
                  );
                  if (r.ok) onOpenChange(false);
                }}
              >
                {save.pending ? "Saving" : "Submit settlement"}
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
