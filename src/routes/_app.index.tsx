import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel } from "@/components/app/page";
import { cn } from "@/lib/utils";
import { PersonAvatar } from "@/components/app/person";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RequestTimeOffDialog } from "@/components/time/time-off/dialogs";
import { RequestOvertimeDialog } from "@/components/time/overtime/requests";
import { WorkforceSection } from "@/components/home/workforce";
import { UpdatesPanel } from "@/components/home/updates";
import { MyTimeOffPanel, QuickLinksPanel, WhosOffPanel } from "@/components/home/side";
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
  const [requesting, setRequesting] = useState<"time-off" | "overtime" | null>(null);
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

  const tiles: HeroTileProps[] = [
    {
      label: "Approvals",
      value: inbox.data ? num(pending.length) : "-",
      foot: oldest ? `Oldest waiting ${waitedFor(oldest.submittedAt)}` : "All caught up",
      tone: pending.length ? "brand" : undefined,
      onClick: () => navigate({ to: "/inbox" }),
    },
    {
      label: "Contracts ending",
      value: contracts.data ? num(openContracts.length) : "-",
      foot: urgentContracts
        ? `Next 30 days, ${num(urgentContracts)} within a week`
        : "Next 30 days",
      tone: urgentContracts ? "warning" : undefined,
      onClick: () => navigate({ to: "/employees", search: { view: "ending" } }),
    },
    s.can("payroll") && payroll.data
      ? {
          label: "Payroll",
          value: payroll.data.stage,
          foot: `${payroll.data.label}, payday ${fmtDayMonth(payroll.data.paymentDate)}`,
          tone:
            payroll.data.daysToPayday <= 7 && payroll.data.stage !== "Paid" ? "warning" : undefined,
          onClick: () => navigate({ to: "/payroll" }),
        }
      : {
          label: "Absent today",
          value: attendance.data ? num(attendance.data.absent) : "-",
          foot: attendance.data ? `${num(attendance.data.late)} late so far` : undefined,
          tone: (attendance.data?.absent ?? 0) > 0 ? "warning" : undefined,
          onClick: () => navigate({ to: "/time/attendance" }),
        },
    s.can("recruitment") && recruit.data
      ? {
          label: "Hiring decisions",
          value: num(recruit.data.todos.length),
          foot: `${num(recruit.data.offersAwaitingHr)} offers to approve`,
          tone: recruit.data.offersAwaitingHr > 0 ? "brand" : undefined,
          onClick: () => navigate({ to: "/recruitment" }),
        }
      : {
          label: "Off today",
          value: off.data ? num(todayOff.length) : "-",
          foot: `${num(offRows.length)} this week`,
          onClick: () => navigate({ to: "/time/time-off" }),
        },
  ];

  /* Main column (2/3) and side column (1/3) are laid out in rows, so panels side by side
     share one height and every gap lines up. */
  const main: ReactNode[] = [
    <Panel
      key="approvals"
      title="Waiting for your approval"
      actions={<PanelLink to="/inbox">Open Inbox</PanelLink>}
      {...FILL}
    >
      {!inbox.data ? null : pending.length ? (
        <>
          <ul className="divide-y">
            {pending.slice(0, ROWS).map((i) => {
              const e = employeeById(i.employeeId);
              return (
                <li key={i.id}>
                  <Link to="/inbox" search={{ item: i.id }} className={ROW_LINK}>
                    {e ? <PersonAvatar name={e.fullName} hue={e.avatarHue} size={24} /> : null}
                    <span className="w-40 shrink-0 truncate font-medium">{e?.fullName}</span>
                    <span className="min-w-0 flex-1 truncate">{i.title}</span>
                    <span className="hidden w-28 shrink-0 truncate text-[14px] text-muted-foreground md:block">
                      {i.category}
                    </span>
                    <span className="hidden w-20 shrink-0 text-right text-[14px] text-muted-foreground tabular sm:block">
                      {fmtRelative(i.submittedAt)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {pending.length > ROWS ? (
            <PanelFoot to="/inbox">View all {num(pending.length)} requests</PanelFoot>
          ) : null}
        </>
      ) : (
        <PanelEmpty>You're all caught up.</PanelEmpty>
      )}
    </Panel>,
    <UpdatesPanel key="updates" contracts={contracts.data} />,
    <AttendancePanel key="attendance" data={attendance.data} />,
    s.can("payroll") && trend.data && trend.data.length ? (
      <PayrollTrendPanel key="payroll" data={trend.data} />
    ) : null,
    head.data ? (
      <HeadcountPanel
        key="headcount"
        total={head.data.total}
        data={head.data.byEntity.length > 1 ? head.data.byEntity : head.data.byBranch}
        byEntity={head.data.byEntity.length > 1}
      />
    ) : null,
  ].filter(Boolean);

  const side: ReactNode[] = [
    <MyTimeOffPanel key="my-time-off" onRequest={() => setRequesting("time-off")} />,
    <WhosOffPanel key="whos-off" />,
    s.can("recruitment") && recruit.data ? <HiringPanel key="hiring" data={recruit.data} /> : null,
    <QuickLinksPanel key="links" />,
    <Panel key="upcoming" title="Coming up" {...FILL}>
      {upcoming.length ? (
        <ul className="divide-y">
          {upcoming.slice(0, ROWS).map((u) => (
            <li key={u.key} className={ROW}>
              <span className="w-14 shrink-0 text-[14px] text-muted-foreground tabular">
                {u.date === day(0) ? "Today" : fmtDayMonth(u.date)}
              </span>
              <span className="min-w-0 flex-1 truncate">{u.label}</span>
              <span className="shrink-0 text-[14px] text-muted-foreground">{u.kind}</span>
            </li>
          ))}
        </ul>
      ) : (
        <PanelEmpty>No holidays or birthdays coming up.</PanelEmpty>
      )}
    </Panel>,
  ].filter(Boolean);

  const rowCount = Math.max(main.length, side.length);

  return (
    <div className="space-y-7">
      <section
        className="relative overflow-hidden rounded-2xl px-4 pb-4 pt-5 text-white shadow-[0_24px_48px_-28px_rgba(42,13,39,0.7)] sm:px-7 sm:pb-6 sm:pt-7"
        style={{ background: HERO_SURFACE }}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <p className="text-[14px] text-white/60">
              {fmtDateDay(day(0))}
              {s.teamIds ? `, your team of ${num(s.teamIds.size)} people` : ""}
            </p>
            <h1 className="mt-1 text-2xl font-bold sm:text-[1.875rem] leading-tight tracking-[-0.02em]">
              {greeting()}, {s.employee.firstName}
            </h1>
          </div>
          <Shortcuts
            liveAttendance={s.can("time")}
            onTimeOff={() => setRequesting("time-off")}
            onOvertime={() => setRequesting("overtime")}
          />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-3 xl:grid-cols-4">
          {tiles.map((t) => (
            <HeroTile key={t.label} {...t} />
          ))}
        </div>
      </section>

      <WorkforceSection entityIds={ents} />

      <div className="grid gap-6 xl:grid-cols-3">
        {Array.from({ length: rowCount }, (_, r) => {
          const left = main[r];
          const right = side[r];
          const alone = !left || !right;
          return (
            <Fragment key={r}>
              {left ? (
                <div
                  className={
                    alone ? "min-w-0 xl:col-span-3" : "min-w-0 xl:col-span-2 xl:col-start-1"
                  }
                >
                  {left}
                </div>
              ) : null}
              {right ? (
                <div className={alone ? "min-w-0 xl:col-span-3" : "min-w-0 xl:col-start-3"}>
                  {right}
                </div>
              ) : null}
            </Fragment>
          );
        })}
      </div>

      <RequestTimeOffDialog
        open={requesting === "time-off"}
        onOpenChange={(o) => !o && setRequesting(null)}
        defaultEmployeeId={s.employee.id}
      />
      <RequestOvertimeDialog
        open={requesting === "overtime"}
        onOpenChange={(o) => !o && setRequesting(null)}
        defaultEmployeeId={s.employee.id}
      />
    </div>
  );
}

const SHORTCUT =
  "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white/[0.1] px-3.5 text-[14px] font-medium text-white ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/[0.18] focus-visible:outline-white";

/** Talenta's Home shortcuts: your own attendance and requests. */
function Shortcuts({
  liveAttendance,
  onTimeOff,
  onOvertime,
}: {
  liveAttendance: boolean;
  onTimeOff: () => void;
  onOvertime: () => void;
}) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {liveAttendance ? (
        <Link to="/time/live-attendance" className={SHORTCUT}>
          Live attendance
        </Link>
      ) : null}
      <button type="button" className={SHORTCUT} onClick={onTimeOff}>
        Request time off
      </button>
      <button type="button" className={SHORTCUT} onClick={onOvertime}>
        Request overtime
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={SHORTCUT}>
            More requests <ChevronDown className="h-4 w-4 opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            onClick={() => navigate({ to: "/finance/reimbursement", search: { new: true } })}
          >
            Reimbursement
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => navigate({ to: "/finance/cash-advance", search: { new: true } })}
          >
            Cash advance
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => navigate({ to: "/time/schedules", search: { new: true } })}
          >
            Shift change
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Rows per list panel, so panels side by side end on the same line. */
const ROWS = 5;
const ROW = "flex h-12 items-center gap-3 px-6 text-sm";
const ROW_LINK = `${ROW} transition-colors hover:bg-muted/50`;
/** Panel props that let a panel stretch to its row's height. */
const FILL = {
  flush: true,
  className: "flex h-full flex-col",
  bodyClassName: "flex flex-1 flex-col",
} as const;

const HERO_SURFACE = [
  "radial-gradient(70% 120% at 100% 0%, rgb(196 0 122 / 0.42) 0%, transparent 60%)",
  "radial-gradient(50% 90% at 0% 120%, rgb(243 183 25 / 0.16) 0%, transparent 65%)",
  "linear-gradient(160deg, #4a1745 0%, #2a0d27 75%)",
].join(", ");

interface HeroTileProps {
  label: string;
  value: ReactNode;
  foot?: string;
  tone?: "brand" | "warning";
  onClick: () => void;
}

function HeroTile({ label, value, foot, tone, onClick }: HeroTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 cursor-pointer flex-col rounded-xl bg-white/[0.07] px-3.5 py-3 text-left ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[0.12] focus-visible:outline-white sm:px-6 sm:py-4"
    >
      <span className="flex items-center gap-1.5 text-xs text-white/70 sm:text-[14px]">
        {tone ? (
          <span
            className={cn(
              "h-1.5 w-1.5 shrink-0 rounded-full",
              tone === "brand" ? "bg-[#ff5cb8]" : "bg-amber",
            )}
          />
        ) : null}
        <span className="truncate">{label}</span>
        <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 text-white/0 transition-colors group-hover:text-white/60" />
      </span>
      <span className="mt-2 truncate text-[1.5rem] font-semibold sm:text-[1.875rem] leading-none tracking-[-0.02em] tabular">
        {value}
      </span>
      <span className="mt-2 truncate text-xs text-white/55">{foot ?? "\u00a0"}</span>
    </button>
  );
}

function PanelEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-1 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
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
    <Link to={to} search={search} className="text-[14px] font-medium text-primary hover:underline">
      {children}
    </Link>
  );
}

function PanelFoot({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="mt-auto flex h-10 shrink-0 items-center gap-1 border-t px-6 text-[14px] text-muted-foreground transition-colors hover:text-foreground"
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
      {...FILL}
    >
      {data ? (
        <>
          <div className="flex flex-1 flex-col p-5">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-[-0.02em] tabular">
                {num(data.present)}
              </span>
              <span className="text-sm text-muted-foreground">
                of {num(data.scheduled)} scheduled have clocked in
              </span>
            </div>
            <div
              className="mt-4 flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full"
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
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-3">
              {segments.map((x) => (
                <div key={x.key} className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: x.color }} />
                  <dt className="text-muted-foreground">{x.key}</dt>
                  <dd className="font-medium tabular">{num(x.value)}</dd>
                </div>
              ))}
            </dl>
          </div>
          {data.needsReview ? (
            <Link
              to="/time/live-attendance"
              search={{ tab: "review" }}
              className="mt-auto flex h-10 shrink-0 items-center gap-1 border-t px-6 text-[14px] text-muted-foreground transition-colors hover:text-foreground"
            >
              {data.needsReview === 1
                ? "1 clock-in needs review"
                : `${num(data.needsReview)} clock-ins need review`}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </>
      ) : null}
    </Panel>
  );
}

/** Round axis bounds to a step that gives at most 4 gridlines. */
function niceTicks(values: number[]) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, max * 0.05);
  const step = [5e7, 1e8, 2e8, 2.5e8, 5e8, 1e9].find((st) => span / st <= 3) ?? 1e9;
  const lo = Math.floor((min - span * 0.15) / step) * step;
  const hi = Math.ceil((max + span * 0.1) / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1; v += step) ticks.push(v);
  return ticks;
}

function PayrollTrendPanel({
  data,
}: {
  data: { label: string; month: string; net: number; employerCost: number; headcount: number }[];
}) {
  const last = data[data.length - 1]!;
  const prev = data[data.length - 2];
  const change = prev ? ((last.employerCost - prev.employerCost) / prev.employerCost) * 100 : 0;
  const ticks = niceTicks(data.map((d) => d.employerCost));
  return (
    <Panel
      title="Employer payroll cost"
      actions={
        <PanelLink to="/reports" search={{ tab: "payroll" }}>
          Payroll reports
        </PanelLink>
      }
      {...FILL}
      bodyClassName="flex flex-1 flex-col p-5"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-2xl font-semibold tracking-[-0.02em] tabular">
          {idr(last.employerCost)}
        </span>
        <span className="text-sm text-muted-foreground">
          {last.label}, {change >= 0 ? "+" : ""}
          {change.toFixed(1)}% on the month before
        </span>
      </div>
      <div className="mt-4 h-44 min-h-44 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="home-cost-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART.plum} stopOpacity={0.16} />
                <stop offset="100%" stopColor={CHART.plum} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis
              dataKey="label"
              {...axisProps}
              tickFormatter={(v: string) => v.split(" ")[0]!.slice(0, 3)}
            />
            <YAxis
              {...axisProps}
              width={52}
              domain={[ticks[0]!, ticks[ticks.length - 1]!]}
              ticks={ticks}
              tickFormatter={(v: number) => idrShort(v).replace("Rp ", "")}
            />
            <Tooltip
              cursor={{ stroke: CHART.axis, strokeDasharray: "3 3" }}
              contentStyle={{ borderRadius: 10, border: "1px solid #ebe2e8", fontSize: 12 }}
              formatter={(v) => [idr(Number(v)), "Employer cost"]}
            />
            <Area
              type="monotone"
              dataKey="employerCost"
              stroke={CHART.plum}
              strokeWidth={2}
              fill="url(#home-cost-fill)"
              dot={false}
              isAnimationActive={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
            />
          </AreaChart>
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
      {...FILL}
    >
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className={cn(ROW, "gap-4")}>
            <span className="w-52 shrink-0 truncate">{r.short}</span>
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
      <div className="mt-auto flex h-10 shrink-0 items-center justify-between border-t px-6 text-[14px] text-muted-foreground">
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
    <Panel title="Hiring" actions={<PanelLink to="/recruitment">Recruitment</PanelLink>} {...FILL}>
      {data.todos.length ? (
        <>
          <ul className="divide-y">
            {data.todos.slice(0, ROWS).map((t) => (
              <li key={t.id}>
                <Link
                  to="/recruitment/jobs/$jobId"
                  params={{ jobId: t.recruitmentId }}
                  search={{ candidate: t.candidateId }}
                  title={`${t.title}. ${t.detail}`}
                  className={ROW_LINK}
                >
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  <span className="shrink-0 text-[14px] text-muted-foreground">
                    {HIRING_KIND[t.kind]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {data.todos.length > ROWS ? (
            <PanelFoot to="/recruitment">{num(data.todos.length - ROWS)} more decisions</PanelFoot>
          ) : null}
        </>
      ) : (
        <PanelEmpty>Nothing waiting for you in hiring.</PanelEmpty>
      )}
    </Panel>
  );
}
