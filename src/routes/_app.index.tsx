import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  Cake,
  CalendarDays,
  FileClock,
  Inbox,
  Target,
  UserPlus,
  Users,
  Wallet,
  Clock,
  Megaphone,
  Video,
  FileSignature,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel, Metric, EmptyState } from "@/components/app/page";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { listInbox } from "@/lib/api/inbox";
import {
  contractEvents,
  birthdaysThisMonth,
  newJoiners,
  headcountSummary,
} from "@/lib/api/employees";
import { attendanceSummaryToday, whosOff, upcomingHolidays } from "@/lib/api/time";
import { currentPayrollStatus, payrollCostTrend } from "@/lib/api/payroll";
import { recruitmentSummary, type RecruitmentSummary } from "@/lib/api/recruitment";
import { performanceSummary } from "@/lib/api/performance";
import { employeeById } from "@/mocks/data/employees";
import { positionById } from "@/mocks/data/company";
import { day, weekStart, addDays, ymd, monthKey } from "@/mocks/dates";
import { entities } from "@/mocks/data/company";
import { CHART, axisProps } from "@/lib/chart-colors";
import {
  fmtDate,
  fmtDateDay,
  fmtDayMonth,
  fmtRelative,
  idr,
  idrShort,
  num,
  pct,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/")({
  component: HomePage,
});

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return "Good morning";
  if (h < 15) return "Good afternoon";
  if (h < 19) return "Good evening";
  return "Good evening";
}

function HomePage() {
  const s = useSession();
  const scope = useScope();
  const ents = scope.entityIds;
  const entKey = ents.join(",");

  const inbox = useApi(listInbox, []);
  const head = useApi(() => headcountSummary(ents), [entKey]);
  const contracts = useApi(() => contractEvents(30, ents), [entKey]);
  const attendance = useApi(() => attendanceSummaryToday(ents), [entKey]);
  const weekFrom = ymd(weekStart());
  const weekTo = ymd(addDays(weekStart(), 6));
  const off = useApi(() => whosOff(weekFrom, weekTo), [weekFrom]);
  const holidays = useApi(() => upcomingHolidays(4), []);
  const birthdays = useApi(() => birthdaysThisMonth(ents), [entKey]);
  const joiners = useApi(() => newJoiners(30, ents), [entKey]);
  const payroll = useApi(
    () => (s.can("payroll") ? currentPayrollStatus(ents) : Promise.resolve(null)),
    [entKey],
  );
  const trend = useApi(
    () =>
      s.can("payroll")
        ? payrollCostTrend(13, ents).then((pts) =>
            pts.filter((p) => p.month < monthKey(0)).slice(-12),
          )
        : Promise.resolve([]),
    [entKey],
  );
  const recruit = useApi(
    () => (s.can("recruitment") ? recruitmentSummary(ents) : Promise.resolve(null)),
    [entKey],
  );
  const perf = useApi(
    () => (s.can("performance") ? performanceSummary(ents) : Promise.resolve(null)),
    [entKey],
  );

  const pending = useMemo(
    () => scope.byEmployee(inbox.data ?? []).filter((i) => i.status === "pending"),
    [inbox.data, scope],
  );
  const pendingByCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of pending) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [pending]);

  const contractRows = (contracts.data ?? []).filter((c) =>
    scope.visibleEmployee(employeeById(c.employeeId)!),
  );
  const offRows = (off.data ?? []).filter((o) => {
    const e = employeeById(o.employeeId);
    return e && scope.visibleEmployee(e);
  });
  const todayOff = offRows.filter((o) => o.startDate <= day(0) && o.endDate >= day(0));

  const scopeLabel =
    s.entityId === "all"
      ? "SBP Group, all companies"
      : (s.allowedEntities.find((e) => e.id === s.entityId)?.legalName ?? "");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{fmtDateDay(day(0))}</p>
          <h1 className="mt-0.5 text-[1.75rem] font-bold tracking-[-0.025em]">
            {greeting()}, {s.employee.firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {s.teamIds ? `Your team of ${num(s.teamIds.size)} people` : scopeLabel}
          </p>
        </div>
      </header>

      {/* Needs attention */}
      <Panel
        title="Needs your attention"
        description="Decisions and deadlines across HR, attendance and payroll."
        actions={
          <Link
            to="/inbox"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Open Inbox <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
        flush
      >
        <div className="grid divide-y md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-4">
          <AttentionCell
            icon={Inbox}
            to="/inbox"
            value={num(pending.length)}
            label="Requests waiting for approval"
            detail={
              pendingByCat
                .slice(0, 3)
                .map(([c, n]) => `${c} ${n}`)
                .join(", ") || "No pending requests"
            }
            urgent={pending.length > 0}
          />
          <AttentionCell
            icon={FileClock}
            to="/employees/transfers"
            value={num(contractRows.filter((c) => !c.actionTaken).length)}
            label="Contracts and probations ending in 30 days"
            detail={
              contractRows.length
                ? `${num(contractRows.filter((c) => c.kind === "Contract").length)} contracts, ${num(contractRows.filter((c) => c.kind !== "Contract").length)} probation or internship`
                : "Nothing ending soon"
            }
            urgent={contractRows.some((c) => c.daysLeft <= 7 && !c.actionTaken)}
          />
          {s.can("payroll") && payroll.data ? (
            <AttentionCell
              icon={Wallet}
              to="/payroll"
              value={payroll.data.stage}
              label={`${payroll.data.label} payroll`}
              detail={`${num(payroll.data.companies.filter((c) => c.status !== "Not started").length)} of ${num(payroll.data.companies.length)} companies started, payday ${fmtDayMonth(payroll.data.paymentDate)}`}
              urgent={payroll.data.daysToPayday <= 7 && payroll.data.stage !== "Paid"}
            />
          ) : (
            <AttentionCell
              icon={Clock}
              to="/time/attendance"
              value={attendance.data ? num(attendance.data.absent) : "-"}
              label="Absent today without leave"
              detail={attendance.data ? `${num(attendance.data.late)} late so far` : ""}
              urgent={(attendance.data?.absent ?? 0) > 0}
            />
          )}
          {s.can("performance") && perf.data ? (
            <AttentionCell
              icon={Target}
              to="/performance"
              value={
                perf.data.activeCycle
                  ? pct(perf.data.activeCycle.completion, 0)
                  : num(perf.data.pendingGoalApprovals)
              }
              label={
                perf.data.activeCycle
                  ? `${perf.data.activeCycle.name} completed`
                  : "Goals waiting for approval"
              }
              detail={
                perf.data.activeCycle
                  ? `${num(perf.data.activeCycle.reviewsSubmitted)} of ${num(perf.data.activeCycle.reviewsTotal)} reviews in, due ${fmtDate(perf.data.activeCycle.reviewEnd)}`
                  : `${num(perf.data.goals.offTrack)} goals off track`
              }
              urgent={false}
            />
          ) : s.can("recruitment") && recruit.data ? (
            <AttentionCell
              icon={BriefcaseBusiness}
              to="/recruitment"
              value={num(recruit.data.todos.length)}
              label="Hiring decisions waiting for you"
              detail={`${num(recruit.data.offersAwaitingHr)} offers to approve, ${num(recruit.data.interviewsUpcoming)} interviews booked`}
              urgent={recruit.data.offersAwaitingHr > 0}
            />
          ) : null}
        </div>
      </Panel>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Active employees"
          icon={Users}
          value={head.data ? num(head.data.total) : "-"}
          foot={
            head.data
              ? `${num(head.data.newThisMonth)} joined this month, ${num(head.data.leavingSoon)} leaving`
              : " "
          }
        />
        <Metric
          label="Present today"
          icon={Clock}
          value={attendance.data ? num(attendance.data.present) : "-"}
          foot={
            attendance.data
              ? attendance.data.present
                ? `${pct(attendance.data.attendanceRate)} attendance rate`
                : `${num(attendance.data.scheduled)} scheduled today`
              : " "
          }
        />
        {s.can("payroll") ? (
          <Metric
            label={
              trend.data?.length
                ? `Net payroll, ${trend.data[trend.data.length - 1]!.label}`
                : "Net payroll"
            }
            icon={Wallet}
            value={trend.data?.length ? idrShort(trend.data[trend.data.length - 1]!.net) : "-"}
            foot={
              trend.data?.length
                ? `${num(trend.data[trend.data.length - 1]!.headcount)} employees paid`
                : " "
            }
          />
        ) : (
          <Metric
            label="On time off today"
            icon={CalendarDays}
            value={num(todayOff.length)}
            foot={`${num(offRows.length)} this week`}
          />
        )}
        {s.can("recruitment") ? (
          <Metric
            label="Open recruitments"
            icon={BriefcaseBusiness}
            value={recruit.data ? num(recruit.data.openRuns) : "-"}
            foot={
              recruit.data
                ? `${num(recruit.data.newApplicantsThisWeek)} new JobStreet applicants this week`
                : " "
            }
          />
        ) : (
          <Metric
            label="Upcoming holiday"
            icon={CalendarDays}
            value={holidays.data?.[0] ? fmtDayMonth(holidays.data[0].date) : "-"}
            foot={holidays.data?.[0]?.name ?? " "}
          />
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <AttendancePanel data={attendance.data} />
          {s.can("payroll") && trend.data && trend.data.length ? (
            <PayrollTrendPanel data={trend.data} />
          ) : null}
          {head.data ? (
            <HeadcountPanel
              data={head.data.byEntity.length > 1 ? head.data.byEntity : head.data.byBranch}
              byEntity={head.data.byEntity.length > 1}
            />
          ) : null}
        </div>

        <div className="space-y-6">
          {s.can("recruitment") && recruit.data ? <HiringPanel data={recruit.data} /> : null}
          <Panel
            title="Who's off this week"
            actions={
              <Link
                to="/time/time-off"
                className="text-xs font-medium text-primary hover:underline"
              >
                View all
              </Link>
            }
            flush
          >
            {offRows.length ? (
              <ul className="divide-y">
                {offRows.slice(0, 6).map((o) => (
                  <li
                    key={o.requestId}
                    className="flex items-center justify-between gap-3 px-5 py-2.5"
                  >
                    <EmployeeCell employeeId={o.employeeId} sub={o.policyName} size={30} />
                    <span className="shrink-0 text-xs text-muted-foreground tabular">
                      {o.startDate === o.endDate
                        ? fmtDayMonth(o.startDate)
                        : `${fmtDayMonth(o.startDate)} to ${fmtDayMonth(o.endDate)}`}
                    </span>
                  </li>
                ))}
                {offRows.length > 6 ? (
                  <li className="px-5 py-2 text-xs text-muted-foreground">
                    and {num(offRows.length - 6)} more
                  </li>
                ) : null}
              </ul>
            ) : (
              <EmptyState title="Everyone's in this week" className="py-8" />
            )}
          </Panel>

          <Panel
            title="Ending soon"
            description="Contracts and probation in the next 30 days"
            flush
          >
            {contractRows.length ? (
              <ul className="divide-y">
                {contractRows.slice(0, 5).map((c) => (
                  <li
                    key={c.employeeId + c.kind}
                    className="flex items-center justify-between gap-3 px-5 py-2.5"
                  >
                    <EmployeeCell
                      employeeId={c.employeeId}
                      sub={`${c.kind} ends ${fmtDayMonth(c.endDate)}`}
                      size={30}
                    />
                    {c.actionTaken ? (
                      <StatusBadge tone="info">{c.actionTaken}</StatusBadge>
                    ) : (
                      <StatusBadge tone={c.daysLeft <= 7 ? "danger" : "warning"}>
                        {c.daysLeft <= 0
                          ? "Today"
                          : c.daysLeft === 1
                            ? "Tomorrow"
                            : `${c.daysLeft} days`}
                      </StatusBadge>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No contracts ending soon" className="py-8" />
            )}
            <div className="border-t px-5 py-2.5">
              <Link
                to="/employees/transfers"
                className="text-xs font-medium text-primary hover:underline"
              >
                Renew or make permanent
              </Link>
            </div>
          </Panel>

          <Panel title="Upcoming holidays" flush>
            <ul className="divide-y">
              {(holidays.data ?? []).map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-5 py-2.5">
                  <DateChip date={h.date} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{h.name}</div>
                    <div className="text-xs text-muted-foreground">{fmtDateDay(h.date)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Celebrations" flush>
            <div className="px-5 pb-1 pt-3 text-xs font-medium text-muted-foreground">
              <Cake className="mr-1 inline h-3.5 w-3.5" /> Birthdays this month
            </div>
            <ul className="divide-y">
              {(birthdays.data ?? [])
                .filter((b) => scope.visibleEmployee(employeeById(b.employeeId)!))
                .slice(0, 4)
                .map((b) => (
                  <li
                    key={b.employeeId}
                    className="flex items-center justify-between gap-3 px-5 py-2"
                  >
                    <EmployeeCell employeeId={b.employeeId} size={28} />
                    <span
                      className={cn(
                        "shrink-0 text-xs tabular",
                        b.isToday ? "font-semibold text-primary" : "text-muted-foreground",
                      )}
                    >
                      {b.isToday ? "Today" : fmtDayMonth(b.date)}
                    </span>
                  </li>
                ))}
            </ul>
            <div className="border-t px-5 pb-1 pt-3 text-xs font-medium text-muted-foreground">
              <UserPlus className="mr-1 inline h-3.5 w-3.5" /> New joiners, last 30 days
            </div>
            <div className="flex flex-wrap gap-1.5 px-5 pb-4 pt-2">
              {(joiners.data ?? [])
                .filter((e) => scope.visibleEmployee(e))
                .slice(0, 12)
                .map((e) => (
                  <Link
                    key={e.id}
                    to="/employees/$employeeId"
                    params={{ employeeId: e.id }}
                    title={`${e.fullName}, ${positionById(e.positionId)?.name}`}
                  >
                    <PersonAvatar
                      name={e.fullName}
                      hue={e.avatarHue}
                      size={32}
                      className="ring-2 ring-card hover:ring-primary/40"
                    />
                  </Link>
                ))}
              {joiners.data && !joiners.data.length ? (
                <span className="text-sm text-muted-foreground">No new joiners</span>
              ) : null}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function AttentionCell({
  icon: Icon,
  value,
  label,
  detail,
  to,
  urgent,
}: {
  icon: typeof Inbox;
  value: ReactNode;
  label: string;
  detail: string;
  to: string;
  urgent: boolean;
}) {
  return (
    <Link to={to} className="group flex gap-3 px-5 py-4 transition-colors hover:bg-accent/40">
      <span
        className={cn(
          "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          urgent ? "bg-magenta-soft text-primary" : "bg-secondary text-plum",
        )}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <div className="text-xl font-bold tracking-[-0.02em] tabular">{value}</div>
        <div className="text-sm font-medium text-foreground group-hover:text-primary">{label}</div>
        <div className="mt-0.5 truncate text-xs text-muted-foreground">{detail}</div>
      </div>
    </Link>
  );
}

function DateChip({ date }: { date: string }) {
  const [, m, d] = date.split("-");
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][
    Number(m) - 1
  ];
  return (
    <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border bg-amber-soft/60 leading-none">
      <span className="text-[10px] font-semibold text-warning">{mon}</span>
      <span className="text-base font-bold tabular">{Number(d)}</span>
    </span>
  );
}

interface AttendanceData {
  scheduled: number;
  present: number;
  onTime: number;
  late: number;
  earlyOut: number;
  absent: number;
  notClockedInYet: number;
  timeOff: number;
  dayOff: number;
  holiday: number;
  outsideGeofence: number;
  attendanceRate: number;
}

function AttendancePanel({ data }: { data: AttendanceData | undefined }) {
  const segments = data
    ? [
        { key: "On time", value: data.onTime, color: CHART.green },
        { key: "Late", value: data.late, color: CHART.amber },
        { key: "Early out", value: data.earlyOut, color: CHART.blue },
        { key: "Absent", value: data.absent, color: "#C4320A" },
        { key: "Time off", value: data.timeOff, color: CHART.plum },
        { key: "Not clocked in yet", value: data.notClockedInYet, color: "#D9CCD5" },
      ]
    : [];
  const total = segments.reduce((a, b) => a + b.value, 0) || 1;
  return (
    <Panel
      title="Attendance today"
      description={data ? `${num(data.scheduled)} people scheduled to work today` : "Loading"}
      actions={
        <Link
          to="/time/attendance"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Daily attendance <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {data ? (
        <>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold tracking-[-0.02em] tabular">
              {num(data.present)}
            </span>
            <span className="text-sm text-muted-foreground">
              {data.present === 0 && data.notClockedInYet > 0
                ? "clocked in. The first shifts of the day haven't started yet."
                : `clocked in, ${pct(data.attendanceRate)} of those expected so far`}
            </span>
          </div>
          <div
            className="mt-4 flex h-3 w-full gap-[2px] overflow-hidden rounded-full"
            role="img"
            aria-label="Attendance breakdown"
          >
            {segments
              .filter((s) => s.value > 0)
              .map((s) => (
                <div
                  key={s.key}
                  title={`${s.key}: ${s.value}`}
                  style={{ width: `${(s.value / total) * 100}%`, background: s.color }}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                />
              ))}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
            {segments.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-2 text-sm">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
                  {s.key}
                </dt>
                <dd className="font-semibold tabular">{num(s.value)}</dd>
              </div>
            ))}
          </dl>
          {data.outsideGeofence ? (
            <p className="mt-4 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">
              {num(data.outsideGeofence)} clock-ins were outside the site geofence. Review them in
              Live attendance.
            </p>
          ) : null}
        </>
      ) : (
        <div className="h-28" />
      )}
    </Panel>
  );
}

function PayrollTrendPanel({
  data,
}: {
  data: { label: string; month: string; net: number; employerCost: number; headcount: number }[];
}) {
  const last = data[data.length - 1]!;
  const prev = data[data.length - 2];
  const change = prev ? ((last.employerCost - prev.employerCost) / prev.employerCost) * 100 : 0;
  return (
    <Panel
      title="Employer payroll cost"
      description="Gross pay plus company BPJS contributions, last 12 closed months"
      actions={
        <Link
          to="/payroll/reports"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Payroll reports <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      <div className="mb-3 flex items-baseline gap-3">
        <span className="text-2xl font-bold tracking-[-0.02em] tabular">
          {idr(last.employerCost)}
        </span>
        <span className={cn("text-sm", change > 0 ? "text-warning" : "text-success")}>
          {change >= 0 ? "+" : ""}
          {change.toFixed(1)}% vs the month before
        </span>
      </div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis
              dataKey="label"
              {...axisProps}
              tickFormatter={(v: string) => v.split(" ")[0]!.slice(0, 3)}
            />
            <YAxis
              {...axisProps}
              width={64}
              domain={[
                (min: number) => Math.floor((min * 0.94) / 1e8) * 1e8,
                (max: number) => Math.ceil((max * 1.03) / 1e8) * 1e8,
              ]}
              tickFormatter={(v: number) => idrShort(v).replace("Rp ", "")}
            />
            <Tooltip
              cursor={{ stroke: CHART.axis, strokeDasharray: "3 3" }}
              contentStyle={{ borderRadius: 10, border: "1px solid #ebe2e8", fontSize: 12 }}
              formatter={(v) => [idr(Number(v)), "Employer cost"]}
            />
            <Line
              type="monotone"
              dataKey="employerCost"
              stroke={CHART.plum}
              strokeWidth={2}
              dot={{ r: 3, fill: CHART.plum, strokeWidth: 0 }}
              activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function HeadcountPanel({
  data,
  byEntity,
}: {
  data: { id: string; label: string; count: number }[];
  byEntity: boolean;
}) {
  const rows = [...data]
    .sort((a, b) => b.count - a.count)
    .map((d) => ({
      ...d,
      short: (entities.find((e) => e.id === d.id)?.shortName ?? d.label).replace(/^PT /, ""),
    }));
  return (
    <Panel
      title={byEntity ? "Headcount by company" : "Headcount by site"}
      actions={
        <Link
          to="/employees"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Directory <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      <div style={{ height: Math.max(140, rows.length * 44) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 0, right: 40, left: 0, bottom: 0 }}
            barCategoryGap={10}
          >
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="short" {...axisProps} width={180} />
            <Tooltip
              cursor={{ fill: "#f6eef4" }}
              contentStyle={{ borderRadius: 10, border: "1px solid #ebe2e8", fontSize: 12 }}
              formatter={(v) => [num(Number(v)), "Employees"]}
            />
            <Bar
              dataKey="count"
              fill={CHART.magenta}
              radius={[0, 4, 4, 0]}
              label={{ position: "right", fill: "#241a22", fontSize: 12 }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

const HIRING_ICON = {
  ad: Megaphone,
  sourced: Users,
  assessment: Video,
  offer: FileSignature,
} as const;

/** Hiring work waiting for HR, and the latest automated steps. */
function HiringPanel({ data }: { data: RecruitmentSummary }) {
  return (
    <Panel
      title="Hiring"
      description={`${num(data.openRuns)} open recruitments, ${num(data.inPipeline)} candidates in progress`}
      actions={
        <Link to="/recruitment" className="text-xs font-medium text-primary hover:underline">
          Open hiring
        </Link>
      }
      flush
    >
      {data.todos.length ? (
        <ul className="divide-y">
          {data.todos.slice(0, 5).map((t) => {
            const Icon = HIRING_ICON[t.kind];
            return (
              <li key={t.id}>
                <Link
                  to="/recruitment/jobs/$jobId"
                  params={{ jobId: t.recruitmentId }}
                  search={{ candidate: t.candidateId }}
                  className="flex items-start gap-3 px-5 py-2.5 hover:bg-muted/40"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-magenta-soft text-primary">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-snug">{t.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{t.detail}</span>
                  </span>
                </Link>
              </li>
            );
          })}
          {data.todos.length > 5 ? (
            <li className="px-5 py-2 text-xs text-muted-foreground">
              and {num(data.todos.length - 5)} more
            </li>
          ) : null}
        </ul>
      ) : (
        <EmptyState title="Nothing waiting for you in hiring" className="py-8" />
      )}
      {data.activity.length ? (
        <>
          <div className="border-t px-5 pb-1 pt-3 text-xs font-medium text-muted-foreground">
            Latest activity
          </div>
          <ul className="space-y-2 px-5 pb-4 pt-1.5">
            {data.activity.slice(0, 4).map((a) => (
              <li key={a.id} className="flex items-start gap-2 text-xs">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-plum" />
                <span className="min-w-0">
                  <span className="font-medium text-foreground">{a.title}</span>
                  <span className="block truncate text-muted-foreground">{a.detail}</span>
                </span>
                <span className="ml-auto shrink-0 text-muted-foreground">{fmtRelative(a.at)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Panel>
  );
}
