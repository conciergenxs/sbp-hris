import { useMemo, useState } from "react";
import { AlertTriangle, CheckCheck, Loader2, Lock, MapPinOff, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import {
  AttendanceBadge,
  DateStepper,
  FilterSelect,
  PunchTime,
  ShiftChip,
} from "@/components/time/shared";
import {
  AdjustDialog,
  AttendanceSheet,
  MethodIcon,
} from "@/components/time/attendance/record-sheet";
import { cn } from "@/lib/utils";
import { fmtDuration, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  bulkMarkPresent,
  listAttendance,
  type AttendanceRecord,
  type AttStatus,
} from "@/lib/api/time";
import { branches, departments } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

type Bucket =
  | "all"
  | "present"
  | "on-time"
  | "late"
  | "early"
  | "absent"
  | "time-off"
  | "off"
  | "pending"
  | "issues";

const BUCKETS: {
  key: Bucket;
  label: string;
  tone?: string;
  match: (r: AttendanceRecord) => boolean;
}[] = [
  { key: "all", label: "Employees", match: () => true },
  {
    key: "present",
    label: "Present",
    match: (r) => !!r.clockIn && r.status !== "Day off" && r.status !== "Holiday",
  },
  { key: "on-time", label: "On time", tone: "text-success", match: (r) => r.status === "On time" },
  {
    key: "late",
    label: "Late",
    tone: "text-warning",
    match: (r) => r.lateMinutes > 0 && r.status !== "Time off",
  },
  {
    key: "early",
    label: "Early out",
    tone: "text-warning",
    match: (r) => r.earlyMinutes > 0 && r.status !== "Time off",
  },
  { key: "absent", label: "Absent", tone: "text-danger", match: (r) => r.status === "Absent" },
  { key: "time-off", label: "Time off", tone: "text-info", match: (r) => r.status === "Time off" },
  { key: "off", label: "Day off", match: (r) => r.status === "Day off" || r.status === "Holiday" },
];

const STATUS_OPTIONS: AttStatus[] = [
  "On time",
  "Late",
  "Early out",
  "No clock out",
  "Absent",
  "Time off",
  "Day off",
  "Holiday",
  "Not clocked in",
  "Scheduled",
];

export function DailyAttendance() {
  const session = useSession();
  const scope = useScope();
  const [date, setDate] = useState(day(0));
  const [site, setSite] = useState("all");
  const [bucket, setBucket] = useState<Bucket>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adjustId, setAdjustId] = useState<string | null>(null);
  const { data, loading } = useApi(() => listAttendance(date), [date]);
  const bulk = useMutation(bulkMarkPresent);

  const scoped = useMemo(
    () =>
      (data ?? []).filter((r) => {
        const e = employeeById(r.employeeId);
        return e && scope.visibleEmployee(e) && (site === "all" || e.branchId === site);
      }),
    [data, scope, site],
  );
  const counts = useMemo(
    () => Object.fromEntries(BUCKETS.map((b) => [b.key, scoped.filter(b.match).length])),
    [scoped],
  );
  const rows = useMemo(
    () => scoped.filter(BUCKETS.find((b) => b.key === bucket)!.match),
    [scoped, bucket],
  );
  const selected = scoped.find((r) => r.id === selectedId) ?? null;
  const adjusting = scoped.find((r) => r.id === adjustId) ?? null;
  const locked = scoped[0]?.locked ?? false;
  const siteOptions = branches
    .filter((b) => scope.entityIds.includes(b.entityId))
    .map((b) => ({ value: b.id, label: b.name }));

  const columns: Column<AttendanceRecord>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => {
        const e = employeeById(r.employeeId)!;
        return (
          <EmployeeCell
            employee={e}
            sub={`${e.employeeId}, ${branches.find((b) => b.id === e.branchId)?.name ?? ""}`}
            link={false}
          />
        );
      },
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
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
      key: "shift",
      header: "Shift",
      cell: (r) => <ShiftChip code={r.shiftCode} />,
      sort: (r) => r.scheduleIn ?? "99",
      csv: (r) => r.shiftName,
    },
    {
      key: "in",
      header: "Clock in",
      cell: (r) =>
        r.clockIn ? (
          <span className="inline-flex items-center gap-1.5">
            <MethodIcon method={r.clockIn.method} />
            <PunchTime
              iso={r.clockIn.at}
              date={r.date}
              className={cn(r.lateMinutes ? "font-semibold text-warning" : "")}
            />
            {!r.clockIn.insideGeofence ? (
              <MapPinOff className="h-3.5 w-3.5 text-danger" aria-label="Outside geofence" />
            ) : null}
            {r.clockIn.liveness === "Failed" ? (
              <AlertTriangle className="h-3.5 w-3.5 text-danger" aria-label="Liveness failed" />
            ) : null}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.clockIn?.at ?? "",
      csv: (r) => (r.clockIn ? new Date(r.clockIn.at).toTimeString().slice(0, 5) : ""),
    },
    {
      key: "out",
      header: "Clock out",
      cell: (r) =>
        r.clockOut ? (
          <span className="inline-flex items-center gap-1.5">
            <MethodIcon method={r.clockOut.method} />
            <PunchTime
              iso={r.clockOut.at}
              date={r.date}
              className={cn(r.earlyMinutes ? "font-semibold text-warning" : "")}
            />
            {!r.clockOut.insideGeofence ? (
              <MapPinOff className="h-3.5 w-3.5 text-danger" aria-label="Outside geofence" />
            ) : null}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.clockOut?.at ?? "",
      csv: (r) => (r.clockOut ? new Date(r.clockOut.at).toTimeString().slice(0, 5) : ""),
    },
    {
      key: "hours",
      header: "Work hours",
      align: "right",
      cell: (r) =>
        r.workMinutes ? (
          fmtDuration(r.workMinutes)
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.workMinutes,
      hideOnMobile: true,
    },
    {
      key: "late",
      header: "Late / early",
      align: "right",
      cell: (r) =>
        r.lateMinutes || r.earlyMinutes ? (
          <span className="text-warning">
            {r.lateMinutes ? `+${fmtDuration(r.lateMinutes)}` : ""}
            {r.lateMinutes && r.earlyMinutes ? " / " : ""}
            {r.earlyMinutes ? `−${fmtDuration(r.earlyMinutes)}` : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.lateMinutes + r.earlyMinutes,
      csv: (r) => r.lateMinutes,
      hideOnMobile: true,
    },
    {
      key: "ot",
      header: "Overtime",
      align: "right",
      cell: (r) =>
        r.overtimeMinutes ? (
          fmtDuration(r.overtimeMinutes)
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.overtimeMinutes,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5">
          <AttendanceBadge status={r.status} />
          {r.timeOff ? (
            <span className="text-xs text-muted-foreground">{r.timeOff.code}</span>
          ) : null}
          {r.edited ? (
            <Pencil className="h-3 w-3 text-muted-foreground" aria-label="Edited" />
          ) : null}
          {r.locked ? <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" /> : null}
        </span>
      ),
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <DateStepper value={date} onChange={setDate} min={day(-90)} max={day(14)} />
        <FilterSelect value={site} onChange={setSite} allLabel="All sites" options={siteOptions} />
        {locked ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1.5 text-xs font-medium text-plum">
            <Lock className="h-3.5 w-3.5" /> Locked for payroll
          </span>
        ) : null}
        {date > day(0) ? (
          <span className="text-xs text-muted-foreground">
            Showing the planned roster for a future date.
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {BUCKETS.map((b) => (
          <button
            key={b.key}
            type="button"
            onClick={() => setBucket(b.key === bucket ? "all" : b.key)}
            className={cn(
              "cursor-pointer rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:border-primary/40",
              bucket === b.key && b.key !== "all" && "border-primary ring-1 ring-primary/30",
            )}
          >
            <span className="block text-xs font-medium text-muted-foreground">{b.label}</span>
            <span
              className={cn("mt-1 block text-2xl font-bold tracking-[-0.02em] tabular", b.tone)}
            >
              {loading && !data ? "–" : num(counts[b.key] ?? 0)}
            </span>
          </button>
        ))}
      </div>

      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId}`;
          }}
          searchPlaceholder="Search name or ID"
          filters={[
            {
              key: "status",
              label: "Status",
              options: STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
              match: (r, v) => r.status === v,
            },
            {
              key: "dept",
              label: "Departments",
              options: departments.map((d) => ({ value: d.id, label: d.name })),
              match: (r, v) => employeeById(r.employeeId)?.departmentId === v,
            },
          ]}
          onRowClick={(r) => setSelectedId(r.id)}
          selectable={!locked && date <= day(0)}
          bulkActions={(sel, clear) => (
            <Button
              size="sm"
              variant="outline"
              disabled={bulk.pending}
              onClick={async () => {
                try {
                  const n = await bulk.run(
                    sel.map((r) => r.employeeId),
                    date,
                    "Set to scheduled hours by HR",
                    session.employee.id,
                  );
                  toast.success(`${num(n)} records set to scheduled hours`);
                  clear();
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Something went wrong");
                }
              }}
            >
              {bulk.pending ? <Loader2 className="animate-spin" /> : <CheckCheck />} Set to
              scheduled hours
            </Button>
          )}
          exportName={`attendance-${date}`}
          emptyTitle="No attendance for this selection"
          emptyDescription="Pick another date or site."
          initialSort={{ key: "in", dir: "desc" }}
        />
      </Panel>

      <AttendanceSheet
        record={selected}
        open={!!selected}
        onOpenChange={(o) => !o && setSelectedId(null)}
        onAdjust={(r) => setAdjustId(r.id)}
      />
      <AdjustDialog
        record={adjusting}
        open={!!adjusting}
        onOpenChange={(o) => !o && setAdjustId(null)}
      />
    </div>
  );
}
