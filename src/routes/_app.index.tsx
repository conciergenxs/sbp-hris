import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CardLink, HomeCard } from "@/components/home/card";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RequestTimeOffDialog } from "@/components/time/time-off/dialogs";
import { RequestOvertimeDialog } from "@/components/time/overtime/requests";
import { ActionPanel } from "@/components/home/action-panel";
import { ComingUpPanel, TodayPanel } from "@/components/home/today";
import { UpdatesPanel, type UpdatesTab } from "@/components/home/updates";
import { QuickLinksPanel, WhosOffPanel } from "@/components/home/side";
import { WorkforceSection } from "@/components/home/workforce";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { contractEvents, headcountSummary } from "@/lib/api/employees";
import { currentPayrollStatus, payrollCostTrend } from "@/lib/api/payroll";
import { listInbox } from "@/lib/api/inbox";
import { liveAttendance } from "@/lib/api/time";
import { employeeById } from "@/mocks/data/employees";
import { day, monthKey } from "@/mocks/dates";
import { entities } from "@/mocks/data/company";
import { CHART, axisProps } from "@/lib/chart-colors";
import { fmtDateDay, fmtDayMonth, idr, idrShort, num } from "@/lib/format";
import { titleNode } from "@/lib/title-case";

export const Route = createFileRoute("/_app/")({
  component: HomePage,
});

/**
 * Home follows Talenta's Home: greeting with shortcuts (plus SBP's four
 * cards for what needs HR today), the four workforce
 * charts, then quick links | announcements, contracts and tasks | time-off
 * balance and who's off. SBP's own panels (approvals and clock-in review,
 * today's attendance, what's coming up, headcount and payroll cost) follow.
 */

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
  const navigate = useNavigate();
  const [requesting, setRequesting] = useState<"time-off" | "overtime" | null>(null);
  const [updatesTab, setUpdatesTab] = useState<{ tab: UpdatesTab; at: number }>();

  // The cards read the same sources as the lists below, so the numbers match.
  const inbox = useApi(listInbox, []).data;
  const live = useApi(() => (s.can("time") ? liveAttendance() : Promise.resolve(null)), []).data;
  const payroll = useApi(
    () => (s.can("payroll") ? currentPayrollStatus(ents) : Promise.resolve(null)),
    [entKey],
  ).data;

  const head = useApi(() => headcountSummary(ents), [entKey]).data;
  const contracts = useApi(
    () => (s.can("employees") ? contractEvents(30, ents) : Promise.resolve([])),
    [entKey],
  ).data;
  const trend = useApi(
    () =>
      s.can("payroll")
        ? payrollCostTrend(13, ents).then((pts) =>
            pts.filter((p) => p.month < monthKey(0)).slice(-12),
          )
        : Promise.resolve([]),
    [entKey],
  ).data;

  const pending = useMemo(
    () =>
      scope
        .byEmployee(inbox ?? [])
        .filter((i) => i.status === "pending")
        .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)),
    [inbox, scope],
  );
  const reviews = (live?.queue ?? []).filter((q) => {
    const e = employeeById(q.record.employeeId);
    return e && scope.visibleEmployee(e);
  });
  const openContracts = (contracts ?? []).filter((c) => !c.actionTaken);
  const thisWeek = openContracts.filter((c) => c.daysLeft <= 7);
  const payrollReady = payroll && ["Approved", "Locked", "Paid"].includes(payroll.stage);

  const tiles: (HeroTileProps | null)[] = [
    {
      label: "Approvals",
      value: inbox ? num(pending.length) : "-",
      foot: pending[0] ? `Oldest waiting ${waitedFor(pending[0].submittedAt)}` : "All caught up",
      tone: pending.length ? "brand" : undefined,
      onClick: () => navigate({ to: "/inbox" }),
    },
    s.can("time")
      ? {
          label: "Clock-in review",
          value: live ? num(reviews.length) : "-",
          foot: reviews.length ? "Clocked in outside their site" : "Nothing to review",
          tone: reviews.length ? "brand" : undefined,
          onClick: () => navigate({ to: "/time/attendance", search: { tab: "review" } }),
        }
      : null,
    s.can("employees")
      ? {
          label: "Contracts ending",
          value: contracts ? num(thisWeek.length) : "-",
          foot: `This week, ${num(openContracts.length)} within 30 days`,
          tone: thisWeek.length ? "warning" : undefined,
          onClick: () => {
            setUpdatesTab({ tab: "contracts", at: Date.now() });
            document.getElementById("home-updates")?.scrollIntoView({ behavior: "smooth" });
          },
        }
      : null,
    s.can("payroll")
      ? {
          label: "Payroll",
          value: payroll ? payroll.stage : "-",
          foot: payroll
            ? `${payroll.label.split(" ")[0]} payday, ${fmtDayMonth(payroll.paymentDate)}`
            : undefined,
          tone: payroll && !payrollReady && payroll.daysToPayday <= 14 ? "warning" : undefined,
          onClick: () => navigate({ to: "/payroll" }),
        }
      : null,
  ];

  return (
    <div className="space-y-7">
      <section
        className="rounded-2xl px-5 py-6 text-white shadow-[0_24px_48px_-28px_rgba(42,13,39,0.7)] sm:px-8 sm:py-7"
        style={{ background: HERO_SURFACE }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <div>
            <h1 className="text-2xl leading-tight font-bold tracking-[-0.02em] sm:text-[1.875rem]">
              {greeting()}, {s.employee.firstName}
            </h1>
            <p className="mt-1 text-[15px] text-white/65">It's {fmtDateDay(day(0))}</p>
          </div>
          <div>
            <Shortcuts
              liveAttendance={s.can("time")}
              onTimeOff={() => setRequesting("time-off")}
              onOvertime={() => setRequesting("overtime")}
            />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
          {tiles.filter(Boolean).map((t) => (
            <HeroTile key={t!.label} {...t!} />
          ))}
        </div>
      </section>

      <WorkforceSection entityIds={ents} />

      {/* Talenta's three columns from 1400px. Narrower, the tabs take the full width and quick links sit beside who's off. */}
      <div className="grid gap-6 min-[1024px]:grid-cols-2 min-[1400px]:grid-cols-4">
        <div className="min-w-0 min-[1024px]:row-start-2 min-[1400px]:col-start-1 min-[1400px]:row-start-1">
          <QuickLinksPanel />
        </div>
        <div className="min-w-0 min-[1024px]:col-span-2 min-[1024px]:row-start-1 min-[1400px]:col-start-2">
          <UpdatesPanel contracts={contracts} request={updatesTab} />
        </div>
        <div className="flex min-w-0 flex-col gap-6 min-[1024px]:row-start-2 min-[1400px]:col-start-4 min-[1400px]:row-start-1">
          <WhosOffPanel />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ActionPanel />
        </div>
        <div className="min-w-0">
          <TodayPanel />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ComingUpPanel />
        {head ? (
          <HeadcountPanel
            total={head.total}
            joined={head.newThisMonth}
            data={head.byEntity.length > 1 ? head.byEntity : head.byBranch}
            byEntity={head.byEntity.length > 1}
          />
        ) : null}
      </div>

      {trend?.length ? <PayrollTrendPanel data={trend} /> : null}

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
        <Link to="/time/attendance" className={SHORTCUT}>
          Attendance
        </Link>
      ) : null}
      <button type="button" className={SHORTCUT} onClick={onTimeOff}>
        Request Time Off
      </button>
      <button type="button" className={SHORTCUT} onClick={onOvertime}>
        Request Overtime
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={SHORTCUT}>
            More Requests <ChevronDown className="h-4 w-4 opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            onClick={() => navigate({ to: "/finance/reimbursement", search: { new: true } })}
          >
            Reimbursement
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

const HERO_SURFACE = [
  "radial-gradient(70% 120% at 100% 0%, rgb(196 0 122 / 0.42) 0%, transparent 60%)",
  "radial-gradient(50% 90% at 0% 120%, rgb(243 183 25 / 0.16) 0%, transparent 65%)",
  "linear-gradient(160deg, #4a1745 0%, #2a0d27 75%)",
].join(", ");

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
    <HomeCard
      title="Employer payroll cost"
      info="What each payroll month cost the company: gross pay plus employer BPJS contributions."
      actions={
        <CardLink to="/reports" search={{ tab: "payroll" }}>
          Payroll reports
        </CardLink>
      }
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-6">
        <span className="text-2xl font-semibold tracking-[-0.02em] tabular">
          {idr(last.employerCost)}
        </span>
        <span className="text-sm text-muted-foreground">
          {last.label}, {change >= 0 ? "+" : ""}
          {change.toFixed(1)}% on the month before
        </span>
      </div>
      <div className="mt-4 h-52 px-4 pb-5">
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
    </HomeCard>
  );
}

function HeadcountPanel({
  total,
  joined,
  data,
  byEntity,
}: {
  total: number;
  joined: number;
  data: { id: string; label: string; count: number }[];
  byEntity: boolean;
}) {
  const rows = [...data]
    .sort((a, b) => b.count - a.count)
    .map((d) => ({
      ...d,
      short: entities.find((e) => e.id === d.id)?.legalName ?? d.label,
    }));
  return (
    <HomeCard
      title={byEntity ? "Headcount by company" : "Headcount by site"}
      info="Active employees in each company you're viewing."
      note={`${num(total)} active${joined ? `, ${num(joined)} joined this month` : ""}`}
      actions={<CardLink to="/employees">Directory</CardLink>}
    >
      {/* Rows share the card's height, so it never ends in a gap. */}
      <ul className="flex flex-1 flex-col justify-around gap-4 px-6 pt-1 pb-6">
        {rows.map((r) => {
          const share = (r.count / Math.max(1, total)) * 100;
          return (
            <li key={r.id} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{r.short}</span>
                <span className="shrink-0 tabular">
                  <span className="font-medium">{num(r.count)}</span>
                  <span className="ml-2 inline-block w-9 text-right text-[14px] text-muted-foreground">
                    {Math.round(share)}%
                  </span>
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-plum/70" style={{ width: `${share}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </HomeCard>
  );
}

function waitedFor(at: string) {
  const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
  if (days < 1) return "less than a day";
  return days === 1 ? "1 day" : `${num(days)} days`;
}

interface HeroTileProps {
  label: string;
  value: ReactNode;
  foot?: string;
  tone?: "brand" | "warning";
  onClick: () => void;
}

/** A card in the greeting: a count of work waiting for HR that opens where it's handled. */
function HeroTile({ label, value, foot, tone, onClick }: HeroTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 cursor-pointer flex-col rounded-xl bg-white/[0.07] px-3.5 py-3 text-left ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[0.12] focus-visible:outline-white sm:px-5 sm:py-4"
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
        <span className="truncate">{titleNode(label)}</span>
        <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 text-white/0 transition-colors group-hover:text-white/60" />
      </span>
      <span className="mt-2 truncate text-[1.5rem] leading-none font-semibold tracking-[-0.02em] tabular sm:text-[1.75rem]">
        {value}
      </span>
      <span className="mt-2 truncate text-xs text-white/55">{foot ?? "\u00a0"}</span>
    </button>
  );
}
