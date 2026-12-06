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
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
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
import { ApprovalTimeline, DecisionDialog, RequestBadge } from "@/components/time/shared";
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
  const rows = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const metrics = useMemo(() => {
    const t = day(0);
    const wEnd = day(7);
    const approved = rows.filter((r) => r.status === "approved");
    return {
      pending: rows.filter((r) => r.status === "pending").length,
      today: new Set(
        approved.filter((r) => r.startDate <= t && r.endDate >= t).map((r) => r.employeeId),
      ).size,
      next7: new Set(
        approved.filter((r) => r.startDate > t && r.startDate <= wEnd).map((r) => r.employeeId),
      ).size,
      sick: approved
        .filter((r) => r.policyId === "lp-sick" && r.startDate.startsWith(monthKey(0)))
        .reduce((s, r) => s + r.days, 0),
    };
  }, [rows]);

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
        r.status === "pending" ? (
          <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDecision({ ids: [r.id], d: "rejected" })}
            >
              Reject
            </Button>
            <Button size="sm" onClick={() => setDecision({ ids: [r.id], d: "approved" })}>
              Approve
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Waiting for approval"
          value={num(metrics.pending)}
          tone={metrics.pending ? "warning" : "default"}
        />
        <Metric label="Off today" value={num(metrics.today)} foot="Approved time off" />
        <Metric label="Starting in the next 7 days" value={num(metrics.next7)} />
        <Metric label="Sick days this month" value={num(metrics.sick)} />
      </div>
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
          searchPlaceholder="Search name or ID"
          filters={[
            {
              key: "status",
              label: "Statuses",
              options: [
                { value: "pending", label: "Pending" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
                { value: "cancelled", label: "Cancelled" },
              ],
              match: (r, v) => r.status === v,
            },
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
                <Check /> Approve {pend.length ? num(pend.length) : ""} pending
              </Button>
            );
          }}
          exportName="time-off-requests"
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No time off requests"
        />
      </Panel>
      <LeaveSheet
        id={openId}
        rows={rows}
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
                <div className="rounded-lg border p-3 text-sm">
                  <p className="mb-2 font-semibold">Annual leave balance</p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-md bg-muted px-2 py-2">
                      <p className="text-lg font-bold tabular">{num(bal.annual.remaining, 1)}</p>
                      <p className="text-xs text-muted-foreground">Remaining</p>
                    </div>
                    <div className="rounded-md bg-muted px-2 py-2">
                      <p className="text-lg font-bold tabular">{num(bal.annual.pending, 1)}</p>
                      <p className="text-xs text-muted-foreground">Pending</p>
                    </div>
                    <div className="rounded-md bg-muted px-2 py-2">
                      <p
                        className={cn(
                          "text-lg font-bold tabular",
                          bal.annual.remaining - (r.status === "pending" ? r.days : 0) < 0 &&
                            "text-danger",
                        )}
                      >
                        {num(bal.annual.remaining - (r.status === "pending" ? r.days : 0), 1)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {r.status === "pending" ? "After approval" : "Available"}
                      </p>
                    </div>
                  </div>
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
                <div className="flex flex-wrap gap-2 border-t pt-4">
                  {canCancel ? (
                    <Button variant="outline" onClick={() => setConfirm(true)}>
                      <Ban /> Cancel request
                    </Button>
                  ) : null}
                  {r.status === "pending" ? (
                    <>
                      <Button variant="outline" onClick={() => onDecide("rejected")}>
                        <X /> Reject
                      </Button>
                      <Button onClick={() => onDecide("approved")}>
                        <Check /> Approve
                      </Button>
                    </>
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

export function BalancesView() {
  const scope = useScope();
  const { data, loading } = useApi(listBalances, []);
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const year = new Date().getFullYear();
  const totals = useMemo(() => {
    const eligible = rows.filter((r) => r.eligible);
    return {
      remaining: eligible.reduce((s, r) => s + r.remaining, 0),
      expiring: eligible.reduce((s, r) => s + Math.max(0, r.remaining - r.carryForwardNext), 0),
      negative: rows.filter((r) => r.remaining < 0).length,
      notEligible: rows.filter((r) => !r.eligible).length,
    };
  }, [rows]);
  const columns: Column<BalanceRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "eligible",
      header: "Eligible from",
      cell: (r) =>
        r.eligible ? (
          fmtDate(r.eligibleFrom)
        ) : (
          <StatusBadge tone="neutral">{`From ${fmtDate(r.eligibleFrom)}`}</StatusBadge>
        ),
      sort: (r) => r.eligibleFrom,
      hideOnMobile: true,
      className: "whitespace-nowrap",
    },
    {
      key: "ent",
      header: `Entitlement ${year}`,
      align: "right",
      cell: (r) => num(r.entitlement),
      sort: (r) => r.entitlement,
    },
    {
      key: "carry",
      header: "Carried over",
      align: "right",
      cell: (r) =>
        r.carriedOver ? (
          <span>
            {r.carriedOver}
            {r.carryExpired ? (
              <span className="text-xs text-muted-foreground"> ({r.carryExpired} expired)</span>
            ) : null}
          </span>
        ) : (
          "-"
        ),
      sort: (r) => r.carriedOver,
      hideOnMobile: true,
    },
    {
      key: "adj",
      header: "Adjustments",
      align: "right",
      cell: (r) =>
        r.adjustments ? `${r.adjustments > 0 ? "+" : ""}${num(r.adjustments, 1)}` : "-",
      sort: (r) => r.adjustments,
    },
    {
      key: "taken",
      header: "Taken",
      align: "right",
      cell: (r) => num(r.taken, 1),
      sort: (r) => r.taken,
    },
    {
      key: "pending",
      header: "Pending",
      align: "right",
      cell: (r) => (r.pending ? num(r.pending, 1) : "-"),
      sort: (r) => r.pending,
      hideOnMobile: true,
    },
    {
      key: "remaining",
      header: "Remaining",
      align: "right",
      cell: (r) => (
        <span
          className={cn(
            "font-semibold",
            r.remaining < 0 ? "text-danger" : r.remaining >= 10 ? "text-warning" : "",
          )}
        >
          {num(r.remaining, 1)}
        </span>
      ),
      sort: (r) => r.remaining,
    },
    {
      key: "cf",
      header: "Carries to next year",
      align: "right",
      cell: (r) => (r.eligible ? num(r.carryForwardNext, 1) : "-"),
      sort: (r) => r.carryForwardNext,
      hideOnMobile: true,
    },
    {
      key: "sick",
      header: "Sick days",
      align: "right",
      cell: (r) => num(r.sickDays),
      sort: (r) => r.sickDays,
      hideOnMobile: true,
    },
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
          tone="warning"
          foot="Above the 5-day carry-over cap"
        />
        <Metric
          label="Negative balances"
          value={num(totals.negative)}
          tone={totals.negative ? "danger" : "default"}
          foot="Allowed down to −2 days"
        />
        <Metric
          label="Not yet eligible"
          value={num(totals.notEligible)}
          foot="Less than 12 months of service"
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
          searchPlaceholder="Search name or ID"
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
            {
              key: "flag",
              label: "Balances",
              options: [
                { value: "expiring", label: "Days expiring this year" },
                { value: "negative", label: "Negative" },
                { value: "ineligible", label: "Not yet eligible" },
              ],
              match: (r, v) =>
                v === "expiring"
                  ? r.remaining > r.carryForwardNext
                  : v === "negative"
                    ? r.remaining < 0
                    : !r.eligible,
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
            <div className="grid grid-cols-3 gap-3">
              <Metric
                label="Remaining"
                value={num(data.annual.remaining, 1)}
                tone={data.annual.remaining < 0 ? "danger" : "brand"}
                foot="Annual leave days"
              />
              <Metric label="Taken" value={num(data.annual.taken, 1)} />
              <Metric
                label="Expires"
                value={fmtDayMonth(data.annual.expiresOn)}
                foot={`${num(data.annual.carryForwardNext, 1)} days carry over`}
              />
            </div>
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
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="py-2 text-left font-medium">Date</th>
                      <th className="py-2 text-left font-medium">Entry</th>
                      <th className="py-2 text-right font-medium">Days</th>
                      <th className="py-2 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.annual.ledger.map((l, i) => {
                      running += l.days;
                      return (
                        <tr key={i} className="border-b last:border-b-0">
                          <td className="whitespace-nowrap py-2 pr-2 tabular">{fmtDate(l.date)}</td>
                          <td className="py-2 pr-2">
                            <span className="block">{l.label}</span>
                            <span className="text-xs text-muted-foreground">{l.source}</span>
                          </td>
                          <td
                            className={cn(
                              "py-2 text-right tabular",
                              l.days < 0 ? "text-danger" : "text-success",
                            )}
                          >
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
              <ul className="divide-y rounded-lg border">
                {data.others.map((o) => (
                  <li
                    key={o.policy.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                  >
                    <PolicyLabel policyId={o.policy.id} />
                    <span className="text-right text-xs text-muted-foreground">
                      {o.used ? (
                        <span className="font-medium text-foreground">{num(o.used)} used</span>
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
        <div className="flex min-w-[14rem] items-center gap-2.5">
          <span
            className="flex h-8 w-10 shrink-0 items-center justify-center rounded-md text-xs font-bold"
            style={{ background: `${p.color}18`, color: p.color }}
          >
            {p.code}
          </span>
          <div className="min-w-0">
            <p className="font-medium">{p.name}</p>
            <p className="truncate text-xs text-muted-foreground">{p.basis}</p>
          </div>
        </div>
      ),
      sort: (p) => p.name,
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
      cell: (p) => (
        <StatusBadge tone={p.paid ? "success" : "neutral"} dot={false}>
          {p.paid ? "Paid" : "Unpaid"}
        </StatusBadge>
      ),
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
      cell: (r) => branchById(employeeById(r.employeeId)?.branchId ?? "")?.name,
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
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          value={range}
          onChange={setRange}
          options={[
            { value: "today", label: "Today" },
            { value: "week", label: "This week" },
            { value: "next", label: "Next 2 weeks" },
            { value: "month", label: "This month" },
          ]}
        />
        <div className="flex flex-wrap gap-1.5">
          {byPolicy.map(([pid, n]) => (
            <span
              key={pid}
              className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-0.5 text-xs"
            >
              <span className="h-2 w-2 rounded-full" style={{ background: policyOf(pid)?.color }} />
              {policyOf(pid)?.name} <span className="font-semibold">{n}</span>
            </span>
          ))}
        </div>
      </div>
      {range === "today" && data && rows.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {rows.slice(0, 18).map((r) => {
            const e = employeeById(r.employeeId)!;
            return (
              <span
                key={r.requestId}
                className="inline-flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-sm"
              >
                <PersonAvatar name={e.fullName} hue={e.avatarHue} size={24} />
                {e.fullName}
                <span className="text-xs text-muted-foreground">{r.code}</span>
              </span>
            );
          })}
        </div>
      ) : null}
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
            searchPlaceholder="Search employee"
            exportName={`whos-off-${from}`}
          />
        )}
      </Panel>
    </div>
  );
}
