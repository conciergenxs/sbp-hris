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
import { StatusBadge } from "@/components/app/status-badge";
import {
  AttendanceBadge,
  FilterSelect,
  MonthSelect,
  PunchTime,
  ShiftChip,
} from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDuration, fmtMonth, num, pct } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { getEmployeeMonth, listAttendanceRecap, type MonthlyRecap } from "@/lib/api/time";
import { branches, branchById, departments } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { monthKey, parseYmd } from "@/mocks/dates";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Flag = "late3" | "absent" | "below90";
const FLAGS: Record<Flag, (r: MonthlyRecap) => boolean> = {
  late3: (r) => r.lateCount >= 3,
  absent: (r) => r.absentDays > 0,
  below90: (r) => r.attendanceRate < 90,
};

export function MonthlyRecapView() {
  const scope = useScope();
  const [month, setMonth] = useState(monthKey(0));
  const [site, setSite] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [flag, setFlag] = useState<Flag | null>(null);
  const { data, loading } = useApi(() => listAttendanceRecap(month), [month]);
  const scoped = useMemo(
    () =>
      (data ?? []).filter((r) => {
        const e = employeeById(r.employeeId);
        return e && scope.visibleEmployee(e) && (site === "all" || e.branchId === site);
      }),
    [data, scope, site],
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
    {
      key: "empid",
      header: "Employee ID",
      cell: () => null,
      csv: (r) => employeeById(r.employeeId)?.employeeId,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "site",
      header: "Site",
      cell: (r) => (
        <span className="text-muted-foreground">
          {branchById(employeeById(r.employeeId)?.branchId ?? "")?.name}
        </span>
      ),
      sort: (r) => branchById(employeeById(r.employeeId)?.branchId ?? "")?.name,
      hideOnMobile: true,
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
      cell: (r) =>
        r.attendanceRate < 90 ? (
          <StatusBadge tone="danger">{pct(r.attendanceRate, 0)}</StatusBadge>
        ) : (
          pct(r.attendanceRate, 0)
        ),
      sort: (r) => r.attendanceRate,
      csv: (r) => Math.round(r.attendanceRate * 10) / 10,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <MonthSelect value={month} onChange={setMonth} back={3} />
        <FilterSelect
          value={site}
          onChange={setSite}
          allLabel="All sites"
          options={branches
            .filter((b) => scope.entityIds.includes(b.entityId))
            .map((b) => ({ value: b.id, label: b.name }))}
        />
        {month === monthKey(0) ? (
          <span className="px-1 text-sm text-muted-foreground">Month to date</span>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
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
            foot="employees"
            tone={flagCounts[k] ? tone : "default"}
            active={flag === k}
            className="flex flex-col"
            onClick={() => setFlag(flag === k ? null : k)}
          />
        ))}
      </div>
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={site === "all" ? columns : columns.filter((c) => c.key !== "site")}
          rowKey={(r) => r.employeeId}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId}`;
          }}
          searchPlaceholder="Search employees"
          filters={[
            {
              key: "dept",
              label: "Departments",
              options: departments.map((d) => ({ value: d.id, label: d.name })),
              match: (r, v) => employeeById(r.employeeId)?.departmentId === v,
            },
          ]}
          onRowClick={(r) => setOpenId(r.employeeId)}
          exportName={`attendance-recap-${month}`}
          initialSort={{ key: "rate", dir: "asc" }}
          emptyTitle="No employees in this selection"
        />
      </Panel>
      <EmployeeMonthSheet employeeId={openId} month={month} onClose={() => setOpenId(null)} />
    </div>
  );
}

export function EmployeeMonthSheet({
  employeeId,
  month,
  onClose,
}: {
  employeeId: string | null;
  month: string;
  onClose: () => void;
}) {
  const { data, loading } = useApi(
    () => (employeeId ? getEmployeeMonth(employeeId, month) : Promise.resolve(null)),
    [employeeId, month],
  );
  const e = employeeById(employeeId);
  return (
    <Sheet open={!!employeeId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Monthly attendance</SheetTitle>
          <SheetDescription>{fmtMonth(month)}</SheetDescription>
        </SheetHeader>
        {e ? (
          <EmployeeCell
            employee={e}
            sub={`${e.employeeId}, ${branchById(e.branchId)?.name ?? ""}`}
            size={40}
            className="mb-5"
          />
        ) : null}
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
                  value: data.recap.absentDays ? `${data.recap.absentDays} days` : "None",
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
                          {DOW[dt.getDay()]}, {dt.getDate()}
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
