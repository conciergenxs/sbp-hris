import { useEffect, useMemo, useState } from "react";
import { Ban, CalendarOff, Check, Paperclip, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import {
  Panel,
  Metric,
  DetailList,
  LoadingBlock,
  EmptyState,
  Segmented,
} from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ApprovalTimeline,
  DecisionDialog,
  QueueToggle,
  RequestBadge,
  ReviewButton,
  useQueue,
} from "@/components/time/shared";
import { AdjustBalanceDialog } from "@/components/time/time-off/dialogs";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDateDay, fmtDayMonth, fmtRelative, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  cancelLeave,
  decideLeave,
  getBalanceDetail,
  listBalances,
  listLeavePolicies,
  listLeaveRequests,
  listWhosOff,
  type BalanceRow,
  type LeavePolicy,
  type LeaveRequest,
  type OffEntry,
} from "@/lib/api/time";
import { leavePolicies } from "@/mocks/time/leave";
import { branches, branchById, departments } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { addDays, day, monthEnd, monthKey, parseYmd, weekStart, ymd } from "@/mocks/dates";

const policyOf = (id: string) => leavePolicies.find((p) => p.id === id);

export function PolicyLabel({ policyId }: { policyId: string }) {
  const p = policyOf(policyId);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p?.color }} />
      <span className="truncate">{p?.name}</span>
    </span>
  );
}

function dateRangeLabel(a: string, b: string) {
  if (a === b) return fmtDate(a);
  if (a.slice(0, 7) === b.slice(0, 7)) return `${parseYmd(a).getDate()}–${fmtDate(b)}`;
  return `${fmtDayMonth(a)} – ${fmtDate(b)}`;
}

export function LeaveRequestsView({ focusId }: { focusId?: string }) {
  const session = useSession();
  const scope = useScope();
  const { data, loading } = useApi(listLeaveRequests, []);
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const [decision, setDecision] = useState<{ ids: string[]; d: "approved" | "rejected" } | null>(
    null,
  );
  const decide = useMutation(decideLeave);
  useEffect(() => {
    if (focusId) setOpenId(focusId);
  }, [focusId]);
  const all = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const { queue, setQueue, rows, pending } = useQueue(all, !!data);

  const columns: Column<LeaveRequest>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "policy",
      header: "Policy",
      cell: (r) => <PolicyLabel policyId={r.policyId} />,
      sort: (r) => policyOf(r.policyId)?.name,
      csv: (r) => policyOf(r.policyId)?.name,
    },
    {
      key: "dates",
      header: "Dates",
      cell: (r) => dateRangeLabel(r.startDate, r.endDate),
      sort: (r) => r.startDate,
      csv: (r) => `${r.startDate} to ${r.endDate}`,
      className: "whitespace-nowrap",
    },
    {
      key: "days",
      header: "Days",
      align: "right",
      cell: (r) => (r.halfDay ? "0.5" : num(r.days)),
      sort: (r) => r.days,
    },
    {
      key: "submitted",
      header: "Submitted",
      cell: (r) => <span className="text-muted-foreground">{fmtRelative(r.submittedAt)}</span>,
      sort: (r) => r.submittedAt,
      hideOnMobile: true,
      className: "whitespace-nowrap",
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <RequestBadge status={r.status} steps={r.steps} />,
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (r) =>
        r.status === "pending" ? <ReviewButton onClick={() => setOpenId(r.id)} /> : null,
    },
  ];

  return (
    <div className="space-y-4">
      <QueueToggle value={queue} onChange={setQueue} pending={pending} />
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId}`;
          }}
          searchPlaceholder="Search employees"
          filters={[
            {
              key: "policy",
              label: "Policies",
              options: leavePolicies.map((p) => ({ value: p.id, label: p.name })),
              match: (r, v) => r.policyId === v,
            },
            {
              key: "site",
              label: "Sites",
              options: branches
                .filter((b) => scope.entityIds.includes(b.entityId))
                .map((b) => ({ value: b.id, label: b.name })),
              match: (r, v) => employeeById(r.employeeId)?.branchId === v,
            },
          ]}
          onRowClick={(r) => setOpenId(r.id)}
          selectable
          bulkActions={(sel, clear) => {
            const pend = sel.filter((r) => r.status === "pending");
            return (
              <Button
                size="sm"
                disabled={!pend.length}
                onClick={() => {
                  setDecision({ ids: pend.map((r) => r.id), d: "approved" });
                  clear();
                }}
              >
                <Check /> Approve {pend.length ? num(pend.length) : ""}{" "}
                {pend.length === 1 ? "request" : "requests"}
              </Button>
            );
          }}
          exportName="time-off-requests"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle={
            queue === "review" ? "No time off waiting for review" : "No time off requests"
          }
        />
      </Panel>
      <LeaveSheet
        id={openId}
        rows={all}
        onClose={() => setOpenId(null)}
        onDecide={(d) => openId && setDecision({ ids: [openId], d })}
      />
      <DecisionDialog
        open={!!decision}
        onOpenChange={(o) => !o && setDecision(null)}
        decision={decision?.d ?? "approved"}
        title={
          decision?.d === "rejected"
            ? "Reject time off"
            : decision && decision.ids.length > 1
              ? `Approve ${decision.ids.length} requests`
              : "Approve time off"
        }
        description={
          decision?.d === "approved"
            ? "Approving as HR settles every remaining approval step and deducts the balance."
            : undefined
        }
        onConfirm={async (note) => {
          if (!decision) return;
          for (const id of decision.ids)
            await decide.run(id, session.employee.id, decision.d, note);
        }}
      />
    </div>
  );
}

function LeaveSheet({
  id,
  rows,
  onClose,
  onDecide,
}: {
  id: string | null;
  rows: LeaveRequest[];
  onClose: () => void;
  onDecide: (d: "approved" | "rejected") => void;
}) {
  const r = rows.find((x) => x.id === id) ?? null;
  const e = r ? employeeById(r.employeeId) : undefined;
  const p = r ? policyOf(r.policyId) : undefined;
  const { data: bal } = useApi(
    () => (r && p?.tracksBalance ? getBalanceDetail(r.employeeId) : Promise.resolve(null)),
    [r?.employeeId, p?.tracksBalance],
  );
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation(cancelLeave);
  const canCancel =
    r && (r.status === "pending" || (r.status === "approved" && r.startDate > day(0)));
  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {r && e && p ? (
          <>
            <SheetHeader>
              <SheetTitle>{p.name}</SheetTitle>
              <SheetDescription>{dateRangeLabel(r.startDate, r.endDate)}</SheetDescription>
            </SheetHeader>
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <EmployeeCell
                  employee={e}
                  sub={`${e.employeeId}, ${branchById(e.branchId)?.name ?? ""}`}
                  size={40}
                />
                <RequestBadge status={r.status} steps={r.steps} />
              </div>
              <DetailList
                items={[
                  { label: "From", value: fmtDateDay(r.startDate) },
                  { label: "Until", value: fmtDateDay(r.endDate) },
                  {
                    label: "Days",
                    value: r.halfDay
                      ? `Half day (${r.halfDay})`
                      : `${r.days} ${p.countBy === "calendar" ? "calendar days" : "working days"}`,
                  },
                  { label: "Paid", value: p.paid ? "Paid leave" : "Unpaid, deducted in payroll" },
                  { label: "Reason", value: r.reason },
                  ...(r.delegateId
                    ? [{ label: "Delegate", value: employeeById(r.delegateId)?.fullName }]
                    : []),
                  ...(r.attachmentName
                    ? [
                        {
                          label: "Attachment",
                          value: (
                            <span className="inline-flex items-center gap-1 text-primary">
                              <Paperclip className="h-3.5 w-3.5" />
                              {r.attachmentName}
                            </span>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
              {bal ? (
                <div>
                  <p className="mb-2 text-sm font-semibold">Annual leave balance</p>
                  <DetailList
                    columns={3}
                    className="grid-cols-3 sm:grid-cols-3"
                    items={[
                      { label: "Remaining", value: `${num(bal.annual.remaining, 1)} days` },
                      { label: "Pending", value: `${num(bal.annual.pending, 1)} days` },
                      {
                        label: r.status === "pending" ? "After approval" : "Available",
                        value: (
                          <span
                            className={cn(
                              bal.annual.remaining - (r.status === "pending" ? r.days : 0) < 0 &&
                                "text-danger",
                            )}
                          >
                            {num(bal.annual.remaining - (r.status === "pending" ? r.days : 0), 1)}{" "}
                            days
                          </span>
                        ),
                      },
                    ]}
                  />
                </div>
              ) : null}
              <div>
                <p className="mb-2 text-sm font-semibold">Approval</p>
                <ApprovalTimeline
                  steps={r.steps}
                  submittedAt={r.submittedAt}
                  submittedBy={r.filedBy ? employeeById(r.filedBy)?.fullName : undefined}
                />
              </div>
              {r.status === "pending" || canCancel ? (
                <div className="flex flex-wrap items-center gap-2 border-t bg-background py-4 sticky -bottom-6 -mx-6 -mb-6 px-6">
                  {r.status === "pending" ? (
                    <>
                      <Button onClick={() => onDecide("approved")}>
                        <Check /> Approve time off
                      </Button>
                      <Button variant="outline" onClick={() => onDecide("rejected")}>
                        <X /> Reject
                      </Button>
                    </>
                  ) : null}
                  {canCancel ? (
                    <Button
                      variant="ghost"
                      className="ml-auto text-muted-foreground"
                      onClick={() => setConfirm(true)}
                    >
                      <Ban /> Cancel time off
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <AlertDialog open={confirm} onOpenChange={setConfirm}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancel this time off?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {r.status === "approved"
                      ? "The days are returned to the balance and the employee is expected at work on these dates."
                      : "The request is withdrawn."}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep it</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={async () => {
                      try {
                        await cancel.run(r.id);
                        toast.success("Time off cancelled");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Something went wrong");
                      }
                    }}
                  >
                    Cancel time off
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

type BalanceFlag = "expiring" | "negative" | "ineligible";
const BALANCE_FLAGS: Record<BalanceFlag, (r: BalanceRow) => boolean> = {
  expiring: (r) => r.eligible && r.remaining > r.carryForwardNext,
  negative: (r) => r.remaining < 0,
  ineligible: (r) => !r.eligible,
};

export function BalancesView() {
  const scope = useScope();
  const { data, loading } = useApi(listBalances, []);
  const [openId, setOpenId] = useState<string | null>(null);
  const [flag, setFlag] = useState<BalanceFlag | null>(null);
  const all = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const rows = useMemo(() => (flag ? all.filter(BALANCE_FLAGS[flag]) : all), [all, flag]);
  const year = new Date().getFullYear();
  const totals = useMemo(() => {
    const eligible = all.filter((r) => r.eligible);
    return {
      remaining: eligible.reduce((s, r) => s + r.remaining, 0),
      expiring: eligible.reduce((s, r) => s + Math.max(0, r.remaining - r.carryForwardNext), 0),
      expiringPeople: all.filter(BALANCE_FLAGS.expiring).length,
      negative: all.filter(BALANCE_FLAGS.negative).length,
      notEligible: all.filter(BALANCE_FLAGS.ineligible).length,
    };
  }, [all]);
  const hiddenCsv = (
    key: string,
    header: string,
    csv: (r: BalanceRow) => string | number,
  ): Column<BalanceRow> => ({
    key,
    header,
    cell: () => null,
    csv,
    className: "hidden",
    headClassName: "hidden",
  });
  const muted = (v: string) => <span className="text-muted-foreground">{v}</span>;
  const columns: Column<BalanceRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem] max-w-[16rem]",
    },
    hiddenCsv("eligible", "Eligible from", (r) => r.eligibleFrom),
    {
      key: "ent",
      header: `Entitlement ${year}`,
      align: "right",
      cell: (r) => (r.eligible ? num(r.entitlement) : muted(`From ${fmtDate(r.eligibleFrom)}`)),
      sort: (r) => r.entitlement,
    },
    {
      key: "carry",
      header: "Carried over",
      align: "right",
      cell: (r) => (r.carriedOver ? num(r.carriedOver, 1) : muted("-")),
      sort: (r) => r.carriedOver,
      hideOnMobile: true,
    },
    {
      key: "adj",
      header: "Adjusted",
      align: "right",
      cell: (r) =>
        r.adjustments ? `${r.adjustments > 0 ? "+" : ""}${num(r.adjustments, 1)}` : muted("-"),
      sort: (r) => r.adjustments,
      hideOnMobile: true,
    },
    {
      key: "taken",
      header: "Taken",
      align: "right",
      cell: (r) => (r.taken ? num(r.taken, 1) : muted("-")),
      sort: (r) => r.taken,
    },
    {
      key: "pending",
      header: "Pending",
      align: "right",
      cell: (r) => (r.pending ? num(r.pending, 1) : muted("-")),
      sort: (r) => r.pending,
      hideOnMobile: true,
    },
    {
      key: "remaining",
      header: "Remaining",
      align: "right",
      cell: (r) =>
        r.remaining < 0 ? (
          <StatusBadge tone="danger">{num(r.remaining, 1)}</StatusBadge>
        ) : (
          <span className="font-medium">{num(r.remaining, 1)}</span>
        ),
      sort: (r) => r.remaining,
    },
    {
      key: "expiring",
      header: "Expires 31 Dec",
      align: "right",
      cell: (r) => {
        const n = r.eligible ? Math.max(0, r.remaining - r.carryForwardNext) : 0;
        return n ? num(n, 1) : muted("-");
      },
      sort: (r) => Math.max(0, r.remaining - r.carryForwardNext),
    },
    hiddenCsv("cf", "Carries to next year", (r) => r.carryForwardNext),
    hiddenCsv("sick", "Sick days", (r) => r.sickDays),
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Annual leave outstanding"
          value={`${num(totals.remaining, 0)} days`}
          foot="Across eligible employees"
        />
        <Metric
          label="Expiring on 31 Dec"
          value={`${num(totals.expiring, 0)} days`}
          foot={`${num(totals.expiringPeople)} employees above the carry-over cap`}
          tone={totals.expiringPeople ? "warning" : "default"}
          className="flex flex-col"
          active={flag === "expiring"}
          onClick={() => setFlag(flag === "expiring" ? null : "expiring")}
        />
        <Metric
          label="Negative balances"
          value={num(totals.negative)}
          foot="Allowed down to −2 days"
          tone={totals.negative ? "danger" : "default"}
          className="flex flex-col"
          active={flag === "negative"}
          onClick={() => setFlag(flag === "negative" ? null : "negative")}
        />
        <Metric
          label="Not yet eligible"
          value={num(totals.notEligible)}
          foot="Under 12 months of service"
          className="flex flex-col"
          active={flag === "ineligible"}
          onClick={() => setFlag(flag === "ineligible" ? null : "ineligible")}
        />
      </div>
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.employeeId}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId}`;
          }}
          searchPlaceholder="Search employees"
          filters={[
            {
              key: "site",
              label: "Sites",
              options: branches
                .filter((b) => scope.entityIds.includes(b.entityId))
                .map((b) => ({ value: b.id, label: b.name })),
              match: (r, v) => employeeById(r.employeeId)?.branchId === v,
            },
            {
              key: "dept",
              label: "Departments",
              options: departments.map((d) => ({ value: d.id, label: d.name })),
              match: (r, v) => employeeById(r.employeeId)?.departmentId === v,
            },
          ]}
          onRowClick={(r) => setOpenId(r.employeeId)}
          exportName={`leave-balances-${year}`}
          initialSort={{ key: "remaining", dir: "desc" }}
        />
      </Panel>
      <BalanceSheet employeeId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function BalanceSheet({ employeeId, onClose }: { employeeId: string | null; onClose: () => void }) {
  const { data, loading } = useApi(
    () => (employeeId ? getBalanceDetail(employeeId) : Promise.resolve(null)),
    [employeeId],
  );
  const [adjust, setAdjust] = useState(false);
  const e = employeeById(employeeId);
  let running = 0;
  return (
    <Sheet open={!!employeeId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Time off balances</SheetTitle>
          <SheetDescription>{new Date().getFullYear()}</SheetDescription>
        </SheetHeader>
        {e ? (
          <EmployeeCell
            employee={e}
            sub={`${e.employeeId}, joined ${fmtDate(e.joinDate)}`}
            size={40}
            className="mb-4"
          />
        ) : null}
        {loading || !data ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-5">
            <DetailList
              columns={3}
              className="grid-cols-3 sm:grid-cols-3"
              items={[
                {
                  label: "Annual leave remaining",
                  value: (
                    <span className={cn(data.annual.remaining < 0 && "text-danger")}>
                      {num(data.annual.remaining, 1)} days
                    </span>
                  ),
                },
                { label: "Taken", value: `${num(data.annual.taken, 1)} days` },
                {
                  label: `Expires ${fmtDayMonth(data.annual.expiresOn)}`,
                  value: `${num(data.annual.carryForwardNext, 1)} days carry over`,
                },
              ]}
            />
            {!data.annual.eligible ? (
              <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
                Annual leave starts on {fmtDate(data.annual.eligibleFrom)}, after 12 months of
                service.
              </p>
            ) : null}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">Annual leave history</p>
                <Button size="sm" variant="outline" onClick={() => setAdjust(true)}>
                  <SlidersHorizontal /> Adjust balance
                </Button>
              </div>
              {data.annual.ledger.length ? (
                <table className="w-full table-fixed text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="w-28 py-2 text-left font-medium">Date</th>
                      <th className="py-2 text-left font-medium">Entry</th>
                      <th className="w-16 py-2 text-right font-medium">Days</th>
                      <th className="w-20 py-2 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.annual.ledger.map((l, i) => {
                      running += l.days;
                      return (
                        <tr key={i} className="border-b last:border-b-0">
                          <td className="whitespace-nowrap py-2 pr-2 tabular">{fmtDate(l.date)}</td>
                          <td className="truncate py-2 pr-2" title={l.source}>
                            {l.label}
                          </td>
                          <td className="py-2 text-right tabular">
                            {l.days > 0 ? "+" : ""}
                            {num(l.days, 1)}
                          </td>
                          <td className="py-2 text-right font-medium tabular">{num(running, 1)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-muted-foreground">No entries this year.</p>
              )}
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Other policies</p>
              <ul className="divide-y border-y">
                {data.others.map((o) => (
                  <li
                    key={o.policy.id}
                    className="flex items-center justify-between gap-3 py-2 text-sm"
                  >
                    <PolicyLabel policyId={o.policy.id} />
                    <span className="text-right text-xs text-muted-foreground">
                      {o.used ? (
                        <span className="text-foreground">{num(o.used)} used</span>
                      ) : (
                        "Not used"
                      )}
                      {o.policy.entitlement !== null
                        ? `, ${o.policy.entitlement} days per ${o.policy.period === "employment" ? "employment" : o.policy.period}`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <AdjustBalanceDialog
          open={adjust}
          onOpenChange={setAdjust}
          defaultEmployeeId={employeeId ?? undefined}
        />
      </SheetContent>
    </Sheet>
  );
}

export function PoliciesView() {
  const { data, loading } = useApi(listLeavePolicies, []);
  const [open, setOpen] = useState<LeavePolicy | null>(null);
  type Row = LeavePolicy & { requestsThisYear: number };
  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Policy",
      cell: (p) => (
        <span className="inline-flex min-w-[14rem] items-center gap-2.5">
          <span
            className="inline-flex h-5 min-w-[2rem] items-center justify-center rounded px-1.5 text-xs font-semibold"
            style={{ background: `${p.color}1f`, color: p.color }}
          >
            {p.code}
          </span>
          <span className="font-medium">{p.name}</span>
        </span>
      ),
      sort: (p) => p.name,
      csv: (p) => p.name,
    },
    {
      key: "basis",
      header: "Legal basis",
      cell: () => null,
      csv: (p) => p.basis,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "ent",
      header: "Entitlement",
      cell: (p) =>
        p.entitlement === null
          ? "No fixed limit"
          : `${p.entitlement} ${p.countBy === "calendar" ? "calendar days" : "days"} per ${p.period === "employment" ? "employment" : p.period}`,
      csv: (p) => p.entitlement ?? "",
    },
    {
      key: "paid",
      header: "Pay",
      cell: (p) => (p.paid ? "Paid" : "Unpaid"),
      sort: (p) => (p.paid ? 1 : 0),
      csv: (p) => (p.paid ? "Paid" : "Unpaid"),
    },
    {
      key: "eligible",
      header: "Applies to",
      cell: (p) => (p.gender ? `${p.gender} employees` : "Everyone"),
      hideOnMobile: true,
    },
    {
      key: "doc",
      header: "Document",
      cell: (p) =>
        p.attachment === "required"
          ? "Required"
          : p.attachment === "over-1-day"
            ? "Over 1 day"
            : "Optional",
      hideOnMobile: true,
    },
    {
      key: "used",
      header: "Approved this year",
      align: "right",
      cell: (p) => num(p.requestsThisYear),
      sort: (p) => p.requestsThisYear,
    },
  ];
  return (
    <>
      <Panel flush>
        <DataTable
          rows={data}
          loading={loading}
          columns={columns}
          rowKey={(p) => p.id}
          searchText={(p) => `${p.name} ${p.code}`}
          searchPlaceholder="Search policies"
          onRowClick={(p) => setOpen(p)}
          exportName="time-off-policies"
          pageSize={50}
        />
      </Panel>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle>{open.name}</SheetTitle>
                <SheetDescription>{open.description}</SheetDescription>
              </SheetHeader>
              <DetailList
                items={[
                  { label: "Code", value: open.code },
                  { label: "Legal basis", value: open.basis },
                  {
                    label: "Entitlement",
                    value:
                      open.entitlement === null
                        ? "No fixed limit"
                        : `${open.entitlement} days per ${open.period}`,
                  },
                  {
                    label: "Counted as",
                    value:
                      open.countBy === "calendar"
                        ? "Calendar days"
                        : "Working days on the employee's schedule",
                  },
                  { label: "Accrual", value: open.accrual },
                  { label: "Carry-over", value: open.carryOver },
                  { label: "Expiry", value: open.expiry },
                  { label: "Half day", value: open.halfDay ? "Allowed" : "Not allowed" },
                  {
                    label: "Maximum per request",
                    value: open.maxPerRequest ? `${open.maxPerRequest} days` : "No limit",
                  },
                  {
                    label: "Supporting document",
                    value:
                      open.attachment === "required"
                        ? "Required"
                        : open.attachment === "over-1-day"
                          ? "Required for more than 1 day"
                          : "Optional",
                  },
                  { label: "Pay", value: open.paid ? "Paid" : "Unpaid, deducted in payroll" },
                  {
                    label: "Applies to",
                    value: open.gender ? `${open.gender} employees` : "All employees",
                  },
                ]}
              />
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

type Range = "today" | "week" | "next" | "month";

export function WhosOffView() {
  const scope = useScope();
  const [range, setRange] = useState<Range>("today");
  const [from, to] = useMemo(() => {
    if (range === "today") return [day(0), day(0)];
    if (range === "week") return [ymd(weekStart()), ymd(addDays(weekStart(), 6))];
    if (range === "next") return [day(1), day(14)];
    return [day(0).slice(0, 8) + "01", monthEnd(monthKey(0))];
  }, [range]);
  const { data, loading } = useApi(() => listWhosOff(from, to), [from, to]);
  const rows = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const byPolicy = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => m.set(r.policyId, (m.get(r.policyId) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const columns: Column<OffEntry>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "site",
      header: "Site",
      cell: (r) => (
        <span className="text-muted-foreground">
          {branchById(employeeById(r.employeeId)?.branchId ?? "")?.name}
        </span>
      ),
      sort: (r) => branchById(employeeById(r.employeeId)?.branchId ?? "")?.name,
      hideOnMobile: true,
      csv: (r) => branchById(employeeById(r.employeeId)?.branchId ?? "")?.name,
    },
    {
      key: "policy",
      header: "Policy",
      cell: (r) => <PolicyLabel policyId={r.policyId} />,
      sort: (r) => r.policyName,
      csv: (r) => r.policyName,
    },
    {
      key: "dates",
      header: "Dates",
      cell: (r) => dateRangeLabel(r.startDate, r.endDate),
      sort: (r) => r.startDate,
      csv: (r) => `${r.startDate} to ${r.endDate}`,
      className: "whitespace-nowrap",
    },
    {
      key: "back",
      header: "Back on",
      cell: (r) => fmtDateDay(ymd(addDays(parseYmd(r.endDate), 1))),
      sort: (r) => r.endDate,
      hideOnMobile: true,
      className: "whitespace-nowrap",
    },
  ];
  return (
    <div className="space-y-4">
      <Segmented
        variant="pill"
        value={range}
        onChange={setRange}
        options={[
          { value: "today", label: "Today" },
          { value: "week", label: "This week" },
          { value: "next", label: "Next 2 weeks" },
          { value: "month", label: "This month" },
        ]}
      />
      <Panel flush>
        {data && rows.length === 0 ? (
          <EmptyState
            icon={CalendarOff}
            title="Everyone is in"
            description="No approved time off in this period."
          />
        ) : (
          <DataTable
            rows={data ? rows : undefined}
            loading={loading}
            columns={columns}
            rowKey={(r) => r.requestId}
            searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
            searchPlaceholder="Search employees"
            filters={[
              {
                key: "policy",
                label: "Policies",
                options: byPolicy.map(([pid, n]) => ({
                  value: pid,
                  label: `${policyOf(pid)?.name ?? pid} (${n})`,
                })),
                match: (r, v) => r.policyId === v,
              },
              {
                key: "site",
                label: "Sites",
                options: branches
                  .filter((b) => scope.entityIds.includes(b.entityId))
                  .map((b) => ({ value: b.id, label: b.name })),
                match: (r, v) => employeeById(r.employeeId)?.branchId === v,
              },
            ]}
            exportName={`whos-off-${from}`}
          />
        )}
      </Panel>
    </div>
  );
}
