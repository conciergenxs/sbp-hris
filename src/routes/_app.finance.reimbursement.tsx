import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BookOpen, Check, FileText, Plus, X } from "lucide-react";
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
  fmtRelative,
  idr,
  idrShort,
  num,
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
import { companyColumn, companyFilter, employeeCompanyFilter } from "@/components/app/company";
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
  listBalances,
  listReimbursements,
  reimbursementPolicies,
  type BalanceRow,
  type ReimbursementRow,
} from "@/lib/api/finance";
import { EmployeePicker, Field, MoneyInput, withToast } from "@/components/payroll/common";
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

type Tab = "requests" | "balances";

function Page() {
  const scope = useScope();
  const [tab, setTab] = useState<Tab>("requests");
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
      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: "requests", label: "Requests" },
          { value: "balances", label: "Balances" },
        ]}
      />
      {tab === "requests" ? <Requests rows={rows} loading={list.loading} /> : null}
      {tab === "balances" ? <Balances /> : null}
      <Sheet open={policiesOpen} onOpenChange={setPoliciesOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-4xl">
          <SheetHeader className="border-b px-6 py-5 text-left">
            <SheetTitle>Reimbursement policies</SheetTitle>
            <SheetDescription>
              Yearly limits follow the job level. Approved claims are paid with the next payroll.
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
  const year = String(new Date().getFullYear());
  const paid = (rows ?? []).filter((r) => r.status === "Paid" && r.expenseDate.startsWith(year));
  const sum = (xs: ReimbursementRow[]) => xs.reduce((s, r) => s + r.amount, 0);
  const nextMonth = approved.find((r) => r.payrollMonth)?.payrollMonth;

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
          label={`To pay in ${nextMonth ? fmtMonth(nextMonth) : "the next"} payroll`}
          value={idrShort(sum(approved))}
          foot="Approved, paid with the payroll"
        />
        <Metric
          label={`Paid in ${year}`}
          value={idrShort(sum(paid))}
          foot="Through payroll this year"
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
  const month = r?.payrollMonth ? fmtMonth(r.payrollMonth) : null;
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
            text: `Approved. Paid with the ${month ?? "next"} payroll${r.payrollStatus ? `, run ${r.payrollStatus.toLowerCase()}` : ""}.`,
          }
        : r.status === "Paid"
          ? {
              tone: "done",
              text: (
                <>
                  Paid in the{" "}
                  {r.payrollRunId ? (
                    <Link
                      to="/payroll/run/$runId"
                      params={{ runId: r.payrollRunId }}
                      className="font-medium text-primary hover:underline"
                    >
                      {month} payroll
                    </Link>
                  ) : (
                    `${month} payroll`
                  )}
                  , {policy?.taxable ? "taxable" : "non-taxable"}.
                </>
              ),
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

const SHOWN = ["rp-medical", "rp-optical", "rp-dental", "rp-transport", "rp-phone"];
const SHORT: Record<string, string> = {
  "rp-medical": "Medical",
  "rp-optical": "Optical",
  "rp-dental": "Dental",
  "rp-transport": "Transport",
  "rp-phone": "Phone",
};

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
      header: "Employee name",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "max-w-[200px]",
    },
    companyColumn((r) => r.entityId),
    ...SHOWN.map((pid): Column<BalanceRow> => ({
      key: pid,
      header: SHORT[pid] ?? reimbursementPolicies.find((p) => p.id === pid)!.name,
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
      header: "Used",
      hint: "Approved and paid claims this year, all benefits",
      align: "right",
      cell: (r) => idr(r.totalUsed),
      sort: (r) => r.totalUsed,
    },
  ];
  return (
    <DataTable
      layout="detached"
      rows={rows}
      loading={data.loading}
      columns={columns}
      rowKey={(r) => r.employeeId}
      searchText={(r) =>
        `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId}`
      }
      searchPlaceholder="Search name or ID"
      filters={[
        ...companyFilter<BalanceRow>(scope.entityIds, (r) => r.entityId),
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
          share >= 1 ? "text-danger" : b.used ? "text-foreground" : "text-muted-foreground"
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
                  {SHORT[p.id] ?? p.name}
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

function NewRequestDialog({
  open,
  forSelf,
  onOpenChange,
}: {
  open: boolean;
  /** Opened from the Home shortcut: the claim is the signed-in person's own. */
  forSelf: boolean;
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
      setEmployeeId(forSelf ? s.employee.id : "");
      setPolicyId("rp-medical");
      setExpenseDate(day(-2));
      setAmount("");
      setMerchant("");
      setDescription("");
      setFiles([]);
      setTried(false);
    }
  }, [open, forSelf, s.employee.id]);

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
              <DateField id="exp-date" value={expenseDate} max={day(0)} onChange={setExpenseDate} />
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
              placeholder={`For example: ${policy.merchants[0]}`}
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
