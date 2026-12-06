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
import { Metric, LoadingBlock } from "@/components/app/page";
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

export function MonthlyRecapView() {
  const scope = useScope();
  const [month, setMonth] = useState(monthKey(0));
  const [site, setSite] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, loading } = useApi(() => listAttendanceRecap(month), [month]);
  const rows = useMemo(
    () =>
      (data ?? []).filter((r) => {
        const e = employeeById(r.employeeId);
        return e && scope.visibleEmployee(e) && (site === "all" || e.branchId === site);
      }),
    [data, scope, site],
  );
  const totals = useMemo(() => {
    const t = { present: 0, expected: 0, late: 0, lateMin: 0, absent: 0, ot: 0 };
    for (const r of rows) {
      t.present += r.presentDays;
      t.expected += r.scheduledDays - r.leaveDays;
      t.late += r.lateCount;
      t.lateMin += r.lateMinutes;
      t.absent += r.absentDays;
      t.ot += r.overtimeMinutes;
    }
    return t;
  }, [rows]);

  const columns: Column<MonthlyRecap>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => {
        const e = employeeById(r.employeeId)!;
        return (
          <EmployeeCell
            employee={e}
            sub={`${e.employeeId}, ${branchById(e.branchId)?.name ?? ""}`}
            link={false}
          />
        );
      },
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[14rem]",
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
      cell: () => null,
      csv: (r) => branchById(employeeById(r.employeeId)?.branchId ?? "")?.name,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "scheduled",
      header: "Workdays",
      align: "right",
      cell: (r) => num(r.scheduledDays),
      sort: (r) => r.scheduledDays,
    },
    {
      key: "present",
      header: "Present",
      align: "right",
      cell: (r) => num(r.presentDays),
      sort: (r) => r.presentDays,
    },
    {
      key: "late",
      header: "Late",
      align: "right",
      cell: (r) =>
        r.lateCount ? (
          <span className="text-warning">{r.lateCount}x</span>
        ) : (
          <span className="text-muted-foreground">0</span>
        ),
      sort: (r) => r.lateCount,
    },
    {
      key: "lateMin",
      header: "Late minutes",
      align: "right",
      cell: (r) =>
        r.lateMinutes ? (
          fmtDuration(r.lateMinutes)
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.lateMinutes,
    },
    {
      key: "early",
      header: "Early out",
      align: "right",
      cell: (r) => num(r.earlyOutCount),
      sort: (r) => r.earlyOutCount,
      hideOnMobile: true,
    },
    {
      key: "absent",
      header: "Absent",
      align: "right",
      cell: (r) =>
        r.absentDays ? (
          <span className="font-semibold text-danger">{r.absentDays}</span>
        ) : (
          <span className="text-muted-foreground">0</span>
        ),
      sort: (r) => r.absentDays,
    },
    {
      key: "leave",
      header: "Time off",
      align: "right",
      cell: (r) => num(r.leaveDays),
      sort: (r) => r.leaveDays,
    },
    {
      key: "ot",
      header: "Overtime",
      align: "right",
      cell: (r) =>
        r.overtimeMinutes ? (
          `${num(r.overtimeMinutes / 60, 1)} h`
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.overtimeMinutes,
      csv: (r) => Math.round((r.overtimeMinutes / 60) * 10) / 10,
    },
    {
      key: "rate",
      header: "Attendance",
      align: "right",
      cell: (r) => (
        <span className={cn(r.attendanceRate < 90 && "font-semibold text-danger")}>
          {pct(r.attendanceRate, 0)}
        </span>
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
        <span className="text-xs text-muted-foreground">
          {month === monthKey(0) ? "Month to date, up to today." : null}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Attendance rate"
          value={totals.expected ? pct((totals.present / totals.expected) * 100) : "-"}
          foot={`${num(totals.present)} of ${num(totals.expected)} expected days`}
        />
        <Metric
          label="Late arrivals"
          value={num(totals.late)}
          tone="warning"
          foot={`${fmtDuration(totals.lateMin)} in total`}
        />
        <Metric
          label="Absent days"
          value={num(totals.absent)}
          tone="danger"
          foot="Feeds absence deduction in payroll"
        />
        <Metric
          label="Approved overtime"
          value={`${num(totals.ot / 60, 0)} h`}
          foot={`${fmtMonth(month)}`}
        />
      </div>
      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.employeeId}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId}`;
          }}
          searchPlaceholder="Search name or ID"
          filters={[
            {
              key: "dept",
              label: "Departments",
              options: departments.map((d) => ({ value: d.id, label: d.name })),
              match: (r, v) => employeeById(r.employeeId)?.departmentId === v,
            },
            {
              key: "flag",
              label: "Flags",
              options: [
                { value: "absent", label: "Has absences" },
                { value: "late3", label: "Late 3 times or more" },
                { value: "below90", label: "Attendance below 90%" },
              ],
              match: (r, v) =>
                v === "absent"
                  ? r.absentDays > 0
                  : v === "late3"
                    ? r.lateCount >= 3
                    : r.attendanceRate < 90,
            },
          ]}
          onRowClick={(r) => setOpenId(r.employeeId)}
          exportName={`attendance-recap-${month}`}
          initialSort={{ key: "late", dir: "desc" }}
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
            className="mb-4"
          />
        ) : null}
        {loading || !data ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric
                label="Present"
                value={`${data.recap.presentDays}/${data.recap.scheduledDays - data.recap.leaveDays}`}
              />
              <Metric
                label="Late"
                value={`${data.recap.lateCount}x`}
                foot={data.recap.lateMinutes ? fmtDuration(data.recap.lateMinutes) : "None"}
                tone={data.recap.lateCount ? "warning" : "default"}
              />
              <Metric
                label="Absent"
                value={data.recap.absentDays}
                tone={data.recap.absentDays ? "danger" : "default"}
              />
              <Metric label="Overtime" value={`${num(data.recap.overtimeMinutes / 60, 1)} h`} />
            </div>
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
                        <td className="whitespace-nowrap px-3 py-1.5 tabular">
                          {DOW[dt.getDay()]}, {dt.getDate()}
                        </td>
                        <td className="px-3 py-1.5">
                          <ShiftChip code={d.shiftCode} small />
                        </td>
                        <td className="px-3 py-1.5">
                          <PunchTime
                            iso={d.clockIn?.at}
                            date={d.date}
                            className={d.lateMinutes ? "text-warning" : ""}
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <PunchTime
                            iso={d.clockOut?.at}
                            date={d.date}
                            className={d.earlyMinutes ? "text-warning" : ""}
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            <AttendanceBadge status={d.status} />
                            {d.holiday ? (
                              <span className="truncate text-xs">{d.holiday}</span>
                            ) : null}
                            {d.timeOff ? (
                              <span className="text-xs text-muted-foreground">
                                {d.timeOff.name}
                              </span>
                            ) : null}
                          </span>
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
