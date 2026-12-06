import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  LogIn,
  LogOut,
  MapPinOff,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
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
import { Legend, ShiftChip, timeOf } from "@/components/time/shared";
import {
  AdjustDialog,
  AttendanceSheet,
  MethodIcon,
} from "@/components/time/attendance/record-sheet";
import { cn } from "@/lib/utils";
import { fmtRelative, num } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { liveAttendance, type AttendanceRecord, type LiveEvent } from "@/lib/api/time";
import { branches, type Branch } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";

type FeedFilter = "all" | "outside" | "liveness" | "late";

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
    filter === "outside"
      ? !ev.punch.insideGeofence
      : filter === "liveness"
        ? ev.punch.liveness === "Failed"
        : filter === "late"
          ? ev.kind === "Clock in" && ev.lateMinutes > 0
          : true,
  );

  const allRecords = [...(data?.records ?? []), ...(data?.lastNight ?? [])];
  const sheetRecord = allRecords.find((r) => r.id === sheetId) ?? null;
  const adjustRecord = allRecords.find((r) => r.id === adjustId) ?? null;

  return (
    <div>
      <PageHeader
        title="Live attendance"
        description="Clock-ins and clock-outs across every site as they happen, with geofence and face checks."
        actions={
          <>
            <div className="flex items-center gap-2 text-sm">
              <Switch id="auto" checked={auto} onCheckedChange={setAuto} />
              <Label htmlFor="auto" className="text-sm font-normal text-muted-foreground">
                Auto-refresh every minute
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
      {data ? (
        <p className="-mt-4 mb-4 text-xs text-muted-foreground">
          Updated {fmtRelative(data.generatedAt).toLowerCase()}, at {timeOf(data.generatedAt)}
        </p>
      ) : null}

      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Metric
          label="On site now"
          value={num(stats.onSite)}
          icon={Users}
          tone="brand"
          foot="Clocked in, not yet out"
        />
        <Metric
          label="Clock-ins today"
          value={num(stats.clockIns)}
          icon={LogIn}
          foot={`of ${num(stats.scheduled)} scheduled`}
        />
        <Metric
          label="Late today"
          value={num(stats.late)}
          icon={AlertTriangle}
          tone={stats.late ? "warning" : "default"}
        />
        <Metric
          label="Not clocked in"
          value={num(stats.missing)}
          foot="Shift started, no punch"
          tone={stats.missing ? "warning" : "default"}
        />
        <Metric
          label="Outside geofence"
          value={num(stats.outside)}
          icon={MapPinOff}
          tone={stats.outside ? "danger" : "default"}
        />
        <Metric
          label="Liveness failed"
          value={num(stats.liveFail)}
          icon={ShieldAlert}
          tone={stats.liveFail ? "danger" : "default"}
        />
      </div>

      <div className="mb-4 flex gap-3 overflow-x-auto pb-1">
        <SiteTile
          active={siteId === "all"}
          onClick={() => setSiteId("all")}
          name="All sites"
          onSite={sumOnSite(perSite)}
          scheduled={sumScheduled(perSite)}
        />
        {sites.map((b) => (
          <SiteTile
            key={b.id}
            active={siteId === b.id}
            onClick={() => setSiteId(b.id)}
            name={b.name}
            onSite={perSite.get(b.id)?.onSite ?? 0}
            scheduled={perSite.get(b.id)?.scheduled ?? 0}
            alert={(perSite.get(b.id)?.outside ?? 0) > 0}
          />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel
          title={
            siteId === "all" ? "Sites and geofences" : branches.find((b) => b.id === siteId)?.name
          }
          description="Dots are mobile-app punches placed by GPS. Face terminals sit at the site gates."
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
          title="Activity feed"
          description={`${num(events.length)} punches today`}
          actions={null}
        >
          <div className="border-b px-4 py-2.5">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All" },
                {
                  value: "late",
                  label: "Late",
                  count: events.filter((e) => e.kind === "Clock in" && e.lateMinutes > 0).length,
                },
                {
                  value: "outside",
                  label: "Outside geofence",
                  count: events.filter((e) => !e.punch.insideGeofence).length,
                },
                {
                  value: "liveness",
                  label: "Liveness failed",
                  count: events.filter((e) => e.punch.liveness === "Failed").length,
                },
              ]}
            />
          </div>
          {loading && !data ? (
            <LoadingBlock />
          ) : feed.length === 0 ? (
            <EmptyState
              icon={ScanFace}
              title="No punches match"
              description="Nothing to show for this filter yet today."
            />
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

function sumOnSite(m: Map<string, { onSite: number }>) {
  let n = 0;
  m.forEach((v) => (n += v.onSite));
  return n;
}
function sumScheduled(m: Map<string, { scheduled: number }>) {
  let n = 0;
  m.forEach((v) => (n += v.scheduled));
  return n;
}

function SiteTile({
  name,
  onSite,
  scheduled,
  active,
  onClick,
  alert,
}: {
  name: string;
  onSite: number;
  scheduled: number;
  active: boolean;
  onClick: () => void;
  alert?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "min-w-[11rem] shrink-0 cursor-pointer rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:border-primary/40",
        active && "border-primary ring-1 ring-primary/30",
      )}
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Building2 className="h-3.5 w-3.5" />
        <span className="truncate">{name}</span>
        {alert ? <MapPinOff className="ml-auto h-3.5 w-3.5 text-danger" /> : null}
      </span>
      <span className="mt-1 block text-lg font-bold tabular">
        {num(onSite)} <span className="text-xs font-medium text-muted-foreground">on site now</span>
      </span>
      <span className="block text-xs text-muted-foreground">{num(scheduled)} scheduled today</span>
    </button>
  );
}

function SiteMap({
  branch,
  events,
  size,
  selected,
  onSelect,
  onOpen,
  large,
}: {
  branch: Branch;
  events: LiveEvent[];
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
          <span className="text-xs text-muted-foreground">{branch.radius} m radius</span>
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
      <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
        <span>{num(dots.length)} mobile punches</span>
        <span>{num(machine)} face terminal punches</span>
        {large ? <span>{branch.address}</span> : null}
      </div>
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
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left hover:bg-muted/50",
          active && "bg-magenta-soft/40",
        )}
      >
        <div className="relative">
          <PersonAvatar name={e.fullName} hue={e.avatarHue} size={36} />
          <span
            className={cn(
              "absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-card",
              ev.kind === "Clock in" ? "bg-success text-white" : "bg-muted-foreground text-white",
            )}
          >
            {ev.kind === "Clock in" ? (
              <LogIn className="h-2.5 w-2.5" />
            ) : (
              <LogOut className="h-2.5 w-2.5" />
            )}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-medium">{e.fullName}</p>
            <span className="shrink-0 text-sm font-semibold tabular">{timeOf(ev.at)}</span>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {ev.kind} at {site?.name}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <ShiftChip code={ev.shiftCode} small showTime={false} />
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <MethodIcon method={ev.punch.method} />
              {ev.punch.method === "Face recognition machine" ? "Face terminal" : ev.punch.method}
            </span>
            {ev.kind === "Clock in" && ev.lateMinutes > 0 ? (
              <StatusBadge tone="warning">{`Late ${ev.lateMinutes} min`}</StatusBadge>
            ) : null}
            {!ev.punch.insideGeofence ? (
              <StatusBadge tone="danger">{`Outside geofence, ${ev.punch.distance} m`}</StatusBadge>
            ) : null}
            {ev.punch.liveness === "Failed" ? (
              <StatusBadge tone="danger">{`Liveness failed, ${ev.punch.faceMatch}% match`}</StatusBadge>
            ) : ev.punch.faceMatch !== null ? (
              <span className="inline-flex items-center gap-1 text-xs text-success">
                <ShieldCheck className="h-3.5 w-3.5" /> {ev.punch.faceMatch}% match
              </span>
            ) : null}
          </div>
        </div>
      </button>
    </li>
  );
}
