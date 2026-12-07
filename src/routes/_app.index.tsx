import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import {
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
import { contractEvents, birthdaysThisMonth, headcountSummary } from "@/lib/api/employees";
import { attendanceSummaryToday, whosOff, upcomingHolidays } from "@/lib/api/time";
import { currentPayrollStatus, payrollCostTrend } from "@/lib/api/payroll";
import {
  recruitmentSummary,
  type HiringTodo,
  type RecruitmentSummary,
} from "@/lib/api/recruitment";
import { employeeById } from "@/mocks/data/employees";
import { day, weekStart, addDays, ymd, monthKey } from "@/mocks/dates";
import { entities } from "@/mocks/data/company";
import { CHART, axisProps } from "@/lib/chart-colors";
import { fmtDateDay, fmtDayMonth, fmtRelative, idr, idrShort, num } from "@/lib/format";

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
  const navigate = useNavigate();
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

  const pending = useMemo(
    () =>
      scope
        .byEmployee(inbox.data ?? [])
        .filter((i) => i.status === "pending")
        .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)),
    [inbox.data, scope],
  );

  const contractRows = (contracts.data ?? []).filter((c) =>
    scope.visibleEmployee(employeeById(c.employeeId)!),
  );
  const openContracts = contractRows.filter((c) => !c.actionTaken);
  const offRows = (off.data ?? []).filter((o) => {
    const e = employeeById(o.employeeId);
    return e && scope.visibleEmployee(e);
  });
  const todayOff = offRows.filter((o) => o.startDate <= day(0) && o.endDate >= day(0));

  const upcoming = useMemo(() => {
    const items: { key: string; date: string; label: ReactNode; kind: string }[] = [];
    for (const h of holidays.data ?? [])
      items.push({ key: h.id, date: h.date, label: h.name, kind: "Holiday" });
    for (const b of birthdays.data ?? []) {
      const e = employeeById(b.employeeId);
      if (!e || !scope.visibleEmployee(e) || b.date < day(0)) continue;
      items.push({ key: `bd-${b.employeeId}`, date: b.date, label: e.fullName, kind: "Birthday" });
    }
    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }, [holidays.data, birthdays.data, scope]);

  const oldest = pending[0];
  const urgentContracts = openContracts.filter((c) => c.daysLeft <= 7).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold leading-tight tracking-[-0.02em]">
          {greeting()}, {s.employee.firstName}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {fmtDateDay(day(0))}
          {s.teamIds ? `, your team of ${num(s.teamIds.size)} people` : ""}
        </p>
      </header>

      {/* What needs attention: one number per decision, each opens the work. */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Metric
          label="Approvals"
          value={inbox.data ? num(pending.length) : "-"}
          foot={oldest ? `Oldest waiting ${waitedFor(oldest.submittedAt)}` : "All caught up"}
          tone={pending.length ? "brand" : "default"}
          onClick={() => navigate({ to: "/inbox" })}
        />
        <Metric
          label="Contracts ending"
          value={contracts.data ? num(openContracts.length) : "-"}
          foot={
            urgentContracts ? `Next 30 days, ${num(urgentContracts)} within a week` : "Next 30 days"
          }
          tone={urgentContracts ? "warning" : "default"}
          onClick={() => navigate({ to: "/employees", search: { view: "ending" } })}
        />
        {s.can("payroll") && payroll.data ? (
          <Metric
            label="Payroll"
            value={payroll.data.stage}
            foot={`${payroll.data.label}, payday ${fmtDayMonth(payroll.data.paymentDate)}`}
            tone={
              payroll.data.daysToPayday <= 7 && payroll.data.stage !== "Paid"
                ? "warning"
                : "default"
            }
            onClick={() => navigate({ to: "/payroll" })}
          />
        ) : (
          <Metric
            label="Absent today"
            value={attendance.data ? num(attendance.data.absent) : "-"}
            foot={attendance.data ? `${num(attendance.data.late)} late so far` : " "}
            tone={(attendance.data?.absent ?? 0) > 0 ? "warning" : "default"}
            onClick={() => navigate({ to: "/time/attendance" })}
          />
        )}
        {s.can("recruitment") && recruit.data ? (
          <Metric
            label="Hiring decisions"
            value={num(recruit.data.todos.length)}
            foot={`${num(recruit.data.offersAwaitingHr)} offers to approve`}
            tone={recruit.data.offersAwaitingHr > 0 ? "brand" : "default"}
            onClick={() => navigate({ to: "/recruitment" })}
          />
        ) : (
          <Metric
            label="Off today"
            value={off.data ? num(todayOff.length) : "-"}
            foot={`${num(offRows.length)} this week`}
            onClick={() => navigate({ to: "/time/time-off" })}
          />
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <Panel
            title="Waiting for your approval"
            actions={<PanelLink to="/inbox">Open Inbox</PanelLink>}
            flush
          >
            {!inbox.data ? (
              <div className="h-[264px]" />
            ) : pending.length ? (
              <>
                <ul className="divide-y">
                  {pending.slice(0, 6).map((i) => {
                    const e = employeeById(i.employeeId);
                    return (
                      <li key={i.id}>
                        <Link
                          to="/inbox"
                          search={{ item: i.id }}
                          className="flex h-11 items-center gap-3 px-5 text-sm hover:bg-muted/50"
                        >
                          {e ? (
                            <PersonAvatar name={e.fullName} hue={e.avatarHue} size={24} />
                          ) : null}
                          <span className="w-40 shrink-0 truncate font-medium">{e?.fullName}</span>
                          <span className="min-w-0 flex-1 truncate">{i.title}</span>
                          <span className="hidden w-28 shrink-0 truncate text-muted-foreground md:block">
                            {i.category}
                          </span>
                          <span className="hidden w-24 shrink-0 text-right text-muted-foreground tabular sm:block">
                            {fmtRelative(i.submittedAt)}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {pending.length > 6 ? (
                  <PanelFoot to="/inbox">View all {num(pending.length)} requests</PanelFoot>
                ) : null}
              </>
            ) : (
              <EmptyState title="You're all caught up" className="py-10" />
            )}
          </Panel>

          <AttendancePanel data={attendance.data} />

          {s.can("payroll") && trend.data && trend.data.length ? (
            <PayrollTrendPanel data={trend.data} />
          ) : null}

          {head.data ? (
            <HeadcountPanel
              total={head.data.total}
              data={head.data.byEntity.length > 1 ? head.data.byEntity : head.data.byBranch}
              byEntity={head.data.byEntity.length > 1}
            />
          ) : null}
        </div>

        <div className="min-w-0 space-y-6">
          {s.can("recruitment") && recruit.data ? <HiringPanel data={recruit.data} /> : null}

          <Panel
            title="Ending soon"
            actions={
              <Link
                to="/employees"
                search={{ view: "ending" }}
                className="text-sm font-medium text-primary hover:underline"
              >
                View all
              </Link>
            }
            flush
          >
            {contractRows.length ? (
              <ul className="divide-y">
                {contractRows.slice(0, 5).map((c) => (
                  <li
                    key={c.employeeId + c.kind}
                    className="flex h-11 items-center gap-3 px-5 text-sm"
                  >
                    <EmployeeCell employeeId={c.employeeId} size={24} className="flex-1" />
                    <span className="shrink-0 text-muted-foreground">{c.kind}</span>
                    <span className="w-[4.5rem] shrink-0 text-right">
                      {c.actionTaken ? (
                        <span className="text-muted-foreground">{c.actionTaken}</span>
                      ) : c.daysLeft <= 7 ? (
                        <StatusBadge tone="warning">
                          {c.daysLeft <= 0
                            ? "Today"
                            : c.daysLeft === 1
                              ? "Tomorrow"
                              : `${c.daysLeft} days`}
                        </StatusBadge>
                      ) : (
                        <span className="text-muted-foreground tabular">
                          {fmtDayMonth(c.endDate)}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No contracts ending in the next 30 days." className="py-8" />
            )}
          </Panel>

          <Panel
            title="Off this week"
            actions={<PanelLink to="/time/time-off">Time off</PanelLink>}
            flush
          >
            {offRows.length ? (
              <>
                <ul className="divide-y">
                  {offRows.slice(0, 5).map((o) => (
                    <li key={o.requestId} className="flex h-11 items-center gap-3 px-5 text-sm">
                      <EmployeeCell employeeId={o.employeeId} size={24} className="flex-1" />
                      <span className="hidden max-w-[7rem] shrink-0 truncate text-muted-foreground sm:block xl:hidden 2xl:block">
                        {o.policyName}
                      </span>
                      <span className="shrink-0 text-right text-muted-foreground tabular">
                        {o.startDate === o.endDate
                          ? fmtDayMonth(o.startDate)
                          : `${fmtDayMonth(o.startDate)} to ${fmtDayMonth(o.endDate)}`}
                      </span>
                    </li>
                  ))}
                </ul>
                {offRows.length > 5 ? (
                  <PanelFoot to="/time/time-off">
                    {num(offRows.length - 5)} more this week
                  </PanelFoot>
                ) : null}
              </>
            ) : (
              <EmptyState title="Everyone is in this week." className="py-8" />
            )}
          </Panel>

          <Panel title="Coming up" flush>
            {upcoming.length ? (
              <ul className="divide-y">
                {upcoming.map((u) => (
                  <li key={u.key} className="flex h-11 items-center gap-3 px-5 text-sm">
                    <span className="w-14 shrink-0 text-muted-foreground tabular">
                      {u.date === day(0) ? "Today" : fmtDayMonth(u.date)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{u.label}</span>
                    <span className="shrink-0 text-muted-foreground">{u.kind}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No holidays or birthdays coming up." className="py-8" />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function waitedFor(at: string) {
  const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
  if (days < 1) return "less than a day";
  return days === 1 ? "1 day" : `${num(days)} days`;
}

function PanelLink({
  to,
  search,
  children,
}: {
  to: string;
  search?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Link to={to} search={search} className="text-sm font-medium text-primary hover:underline">
      {children}
    </Link>
  );
}

function PanelFoot({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="flex h-10 items-center gap-1 border-t px-5 text-sm text-muted-foreground hover:text-foreground"
    >
      {children} <ArrowRight className="h-3.5 w-3.5" />
    </Link>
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
  needsReview: number;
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
        { key: "Not in yet", value: data.notClockedInYet, color: "#D9CCD5" },
      ]
    : [];
  const total = segments.reduce((a, b) => a + b.value, 0) || 1;
  return (
    <Panel
      title="Attendance today"
      actions={<PanelLink to="/time/attendance">Daily attendance</PanelLink>}
    >
      {data ? (
        <>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-[-0.02em] tabular">
              {num(data.present)}
            </span>
            <span className="text-sm text-muted-foreground">
              of {num(data.scheduled)} scheduled have clocked in
            </span>
          </div>
          <div
            className="mt-4 flex h-2 w-full gap-[2px] overflow-hidden rounded-full"
            role="img"
            aria-label="Attendance breakdown"
          >
            {segments
              .filter((x) => x.value > 0)
              .map((x) => (
                <div
                  key={x.key}
                  title={`${x.key}: ${x.value}`}
                  style={{ width: `${(x.value / total) * 100}%`, background: x.color }}
                  className="h-full"
                />
              ))}
          </div>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {segments.map((x) => (
              <div key={x.key} className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: x.color }} />
                <dt className="text-muted-foreground">{x.key}</dt>
                <dd className="font-medium tabular">{num(x.value)}</dd>
              </div>
            ))}
          </dl>
          {data.needsReview ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                {data.needsReview === 1
                  ? "1 clock-in needs review"
                  : `${num(data.needsReview)} clock-ins need review`}
              </span>
              <PanelLink to="/time/live-attendance" search={{ tab: "review" }}>
                Review clock-ins
              </PanelLink>
            </div>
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
      actions={
        <PanelLink to="/reports" search={{ tab: "payroll" }}>
          Payroll reports
        </PanelLink>
      }
    >
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-2xl font-semibold tracking-[-0.02em] tabular">
          {idr(last.employerCost)}
        </span>
        <span className="text-sm text-muted-foreground">
          {last.label}, {change >= 0 ? "+" : ""}
          {change.toFixed(1)}% on the month before
        </span>
      </div>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis
              dataKey="label"
              {...axisProps}
              tickFormatter={(v: string) => v.split(" ")[0]!.slice(0, 3)}
            />
            <YAxis
              {...axisProps}
              width={56}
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
              dot={false}
              isAnimationActive={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function HeadcountPanel({
  total,
  data,
  byEntity,
}: {
  total: number;
  data: { id: string; label: string; count: number }[];
  byEntity: boolean;
}) {
  const rows = [...data]
    .sort((a, b) => b.count - a.count)
    .map((d) => ({
      ...d,
      short: entities.find((e) => e.id === d.id)?.legalName ?? d.label,
    }));
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Panel
      title={byEntity ? "Headcount by company" : "Headcount by site"}
      actions={<PanelLink to="/employees">Directory</PanelLink>}
      flush
    >
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className="flex h-11 items-center gap-4 px-5 text-sm">
            <span className="w-56 shrink-0 truncate">{r.short}</span>
            <span className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-muted sm:block">
              <span
                className="block h-full rounded-full bg-plum/70"
                style={{ width: `${(r.count / max) * 100}%` }}
              />
            </span>
            <span className="ml-auto w-12 shrink-0 text-right font-medium tabular">
              {num(r.count)}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex h-10 items-center justify-between border-t px-5 text-sm text-muted-foreground">
        <span>Active employees</span>
        <span className="font-medium text-foreground tabular">{num(total)}</span>
      </div>
    </Panel>
  );
}

const HIRING_KIND: Record<HiringTodo["kind"], string> = {
  ad: "Job ad",
  sourced: "Sourced",
  assessment: "Assessment",
  offer: "Offer",
};

/** Hiring work waiting for HR, one line each. */
function HiringPanel({ data }: { data: RecruitmentSummary }) {
  return (
    <Panel title="Hiring" actions={<PanelLink to="/recruitment">Recruitment</PanelLink>} flush>
      {data.todos.length ? (
        <>
          <ul className="divide-y">
            {data.todos.slice(0, 5).map((t) => (
              <li key={t.id}>
                <Link
                  to="/recruitment/jobs/$jobId"
                  params={{ jobId: t.recruitmentId }}
                  search={{ candidate: t.candidateId }}
                  title={`${t.title}. ${t.detail}`}
                  className="flex h-11 items-center gap-3 px-5 text-sm hover:bg-muted/50"
                >
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  <span className="shrink-0 text-muted-foreground">{HIRING_KIND[t.kind]}</span>
                </Link>
              </li>
            ))}
          </ul>
          {data.todos.length > 5 ? (
            <PanelFoot to="/recruitment">{num(data.todos.length - 5)} more decisions</PanelFoot>
          ) : null}
        </>
      ) : (
        <EmptyState title="Nothing waiting for you in hiring." className="py-8" />
      )}
    </Panel>
  );
}
