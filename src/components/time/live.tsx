import { useEffect, useMemo, useState } from "react";
import { LogIn, LogOut, RefreshCw, ScanFace } from "lucide-react";
import { toast } from "sonner";
import {
  PageHeader,
  Panel,
  Metric,
  EmptyState,
  LoadingBlock,
  Segmented,
} from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { GeofenceMap, type GeoDot } from "@/components/time/geo";
import { FilterSelect, Legend, timeOf } from "@/components/time/shared";
import { AdjustDialog, AttendanceSheet } from "@/components/time/attendance/record-sheet";
import { cn } from "@/lib/utils";
import { fmtRelative, num } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { liveAttendance, type AttendanceRecord, type LiveEvent } from "@/lib/api/time";
import { branches, type Branch } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";

type FeedFilter = "all" | "flagged" | "late";

const flagged = (ev: LiveEvent) => !ev.punch.insideGeofence || ev.punch.liveness === "Failed";

export function LiveAttendancePage() {
  const scope = useScope();
  const { data, loading, reload } = useApi(liveAttendance, []);
  const [auto, setAuto] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const sites = branches.filter((b) => scope.entityIds.includes(b.entityId));
  const [siteId, setSiteId] = useState<string>("all");
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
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

  const visible = (id: string) => {
    const e = employeeById(id);
    return !!e && scope.visibleEmployee(e) && (siteId === "all" || e.branchId === siteId);
  };
  const events = useMemo(
    () => (data?.events ?? []).filter((e) => visible(e.employeeId)),
    [data, scope, siteId],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const records = useMemo(
    () => (data?.records ?? []).filter((r) => visible(r.employeeId)),
    [data, scope, siteId],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const lastNight = useMemo(
    () => (data?.lastNight ?? []).filter((r) => visible(r.employeeId)),
    [data, scope, siteId],
  ); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = useMemo(() => siteStats(records, lastNight, events), [records, lastNight, events]);
  const perSite = useMemo(() => {
    const all = data;
    if (!all) return new Map<string, ReturnType<typeof siteStats>>();
    const m = new Map<string, ReturnType<typeof siteStats>>();
    for (const b of sites) {
      const inSite = (id: string) => {
        const e = employeeById(id);
        return !!e && e.branchId === b.id && scope.visibleEmployee(e);
      };
      m.set(
        b.id,
        siteStats(
          all.records.filter((r) => inSite(r.employeeId)),
          all.lastNight.filter((r) => inSite(r.employeeId)),
          all.events.filter((e) => inSite(e.employeeId)),
        ),
      );
    }
    return m;
  }, [data, sites, scope]);

  const feed = events.filter((ev) =>
    filter === "flagged"
      ? flagged(ev)
      : filter === "late"
        ? ev.kind === "Clock in" && ev.lateMinutes > 0
        : true,
  );
  const lateCount = events.filter((e) => e.kind === "Clock in" && e.lateMinutes > 0).length;
  const flaggedCount = events.filter(flagged).length;
  const toggle = (f: FeedFilter) => setFilter(filter === f ? "all" : f);

  const allRecords = [...(data?.records ?? []), ...(data?.lastNight ?? [])];
  const sheetRecord = allRecords.find((r) => r.id === sheetId) ?? null;
  const adjustRecord = allRecords.find((r) => r.id === adjustId) ?? null;

  return (
    <div>
      <PageHeader
        title="Live attendance"
        description={
          data
            ? `Updated ${fmtRelative(data.generatedAt).toLowerCase()}, at ${timeOf(data.generatedAt)}`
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
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterSelect
          value={siteId}
          onChange={setSiteId}
          allLabel="All sites"
          options={sites.map((b) => ({ value: b.id, label: b.name }))}
        />
      </div>

      <div
        className={cn(
          "mb-6 grid grid-cols-2 gap-4",
          stats.missing ? "lg:grid-cols-4" : "lg:grid-cols-3",
        )}
      >
        <Metric
          label="On site now"
          value={num(stats.onSite)}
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
          value={num(lateCount)}
          tone={lateCount ? "warning" : "default"}
          active={filter === "late"}
          className="flex flex-col"
          onClick={() => toggle("late")}
        />
        <Metric
          label="Flagged punches"
          value={num(flaggedCount)}
          foot={`${num(stats.outside)} geofence, ${num(stats.liveFail)} liveness`}
          tone={flaggedCount ? "danger" : "default"}
          active={filter === "flagged"}
          className="flex flex-col"
          onClick={() => toggle("flagged")}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel
          title={
            siteId === "all" ? "Sites and geofences" : branches.find((b) => b.id === siteId)?.name
          }
          className="min-w-0"
          actions={
            <Legend
              items={[
                { color: "#12805C", label: "On site" },
                { color: "#B9AAB4", label: "Clocked out" },
                { color: "#C4320A", label: "Outside geofence" },
              ]}
            />
          }
        >
          {loading && !data ? (
            <LoadingBlock />
          ) : siteId === "all" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {sites.map((b) => (
                <SiteMap
                  key={b.id}
                  branch={b}
                  events={events}
                  stats={perSite.get(b.id)}
                  size={260}
                  selected={selected}
                  onSelect={setSelected}
                  onOpen={() => setSiteId(b.id)}
                />
              ))}
            </div>
          ) : (
            <div className="flex justify-center">
              <SiteMap
                branch={branches.find((b) => b.id === siteId)!}
                events={events}
                stats={perSite.get(siteId)}
                size={460}
                selected={selected}
                onSelect={setSelected}
                large
              />
            </div>
          )}
        </Panel>

        <Panel
          flush
          className="min-w-0"
          title="Activity"
          actions={
            <Segmented
              variant="pill"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All" },
                { value: "late", label: "Late", count: lateCount },
                { value: "flagged", label: "Flagged", count: flaggedCount },
              ]}
            />
          }
        >
          {loading && !data ? (
            <LoadingBlock />
          ) : feed.length === 0 ? (
            <EmptyState icon={ScanFace} title="No punches match this filter today" />
          ) : (
            <ul className="max-h-[620px] divide-y overflow-y-auto">
              {feed.slice(0, 150).map((ev) => (
                <FeedItem
                  key={ev.id}
                  ev={ev}
                  active={selected === ev.id}
                  onClick={() => {
                    setSelected(ev.id);
                    setSheetId(`${ev.employeeId}|${ev.date}`);
                  }}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <AttendanceSheet
        record={sheetRecord}
        open={!!sheetRecord}
        onOpenChange={(o) => !o && setSheetId(null)}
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

function siteStats(
  records: AttendanceRecord[],
  lastNight: AttendanceRecord[],
  events: LiveEvent[],
) {
  let scheduled = 0;
  let clockIns = 0;
  let late = 0;
  let missing = 0;
  let onSite = lastNight.length;
  for (const r of records) {
    if (r.status === "Day off" || r.status === "Holiday" || r.status === "Time off") continue;
    scheduled++;
    if (r.clockIn) clockIns++;
    if (r.clockIn && !r.clockOut) onSite++;
    if (r.lateMinutes) late++;
    if (r.status === "Not clocked in") missing++;
  }
  const outside = events.filter((e) => !e.punch.insideGeofence).length;
  const liveFail = events.filter((e) => e.punch.liveness === "Failed").length;
  return { scheduled, clockIns, late, missing, onSite, outside, liveFail };
}

function SiteMap({
  branch,
  events,
  stats,
  size,
  selected,
  onSelect,
  onOpen,
  large,
}: {
  branch: Branch;
  events: LiveEvent[];
  stats?: ReturnType<typeof siteStats>;
  size: number;
  selected: string | null;
  onSelect: (id: string) => void;
  onOpen?: () => void;
  large?: boolean;
}) {
  const dots: GeoDot[] = useMemo(() => {
    // Latest mobile punch per employee at this site; green while they are still clocked in.
    const latestKind = new Map<string, LiveEvent["kind"]>();
    for (const ev of events)
      if (!latestKind.has(ev.employeeId)) latestKind.set(ev.employeeId, ev.kind);
    const seen = new Set<string>();
    const out: GeoDot[] = [];
    for (const ev of events) {
      const e = employeeById(ev.employeeId);
      if (
        !e ||
        e.branchId !== branch.id ||
        ev.punch.method !== "Mobile app" ||
        ev.punch.lat === null
      )
        continue;
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      out.push({
        id: ev.id,
        lat: ev.punch.lat,
        lng: ev.punch.lng!,
        inside: ev.punch.insideGeofence,
        label: `${e.fullName}, ${ev.kind.toLowerCase()} ${timeOf(ev.at)}`,
        active: latestKind.get(e.id) === "Clock in",
      });
    }
    return out;
  }, [events, branch]);
  const machine = events.filter(
    (ev) =>
      employeeById(ev.employeeId)?.branchId === branch.id &&
      ev.punch.method === "Face recognition machine",
  ).length;
  return (
    <div className="min-w-0">
      {!large ? (
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="cursor-pointer truncate text-sm font-semibold hover:text-primary"
          >
            {branch.name}
          </button>
          <span className="text-xs text-muted-foreground tabular">
            {stats ? `${num(stats.onSite)} on site of ${num(stats.scheduled)}` : null}
          </span>
        </div>
      ) : null}
      <GeofenceMap
        branch={branch}
        dots={dots}
        size={size}
        selectedId={selected}
        onSelect={onSelect}
        compact={!large}
        className="mx-auto"
      />
      <p className="mt-2 truncate text-xs text-muted-foreground">
        {num(dots.length)} mobile, {num(machine)} terminal punches, {branch.radius} m geofence
        {large && stats
          ? `. ${num(stats.onSite)} on site of ${num(stats.scheduled)} scheduled`
          : ""}
      </p>
    </div>
  );
}

function FeedItem({
  ev,
  active,
  onClick,
}: {
  ev: LiveEvent;
  active: boolean;
  onClick: () => void;
}) {
  const e = employeeById(ev.employeeId)!;
  const site = branches.find((b) => b.id === e.branchId);
  const late = ev.kind === "Clock in" && ev.lateMinutes > 0;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex w-full cursor-pointer items-center gap-3 px-5 py-2.5 text-left hover:bg-accent/50",
          active && "bg-magenta-soft/40",
        )}
      >
        <PersonAvatar name={e.fullName} hue={e.avatarHue} size={28} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{e.fullName}</p>
          <p className="flex min-w-0 items-center gap-1.5 truncate text-xs text-muted-foreground">
            {ev.kind === "Clock in" ? (
              <LogIn className="h-3 w-3 shrink-0" />
            ) : (
              <LogOut className="h-3 w-3 shrink-0" />
            )}
            <span className="truncate">
              {ev.kind}, {site?.name},{" "}
              {ev.punch.method === "Face recognition machine"
                ? "face terminal"
                : ev.punch.method.toLowerCase()}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {late ? <StatusBadge tone="warning">{`Late ${ev.lateMinutes}m`}</StatusBadge> : null}
          {!ev.punch.insideGeofence ? (
            <StatusBadge tone="danger">{`Outside ${ev.punch.distance} m`}</StatusBadge>
          ) : null}
          {ev.punch.liveness === "Failed" ? (
            <StatusBadge tone="danger">Liveness failed</StatusBadge>
          ) : null}
          <span className="w-11 text-right text-sm tabular">{timeOf(ev.at)}</span>
        </div>
      </button>
    </li>
  );
}
