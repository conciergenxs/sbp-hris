/**
 * Home's side card from Talenta's Home: who's off.
 */
import { useState } from "react";
import { EmployeeCell } from "@/components/app/person";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CardEmpty, CardScroll, HomeCard, LIST, ROW } from "@/components/home/card";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { whosOff } from "@/lib/api/time";
import { employeeById } from "@/mocks/data/employees";
import { addDays, day, weekStart, ymd } from "@/mocks/dates";
import { fmtDayMonth } from "@/lib/format";

type OffRange = "today" | "week" | "next";

/** Who's off today, this week or next week (Talenta's "Who's off"). */
export function WhosOffPanel({ className }: { className?: string }) {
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
      className={className}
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
        <CardScroll className="mb-5 max-h-[26rem] flex-1">
          <ul className={LIST}>
            {rows.map((o) => (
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
        </CardScroll>
      ) : (
        <CardEmpty>
          {range === "today" ? "Everyone is in today." : "Nobody is off in this period."}
        </CardEmpty>
      )}
    </HomeCard>
  );
}
