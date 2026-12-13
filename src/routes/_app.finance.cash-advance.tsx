import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Banknote, Check, CheckCircle2, FileText, Plus, ReceiptText } from "lucide-react";
import { PageHeader, Panel, Metric } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { invalidate, useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { fmtDate, fmtDateTime, fmtMonth, idr, num } from "@/lib/format";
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
import { ApprovalChain, EmployeePicker, Field, withToast } from "@/components/payroll/common";
import { ConfirmDialog } from "@/components/payroll/decision-dialog";
import {
  BulkDecision,
  DetailSheet,
  ExpenseLinesEditor,
  FactList,
  ReasonDialog,
  RequestStatus,
  RowAction,
} from "@/components/finance/shared";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { titleNode } from "@/lib/title-case";

export const Route = createFileRoute("/_app/finance/cash-advance")({
  // `new=1`: open the request form for yourself (the Home shortcuts).
  validateSearch: (s: Record<string, unknown>): { new?: boolean } =>
    s.new === true || s.new === "1" || s.new === 1 ? { new: true } : {},
  component: Page,
});

const STATUSES = ["Pending", "Approved", "Disbursed", "Settled", "Rejected", "Cancelled"] as const;
const statusLabel = (s: string) => (s === "Pending" ? "Waiting for approval" : s);

type View = "all" | "Pending" | "Approved" | "Disbursed" | "overdue";

function Page() {
  const scope = useScope();
  const actor = useSession().employee.id;
  const list = useApi(() => listCashAdvances(), []);
  const rows = useMemo(
    () => (list.data ? scope.byEmployee(list.data) : undefined),
    [list.data, scope],
  );
  const [view, setView] = useState<View>("all");
  const [creating, setCreating] = useState(false);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  useEffect(() => {
    if (!search.new) return;
    setCreating(true);
    navigate({ search: {}, replace: true });
  }, [search.new, navigate]);
  const [viewing, setViewing] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<CashAdvanceRow | null>(null);
  const [busy, setBusy] = useState(false);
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
  const shown = useMemo(
    () =>
      view === "all"
        ? rows
        : view === "overdue"
          ? rows?.filter((r) => r.overdue)
          : rows?.filter((r) => r.status === view),
    [rows, view],
  );
  const toggle = (v: View) => setView((x) => (x === v ? "all" : v));

  const advance = (from: CashAdvanceRow) => {
    const next = pending.find((r) => r.id !== from.id);
    setViewing(next ? next.id : null);
  };
  const approve = async (r: CashAdvanceRow) => {
    setBusy(true);
    const res = await withToast(
      decideCashAdvanceRequest(r.id, actor, "approved").then(() => invalidate()),
      `${r.code} approved`,
    );
    setBusy(false);
    if (res.ok) advance(r);
  };

  const columns: Column<CashAdvanceRow>[] = [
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
      key: "purpose",
      header: "Purpose",
      cell: (r) => (
        <span className="block max-w-[12.5rem] truncate" title={`${r.category}, ${r.destination}`}>
          {r.purpose}
        </span>
      ),
      sort: (r) => r.purpose,
      csv: (r) => r.purpose,
      hideOnMobile: true,
    },
    {
      key: "use",
      header: "Date of use",
      align: "right",
      cell: (r) => fmtDate(r.useDate),
      sort: (r) => r.useDate,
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
      cell: (r) =>
        r.status === "Disbursed" && !r.overdue ? (
          <StatusBadge tone="info">{`Settle by ${fmtDate(r.dueDate)}`}</StatusBadge>
        ) : (
          <RequestStatus status={r.status} overdue={r.overdue} />
        ),
      sort: (r) => (r.overdue ? "0" : r.status),
      csv: (r) => (r.overdue ? "Settlement overdue" : r.status),
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) =>
        r.status === "Pending" ? (
          <RowAction onClick={() => setViewing(r.id)}>Review</RowAction>
        ) : r.status === "Approved" ? (
          <RowAction onClick={() => setConfirm({ row: r, kind: "disburse" })}>Disburse</RowAction>
        ) : r.status === "Disbursed" ? (
          <RowAction onClick={() => setSettling(r)}>Settle</RowAction>
        ) : (
          <RowAction onClick={() => setViewing(r.id)}>Details</RowAction>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Cash advance"
        description="Advances are settled with receipts. Differences go through payroll."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New cash advance
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="Waiting for approval"
          tone={pending.length ? "warning" : undefined}
          value={num(pending.length)}
          foot={idr(sum(pending))}
          onClick={() => toggle("Pending")}
          active={view === "Pending"}
        />
        <Metric
          label="Ready to disburse"
          value={num(toDisburse.length)}
          foot={idr(sum(toDisburse))}
          onClick={() => toggle("Approved")}
          active={view === "Approved"}
        />
        <Metric
          label="Awaiting settlement"
          value={num(outstanding.length)}
          foot={`${idr(sum(outstanding))} outstanding`}
          onClick={() => toggle("Disbursed")}
          active={view === "Disbursed"}
        />
        <Metric
          label="Settlement overdue"
          tone={overdue.length ? "danger" : undefined}
          value={num(overdue.length)}
          foot={overdue.length ? idr(sum(overdue)) : "All within the due date"}
          onClick={() => toggle("overdue")}
          active={view === "overdue"}
        />
      </div>
      <Panel flush>
        <DataTable
          rows={shown}
          loading={list.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => setViewing(r.id)}
          selectable
          bulkActions={(sel, clear) => (
            <BulkDecision
              selected={sel}
              clear={clear}
              noun={["advance", "advances"]}
              decide={(r, d, note) => decideCashAdvanceRequest(r.id, actor, d, note)}
            />
          )}
          searchText={(r) =>
            `${r.code} ${employeeById(r.employeeId)?.fullName} ${r.purpose} ${r.destination}`
          }
          searchPlaceholder="Search advances"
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

      <DetailSheet
        open={!!current}
        onOpenChange={(v) => !v && setViewing(null)}
        title={current?.code}
        status={
          current ? <RequestStatus status={current.status} overdue={current.overdue} /> : null
        }
        description={
          current ? `${current.category}, submitted ${fmtDateTime(current.submittedAt)}` : null
        }
        primary={
          current?.status === "Pending" ? (
            <Button onClick={() => approve(current)} disabled={busy}>
              <Check /> {busy ? "Approving" : "Approve"}
            </Button>
          ) : current?.status === "Approved" ? (
            <Button onClick={() => setConfirm({ row: current, kind: "disburse" })}>
              <Banknote /> Disburse
            </Button>
          ) : current?.status === "Disbursed" ? (
            <Button onClick={() => setSettling(current)}>
              <ReceiptText /> Submit settlement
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
          (current?.status === "Pending" || current?.status === "Approved") && {
            label: "Cancel request",
            destructive: true,
            onSelect: () => setConfirm({ row: current!, kind: "cancel" }),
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
                { label: "Purpose", value: current.purpose },
                { label: "Destination", value: current.destination },
                { label: "Date of use", value: fmtDate(current.useDate) },
                { label: "Settle by", value: fmtDate(current.dueDate) },
                ...(current.disbursedAt
                  ? [
                      {
                        label: "Disbursed",
                        value: `${fmtDateTime(current.disbursedAt)} by ${employeeById(current.disbursedBy ?? "")?.fullName ?? "Finance"}`,
                      },
                    ]
                  : []),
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
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {current.settlement.variance === 0
                      ? "Settled exactly."
                      : current.settlement.variance > 0
                        ? `${idr(current.settlement.variance)} unused.`
                        : `${idr(-current.settlement.variance)} over the advance.`}
                  </span>{" "}
                  {current.settlement.resolution}
                  {current.settlement.payrollMonth
                    ? ` in the ${fmtMonth(current.settlement.payrollMonth)} payroll`
                    : ""}
                  , {fmtDate(current.settlement.submittedAt)}.
                </p>
                <a
                  href={current.settlement.receiptPath}
                  className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted"
                >
                  <FileText className="h-4 w-4 text-muted-foreground" /> Settlement report with
                  receipts
                </a>
              </div>
            ) : null}
            <section>
              <h3 className="mb-3 text-sm font-semibold text-foreground">Approval</h3>
              <ApprovalChain steps={current.steps} roles={[]} />
            </section>
          </>
        ) : null}
      </DetailSheet>

      <NewAdvanceDialog open={creating} onOpenChange={setCreating} />
      <SettlementDialog row={settling} onOpenChange={(v) => !v && setSettling(null)} />
      <ReasonDialog
        open={!!rejecting}
        onOpenChange={(v) => !v && setRejecting(null)}
        title={`Reject ${rejecting?.code ?? ""}?`}
        description={
          rejecting ? `${employeeById(rejecting.employeeId)?.fullName} sees this reason.` : ""
        }
        confirmLabel="Reject advance"
        destructive
        onConfirm={async (note) => {
          const r = rejecting!;
          const res = await withToast(
            decideCashAdvanceRequest(r.id, actor, "rejected", note).then(() => invalidate()),
            `${r.code} rejected`,
          );
          if (res.ok) advance(r);
          return res.ok;
        }}
      />
      <ConfirmDialog
        open={confirm?.kind === "disburse"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Disburse ${confirm?.row.code ?? ""}?`}
        description={
          confirm
            ? `Confirm ${idr(confirm.row.amount)} has been transferred to ${employeeById(confirm.row.employeeId)?.fullName}. Settlement is due ${fmtDate(confirm.row.dueDate)}.`
            : ""
        }
        confirmLabel="Mark as disbursed"
        onConfirm={async () =>
          (
            await withToast(
              disburseCashAdvance(confirm!.row.id, actor).then(() => invalidate()),
              `${confirm!.row.code} disbursed`,
            )
          ).ok
        }
      />
      <ConfirmDialog
        open={confirm?.kind === "cancel"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Cancel ${confirm?.row.code ?? ""}?`}
        description={confirm ? `The ${idr(confirm.row.amount)} request is withdrawn.` : ""}
        confirmLabel="Cancel request"
        destructive
        onConfirm={async () =>
          (
            await withToast(
              cancelCashAdvance(confirm!.row.id).then(() => invalidate()),
              `${confirm!.row.code} cancelled`,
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
      <h3 className="mb-2 text-sm font-semibold text-foreground">{titleNode(title)}</h3>
      <div className="divide-y rounded-lg border text-sm">
        {lines.map((l, i) => (
          <div key={i} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="min-w-0 truncate text-foreground" title={l.type}>
              {l.description}
            </span>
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
          <DialogTitle>New cash advance</DialogTitle>
          <DialogDescription>
            Approved by the employee's manager and the finance manager.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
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
          <div className="grid gap-5 sm:grid-cols-2">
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
