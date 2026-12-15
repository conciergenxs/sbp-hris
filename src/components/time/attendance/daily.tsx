import { useMemo, useState } from "react";
import { CheckCheck, Flag, Loader2, Lock, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Metric } from "@/components/app/page";
import { FilterChip } from "@/components/employees/ui";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { PunchTime, ShiftChip } from "@/components/time/shared";
import { StatusBadge } from "@/components/app/status-badge";
import { companyColumn, companyFilter, companyName } from "@/components/app/company";
import {
  AdjustDialog,
  AttendanceSheet,
  MethodIcon,
} from "@/components/time/attendance/record-sheet";
import { fmtDuration, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { bulkMarkPresent, listAttendance, type AttendanceRecord, type Punch } from "@/lib/api/time";
import { departments } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

type Bucket = "all" | "present" | "late" | "early" | "absent";

const BUCKETS: {
  key: Exclude<Bucket, "all">;
  label: string;
  tone?: "warning" | "danger";
  match: (r: AttendanceRecord) => boolean;
}[] = [
  {
    key: "present",
    label: "Present",
    match: (r) => !!r.clockIn && r.status !== "Day off" && r.status !== "Holiday",
  },
  {
    key: "late",
    label: "Late",
    tone: "warning",
    match: (r) => r.lateMinutes > 0 && r.status !== "Time off",
  },
  {
    key: "early",
    label: "Early out",
    tone: "warning",
    match: (r) => r.earlyMinutes > 0 && r.status !== "Time off",
  },
  {
    key: "absent",
    label: "Absent",
    tone: "danger",
    // A rejected attendance counts as an absence.
    match: (r) => r.status === "Absent" || r.status === "Rejected",
  },
];

/** Talenta's attendance code: H present, A absent, the policy code on time off. */
function attendanceCode(r: AttendanceRecord): string {
  if (r.timeOff) return r.timeOff.code;
  if (r.status === "Absent" || r.status === "Rejected") return "A";
  if (r.status === "Day off") return "OFF";
  if (r.status === "Holiday") return "PH";
  if (r.clockIn || r.clockOut) return "H";
  return "-";
}

const expected = (r: AttendanceRecord) =>
  r.status !== "Day off" && r.status !== "Holiday" && r.status !== "Time off";

/** Late or On time for anyone who clocked in; nothing for the rest of the day's statuses. */
function punctuality(r: AttendanceRecord): "Late" | "On time" | null {
  if (!r.clockIn) return null;
  return r.lateMinutes > 0 ? "Late" : "On time";
}

/** Order shifts are listed in: the normal shift first, then the floor shifts by start time. */
const SHIFT_ORDER: Record<string, number> = { OFC: 0, PG: 1, SG: 2, ML: 3 };

/** One day, one row per employee. The date comes from the Attendance header. */
export function DailyAttendance({ date }: { date: string }) {
  const session = useSession();
  const scope = useScope();
  // The company filter sits in the table toolbar but also scopes the cards.
  const [filters, setFilters] = useState<Record<string, string>>({});
  const company = filters.company && filters.company !== "__all" ? filters.company : "all";
  const [bucket, setBucket] = useState<Bucket>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adjustId, setAdjustId] = useState<string | null>(null);
  const { data, loading } = useApi(() => listAttendance(date), [date]);
  const bulk = useMutation(bulkMarkPresent);

  const scoped = useMemo(
    () =>
      (data ?? []).filter((r) => {
        const e = employeeById(r.employeeId);
        return e && scope.visibleEmployee(e) && (company === "all" || e.entityId === company);
      }),
    [data, scope, company],
  );
  const counts = useMemo(
    () => Object.fromEntries(BUCKETS.map((b) => [b.key, scoped.filter(b.match).length])),
    [scoped],
  );
  const expectedCount = useMemo(() => scoped.filter(expected).length, [scoped]);
  const feet = useMemo(() => {
    const avg = (list: number[]) =>
      list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0;
    const late = scoped.filter(BUCKETS[1]!.match).map((r) => r.lateMinutes);
    const early = scoped.filter(BUCKETS[2]!.match).map((r) => r.earlyMinutes);
    return {
      present: `of ${num(expectedCount)} expected`,
      late: late.length ? `${fmtDuration(avg(late))} late on average` : "Everyone on time",
      early: early.length
        ? `Left ${fmtDuration(avg(early))} early on average`
        : "Nobody left early",
      absent: counts.absent ? "No clock-in and no time off" : "Nobody absent",
    } as Record<string, string>;
  }, [scoped, expectedCount, counts]);
  const rows = useMemo(() => {
    const b = BUCKETS.find((x) => x.key === bucket);
    return b ? scoped.filter(b.match) : scoped;
  }, [scoped, bucket]);
  const selected = scoped.find((r) => r.id === selectedId) ?? null;
  const adjusting = scoped.find((r) => r.id === adjustId) ?? null;
  const locked = scoped[0]?.locked ?? false;

  const columns: Column<AttendanceRecord>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId, {
      // Nine columns share the row here, so long legal names truncate a little sooner.
      cell: (r) => {
        const name = companyName(employeeById(r.employeeId)?.entityId);
        return (
          <span className="block max-w-[10.5rem] truncate whitespace-nowrap" title={name}>
            {name || "-"}
          </span>
        );
      },
    }),
    {
      key: "empid",
      header: "Employee ID",
      cell: (r) => (
        <span className="text-muted-foreground tabular">
          {employeeById(r.employeeId)?.employeeId}
        </span>
      ),
      csv: (r) => employeeById(r.employeeId)?.employeeId,
      optional: "hidden",
    },
    {
      key: "shift",
      header: "Shift",
      // Name over hours so the row keeps room for Company.
      // The name only; the hours are in the chip's tooltip and the record sheet.
      cell: (r) => <ShiftChip code={r.shiftCode} showTime={false} className="whitespace-nowrap" />,
      // Normal shift first (most people), then morning, afternoon and night;
      // within a shift, by clock-in time.
      sort: (r) => `${SHIFT_ORDER[r.shiftCode] ?? 9}|${r.clockIn?.at ?? "9999"}`,
      csv: (r) => r.shiftName,
    },
    {
      key: "in",
      header: "In",
      cell: (r) => <PunchCell punch={r.clockIn} date={r.date} />,
      sort: (r) => r.clockIn?.at ?? "",
      csv: (r) => (r.clockIn ? new Date(r.clockIn.at).toTimeString().slice(0, 5) : ""),
    },
    {
      key: "out",
      header: "Out",
      cell: (r) => <PunchCell punch={r.clockOut} date={r.date} />,
      sort: (r) => r.clockOut?.at ?? "",
      csv: (r) => (r.clockOut ? new Date(r.clockOut.at).toTimeString().slice(0, 5) : ""),
    },
    {
      key: "hours",
      header: "Worked",
      icon: null,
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
      icon: null,
      cell: (r) =>
        r.lateMinutes || r.earlyMinutes ? (
          <span className="tabular">
            {[
              r.lateMinutes ? fmtDuration(r.lateMinutes) : "-",
              r.earlyMinutes ? fmtDuration(r.earlyMinutes) : "-",
            ].join(" / ")}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.lateMinutes + r.earlyMinutes,
      csv: (r) => r.lateMinutes,
      hideOnMobile: true,
    },
    {
      key: "earlycsv",
      header: "Early out",
      cell: (r) =>
        r.earlyMinutes ? (
          <span className="tabular">{fmtDuration(r.earlyMinutes)}</span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      csv: (r) => r.earlyMinutes,
      optional: "hidden",
    },
    {
      key: "otcsv",
      header: "Overtime",
      cell: (r) =>
        r.overtimeMinutes ? (
          <span className="tabular">{fmtDuration(r.overtimeMinutes)}</span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.overtimeMinutes,
      csv: (r) => r.overtimeMinutes,
      optional: "hidden",
    },
    {
      key: "code",
      header: "Attendance code",
      cell: (r) => <span className="font-medium tabular">{attendanceCode(r)}</span>,
      sort: (r) => attendanceCode(r),
      csv: (r) => attendanceCode(r),
      optional: "hidden",
    },
    {
      key: "status",
      header: "Status",
      // Punctuality only: Late or On time once the employee clocked in.
      // Absence, time off and the rest show in the cards and the punch columns.
      cell: (r) => {
        const st = punctuality(r);
        return st ? (
          <span className="inline-flex items-center gap-1.5">
            <StatusBadge tone={st === "Late" ? "warning" : "success"}>{st}</StatusBadge>
            {r.edited ? (
              <Pencil className="h-3 w-3 text-muted-foreground" aria-label="Edited by HR" />
            ) : null}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        );
      },
      sort: (r) => punctuality(r) ?? "",
      csv: (r) => punctuality(r) ?? "",
    },
  ];

  return (
    <div className="space-y-4">
      {locked || date > day(0) ? (
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          {locked ? (
            <>
              <Lock className="h-3.5 w-3.5" /> Locked for payroll
            </>
          ) : (
            "Planned roster"
          )}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {BUCKETS.map((b) => (
          <Metric
            key={b.key}
            label={b.label}
            value={loading && !data ? "–" : num(counts[b.key] ?? 0)}
            foot={loading && !data ? undefined : feet[b.key]}
            tone={b.tone && counts[b.key] ? b.tone : "default"}
            active={bucket === b.key}
            className="flex flex-col"
            onClick={() => setBucket(b.key === bucket ? "all" : b.key)}
          />
        ))}
      </div>

      <DataTable
        layout="detached"
        chips={
          bucket !== "all" ? (
            <FilterChip onClear={() => setBucket("all")}>
              {BUCKETS.find((b) => b.key === bucket)?.label}
            </FilterChip>
          ) : null
        }
        rows={data ? rows : undefined}
        loading={loading}
        columns={company === "all" ? columns : columns.filter((c) => c.key !== "company")}
        rowKey={(r) => r.id}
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
            key: "status",
            label: "Status",
            options: [
              { value: "On time", label: "On time" },
              { value: "Late", label: "Late" },
            ],
            match: (r, v) => punctuality(r) === v,
          },
          {
            key: "dept",
            label: "Departments",
            options: departments.map((d) => ({ value: d.id, label: d.name })),
            match: (r, v) => employeeById(r.employeeId)?.departmentId === v,
          },
          {
            key: "check",
            label: "Location checks",
            options: [
              { value: "flagged", label: "Outside location" },
              { value: "pending", label: "Waiting for approval" },
              { value: "accepted", label: "Approved" },
              { value: "rejected", label: "Rejected" },
            ],
            // The day's review, whichever punch was outside the area.
            match: (r, v) => !!r.review && (v === "flagged" || r.review.status === v),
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
            {bulk.pending ? <Loader2 className="animate-spin" /> : <CheckCheck />} Set to scheduled
            hours
          </Button>
        )}
        exportName={`attendance-${date}`}
        emptyTitle="No attendance for this selection"
        emptyDescription="Pick another date or company."
        initialSort={{ key: "shift", dir: "asc" }}
      />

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

function PunchCell({ punch, date }: { punch: Punch | null; date: string }) {
  if (!punch) return <span className="text-muted-foreground">-</span>;
  const review = punch.review?.status;
  return (
    <span className="inline-flex items-center gap-1.5">
      <PunchTime
        iso={punch.at}
        date={date}
        className={review === "rejected" ? "text-muted-foreground line-through" : undefined}
      />
      {/* The app (GPS) is the norm; only imported or edited punches get an icon. */}
      {punch.method !== "GPS and selfie" ? (
        <MethodIcon method={punch.method} className="opacity-70" />
      ) : null}
      {review === "pending" ? (
        <Flag className="h-3.5 w-3.5 text-warning" aria-label="Needs review" />
      ) : review === "rejected" ? (
        <Flag className="h-3.5 w-3.5 text-danger" aria-label="Rejected at review" />
      ) : null}
    </span>
  );
}
