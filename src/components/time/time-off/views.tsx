import { useEffect, useMemo, useState } from "react";
import { companyColumn, employeeCompanyFilter } from "@/components/app/company";
import { SheetActions } from "@/components/app/sheet-actions";
import { StatusBadge } from "@/components/app/status-badge";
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
import { Ban, Check, Paperclip, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { Panel, Metric, DetailList, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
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
import { DecisionDialog, RequestBadge, ReviewButton } from "@/components/time/shared";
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
  type BalanceRow,
  type LeavePolicy,
  type LeaveRequest,
} from "@/lib/api/time";
import { leavePolicies } from "@/mocks/time/leave";
import { departments } from "@/mocks/data/company";
import { positionName } from "@/mocks/employees/labels";
import { employeeById } from "@/mocks/data/employees";
import { day, parseYmd } from "@/mocks/dates";
import { titleNode } from "@/lib/title-case";

const policyOf = (id: string) => leavePolicies.find((p) => p.id === id);

const dayCount = (n: number) => `${num(n, 1)} ${n === 1 ? "day" : "days"}`;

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
  const pending = all.filter((r) => r.status === "pending").length;
  // Talenta: Period and Status filters; the list opens on what awaits approval.
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const effectiveFilters = useMemo(
    () =>
      filterValues.status === undefined && data
        ? { ...filterValues, status: pending ? "pending" : "__all" }
        : filterValues,
    [filterValues, pending, data],
  );
  const isSuper = session.role.key === "super-admin";
  const canDecide = (r: LeaveRequest) =>
    r.status === "pending" &&
    (isSuper ||
      r.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId ===
        session.employee.id);
  const years = [...new Set(all.map((r) => r.startDate.slice(0, 4)))].sort().reverse();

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
      cell: (r) => (
        <span className="block max-w-[176px] truncate" title={policyOf(r.policyId)?.name}>
          <PolicyLabel policyId={r.policyId} />
        </span>
      ),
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
      key: "type",
      header: "Type",
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {r.halfDay === "morning"
            ? "Half day, before break"
            : r.halfDay === "afternoon"
              ? "Half day, after break"
              : "Full day"}
        </span>
      ),
      sort: (r) => (r.halfDay ? 1 : 0),
      optional: "hidden",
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
      cell: (r) => (
        <ReviewButton label={canDecide(r) ? "Review" : "Details"} onClick={() => setOpenId(r.id)} />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Panel flush>
        <DataTable
          rows={data ? all : undefined}
          filterValues={effectiveFilters}
          onFilterValuesChange={setFilterValues}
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
              key: "status",
              label: "Statuses",
              options: [
                { value: "pending", label: "Waiting for approval" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
                { value: "cancelled", label: "Cancelled" },
              ],
              match: (r, v) => r.status === v,
            },
            {
              key: "period",
              label: "Periods",
              options: years.map((y) => ({ value: y, label: y })),
              match: (r, v) => r.startDate.startsWith(v),
            },
            {
              key: "policy",
              label: "Policies",
              options: leavePolicies.map((p) => ({ value: p.id, label: p.name })),
              match: (r, v) => r.policyId === v,
            },
            ...employeeCompanyFilter(scope.entityIds),
          ]}
          onRowClick={(r) => setOpenId(r.id)}
          selectable
          bulkActions={(sel, clear) => {
            const pend = sel.filter(canDecide);
            if (!pend.length)
              return (
                <span className="text-muted-foreground">
                  Only Super Admin or the approver whose turn it is can approve these.
                </span>
              );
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
            effectiveFilters.status === "pending"
              ? "No time off waiting for approval"
              : "No time off requests"
          }
        />
      </Panel>
      <LeaveSheet
        id={openId}
        canDecide={canDecide}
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
            ? "Approving here settles every remaining approval step and deducts the balance."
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
  canDecide,
}: {
  id: string | null;
  canDecide: (r: LeaveRequest) => boolean;
  rows: LeaveRequest[];
  onClose: () => void;
  onDecide: (d: "approved" | "rejected") => void;
}) {
  const session = useSession();
  const r = rows.find((x) => x.id === id) ?? null;
  const e = r ? employeeById(r.employeeId) : undefined;
  const p = r ? policyOf(r.policyId) : undefined;
  const { data: bal } = useApi(
    () => (r && p?.tracksBalance ? getBalanceDetail(r.employeeId) : Promise.resolve(null)),
    [r?.employeeId, p?.tracksBalance],
  );
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation(cancelLeave);
  // An approved leave that hasn't started can still be called off.
  const canCancel = !!r && r.status === "approved" && r.startDate > day(0);

  // The employee's other time off this year, for the approver.
  const year = day(0).slice(0, 4);
  const others = useMemo(
    () =>
      r
        ? rows
            .filter(
              (x) => x.employeeId === r.employeeId && x.id !== r.id && x.startDate.startsWith(year),
            )
            .sort((a, b) => b.startDate.localeCompare(a.startDate))
        : [],
    [rows, r, year],
  );
  const approved = others.filter((x) => x.status === "approved");
  const takenDays = approved.reduce((t, x) => t + x.days, 0);
  const sickDays = approved.filter((x) => x.policyId === "lp-sick").reduce((t, x) => t + x.days, 0);

  if (!r || !e || !p)
    return (
      <Sheet open={false} onOpenChange={(o) => !o && onClose()}>
        <SheetContent />
      </Sheet>
    );

  const daysText = r.halfDay
    ? `Half day (${r.halfDay})`
    : `${num(r.days, 1)} ${p.countBy === "calendar" ? "calendar" : "working"} ${r.days === 1 ? "day" : "days"}`;
  const waitingFor = employeeById(
    r.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId,
  );
  const rejectNote = r.steps.find((x) => x.status === "rejected")?.note;
  const after = bal ? bal.annual.remaining - (r.status === "pending" ? r.days : 0) : 0;
  const banner: { tone: BannerTone; text: string } =
    r.status === "pending"
      ? canDecide(r)
        ? {
            tone: "action",
            text: p.tracksBalance
              ? `Your approval is needed. Approving takes ${daysText.toLowerCase()} from annual leave.`
              : "Your approval is needed.",
          }
        : { tone: "wait", text: `Waiting for ${waitingFor?.fullName ?? "the approver"}.` }
      : r.status === "approved"
        ? {
            tone: "done",
            text:
              r.startDate > day(0) ? `Approved. Starts ${fmtDateDay(r.startDate)}.` : "Approved.",
          }
        : r.status === "rejected"
          ? { tone: "bad", text: `Rejected${rejectNote ? `: ${rejectNote}` : "."}` }
          : { tone: "off", text: "Cancelled. The days went back to the balance." };

  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <DetailHeader
          employeeId={r.employeeId}
          badges={
            <>
              <RequestBadge status={r.status} steps={r.steps} />
              <StatusBadge tone="neutral">{p.name}</StatusBadge>
              <span className="text-[13px] text-muted-foreground">
                {dateRangeLabel(r.startDate, r.endDate)}
              </span>
            </>
          }
        />
        <DetailBody>
          <Banner tone={banner.tone}>{banner.text}</Banner>

          <Facts
            items={[
              { label: "From", value: fmtDateDay(r.startDate) },
              { label: "Until", value: fmtDateDay(r.endDate) },
              { label: "Duration", value: daysText },
              { label: "Pay", value: p.paid ? "Paid leave" : "Unpaid, deducted in payroll" },
              ...(r.delegateId
                ? [{ label: "Delegate", value: employeeById(r.delegateId)?.fullName ?? "-" }]
                : []),
              { label: "Submitted", value: fmtRelative(r.submittedAt) },
              { label: "Reason", value: r.reason, wide: true },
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
                      wide: true,
                    },
                  ]
                : []),
            ]}
          />

          {bal ? (
            <Section title="Annual leave balance">
              <StatGrid
                columns={3}
                items={[
                  { label: "Remaining", value: dayCount(bal.annual.remaining) },
                  { label: "Pending", value: dayCount(bal.annual.pending) },
                  {
                    label: r.status === "pending" ? "After approval" : "Available",
                    value: `${num(after, 1)} ${Math.abs(after) === 1 ? "day" : "days"}`,
                    tone: after < 0 ? "danger" : undefined,
                  },
                ]}
              />
            </Section>
          ) : null}

          <Section title="Time off history" aside={`This year, ${year}`}>
            {others.length ? (
              <>
                <StatGrid
                  items={[
                    {
                      label: "Requests",
                      value: num(others.length),
                      foot: `${num(approved.length)} approved, ${num(others.filter((x) => x.status === "rejected").length)} rejected`,
                    },
                    {
                      label: "Days taken",
                      value: takenDays ? dayCount(takenDays) : "None",
                      foot: sickDays
                        ? `Incl. ${dayCount(sickDays)} sick`
                        : "Approved, not counting this one",
                    },
                  ]}
                />
                <ul className="mt-3 divide-y rounded-lg border">
                  {others.slice(0, 5).map((x) => (
                    <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                      <span className="w-36 shrink-0 whitespace-nowrap tabular">
                        {dateRangeLabel(x.startDate, x.endDate)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {policyOf(x.policyId)?.name}, {num(x.days, 1)}{" "}
                        {x.days === 1 ? "day" : "days"}
                      </span>
                      <RequestBadge status={x.status} steps={x.steps} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No other time off from {e.firstName} this year.
              </p>
            )}
          </Section>

          <Section title="Approval">
            <ApprovalSteps
              steps={r.steps}
              submittedAt={r.submittedAt}
              submittedById={r.filedBy ?? r.employeeId}
              me={session.employee.id}
            />
          </Section>
        </DetailBody>

        {r.status === "pending" && canDecide(r) ? (
          <SheetActions>
            <Button
              variant="outline"
              className="text-danger hover:text-danger"
              onClick={() => onDecide("rejected")}
            >
              <X /> Reject
            </Button>
            <Button onClick={() => onDecide("approved")}>
              <Check /> Approve
            </Button>
          </SheetActions>
        ) : canCancel ? (
          <SheetActions>
            <Button variant="outline" onClick={() => setConfirm(true)}>
              <Ban /> Cancel time off
            </Button>
          </SheetActions>
        ) : null}

        <AlertDialog open={confirm} onOpenChange={setConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this time off?</AlertDialogTitle>
              <AlertDialogDescription>
                The days go back to the balance and {e.firstName} is expected at work on these
                dates.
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
  const dash = muted("-");
  const signed = (n: number) => (n ? `${n > 0 ? "+" : ""}${num(n, 1)}` : dash);
  // Talenta's Overview balance: who, where, then how the balance moved this year.
  const columns: Column<BalanceRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => (
        <EmployeeCell
          employeeId={r.employeeId}
          sub={employeeById(r.employeeId)?.employeeId}
          link={false}
        />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[10rem] max-w-[11rem]",
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId),
    hiddenCsv("empid", "Employee ID", (r) => employeeById(r.employeeId)?.employeeId ?? ""),
    {
      key: "position",
      header: "Job position",
      cell: (r) => positionName(employeeById(r.employeeId)?.positionId ?? ""),
      sort: (r) => positionName(employeeById(r.employeeId)?.positionId ?? ""),
      csv: (r) => positionName(employeeById(r.employeeId)?.positionId ?? ""),
      maxWidth: 88,
    },
    {
      key: "beginning",
      header: "Beginning balance",
      icon: null,
      hint: `Entitlement for ${year} plus the days carried over from ${year - 1}.`,
      headClassName: "whitespace-normal leading-tight min-w-[4.5rem] px-3",
      className: "px-3",
      align: "right",
      cell: (r) =>
        r.eligible || r.carriedOver
          ? num(r.entitlement + r.carriedOver, 1)
          : muted(`From ${fmtDate(r.eligibleFrom)}`),
      sort: (r) => r.entitlement + r.carriedOver,
      csv: (r) => r.entitlement + r.carriedOver,
    },
    {
      key: "taken",
      header: "Time off taken",
      icon: null,
      headClassName: "whitespace-normal leading-tight min-w-[4.5rem] px-3",
      className: "px-3",
      align: "right",
      cell: (r) => (r.taken ? num(r.taken, 1) : dash),
      sort: (r) => r.taken,
      csv: (r) => r.taken,
    },
    {
      key: "adj",
      header: "Adjustment",
      icon: null,
      headClassName: "whitespace-normal leading-tight min-w-[4.5rem] px-3",
      className: "px-3",
      align: "right",
      cell: (r) => signed(r.adjustments),
      sort: (r) => r.adjustments,
      csv: (r) => r.adjustments,
    },
    {
      key: "expired",
      header: "Expired",
      icon: null,
      headClassName: "whitespace-normal leading-tight min-w-[4.5rem] px-3",
      className: "px-3",
      align: "right",
      cell: (r) => (r.carryExpired ? num(r.carryExpired, 1) : dash),
      sort: (r) => r.carryExpired,
      csv: (r) => r.carryExpired,
    },
    {
      key: "cf",
      header: "Carry forward",
      icon: null,
      headClassName: "whitespace-normal leading-tight min-w-[4.5rem] px-3",
      className: "px-3",
      align: "right",
      cell: (r) => (r.carryForwardNext ? num(r.carryForwardNext, 1) : dash),
      sort: (r) => r.carryForwardNext,
      csv: (r) => r.carryForwardNext,
    },
    {
      key: "remaining",
      header: "Remaining",
      icon: null,
      headClassName: "whitespace-normal leading-tight min-w-[4.5rem] px-3",
      className: "px-3",
      align: "right",
      cell: (r) => (
        <span className={cn("font-medium", r.remaining < 0 && "text-danger")}>
          {num(r.remaining, 1)}
        </span>
      ),
      sort: (r) => r.remaining,
      csv: (r) => r.remaining,
    },
    hiddenCsv("collective", "Cuti bersama", (r) => r.collective),
    hiddenCsv("pending", "Pending", (r) => r.pending),
    hiddenCsv("eligible", "Eligible from", (r) => r.eligibleFrom),
    hiddenCsv("sick", "Sick days", (r) => r.sickDays),
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="Annual leave outstanding"
          value={`${num(totals.remaining, 0)} days`}
          foot="Across eligible employees"
        />
        <Metric
          label="Expiring on 31 Dec"
          value={`${num(totals.expiring, 0)} days`}
          foot={`${num(totals.expiringPeople)} employees over the 5-day cap`}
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
            ...employeeCompanyFilter(scope.entityIds),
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
                <p className="text-sm font-semibold">Annual Leave History</p>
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
                            {titleNode(l.label)}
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
              <p className="mb-2 text-sm font-semibold">Other Policies</p>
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
