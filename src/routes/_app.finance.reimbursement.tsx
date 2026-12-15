import { SelfRequester } from "@/components/app/self-requester";
import {
  benefitBalances,
  claimableFamily,
  requestError,
  submitReimbursement,
} from "@/lib/api/app-requests";
import { translate } from "@/lib/app/i18n";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookOpen, Check, FileText, Paperclip, Plus, X } from "lucide-react";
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
import {
  fmtDate,
  fmtDateTime,
  fmtMonth,
  fmtDateDay,
  fmtRelative,
  idr,
  idrShort,
  plural,
} from "@/lib/format";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SheetActions } from "@/components/app/sheet-actions";
import { companyColumn, employeeCompanyFilter } from "@/components/app/company";
import { ApprovalSteps } from "@/components/employees/approval-steps";
import {
  Banner,
  DetailBody,
  DetailHeader,
  Facts,
  Section,
  StatGrid,
  type BannerTone,
} from "@/components/time/detail-sheet";
import {
  createReimbursement,
  decideReimbursementRequest,
  getBalances,
  listReimbursements,
  reimbursementPolicies,
  type ReimbursementRow,
} from "@/lib/api/finance";
import { Field, MoneyInput, withToast } from "@/components/payroll/common";
import {
  BulkDecision,
  ReasonDialog,
  ReceiptPicker,
  RequestStatus,
} from "@/components/finance/shared";
import { employeeById } from "@/mocks/data/employees";
import { jobLevels } from "@/mocks/data/company";
import { day } from "@/mocks/dates";
import { DateField } from "@/components/time/shared";

export const Route = createFileRoute("/_app/finance/reimbursement")({
  // `new=1`: open the request form for yourself (the Home shortcuts).
  validateSearch: (s: Record<string, unknown>): { new?: boolean } =>
    s.new === true || s.new === "1" || s.new === 1 ? { new: true } : {},
  component: Page,
});

const STATUS_VIEWS = ["Pending", "Approved", "Paid", "Rejected"] as const;
type StatusView = (typeof STATUS_VIEWS)[number];
const statusLabel = (s: string) => (s === "Pending" ? "Waiting for approval" : s);

function Page() {
  const scope = useScope();
  /** "self" when opened from the Home shortcut, "other" from this page's button. */
  const [creating, setCreating] = useState<"self" | "other" | null>(null);
  const [policiesOpen, setPoliciesOpen] = useState(false);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  useEffect(() => {
    if (!search.new) return;
    setCreating("self");
    navigate({ search: {}, replace: true });
  }, [search.new, navigate]);
  const list = useApi(() => listReimbursements(), []);
  const rows = useMemo(
    () => (list.data ? scope.byEmployee(list.data) : undefined),
    [list.data, scope],
  );
  return (
    <div>
      <PageHeader
        title="Reimbursement"
        actions={
          <>
            <Button variant="outline" onClick={() => setPoliciesOpen(true)}>
              <BookOpen /> Policies
            </Button>
            <Button onClick={() => setCreating("other")}>
              <Plus /> Request reimbursement
            </Button>
          </>
        }
      />
      <Requests rows={rows} loading={list.loading} />
      <Sheet open={policiesOpen} onOpenChange={setPoliciesOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-4xl">
          <SheetHeader className="border-b px-6 py-5 text-left">
            <SheetTitle>Reimbursement policies</SheetTitle>
            <SheetDescription>
              Yearly limits follow the job level. Approved claims are transferred every Friday,
              apart from payroll.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <Policies />
          </div>
        </SheetContent>
      </Sheet>
      <NewRequestDialog
        open={!!creating}
        forSelf={creating === "self"}
        onOpenChange={(v) => !v && setCreating(null)}
      />
    </div>
  );
}

function Requests({ rows, loading }: { rows?: ReimbursementRow[]; loading: boolean }) {
  const scope = useScope();
  const actor = useSession().employee.id;
  const [viewing, setViewing] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<ReimbursementRow | null>(null);
  const [busy, setBusy] = useState(false);
  const current = rows?.find((r) => r.id === viewing) ?? null;

  const pending = (rows ?? []).filter((r) => r.status === "Pending");
  const approved = (rows ?? []).filter((r) => r.status === "Approved");
  const sum = (xs: ReimbursementRow[]) => xs.reduce((s, r) => s + r.amount, 0);
  // Approved claims go out by transfer every Friday, apart from payroll.
  const friday = (() => {
    const d = new Date(`${day(0)}T00:00:00`);
    d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
    return d;
  })();
  const thisMonth = day(0).slice(0, 7);
  const paidThisMonth = (rows ?? []).filter(
    (r) => r.status === "Paid" && (r.payoutDate ?? "").startsWith(thisMonth),
  );
  const weekOfMonth = Math.ceil(Number(day(0).slice(8, 10)) / 7);

  // Status tabs; open on what needs a decision, as long as there is something to decide.
  const [view, setView] = useState<StatusView | null>(null);
  const statusView: StatusView = view ?? (rows && !pending.length ? "Approved" : "Pending");
  const inView = (r: ReimbursementRow, v: StatusView) =>
    v === "Rejected" ? r.status === "Rejected" || r.status === "Cancelled" : r.status === v;
  const shown = rows?.filter((r) => inView(r, statusView));
  const oldest = pending.reduce<string | null>(
    (o, r) => (!o || r.submittedAt < o ? r.submittedAt : o),
    null,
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
      key: "emp",
      header: "Employee name",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "max-w-[200px]",
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId),
    {
      key: "submitted",
      header: "Requested",
      icon: null,
      cell: (r) => (
        <span className="whitespace-nowrap" title={fmtDateTime(r.submittedAt)}>
          {fmtRelative(r.submittedAt)}
        </span>
      ),
      sort: (r) => r.submittedAt,
      csv: (r) => r.submittedAt.slice(0, 10),
      hideOnMobile: true,
    },
    {
      key: "policy",
      header: "Benefit",
      // The request code is in the drawer header; the row stays one line.
      cell: (r) => <span className="whitespace-nowrap">{r.policyName}</span>,
      sort: (r) => r.policyName,
      csv: (r) => `${r.policyName} (${r.code})`,
    },
    {
      key: "amt",
      header: "Amount",
      align: "right",
      cell: (r) => <span className="whitespace-nowrap tabular">{idr(r.amount)}</span>,
      sort: (r) => r.amount,
      csv: (r) => r.amount,
    },
    ...(statusView === "Rejected"
      ? [
          {
            key: "status",
            header: "Status",
            cell: (r: ReimbursementRow) => <RequestStatus status={r.status} />,
            sort: (r: ReimbursementRow) => r.status,
            csv: (r: ReimbursementRow) => statusLabel(r.status),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Metric
          label="Waiting for approval"
          value={idrShort(sum(pending))}
          foot={oldest ? `Oldest from ${fmtRelative(oldest).toLowerCase()}` : "Nothing waiting"}
        />
        <Metric
          label="To pay this week"
          value={idrShort(sum(approved))}
          foot={`Approved claims, transferred on ${fmtDateDay(friday)}`}
        />
        <Metric
          label="Paid this month"
          value={idrShort(sum(paidThisMonth))}
          foot={`Weekly transfers, week 1 to ${weekOfMonth} of ${fmtMonth(thisMonth)}`}
        />
      </div>
      <DataTable
        layout="detached"
        key={statusView}
        toolbarStart={
          <Segmented
            value={statusView}
            onChange={setView}
            options={STATUS_VIEWS.map((v) => ({
              value: v,
              label: v === "Pending" ? "Waiting for approval" : v,
              count: rows?.filter((r) => inView(r, v)).length,
            }))}
          />
        }
        rows={shown}
        loading={loading}
        columns={columns}
        rowKey={(r) => r.id}
        onRowClick={(r) => setViewing(r.id)}
        selectable={statusView === "Pending"}
        bulkActions={(sel, clear) => (
          <BulkDecision
            selected={sel}
            clear={clear}
            noun={["request", "requests"]}
            decide={(r, d, note) => decideReimbursementRequest(r.id, actor, d, note)}
          />
        )}
        searchText={(r) => {
          const e = employeeById(r.employeeId);
          return `${e?.fullName} ${e?.employeeId} ${r.code} ${r.description}`;
        }}
        searchPlaceholder="Search name or ID"
        filters={[
          ...employeeCompanyFilter<ReimbursementRow>(scope.entityIds),
          {
            key: "policy",
            label: "Benefits",
            options: reimbursementPolicies.map((p) => ({ value: p.id, label: p.name })),
            match: (r, v) => r.policyId === v,
          },
        ]}
        initialSort={{ key: "submitted", dir: "desc" }}
        exportName="reimbursements"
        emptyTitle="No reimbursement requests"
      />

      <ReimbursementSheet
        row={current}
        rows={rows ?? []}
        busy={busy}
        onClose={() => setViewing(null)}
        onApprove={() => current && approve(current)}
        onReject={() => current && setRejecting(current)}
      />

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
    </div>
  );
}

function ReimbursementSheet({
  row: r,
  rows,
  busy,
  onClose,
  onApprove,
  onReject,
}: {
  row: ReimbursementRow | null;
  rows: ReimbursementRow[];
  busy: boolean;
  onClose: () => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  const session = useSession();
  const employeeId = r?.employeeId;
  const balances = useApi(
    () => (employeeId ? getBalances(employeeId) : Promise.resolve([])),
    [employeeId],
  );
  const e = employeeById(r?.employeeId);
  const policy = reimbursementPolicies.find((p) => p.id === r?.policyId);
  const bal = balances.data?.find((b) => b.policyId === r?.policyId);
  const capped = !!bal && bal.limit !== null && !policy?.unlimited;
  // What is left after approved claims, and how far the ones waiting would go past it.
  const left = capped ? bal!.limit! - bal!.used : 0;
  const overBy = capped ? Math.max(0, bal!.pending - left) : 0;
  const year = String(new Date().getFullYear());
  const history = r
    ? rows
        .filter(
          (x) => x.employeeId === r.employeeId && x.id !== r.id && x.submittedAt.startsWith(year),
        )
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    : [];
  const waitingFor = employeeById(
    r?.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId,
  );
  const myTurn = waitingFor?.id === session.employee.id;
  const canOverride = !myTurn && session.role.key === "super-admin";
  const rejectNote = r?.steps.find((x) => x.status === "rejected")?.note;
  const banner: { tone: BannerTone; text: ReactNode } | null = !r
    ? null
    : r.status === "Pending"
      ? myTurn
        ? { tone: "action", text: "Your approval is needed." }
        : canOverride
          ? {
              tone: "action",
              text: `Waiting for ${waitingFor?.fullName ?? "the approver"}. As Super Admin you can decide now.`,
            }
          : { tone: "wait", text: `Waiting for ${waitingFor?.fullName ?? "the approver"}.` }
      : r.status === "Approved"
        ? {
            tone: "done",
            text: `Approved. Transferred on ${r.payoutDate ? fmtDateDay(r.payoutDate) : "the next Friday"}, apart from payroll.`,
          }
        : r.status === "Paid"
          ? {
              tone: "done",
              text: `Paid by transfer${r.payoutDate ? ` on ${fmtDateDay(r.payoutDate)}` : ""}, ${policy?.taxable ? "taxable" : "non-taxable"}.`,
            }
          : r.status === "Rejected"
            ? { tone: "bad", text: `Rejected${rejectNote ? `: ${rejectNote}` : "."}` }
            : { tone: "off", text: "Cancelled. Not paid." };

  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        {r && e && banner ? (
          <>
            <DetailHeader
              employeeId={r.employeeId}
              badges={
                <>
                  <RequestStatus status={r.status} />
                  <span className="text-[13px] text-muted-foreground">
                    {r.policyName}, {r.code}
                  </span>
                </>
              }
            />
            <DetailBody>
              <Banner tone={banner.tone}>{banner.text}</Banner>

              <Facts
                items={[
                  {
                    label: "Amount",
                    value: <span className="font-semibold tabular">{idr(r.amount)}</span>,
                  },
                  { label: "Expense date", value: fmtDate(r.expenseDate) },
                  { label: "Merchant", value: r.receipts[0]?.merchant ?? "-" },
                  { label: "Submitted", value: fmtDateTime(r.submittedAt) },
                  { label: "Description", value: r.description, wide: true },
                ]}
              />

              <Section title="Receipts" aside={plural(r.receipts.length, "file")}>
                <ul className="divide-y rounded-lg border">
                  {r.receipts.map((rc) => (
                    <li key={rc.path}>
                      <a
                        href={rc.path}
                        className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/50"
                      >
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate text-primary">{rc.name}</span>
                        <span className="text-muted-foreground tabular">{idr(rc.amount)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Section>

              <Section title={`${r.policyName} balance`} aside={`This year`}>
                {balances.loading && !balances.data ? (
                  <LoadingBlock className="py-4" />
                ) : bal ? (
                  <StatGrid
                    columns={3}
                    items={
                      r.status === "Pending" && capped
                        ? [
                            {
                              label: "Remaining",
                              value: idrShort(Math.max(0, left)),
                              foot: `of ${idrShort(bal.limit!)}`,
                            },
                            { label: "This claim", value: idrShort(r.amount) },
                            {
                              label: "After approval",
                              value: idrShort(left - r.amount),
                              foot:
                                bal.pending - r.amount > 0
                                  ? `${idrShort(bal.pending - r.amount)} more waiting`
                                  : "Nothing else waiting",
                              tone: left - r.amount < 0 ? "danger" : undefined,
                            },
                          ]
                        : [
                            {
                              label: "Remaining",
                              value: capped ? idrShort(Math.max(0, left)) : "No limit",
                              foot: capped ? `of ${idrShort(bal.limit!)}` : "Checked per claim",
                            },
                            { label: "Used", value: idrShort(bal.used), foot: "Approved and paid" },
                            {
                              label: "Waiting",
                              value: idrShort(bal.pending),
                              foot: overBy
                                ? `${idrShort(overBy)} over limit`
                                : r.status === "Pending"
                                  ? "Including this one"
                                  : "Other requests",
                              tone: overBy ? "danger" : undefined,
                            },
                          ]
                    }
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">No balance for this benefit.</p>
                )}
              </Section>

              <Section
                title="Claim history"
                aside={`${plural(history.length, "other claim")} this year`}
              >
                {history.length ? (
                  <ul className="divide-y rounded-lg border">
                    {history.slice(0, 5).map((x) => (
                      <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <span className="w-24 shrink-0 tabular">{fmtDate(x.expenseDate)}</span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">
                          {x.policyName}, {idr(x.amount)}
                        </span>
                        <RequestStatus status={x.status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No other claims from {e.firstName} this year.
                  </p>
                )}
              </Section>

              <Section title="Approval">
                <ApprovalSteps
                  steps={r.steps}
                  submittedAt={r.submittedAt}
                  submittedById={r.employeeId}
                  me={session.employee.id}
                />
              </Section>
            </DetailBody>
            {r.status === "Pending" ? (
              <SheetActions>
                <Button
                  variant="outline"
                  className="text-danger hover:text-danger"
                  onClick={onReject}
                  disabled={busy}
                >
                  <X /> Reject
                </Button>
                <Button onClick={onApprove} disabled={busy}>
                  <Check /> {busy ? "Approving" : "Approve"}
                </Button>
              </SheetActions>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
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
              <TableHead className="pr-5">Per Claim</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reimbursementPolicies.map((p) => (
              <TableRow key={p.id} className="hover:bg-transparent">
                <TableCell className="pl-5 font-medium text-foreground">{p.name}</TableCell>
                <TableCell>{p.taxable ? "Taxable" : "Non-taxable"}</TableCell>
                <TableCell>{p.requiresReceipt ? "Required" : "Not needed"}</TableCell>
                <TableCell className="pr-5 tabular">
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
                <TableHead key={p.id} className=" last:pr-5">
                  {p.name}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobLevels.map((l) => (
              <TableRow key={l.id} className="hover:bg-transparent">
                <TableCell className="pl-5 text-foreground">{l.name}</TableCell>
                {limited.map((p) => (
                  <TableCell key={p.id} className=" tabular last:pr-5">
                    {p.limits[l.id] === null || p.limits[l.id] === undefined ? (
                      <span className="text-muted-foreground">-</span>
                    ) : (
                      idrShort(p.limits[l.id]!)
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

interface ClaimItem {
  key: number;
  label: string;
  /** "me" or a family member id. */
  forWhom: string;
  amount: number | "";
}

/**
 * A reimbursement claim for the person signed in, with the app's fields: the
 * benefit (and what's left of it), the receipt date, the receipts, then one or
 * more items (what it was, who it was for, amount) adding up to the total.
 * There's no separate description: the items say what was paid for.
 */
function NewRequestDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  /** Opened from the Home shortcut. Every dashboard claim is the signed-in person's own. */
  forSelf: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const s = useSession();
  const employeeId = s.employee.id;
  const balances = useApi(() => benefitBalances(employeeId), [employeeId]);
  const family = useApi(() => claimableFamily(employeeId), [employeeId]);
  const [policyId, setPolicyId] = useState<string>("");
  const [expenseDate, setExpenseDate] = useState(day(0));
  const [receipts, setReceipts] = useState<{ name: string; type: string; url: string }[]>([]);
  const [items, setItems] = useState<ClaimItem[]>([]);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = useMutation(submitReimbursement);
  const fileRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(1);
  const blankItem = (): ClaimItem => ({
    key: nextKey.current++,
    label: "",
    forWhom: "me",
    amount: "",
  });

  useEffect(() => {
    if (open) {
      setPolicyId("");
      setExpenseDate(day(0));
      setReceipts([]);
      setItems([blankItem()]);
      setTried(false);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const bal = balances.data?.find((b) => b.policyId === policyId) ?? null;
  const familyOk = !!bal?.family && (family.data?.length ?? 0) > 0;
  const total = items.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  const after = bal?.remaining != null ? bal.remaining - total : null;
  const policyName = (id: string) => reimbursementPolicies.find((p) => p.id === id)?.name ?? id;
  const setItem = (key: number, patch: Partial<ClaimItem>) =>
    setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const submit = async () => {
    setTried(true);
    setError(null);
    if (!policyId || !receipts.length || !items.length) return;
    if (items.some((i) => !i.label.trim() || !(Number(i.amount) > 0))) return;
    try {
      const r = await send.run({
        employeeId,
        policyId,
        expenseDate,
        items: items.map((i) => ({
          label: i.label,
          beneficiaryId: i.forWhom === "me" ? null : i.forWhom,
          amount: Number(i.amount),
        })),
        photos: receipts,
      });
      toast.success(`${r.code} submitted for approval`);
      onOpenChange(false);
    } catch (err) {
      setError(requestError(err, (k, v) => translate("en", k, v), "en"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New reimbursement request</DialogTitle>
          <DialogDescription>
            For yourself; it goes to your approver, then is paid by transfer. Other employees claim
            in their employee app.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field label="Employee">
            <SelfRequester />
          </Field>
          <Field label="Benefit" error={tried && !policyId ? "Pick a benefit." : null}>
            <Select value={policyId} onValueChange={setPolicyId}>
              <SelectTrigger aria-invalid={(tried && !policyId) || undefined}>
                <SelectValue placeholder="Pick a benefit" />
              </SelectTrigger>
              <SelectContent>
                {(balances.data ?? []).map((b) => (
                  <SelectItem key={b.policyId} value={b.policyId}>
                    {policyName(b.policyId)}
                    <span className="ml-2 text-muted-foreground">
                      {b.remaining === null
                        ? b.maxPerRequest
                          ? `max ${idr(b.maxPerRequest)} per claim`
                          : "no yearly limit"
                        : `${idr(b.remaining)} left`}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Receipt date" htmlFor="exp-date">
            <DateField
              id="exp-date"
              value={expenseDate}
              min={day(-90)}
              max={day(0)}
              onChange={setExpenseDate}
            />
          </Field>
          <Field
            label="Receipts"
            error={tried && !receipts.length ? "Attach at least one receipt." : null}
          >
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => {
                const add = Array.from(e.target.files ?? []).map((f) => ({
                  name: f.name,
                  type: f.type,
                  url: URL.createObjectURL(f),
                }));
                setReceipts((xs) => [
                  ...xs,
                  ...add.filter((a) => !xs.some((x) => x.name === a.name)),
                ]);
                e.target.value = "";
              }}
            />
            {receipts.length ? (
              <ul className="mb-2 space-y-1.5">
                {receipts.map((f) => (
                  <li
                    key={f.name}
                    className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-1.5 text-sm"
                  >
                    <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${f.name}`}
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => setReceipts((xs) => xs.filter((x) => x.name !== f.name))}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={tried && !receipts.length ? "border-danger" : undefined}
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip /> {receipts.length ? "Add more receipts" : "Attach receipts"}
            </Button>
          </Field>
          <div className="space-y-2">
            <p className="text-sm font-medium">Items</p>
            <div className="divide-y rounded-lg border">
              {items.map((i) => {
                const bad = tried && (!i.label.trim() || !(Number(i.amount) > 0));
                return (
                  <div key={i.key} className="grid gap-2 p-3 sm:grid-cols-[1fr_9rem_9rem_auto]">
                    <Input
                      aria-label="Item"
                      value={i.label}
                      onChange={(e) => setItem(i.key, { label: e.target.value })}
                      placeholder="For example: fuel, parking, eyeglass lenses"
                      aria-invalid={(bad && !i.label.trim()) || undefined}
                    />
                    <Select
                      value={familyOk ? i.forWhom : "me"}
                      onValueChange={(v) => setItem(i.key, { forWhom: v })}
                      disabled={!familyOk}
                    >
                      <SelectTrigger aria-label="For">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="me">Me</SelectItem>
                        {(family.data ?? []).map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name.split(" ")[0]} ({m.relation.toLowerCase()})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <MoneyInput
                      value={i.amount}
                      onChange={(v) => setItem(i.key, { amount: v })}
                      invalid={bad && !(Number(i.amount) > 0)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove item"
                      disabled={items.length === 1}
                      onClick={() => setItems((xs) => xs.filter((x) => x.key !== i.key))}
                    >
                      <X />
                    </Button>
                  </div>
                );
              })}
              <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="-ml-2 text-primary hover:text-primary"
                  onClick={() => setItems((xs) => [...xs, blankItem()])}
                >
                  <Plus /> Add item
                </Button>
                <div className="text-right">
                  <p className="text-sm">
                    Total <span className="font-semibold tabular">{idr(total)}</span>
                  </p>
                  {after !== null ? (
                    <p
                      className={cn("text-xs", after < 0 ? "text-danger" : "text-muted-foreground")}
                    >
                      {after < 0
                        ? `More than the ${idr(bal?.remaining ?? 0)} left`
                        : `${idr(after)} left after this claim`}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
            {tried && items.some((i) => !i.label.trim() || !(Number(i.amount) > 0)) ? (
              <p className="text-xs text-danger">Give every item a name and an amount.</p>
            ) : null}
          </div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={send.pending} onClick={submit}>
            {send.pending ? "Submitting" : "Submit request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
