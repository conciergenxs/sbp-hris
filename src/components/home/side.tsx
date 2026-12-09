/**
 * Home's side panels from Talenta's Home: my time off balance, who's off,
 * and quick links with the employee app.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowRightLeft,
  Building2,
  ChevronRight,
  Plug,
  UserRound,
  UserRoundPlus,
  type LucideIcon,
} from "lucide-react";
import { Panel } from "@/components/app/page";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeTimeOffBalances, whosOff } from "@/lib/api/time";
import { employeeById } from "@/mocks/data/employees";
import { addDays, day, weekStart, ymd } from "@/mocks/dates";
import { encodeQr, qrPath } from "@/mocks/time/qr";
import { fmtDayMonth, num } from "@/lib/format";

const ROWS = 5;
const ROW = "flex h-12 items-center gap-3 px-6 text-sm";
export const FILL = {
  flush: true,
  className: "flex h-full flex-col",
  bodyClassName: "flex flex-1 flex-col",
} as const;

function days(n: number) {
  return `${num(n, n % 1 ? 1 : 0)} ${n === 1 ? "day" : "days"}`;
}

/** The signed-in person's own balances (Talenta's "Balance time off"). */
export function MyTimeOffPanel({ onRequest }: { onRequest: () => void }) {
  const s = useSession();
  const data = useApi(() => employeeTimeOffBalances(s.employee.id), [s.employee.id]).data;
  const others = useMemo(() => {
    if (!data) return [];
    const sick = data.others.find((o) => o.policy.id === "lp-sick");
    const used = data.others.filter((o) => o.policy.id !== "lp-sick" && o.used > 0);
    return [...(sick ? [sick] : []), ...used].slice(0, 3);
  }, [data]);
  return (
    <Panel
      title="My time off"
      actions={
        <PanelLink to="/employees/$employeeId" params={{ employeeId: s.employee.id }}>
          View all
        </PanelLink>
      }
      {...FILL}
    >
      {data ? (
        <>
          <div className="px-6 pb-5 pt-5">
            <p className="text-sm text-muted-foreground">Annual leave left</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[1.625rem] font-semibold leading-none tracking-[-0.02em] tabular">
                {days(data.annual.remaining)}
              </span>
              <span className="text-sm text-muted-foreground">
                {num(data.annual.taken)} taken
                {data.annual.pending ? `, ${num(data.annual.pending)} waiting approval` : ""}
              </span>
            </div>
            <Button variant="outline" size="sm" className="mt-4" onClick={onRequest}>
              Request time off
            </Button>
          </div>
          <ul className="divide-y border-t">
            {others.map((o) => (
              <li key={o.policy.id} className={ROW}>
                <span className="min-w-0 flex-1 truncate">{o.policy.name}</span>
                <span className="shrink-0 text-[14px] text-muted-foreground tabular">
                  {days(o.used)} used
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Panel>
  );
}

type OffRange = "today" | "week" | "next";

/** Who's off today, this week or next week (Talenta's "Who's off"). */
export function WhosOffPanel() {
  const scope = useScope();
  const [range, setRange] = useState<OffRange>("today");
  const [from, to] =
    range === "today"
      ? [day(0), day(0)]
      : range === "week"
        ? [ymd(weekStart()), ymd(addDays(weekStart(), 6))]
        : [ymd(addDays(weekStart(), 7)), ymd(addDays(weekStart(), 13))];
  const data = useApi(() => whosOff(from, to), [from, to]).data;
  const rows = (data ?? []).filter((o) => {
    const e = employeeById(o.employeeId);
    return e && scope.visibleEmployee(e);
  });
  return (
    <Panel
      title="Who's off"
      actions={
        <Select value={range} onValueChange={(v) => setRange(v as OffRange)}>
          <SelectTrigger className="h-8 w-32" aria-label="Period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="week">This week</SelectItem>
            <SelectItem value="next">Next week</SelectItem>
          </SelectContent>
        </Select>
      }
      {...FILL}
    >
      {!data ? null : rows.length ? (
        <>
          <ul className="divide-y">
            {rows.slice(0, ROWS + 1).map((o) => (
              <li key={o.requestId} className={ROW}>
                <EmployeeCell employeeId={o.employeeId} size={28} className="min-w-0 flex-1" />
                <span
                  className="max-w-28 shrink-0 truncate text-[14px] text-muted-foreground"
                  title={o.policyName}
                >
                  {range === "today"
                    ? o.policyName
                    : o.startDate === o.endDate
                      ? fmtDayMonth(o.startDate)
                      : `${fmtDayMonth(o.startDate)} to ${fmtDayMonth(o.endDate)}`}
                </span>
              </li>
            ))}
          </ul>
          {rows.length > ROWS + 1 ? (
            <Link
              to="/time/time-off"
              search={{ tab: "whos-off" }}
              className="mt-auto flex h-10 shrink-0 items-center gap-1 border-t px-6 text-[14px] text-muted-foreground transition-colors hover:text-foreground"
            >
              {num(rows.length - ROWS - 1)} more <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </>
      ) : (
        <p className="flex flex-1 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
          {range === "today" ? "Everyone is in today." : "Nobody is off in this period."}
        </p>
      )}
    </Panel>
  );
}

/** Talenta's Quick links, plus the employee app in place of "Download Talenta Mobile". */
export function QuickLinksPanel() {
  const s = useSession();
  const links: {
    label: string;
    icon: LucideIcon;
    to: string;
    params?: Record<string, string>;
    show: boolean;
  }[] = [
    {
      label: "My profile",
      icon: UserRound,
      to: "/employees/$employeeId",
      params: { employeeId: s.employee.id },
      show: true,
    },
    { label: "Add employee", icon: UserRoundPlus, to: "/employees/new", show: s.can("employees") },
    {
      label: "Employee transfer",
      icon: ArrowRightLeft,
      to: "/employees/transfers",
      show: s.can("employees"),
    },
    {
      label: "Company settings",
      icon: Building2,
      to: "/settings/organization",
      show: s.can("settings"),
    },
    { label: "Integrations", icon: Plug, to: "/settings/integrations", show: s.can("settings") },
  ];
  const appUrl = typeof window === "undefined" ? "/app" : `${window.location.origin}/app`;
  return (
    <Panel title="Quick links" {...FILL}>
      <ul className="divide-y">
        {links
          .filter((l) => l.show)
          .map((l) => (
            <li key={l.label}>
              <Link
                to={l.to}
                params={l.params}
                className="group flex h-11 items-center gap-3 px-6 text-sm transition-colors hover:bg-muted/50"
              >
                <l.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="flex-1">{l.label}</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground" />
              </Link>
            </li>
          ))}
      </ul>
      <div className="mt-auto flex items-center gap-4 border-t px-6 py-4">
        <QrCode value={appUrl} size={76} />
        <div className="min-w-0">
          <p className="text-sm font-medium">SBP People app</p>
          <p className="mt-0.5 text-[14px] text-muted-foreground">Scan to open it on your phone.</p>
          <a
            href="/app"
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-[14px] font-medium text-primary hover:underline"
          >
            Open in browser
          </a>
        </div>
      </div>
    </Panel>
  );
}

function QrCode({ value, size }: { value: string; size: number }) {
  const { d, n } = useMemo(() => {
    const q = encodeQr(value);
    return { d: qrPath(q, 0), n: q.size };
  }, [value]);
  return (
    <svg
      viewBox={`-2 -2 ${n + 4} ${n + 4}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code for ${value}`}
      className="shrink-0 rounded-md border bg-white"
    >
      <path d={d} fill="#2a0d27" />
    </svg>
  );
}

function PanelLink({
  to,
  params,
  children,
}: {
  to: string;
  params?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Link to={to} params={params} className="text-[14px] font-medium text-primary hover:underline">
      {children}
    </Link>
  );
}
