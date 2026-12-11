import { useMemo, useState } from "react";
import { Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { DetailList, Metric, LoadingBlock } from "@/components/app/page";
import { companyColumn, companyFilter } from "@/components/app/company";
import { AbsenceDeductionView } from "@/components/time/attendance/absence-deduction";
import { AttendanceBadge, PunchTime, ShiftChip } from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDayMonth, fmtDuration, num, pct } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { getEmployeeRange, listAttendanceRecapBetween, type MonthlyRecap } from "@/lib/api/time";
import { periodLabel, type Period } from "@/components/time/attendance/period-picker";
import { departments } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { parseYmd } from "@/mocks/dates";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Flag = "late3" | "absent" | "below90";
const FLAGS: Record<Flag, (r: MonthlyRecap) => boolean> = {
  late3: (r) => r.lateCount >= 3,
  absent: (r) => r.absentDays > 0,
  below90: (r) => r.attendanceRate < 90,
};

/** Per-employee totals for a period longer than a day (a week, a range, a month). */
export function RangeRecapView({ period }: { period: Period }) {
  const scope = useScope();
  // The company filter sits in the table toolbar but also scopes the cards.
  const [filters, setFilters] = useState<Record<string, string>>({});
  const company = filters.company && filters.company !== "__all" ? filters.company : "all";
  const { from, to } = period;
  const [openId, setOpenId] = useState<string | null>(null);
  const [flag, setFlag] = useState<Flag | null>(null);
  const { data, loading } = useApi(() => listAttendanceRecapBetween(from, to), [from, to]);
  const scoped = useMemo(
    () =>
      (data ?? []).filter((r) => {
        const e = employeeById(r.employeeId);
        return e && scope.visibleEmployee(e) && (company === "all" || e.entityId === company);
      }),
    [data, scope, company],
  );
  const rows = useMemo(() => (flag ? scoped.filter(FLAGS[flag]) : scoped), [scoped, flag]);
  const flagCounts = useMemo(
    () => ({
      late3: scoped.filter(FLAGS.late3).length,
      absent: scoped.filter(FLAGS.absent).length,
      below90: scoped.filter(FLAGS.below90).length,
    }),
    [scoped],
  );
  const totals = useMemo(() => {
    const t = { present: 0, expected: 0, late: 0, lateMin: 0, absent: 0, ot: 0 };
    for (const r of scoped) {
      t.present += r.presentDays;
      t.expected += r.scheduledDays - r.leaveDays;
      t.late += r.lateCount;
      t.lateMin += r.lateMinutes;
      t.absent += r.absentDays;
      t.ot += r.overtimeMinutes;
    }
    return t;
  }, [scoped]);

  const columns: Column<MonthlyRecap>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem] max-w-[16rem]",
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId),
    {
      key: "empid",
      header: "Employee ID",
      cell: () => null,
      csv: (r) => employeeById(r.employeeId)?.employeeId,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "present",
      header: "Present",
      align: "right",
      cell: (r) => (
        <span>
          {num(r.presentDays)}
          <span className="text-muted-foreground"> / {num(r.scheduledDays - r.leaveDays)}</span>
        </span>
      ),
      sort: (r) => r.presentDays,
      csv: (r) => r.presentDays,
    },
    {
      key: "scheduled",
      header: "Workdays",
      cell: () => null,
      csv: (r) => r.scheduledDays,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "late",
      header: "Late",
      align: "right",
      cell: (r) =>
        r.lateCount ? (
          <span>
            {r.lateCount}×
            <span className="text-muted-foreground"> ({fmtDuration(r.lateMinutes)})</span>
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.lateCount,
      csv: (r) => r.lateCount,
    },
    {
      key: "lateMin",
      header: "Late minutes",
      cell: () => null,
      csv: (r) => r.lateMinutes,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "early",
      header: "Early out",
      align: "right",
      cell: (r) =>
        r.earlyOutCount ? `${r.earlyOutCount}×` : <span className="text-muted-foreground">-</span>,
      sort: (r) => r.earlyOutCount,
      csv: (r) => r.earlyOutCount,
      hideOnMobile: true,
    },
    {
      key: "absent",
      header: "Absent",
      align: "right",
      cell: (r) =>
        r.absentDays ? num(r.absentDays) : <span className="text-muted-foreground">-</span>,
      sort: (r) => r.absentDays,
      csv: (r) => r.absentDays,
    },
    {
      key: "leave",
      header: "Time off",
      align: "right",
      cell: (r) =>
        r.leaveDays ? num(r.leaveDays) : <span className="text-muted-foreground">-</span>,
      sort: (r) => r.leaveDays,
      csv: (r) => r.leaveDays,
      hideOnMobile: true,
    },
    {
      key: "ot",
      header: "Overtime",
      cell: () => null,
      csv: (r) => Math.round((r.overtimeMinutes / 60) * 10) / 10,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "rate",
      header: "Attendance",
      align: "right",
      cell: (r) => (
        // A number column: low rates read in red, not as a badge.
        <span className={cn("tabular", r.attendanceRate < 90 && "font-medium text-danger")}>
          {pct(r.attendanceRate, 0)}
        </span>
      ),
      sort: (r) => r.attendanceRate,
      csv: (r) => Math.round(r.attendanceRate * 10) / 10,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="Attendance rate"
          value={totals.expected ? pct((totals.present / totals.expected) * 100) : "-"}
          foot={`${num(totals.present)} of ${num(totals.expected)} expected days`}
        />
        {(
          [
            ["late3", "Late 3 times or more", "warning"],
            ["absent", "With absences", "danger"],
            ["below90", "Below 90% attendance", "danger"],
          ] as const
        ).map(([k, label, tone]) => (
          <Metric
            key={k}
            label={label}
            value={num(flagCounts[k])}
            foot={`of ${num(scoped.length)} employees`}
            tone={flagCounts[k] ? tone : "default"}
            active={flag === k}
            className="flex flex-col"
            onClick={() => setFlag(flag === k ? null : k)}
          />
        ))}
      </div>
      {flag === "absent" ? (
        <AbsenceDeductionView from={from} to={to} companyId={company} />
      ) : (
        <Panel flush>
          <DataTable
            rows={data ? rows : undefined}
            loading={loading}
            columns={company === "all" ? columns : columns.filter((c) => c.key !== "company")}
            rowKey={(r) => r.employeeId}
            searchText={(r) => {
              const e = employeeById(r.employeeId);
              return `${e?.fullName} ${e?.employeeId}`;
            }}
            searchPlaceholder="Search employees"
            filterValues={filters}
            onFilterValuesChange={setFilters}
            filters={[
              // Applied above, so the cards follow the company too.
              ...companyFilter(scope.entityIds, () => undefined).map((f) => ({
                ...f,
                match: () => true,
              })),
              {
                key: "dept",
                label: "Departments",
                options: departments.map((d) => ({ value: d.id, label: d.name })),
                match: (r, v) => employeeById(r.employeeId)?.departmentId === v,
              },
            ]}
            onRowClick={(r) => setOpenId(r.employeeId)}
            exportName={`attendance-${from}-to-${to}`}
            initialSort={{ key: "rate", dir: "asc" }}
            emptyTitle="No employees in this selection"
          />
        </Panel>
      )}
      <EmployeePeriodSheet employeeId={openId} period={period} onClose={() => setOpenId(null)} />
    </div>
  );
}

export function EmployeePeriodSheet({
  employeeId,
  period,
  onClose,
}: {
  employeeId: string | null;
  period: Period;
  onClose: () => void;
}) {
  const { data, loading } = useApi(
    () =>
      employeeId ? getEmployeeRange(employeeId, period.from, period.to) : Promise.resolve(null),
    [employeeId, period.from, period.to],
  );
  const e = employeeById(employeeId);
  return (
    <Sheet open={!!employeeId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{e?.fullName ?? "Attendance"}</SheetTitle>
          <SheetDescription>{periodLabel(period)}</SheetDescription>
        </SheetHeader>
        {loading || !data ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-4">
            <DetailList
              columns={3}
              className="grid-cols-2 sm:grid-cols-4 lg:grid-cols-4"
              items={[
                {
                  label: "Present",
                  value: `${data.recap.presentDays} of ${data.recap.scheduledDays - data.recap.leaveDays} days`,
                },
                {
                  label: "Late",
                  value: data.recap.lateCount
                    ? `${data.recap.lateCount}× (${fmtDuration(data.recap.lateMinutes)})`
                    : "None",
                },
                {
                  label: "Absent",
                  value: data.recap.absentDays
                    ? `${data.recap.absentDays} ${data.recap.absentDays === 1 ? "day" : "days"}`
                    : "None",
                },
                { label: "Overtime", value: `${num(data.recap.overtimeMinutes / 60, 1)} h` },
              ]}
            />
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Date</th>
                    <th className="px-3 py-2 text-left font-medium">Shift</th>
                    <th className="px-3 py-2 text-left font-medium">In</th>
                    <th className="px-3 py-2 text-left font-medium">Out</th>
                    <th className="px-3 py-2 text-left font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.days.map((d) => {
                    const dt = parseYmd(d.date);
                    return (
                      <tr
                        key={d.date}
                        className={cn(
                          "border-t",
                          (d.status === "Day off" || d.status === "Holiday") &&
                            "bg-muted/30 text-muted-foreground",
                        )}
                      >
                        <td className="h-10 whitespace-nowrap px-3 tabular">
                          {DOW[dt.getDay()]}, {fmtDayMonth(d.date)}
                        </td>
                        <td className="whitespace-nowrap px-3">
                          <ShiftChip code={d.shiftCode} small />
                        </td>
                        <td className="whitespace-nowrap px-3">
                          <PunchTime iso={d.clockIn?.at} date={d.date} />
                        </td>
                        <td className="whitespace-nowrap px-3">
                          <PunchTime iso={d.clockOut?.at} date={d.date} />
                        </td>
                        <td className="whitespace-nowrap px-3">
                          <AttendanceBadge
                            status={d.status}
                            suffix={d.holiday ?? d.timeOff?.name ?? undefined}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
