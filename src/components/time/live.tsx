import { useEffect, useMemo, useState } from "react";
import { MessageSquareText, RefreshCw } from "lucide-react";
import { SiteMap, type MapPin } from "@/components/geo/site-map";
import { toast } from "sonner";
import { PageHeader, Panel, Metric, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { FilterSelect, PunchTime, timeOf } from "@/components/time/shared";
import { PunchThumb } from "@/components/time/station-image";
import {
  ClockInSheet,
  ResultBadge,
  checkText,
  failedChecks,
  locationText,
  resultLabel,
  type ClockInEntry,
} from "@/components/time/clock-in-review";
import { AdjustDialog, AttendanceSheet } from "@/components/time/attendance/record-sheet";
import { cn } from "@/lib/utils";
import { num } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { liveAttendance, type AttendanceRecord, type LiveEvent, type Punch } from "@/lib/api/time";
import { branches } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { attendanceNowMs, day } from "@/mocks/dates";

export type LiveTab = "feed" | "review";

const RESULTS = ["Passed", "Needs review", "Accepted", "Rejected"];

function waitingLabel(iso: string): string {
  const min = Math.max(1, Math.round((attendanceNowMs() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d`;
}

/** "just now" or "4 min ago", on the same clock as the feed. */
function updatedLabel(iso: string): string {
  const min = Math.round((attendanceNowMs() - new Date(iso).getTime()) / 60_000);
  return min < 1 ? "just now" : `${min} min ago`;
}

export function LiveAttendancePage({
  tab,
  onTabChange,
}: {
  tab: LiveTab;
  onTabChange: (t: LiveTab) => void;
}) {
  const scope = useScope();
  const { data, loading, reload } = useApi(liveAttendance, []);
  const [auto, setAuto] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const sites = branches.filter((b) => scope.entityIds.includes(b.entityId));
  const [siteId, setSiteId] = useState<string>("all");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState<{ entries: ClockInEntry[]; index: number } | null>(null);
  const [recordId, setRecordId] = useState<string | null>(null);
  const [adjustId, setAdjustId] = useState<string | null>(null);

  useEffect(() => {
    if (!auto) return;
    const t = setInterval(reload, 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);
  useEffect(() => {
    if (refreshing && !loading) {
      setRefreshing(false);
      toast.success("Live attendance refreshed");
    }
  }, [refreshing, loading]);

  const inView = (employeeId: string) => {
    const e = employeeById(employeeId);
    if (!e || !scope.visibleEmployee(e)) return false;
    if (siteId !== "all" && e.branchId !== siteId) return false;
    return true;
  };

  const events = useMemo(
    () => (data?.events ?? []).filter((ev) => inView(ev.employeeId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, scope, siteId],
  );
  const queue = useMemo(
    () => (data?.queue ?? []).filter((r) => inView(r.employeeId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, scope, siteId],
  );
  const stats = useMemo(() => {
    const visible = (r: AttendanceRecord) => {
      const e = employeeById(r.employeeId);
      return !!e && scope.visibleEmployee(e) && (siteId === "all" || e.branchId === siteId);
    };
    let scheduled = 0;
    let clockIns = 0;
    let missing = 0;
    let onSite = 0;
    for (const r of (data?.records ?? []).filter(visible)) {
      if (r.status === "Day off" || r.status === "Holiday" || r.status === "Time off") continue;
      scheduled++;
      if (r.clockIn) clockIns++;
      if (r.clockIn && !r.clockOut) onSite++;
      if (r.status === "Not clocked in" || r.status === "Absent") missing++;
    }
    const late = events.filter((e) => e.kind === "Clock in" && e.lateMinutes > 0).length;
    const flagged = events.filter((e) => e.punch.check === "flagged").length;
    return { scheduled, clockIns, missing, onSite, late, flagged };
  }, [data, scope, siteId, events]);

  const allRecords = data?.records ?? [];
  const record = allRecords.find((r) => r.id === recordId) ?? null;
  const adjustRecord = allRecords.find((r) => r.id === adjustId) ?? null;

  const openEvent = (ev: LiveEvent) => {
    const rec = allRecords.find((r) => r.id === `${ev.employeeId}|${ev.date}`);
    if (!rec) return;
    if (!ev.punch.selfie) {
      setRecordId(rec.id);
      return;
    }
    setSheet({ entries: [{ record: rec, kind: ev.kind === "Clock in" ? "in" : "out" }], index: 0 });
  };
  const openQueue = (i: number) =>
    setSheet({ entries: queue.map((r) => ({ record: r, kind: "in" as const })), index: i });

  const siteName = (employeeId: string) =>
    branches.find((b) => b.id === employeeById(employeeId)?.branchId)?.name ?? "";
  // The map follows the site filter; with all sites, the busiest one.
  const mapSite = useMemo(() => {
    const areas = (data?.sites ?? []).filter((a) => sites.some((b) => b.id === a.branchId));
    if (siteId !== "all") return areas.find((a) => a.branchId === siteId) ?? null;
    const count = (id: string) =>
      events.filter((ev) => employeeById(ev.employeeId)?.branchId === id).length;
    return [...areas].sort((a, b) => count(b.branchId) - count(a.branchId))[0] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, siteId, events, scope]);
  const mapPins = useMemo<MapPin[]>(
    () =>
      events
        .filter(
          (ev) =>
            ev.punch.location &&
            ev.kind === "Clock in" &&
            employeeById(ev.employeeId)?.branchId === mapSite?.branchId,
        )
        .map((ev) => ({
          id: ev.id,
          kind: ev.punch.location!.inside ? "in" : "out",
          lat: ev.punch.location!.lat,
          lng: ev.punch.location!.lng,
          label: employeeById(ev.employeeId)?.fullName,
        })),
    [events, mapSite],
  );

  const feedColumns: Column<LiveEvent>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (ev) => {
        const e = employeeById(ev.employeeId);
        return (
          <span className="flex min-w-0 items-center gap-2.5">
            <PunchThumb selfie={ev.punch.selfie} />
            <span className="truncate font-medium">{e?.fullName}</span>
          </span>
        );
      },
      sort: (ev) => employeeById(ev.employeeId)?.fullName,
      csv: (ev) => employeeById(ev.employeeId)?.fullName,
      className: "min-w-[13rem] max-w-[16rem]",
    },
    {
      key: "site",
      header: "Site",
      cell: (ev) => <span className="text-muted-foreground">{siteName(ev.employeeId)}</span>,
      sort: (ev) => siteName(ev.employeeId),
      hideOnMobile: true,
      maxWidth: 130,
    },
    {
      key: "location",
      header: "Location",
      cell: (ev) => <LocationCell punch={ev.punch} />,
      sort: (ev) => (ev.punch.location ? ev.punch.location.distance : -1),
      csv: (ev) => (ev.punch.location ? locationText(ev.punch) : (ev.punch.device ?? "")),
      maxWidth: 170,
    },
    {
      key: "kind",
      header: "Punch",
      cell: (ev) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          {ev.kind}
          {ev.kind === "Clock in" && ev.lateMinutes > 0 ? (
            <StatusBadge tone="warning">{`Late ${ev.lateMinutes}m`}</StatusBadge>
          ) : null}
        </span>
      ),
      sort: (ev) => ev.kind,
    },
    {
      key: "time",
      header: "Time",
      align: "right",
      cell: (ev) => <PunchTime iso={ev.at} date={day(0)} />,
      sort: (ev) => ev.at,
      csv: (ev) => timeOf(ev.at),
    },
    {
      key: "checks",
      header: "Checks",
      cell: (ev) => (
        <span className="whitespace-nowrap text-muted-foreground tabular">
          {checkText(ev.punch)}
        </span>
      ),
      sort: (ev) => ev.punch.faceMatch ?? 0,
      csv: (ev) => checkText(ev.punch),
      maxWidth: 165,
      hideOnMobile: true,
    },
    {
      key: "result",
      header: "Result",
      cell: (ev) => <ResultBadge punch={ev.punch} />,
      sort: (ev) => resultLabel(ev.punch),
      csv: (ev) => resultLabel(ev.punch),
    },
  ];

  const queueColumns: Column<AttendanceRecord>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <PunchThumb selfie={r.clockIn?.selfie ?? null} />
          <span className="truncate font-medium">{employeeById(r.employeeId)?.fullName}</span>
        </span>
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem] max-w-[16rem]",
    },
    {
      key: "location",
      header: "Location",
      cell: (r) => <LocationCell punch={r.clockIn} />,
      sort: (r) => r.clockIn?.location?.distance,
    },
    {
      key: "note",
      header: "Note",
      cell: (r) => (
        <span className="block max-w-[16rem] truncate text-muted-foreground">
          {r.clockIn?.note ?? "-"}
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: "time",
      header: "Clock-in",
      align: "right",
      cell: (r) => (
        <span className="whitespace-nowrap tabular">
          {r.date !== day(0) ? <span className="text-muted-foreground">Yesterday </span> : null}
          {timeOf(r.clockIn?.at)}
        </span>
      ),
      sort: (r) => r.clockIn?.at,
    },
    {
      key: "reason",
      header: "Failed check",
      cell: (r) => <span className="whitespace-nowrap">{failedChecks(r.clockIn!)}</span>,
      hideOnMobile: true,
    },
    {
      key: "waiting",
      header: "Waiting",
      align: "right",
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground tabular">
          {waitingLabel(r.clockIn!.at)}
        </span>
      ),
      sort: (r) => r.clockIn?.at,
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (r) => (
        <Button
          size="sm"
          variant="ghost"
          className="text-primary"
          onClick={(ev) => {
            ev.stopPropagation();
            openQueue(queue.indexOf(r));
          }}
        >
          Review
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Live attendance"
        description={
          data
            ? `Updated ${updatedLabel(data.generatedAt)}, at ${timeOf(data.generatedAt)}`
            : undefined
        }
        actions={
          <>
            <div className="flex items-center gap-2 pr-2 text-sm">
              <Switch id="auto" checked={auto} onCheckedChange={setAuto} />
              <Label htmlFor="auto" className="text-sm font-normal text-muted-foreground">
                Auto-refresh
              </Label>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setRefreshing(true);
                reload();
              }}
            >
              <RefreshCw className={cn(loading && "animate-spin")} /> Refresh
            </Button>
            {tab === "review" && queue.length ? (
              <Button onClick={() => openQueue(0)}>Start review</Button>
            ) : null}
          </>
        }
      />

      <Segmented
        className="mb-4"
        value={tab}
        onChange={onTabChange}
        options={[
          { value: "feed", label: "Clock-ins" },
          { value: "review", label: "Needs review", count: data ? queue.length : undefined },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterSelect
          value={siteId}
          onChange={setSiteId}
          allLabel="All sites"
          options={sites.map((b) => ({ value: b.id, label: b.name }))}
        />
      </div>

      {tab === "feed" ? (
        <>
          <div
            className={cn(
              "mb-4 grid grid-cols-2 gap-5",
              stats.missing ? "lg:grid-cols-4" : "lg:grid-cols-3",
            )}
          >
            <Metric
              label="On site now"
              value={data ? num(stats.onSite) : "–"}
              foot={`${num(stats.clockIns)} of ${num(stats.scheduled)} clocked in`}
            />
            {stats.missing ? (
              <Metric
                label="Not clocked in"
                value={num(stats.missing)}
                foot="Shift started, no punch"
                tone="warning"
              />
            ) : null}
            <Metric
              label="Late today"
              value={data ? num(stats.late) : "–"}
              tone={stats.late ? "warning" : "default"}
            />
            <Metric
              label="Flagged today"
              value={data ? num(stats.flagged) : "–"}
              foot={queue.length ? `${num(queue.length)} waiting for review` : "All reviewed"}
              tone={queue.length ? "warning" : "default"}
              active={filters.result === "Needs review"}
              onClick={() =>
                setFilters((f) =>
                  f.result === "Needs review"
                    ? { ...f, result: "" }
                    : { ...f, result: "Needs review" },
                )
              }
            />
          </div>
          {mapSite ? (
            <Panel
              flush
              className="mb-4"
              title={mapSite.name}
              description={`Clock-ins today, ${mapSite.checks.radius} m attendance radius`}
              actions={
                <span className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#12805c]" /> Inside
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" /> Outside
                  </span>
                </span>
              }
            >
              <SiteMap
                className="h-[320px] rounded-b-xl"
                site={{ lat: mapSite.lat, lng: mapSite.lng, radius: mapSite.checks.radius }}
                siteLabel={mapSite.name}
                pins={mapPins}
                fit
                zoom={17}
                minZoom={16.4}
                padding={30}
                label={`Map of today's clock-ins at ${mapSite.name}`}
              />
            </Panel>
          ) : null}
          <Panel flush>
            <DataTable
              rows={data ? events : undefined}
              loading={loading && !data}
              columns={siteId === "all" ? feedColumns : feedColumns.filter((c) => c.key !== "site")}
              rowKey={(ev) => ev.id}
              searchText={(ev) => {
                const e = employeeById(ev.employeeId);
                return `${e?.fullName} ${e?.employeeId}`;
              }}
              searchPlaceholder="Search employees"
              filters={[
                {
                  key: "result",
                  label: "Results",
                  options: RESULTS.map((r) => ({ value: r, label: r })),
                  match: (ev, v) => resultLabel(ev.punch) === v,
                },
                {
                  key: "area",
                  label: "Locations",
                  options: [
                    { value: "inside", label: "Inside the area" },
                    { value: "outside", label: "Outside the area" },
                  ],
                  match: (ev, v) =>
                    !!ev.punch.location && ev.punch.location.inside === (v === "inside"),
                },
                {
                  key: "kind",
                  label: "Punches",
                  options: [
                    { value: "Clock in", label: "Clock in" },
                    { value: "Clock out", label: "Clock out" },
                  ],
                  match: (ev, v) => ev.kind === v,
                },
              ]}
              filterValues={filters}
              onFilterValuesChange={setFilters}
              onRowClick={openEvent}
              exportName={`clock-ins-${day(0)}`}
              emptyTitle="No clock-ins match these filters"
              emptyDescription="Pick another site or clear the filters."
              initialSort={{ key: "time", dir: "desc" }}
            />
          </Panel>
        </>
      ) : (
        <Panel flush>
          <DataTable
            rows={data ? queue : undefined}
            loading={loading && !data}
            columns={queueColumns}
            rowKey={(r) => r.id}
            onRowClick={(r) => openQueue(queue.indexOf(r))}
            emptyTitle="No clock-ins need review"
            emptyDescription="Clock-ins with an unclear face or outside the area show up here."
            pageSize={50}
          />
        </Panel>
      )}

      <ClockInSheet
        entries={sheet?.entries ?? []}
        index={sheet?.index ?? 0}
        onIndexChange={(i) => setSheet((s) => (s ? { ...s, index: i } : s))}
        open={!!sheet}
        onOpenChange={(o) => !o && setSheet(null)}
      />
      <AttendanceSheet
        record={record}
        open={!!record}
        onOpenChange={(o) => !o && setRecordId(null)}
        onAdjust={(r) => setAdjustId(r.id)}
      />
      <AdjustDialog
        record={adjustRecord}
        open={!!adjustRecord}
        onOpenChange={(o) => !o && setAdjustId(null)}
      />
    </div>
  );
}

/** "Inside, 38 m" quietly, "Outside, 2.4 km" as a warning, or the terminal; a note icon when the employee left one. */
function LocationCell({ punch }: { punch: Punch | null | undefined }) {
  if (!punch) return null;
  const note = punch.note ? (
    <MessageSquareText
      className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
      aria-label={`Note: ${punch.note}`}
    >
      <title>{punch.note}</title>
    </MessageSquareText>
  ) : null;
  if (!punch.location)
    return (
      <span className="whitespace-nowrap text-muted-foreground">
        {punch.device ?? "Face terminal"}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {punch.location.inside ? (
        <span className="text-muted-foreground tabular">{locationText(punch)}</span>
      ) : (
        <StatusBadge tone="warning">{locationText(punch)}</StatusBadge>
      )}
      {note}
    </span>
  );
}
