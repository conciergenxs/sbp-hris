/**
 * Home's side cards from Talenta's Home: who's off, and quick links with
 * the employee app.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRightLeft,
  BriefcaseBusiness,
  Building2,
  ChartColumn,
  ChevronRight,
  ClipboardList,
  FileText,
  UserRound,
  UserRoundPlus,
  type LucideIcon,
} from "lucide-react";
import { EmployeeCell } from "@/components/app/person";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CardEmpty, CardFoot, HomeCard, LI, LIST, ROW, ROW_LINK } from "@/components/home/card";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { whosOff } from "@/lib/api/time";
import { employeeById } from "@/mocks/data/employees";
import { addDays, day, weekStart, ymd } from "@/mocks/dates";
import { fmtDayMonth, num } from "@/lib/format";
import { titleNode } from "@/lib/title-case";

const OFF_ROWS = 8;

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
    <HomeCard
      title="Who's off"
      info="Employees on approved time off in the period."
      actions={
        <Select value={range} onValueChange={(v) => setRange(v as OffRange)}>
          <SelectTrigger
            className="h-8 w-auto gap-1 border-0 px-2 text-[14px] text-muted-foreground shadow-none hover:text-foreground focus:ring-0"
            aria-label="Period"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="week">This week</SelectItem>
            <SelectItem value="next">Next week</SelectItem>
          </SelectContent>
        </Select>
      }
    >
      {!data ? null : rows.length ? (
        <>
          <ul className={LIST}>
            {rows.slice(0, OFF_ROWS).map((o) => (
              <li key={o.requestId} className={ROW}>
                <EmployeeCell employeeId={o.employeeId} size={28} className="min-w-0 flex-1" />
                <span
                  className="max-w-28 shrink-0 truncate text-[14px] text-muted-foreground"
                  title={o.policyName}
                >
                  {range === "today"
                    ? o.policyName.replace(/ leave$/i, "")
                    : o.startDate === o.endDate
                      ? fmtDayMonth(o.startDate)
                      : `${fmtDayMonth(o.startDate)} to ${fmtDayMonth(o.endDate)}`}
                </span>
              </li>
            ))}
          </ul>
          {rows.length > OFF_ROWS ? (
            <CardFoot to="/time/calendar">View all {num(rows.length)}</CardFoot>
          ) : (
            <div className="pb-3" />
          )}
        </>
      ) : (
        <CardEmpty>
          {range === "today" ? "Everyone is in today." : "Nobody is off in this period."}
        </CardEmpty>
      )}
    </HomeCard>
  );
}

/**
 * Talenta's Quick links and Applications. Reports stands in for Talenta's
 * Insight; the rest open SBP People's Productivity and Recruitment pages.
 */
export function QuickLinksPanel() {
  const s = useSession();
  const links: LinkItem[] = [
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
  ];
  // Talenta's Home lists its apps: Forms, Insight, Document template, Recruitment.
  const shownApps: LinkItem[] = [
    {
      label: "Forms & surveys",
      icon: ClipboardList,
      to: "/forms",
      show: s.can("productivity"),
    },
    { label: "Reports", icon: ChartColumn, to: "/reports", show: s.can("reports") },
    {
      label: "Document templates",
      icon: FileText,
      to: "/document-templates",
      show: s.can("productivity"),
    },
    {
      label: "Recruitment",
      icon: BriefcaseBusiness,
      to: "/recruitment",
      show: s.can("recruitment"),
    },
  ].filter((l) => l.show);
  return (
    <HomeCard title="Quick links">
      <LinkList items={links} />
      {shownApps.length ? (
        <>
          <h3 className="px-6 pt-5 pb-1 text-base font-semibold">Applications</h3>
          <LinkList items={shownApps} />
        </>
      ) : null}
      <div className="pb-4" />
    </HomeCard>
  );
}

interface LinkItem {
  label: string;
  icon: LucideIcon;
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
  show: boolean;
}

function LinkList({ items }: { items: LinkItem[] }) {
  return (
    <ul className={LIST}>
      {items
        .filter((l) => l.show)
        .map((l) => (
          <li key={l.label} className={LI}>
            <Link
              to={l.to}
              params={l.params}
              search={l.search}
              className={`group ${ROW_LINK} h-11`}
            >
              <l.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{titleNode(l.label)}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground" />
            </Link>
          </li>
        ))}
    </ul>
  );
}
