import { useMemo, useState } from "react";
import { ArrowRight, CheckCheck, Flag, Loader2, Lock, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Metric, Panel } from "@/components/app/page";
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
import { fmtDuration, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  bulkMarkPresent,
  listAttendance,
  type AttendanceRecord,
  type AttStatus,
  type Punch,
} from "@/lib/api/time";
import { branches, branchById, departments } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { day, workDay } from "@/mocks/dates";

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
  { key: "absent", label: "Absent", tone: "danger", match: (r) => r.status === "Absent" },
];

const expected = (r: AttendanceRecord) =>
  r.status !== "Day off" && r.status !== "Holiday" && r.status !== "Time off";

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

export function DailyAttendance({
  pendingCorrections = 0,
  onReview,
}: {
  pendingCorrections?: number;
  onReview?: () => void;
}) {
  const session = useSession();
  const scope = useScope();
  const [date, setDate] = useState(workDay());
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
  const expectedCount = useMemo(() => scoped.filter(expected).length, [scoped]);
  const rows = useMemo(() => {
    const b = BUCKETS.find((x) => x.key === bucket);
    return b ? scoped.filter(b.match) : scoped;
  }, [scoped, bucket]);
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
      key: "shift",
      header: "Shift",
      cell: (r) => <ShiftChip code={r.shiftCode} />,
      sort: (r) => r.scheduleIn ?? "99",
      csv: (r) => r.shiftName,
    },
    {
      key: "in",
      header: "In",
      cell: (r) => <PunchCell punch={r.clockIn ?? r.rejectedIn} date={r.date} />,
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
      header: "Early out minutes",
      cell: () => null,
      csv: (r) => r.earlyMinutes,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "otcsv",
      header: "Overtime minutes",
      cell: () => null,
      csv: (r) => r.overtimeMinutes,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5">
          <AttendanceBadge status={r.status} suffix={r.timeOff?.code} />
          {r.edited ? (
            <Pencil className="h-3 w-3 text-muted-foreground" aria-label="Edited by HR" />
          ) : null}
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
          <span className="inline-flex items-center gap-1.5 px-1 text-sm text-muted-foreground">
            <Lock className="h-3.5 w-3.5" /> Locked for payroll
          </span>
        ) : null}
        {date > day(0) ? (
          <span className="px-1 text-sm text-muted-foreground">Planned roster</span>
        ) : null}
        {pendingCorrections > 0 && onReview ? (
          <Button variant="ghost" size="sm" className="ml-auto text-primary" onClick={onReview}>
            {pendingCorrections === 1
              ? "1 correction to review"
              : `${num(pendingCorrections)} corrections to review`}
            <ArrowRight />
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {BUCKETS.map((b) => (
          <Metric
            key={b.key}
            label={b.label}
            value={loading && !data ? "–" : num(counts[b.key] ?? 0)}
            foot={b.key === "present" ? `of ${num(expectedCount)} expected` : undefined}
            tone={b.tone && counts[b.key] ? b.tone : "default"}
            active={bucket === b.key}
            className="flex flex-col"
            onClick={() => setBucket(b.key === bucket ? "all" : b.key)}
          />
        ))}
      </div>

      <Panel flush>
        <DataTable
          rows={data ? rows : undefined}
          loading={loading}
          columns={site === "all" ? columns : columns.filter((c) => c.key !== "site")}
          rowKey={(r) => r.id}
          searchText={(r) => {
            const e = employeeById(r.employeeId);
            return `${e?.fullName} ${e?.employeeId}`;
          }}
          searchPlaceholder="Search employees"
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
            {
              key: "check",
              label: "Selfie checks",
              options: [
                { value: "flagged", label: "Flagged" },
                { value: "pending", label: "Needs review" },
                { value: "accepted", label: "Accepted after review" },
                { value: "rejected", label: "Rejected" },
              ],
              match: (r, v) => {
                const p = r.clockIn ?? r.rejectedIn;
                if (p?.check !== "flagged") return false;
                return v === "flagged" || p.review?.status === v;
              },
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
      <MethodIcon method={punch.method} className="opacity-70" />
      {review === "pending" ? (
        <Flag className="h-3.5 w-3.5 text-warning" aria-label="Clock-in needs review" />
      ) : review === "rejected" ? (
        <Flag className="h-3.5 w-3.5 text-danger" aria-label="Clock-in rejected" />
      ) : null}
    </span>
  );
}
