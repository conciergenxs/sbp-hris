/**
 * Needs review (Talenta: Live attendance approvals): a day whose clock-in or
 * clock-out was outside a site's area waits here for the approver, and one
 * decision covers the whole day's attendance. Everything else about the day is in
 * Attendance data.
 */
import { useMemo, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { PersonAvatar } from "@/components/app/person";
import { FilterSelect, timeOf } from "@/components/time/shared";
import { ClockInSheet, locationText, type ClockInEntry } from "@/components/time/clock-in-review";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import {
  clockInApprovers,
  liveAttendance,
  type AttendanceReviewEntry,
  type Punch,
} from "@/lib/api/time";
import { companyOptions } from "@/components/app/company";
import { employeeById } from "@/mocks/data/employees";
import { attendanceNowMs, day } from "@/mocks/dates";
import { titleNode } from "@/lib/title-case";

function waitingLabel(iso: string): string {
  const min = Math.max(1, Math.round((attendanceNowMs() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d`;
}

export function ClockInReviewView() {
  const scope = useScope();
  const { data, loading } = useApi(liveAttendance, []);
  const [sheet, setSheet] = useState<{ entries: ClockInEntry[]; index: number } | null>(null);

  const queue = useMemo(
    () =>
      (data?.queue ?? []).filter((q) => {
        const e = employeeById(q.record.employeeId);
        return !!e && scope.visibleEmployee(e);
      }),
    [data, scope],
  );
  const [company, setCompany] = useState("all");
  const [kind, setKind] = useState("all");
  const rows = queue.filter(
    (q) =>
      (company === "all" || employeeById(q.record.employeeId)?.entityId === company) &&
      (kind === "all" || q.outside.includes(kind as "in" | "out")),
  );
  const open = (list: ClockInEntry[], i: number) => setSheet({ entries: list, index: i });
  const flagged = (q: AttendanceReviewEntry) =>
    q.outside.map((k) => (k === "in" ? q.record.clockIn : q.record.clockOut)!);
  const first = (q: AttendanceReviewEntry) => flagged(q)[0]!;

  const columns: Column<AttendanceReviewEntry>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (q) => {
        const r = q.record;
        const e = employeeById(r.employeeId);
        return (
          <span className="flex min-w-0 items-center gap-2.5">
            <PersonAvatar id={r.employeeId} name={e?.fullName ?? ""} hue={e?.avatarHue} size={28} />
            <span className="truncate font-medium">{e?.fullName}</span>
          </span>
        );
      },
      sort: (q) => employeeById(q.record.employeeId)?.fullName,
      csv: (q) => employeeById(q.record.employeeId)?.fullName,
      className: "min-w-[13rem] max-w-[16rem]",
    },
    {
      key: "date",
      header: "Date",
      cell: (q) => (
        <span className="whitespace-nowrap">
          {q.record.date === day(0) ? "Today" : "Yesterday"}
        </span>
      ),
      sort: (q) => q.record.date,
      csv: (q) => q.record.date,
    },
    {
      key: "outside",
      header: "Outside the area",
      cell: (q) => (
        <span className="flex flex-col items-start gap-1">
          {q.outside.map((k) => (
            <LocationCell
              key={k}
              label={k === "in" ? "In" : "Out"}
              punch={k === "in" ? q.record.clockIn : q.record.clockOut}
            />
          ))}
        </span>
      ),
      sort: (q) => Math.max(...flagged(q).map((p) => p.location?.distance ?? 0)),
      csv: (q) =>
        q.outside
          .map(
            (k) =>
              `${k === "in" ? "Clock in" : "Clock out"} ${timeOf((k === "in" ? q.record.clockIn : q.record.clockOut)?.at)} ${locationText(k === "in" ? q.record.clockIn : q.record.clockOut)}`,
          )
          .join("; "),
    },
    {
      key: "note",
      header: "Note",
      cell: (q) => {
        const note = flagged(q).find((p) => p.note)?.note;
        return (
          <span className="block max-w-[18rem] truncate text-muted-foreground" title={note ?? ""}>
            {note ?? "-"}
          </span>
        );
      },
      csv: (q) => flagged(q).find((p) => p.note)?.note ?? "",
      hideOnMobile: true,
    },
    {
      key: "approver",
      header: "Approver",
      cell: (q) => (
        <span className="block max-w-[11rem] truncate whitespace-nowrap text-muted-foreground">
          {clockInApprovers(q.record.employeeId)
            .map((id) => employeeById(id)?.firstName)
            .filter(Boolean)
            .join(" or ")}
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: "waiting",
      header: "Waiting",
      align: "right",
      cell: (q) => (
        <span className="whitespace-nowrap text-muted-foreground tabular">
          {waitingLabel(first(q).at)}
        </span>
      ),
      sort: (q) => first(q).at,
    },
  ];

  return (
    <Panel flush>
      <DataTable
        rows={data ? rows : undefined}
        loading={loading && !data}
        columns={columns}
        rowKey={(q) => q.record.id}
        searchText={(q) => {
          const e = employeeById(q.record.employeeId);
          return `${e?.fullName} ${e?.employeeId} ${flagged(q)
            .map((p) => p.note ?? "")
            .join(" ")}`;
        }}
        searchPlaceholder="Search employees"
        // The filters sit at the right of the toolbar; the search stays left.
        toolbar={
          <div className="ml-auto flex items-center gap-2">
            {companyOptions(scope.entityIds).length ? (
              <FilterSelect
                value={company}
                onChange={setCompany}
                allLabel="All companies"
                options={companyOptions(scope.entityIds)}
              />
            ) : null}
            <FilterSelect
              value={kind}
              onChange={setKind}
              allLabel="All punches"
              options={[
                { value: "in", label: "Clock in" },
                { value: "out", label: "Clock out" },
              ]}
            />
          </div>
        }
        onRowClick={(q) => open(rows, rows.indexOf(q))}
        emptyTitle="Nothing to review"
        emptyDescription="Attendance with a clock-in or clock-out outside a site's area shows up here."
        initialSort={{ key: "waiting", dir: "asc" }}
        pageSize={50}
      />
      <ClockInSheet
        entries={sheet?.entries ?? []}
        index={sheet?.index ?? 0}
        onIndexChange={(i) => setSheet((s) => (s ? { ...s, index: i } : s))}
        open={!!sheet}
        onOpenChange={(o) => !o && setSheet(null)}
      />
    </Panel>
  );
}

/** "In 08:21" and "Outside, 2.4 km" as a warning badge, with a note icon when the employee left one. */
function LocationCell({ label, punch }: { label: string; punch: Punch | null | undefined }) {
  if (!punch?.location) return <span className="text-muted-foreground">-</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="w-[4.5rem] tabular">
        {titleNode(label)} {timeOf(punch.at)}
      </span>
      {punch.location.inside ? (
        <span className="text-muted-foreground tabular">{locationText(punch)}</span>
      ) : (
        <StatusBadge tone="warning">{locationText(punch)}</StatusBadge>
      )}
      {punch.note ? (
        <MessageSquareText
          className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
          aria-label={`Note: ${punch.note}`}
        />
      ) : null}
    </span>
  );
}
