/**
 * Home's "Today" (attendance and who's off) and "Coming up" (the dated
 * things HR plans around this month: payroll cut-off and payday, holidays,
 * new joiners, today's birthdays).
 */
import { useMemo } from "react";
import { CardEmpty, CardLink, HomeCard, LIST, ROW } from "@/components/home/card";
import { StatusBadge } from "@/components/app/status-badge";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { attendanceSummaryToday, upcomingHolidays } from "@/lib/api/time";
import { birthdaysThisMonth } from "@/lib/api/employees";
import { currentPayrollStatus } from "@/lib/api/payroll";
import { upcomingStarts } from "@/lib/api/recruitment";
import { cutoffFor } from "@/mocks/payroll/store";
import { employeeById } from "@/mocks/data/employees";
import { addDays, day, today, ymd } from "@/mocks/dates";
import { CHART } from "@/lib/chart-colors";
import { fmtDateDay, num } from "@/lib/format";
import { titleNode } from "@/lib/title-case";

export function TodayPanel() {
  const scope = useScope();
  const ents = scope.entityIds;
  const entKey = ents.join(",");
  const att = useApi(() => attendanceSummaryToday(ents), [entKey]).data;

  const seg = att
    ? [
        { key: "On time", value: att.onTime, color: CHART.green },
        { key: "Late", value: att.late, color: CHART.amber },
        { key: "Early out", value: att.earlyOut, color: CHART.blue },
        { key: "Not in yet", value: att.notClockedInYet, color: "#B9AAB4" },
        { key: "Absent", value: att.absent, color: "#C4320A" },
        { key: "Time off", value: att.timeOff, color: CHART.plum },
      ]
    : [];
  const total = seg.reduce((a, b) => a + b.value, 0) || 1;

  return (
    <HomeCard
      title="Today"
      info="Attendance of everyone scheduled to work today, across the companies you're viewing."
      actions={<CardLink to="/time/attendance">Daily attendance</CardLink>}
    >
      {att ? (
        <>
          <div className="flex-1 px-6 pt-1 pb-6">
            <p className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-[-0.02em] tabular">
                {num(att.present)}
              </span>
              <span className="text-sm text-muted-foreground">
                of {num(att.scheduled)} clocked in
              </span>
            </p>
            {/* One bar per status, each against everyone scheduled. */}
            <ul className="mt-5 space-y-3.5" aria-label="Attendance today">
              {seg.map((x) => {
                const pct = (x.value / total) * 100;
                return (
                  <li key={x.key} className="text-[14px]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">{x.key}</span>
                      <span className="tabular">
                        <span className="font-medium">{num(x.value)}</span>
                        <span className="ml-2 inline-block w-9 text-right text-muted-foreground">
                          {pct > 0 && pct < 1 ? "<1" : Math.round(pct)}%
                        </span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: x.value ? `max(${pct}%, 6px)` : "0",
                          background: x.color,
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      ) : null}
    </HomeCard>
  );
}

interface Upcoming {
  key: string;
  date: string;
  label: string;
  kind: string;
  /** Needs attention before the date (payroll not ready). */
  warn?: string;
}

export function ComingUpPanel() {
  const s = useSession();
  const scope = useScope();
  const ents = scope.entityIds;
  const entKey = ents.join(",");
  const holidays = useApi(() => upcomingHolidays(6), []).data;
  const birthdays = useApi(() => birthdaysThisMonth(ents), [entKey]).data;
  const payroll = useApi(
    () => (s.can("payroll") ? currentPayrollStatus(ents) : Promise.resolve(null)),
    [entKey],
  ).data;
  const starts = useApi(
    () => (s.can("recruitment") ? upcomingStarts() : Promise.resolve([])),
    [],
  ).data;

  const items = useMemo(() => {
    const until = ymd(addDays(today(), 30));
    const out: Upcoming[] = [];
    if (payroll) {
      const cut = cutoffFor(payroll.month).attendanceTo;
      const ready = ["Approved", "Paid"].includes(payroll.stage);
      if (cut >= day(0))
        out.push({
          key: "cutoff",
          date: cut,
          label: `${payroll.label} payroll period closes`,
          kind: "Payroll",
        });
      if (payroll.paymentDate >= day(0))
        out.push({
          key: "payday",
          date: payroll.paymentDate,
          label: `Payday, ${payroll.label}`,
          kind: "Payroll",
          warn: ready
            ? undefined
            : `Payroll ${payroll.stage === "Waiting approval" ? "waiting for approval" : payroll.stage.toLowerCase()}`,
        });
    }
    for (const h of holidays ?? [])
      out.push({ key: h.id, date: h.date, label: h.name, kind: "Holiday" });
    // New joiners, one line per start date.
    const byStart = new Map<string, string[]>();
    for (const c of starts ?? [])
      byStart.set(c.startDate, [...(byStart.get(c.startDate) ?? []), c.name]);
    for (const [date, names] of byStart)
      out.push({
        key: `start-${date}`,
        date,
        label: `${joinNames(names)} ${names.length === 1 ? "starts" : "start"}`,
        kind: names.length === 1 ? "New joiner" : "New joiners",
      });
    // Today's birthdays only: the rest of the month isn't something to plan around.
    const bdays = (birthdays ?? [])
      .filter((b) => b.date === day(0))
      .map((b) => employeeById(b.employeeId))
      .filter((e) => e && scope.visibleEmployee(e))
      .map((e) => e!.fullName);
    if (bdays.length)
      out.push({
        key: "birthdays",
        date: day(0),
        label:
          bdays.length === 1
            ? `${bdays[0]}'s birthday`
            : `${num(bdays.length)} birthdays: ${joinNames(bdays)}`,
        kind: "Birthday",
      });
    return out
      .filter((x) => x.date >= day(0) && x.date <= until)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [payroll, holidays, starts, birthdays, scope]);

  return (
    <HomeCard
      title="Coming up"
      info="Payroll dates, holidays, new joiners and today's birthdays in the next 30 days."
      actions={<CardLink to="/time/calendar">Calendar</CardLink>}
    >
      {items.length ? (
        <ul className={`${LIST} pb-3`}>
          {items.slice(0, 6).map((u) => (
            <li key={u.key} className={`${ROW} gap-4`}>
              <span className="w-28 shrink-0 text-[14px] text-muted-foreground tabular">
                {u.date === day(0)
                  ? "Today"
                  : u.date === day(1)
                    ? "Tomorrow"
                    : fmtDateDay(u.date).replace(/ \d{4}$/, "")}
              </span>
              <span className="min-w-0 flex-1 truncate">{titleNode(u.label)}</span>
              {u.warn ? (
                <StatusBadge tone="warning">{u.warn}</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">{u.kind}</StatusBadge>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>Nothing scheduled in the next 30 days.</CardEmpty>
      )}
    </HomeCard>
  );
}

function joinNames(names: string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}
