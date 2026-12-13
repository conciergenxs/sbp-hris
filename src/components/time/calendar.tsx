import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, MapPin, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { Panel, LoadingBlock, Segmented } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DateField, useErrorToast } from "@/components/time/shared";
import { PolicyLabel } from "@/components/time/time-off/views";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDayMonth, plural } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  createEvent,
  deleteEvent,
  listCalendar,
  type CalendarEvent,
  type CalendarOff,
} from "@/lib/api/time";
import { branches, branchById, entityById } from "@/mocks/data/company";
import { employeeById, employees } from "@/mocks/data/employees";
import { addDays, day, monthEnd, monthKey, parseYmd, ymd } from "@/mocks/dates";
import { titleNode } from "@/lib/title-case";

type Kind = CalendarEvent["kind"];
type Layer = Kind | "off";

const KIND: Record<Kind, { label: string; pill: string; dot: string }> = {
  national: { label: "Public holiday", pill: "bg-danger-soft text-danger", dot: "bg-danger" },
  collective: { label: "Collective leave", pill: "bg-amber-soft text-amber", dot: "bg-amber" },
  "company-holiday": {
    label: "Company holiday",
    pill: "bg-magenta-soft text-magenta",
    dot: "bg-magenta",
  },
  event: { label: "Company event", pill: "bg-info-soft text-info", dot: "bg-info" },
};

const LAYERS: { value: Layer; label: string; dot: string }[] = [
  { value: "national", label: "Public holidays", dot: KIND.national.dot },
  { value: "collective", label: "Collective leave", dot: KIND.collective.dot },
  { value: "company-holiday", label: "Company holidays", dot: KIND["company-holiday"].dot },
  { value: "event", label: "Company events", dot: KIND.event.dot },
  { value: "off", label: "Time off", dot: "bg-success" },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LONG_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function shiftMonth(key: string, n: number) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y!, m! - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthTitle(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y!, m! - 1, 1).toLocaleString("en-GB", { month: "long", year: "numeric" });
}

function rangeLabel(from: string, to: string) {
  if (from === to) return fmtDate(from);
  const a = parseYmd(from);
  const b = parseYmd(to);
  if (a.getFullYear() === b.getFullYear()) return `${fmtDayMonth(from)} – ${fmtDate(to)}`;
  return `${fmtDate(from)} – ${fmtDate(to)}`;
}

function sitesLabel(ids: string[] | null) {
  if (!ids) return "All sites";
  if (ids.length > 2) return `${ids.length} sites`;
  return ids.map((id) => branchById(id)?.name ?? id).join(", ");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** ‹ December 2026 › with a popover to jump to any month and year. */
function MonthPicker({ value, onChange }: { value: string; onChange: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const current = monthKey(0);
  return (
    <div className="inline-flex items-center rounded-md border bg-card shadow-sm">
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-r-none"
        aria-label="Previous month"
        onClick={() => onChange(shiftMonth(value, -1))}
      >
        <ChevronLeft />
      </Button>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) setYear(Number(value.slice(0, 4)));
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex h-9 min-w-[11rem] cursor-pointer items-center justify-between gap-2 border-x px-3 text-[15px] font-semibold hover:bg-accent data-[state=open]:bg-accent"
          >
            {monthTitle(value)}
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-3" align="start">
          <div className="mb-2 flex items-center justify-between">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Previous year"
              onClick={() => setYear(year - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="text-sm font-semibold tabular">{year}</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Next year"
              onClick={() => setYear(year + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MONTHS.map((m, i) => {
              const key = `${year}-${String(i + 1).padStart(2, "0")}`;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onChange(key);
                    setOpen(false);
                  }}
                  className={cn(
                    "h-9 cursor-pointer rounded-md text-sm hover:bg-accent",
                    key === value &&
                      "bg-primary font-medium text-primary-foreground hover:bg-primary",
                    key === current && key !== value && "font-semibold text-primary",
                  )}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-l-none"
        aria-label="Next month"
        onClick={() => onChange(shiftMonth(value, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

export function CalendarPage({
  eventOpen,
  onEventOpenChange,
}: {
  eventOpen: boolean;
  onEventOpenChange: (o: boolean) => void;
}) {
  const scope = useScope();
  const [month, setMonth] = useState(monthKey(0));
  const [selected, setSelected] = useState(day(0));
  // Every site in the viewer's scope (no site filter on this page).
  const site = "all";
  const [layers, setLayers] = useState<Set<Layer>>(() => new Set(LAYERS.map((l) => l.value)));
  const [toDelete, setToDelete] = useState<CalendarEvent | null>(null);
  const del = useMutation(deleteEvent);
  const onError = useErrorToast();

  const sites = useMemo(
    () => branches.filter((b) => scope.entityIds.includes(b.entityId)),
    [scope],
  );

  const [gridStart, gridEnd] = useMemo(() => {
    const first = parseYmd(`${month}-01`);
    const start = addDays(first, -((first.getDay() + 6) % 7));
    const last = parseYmd(monthEnd(month));
    const end = addDays(last, (7 - last.getDay()) % 7);
    return [ymd(start), ymd(end)];
  }, [month]);
  const days = useMemo(() => {
    const out: string[] = [];
    for (let d = parseYmd(gridStart); ymd(d) <= gridEnd; d = addDays(d, 1)) out.push(ymd(d));
    return out;
  }, [gridStart, gridEnd]);

  const { data, loading } = useApi(() => listCalendar(gridStart, gridEnd), [gridStart, gridEnd]);

  const events = useMemo(() => {
    const visibleSites = new Set(sites.map((s) => s.id));
    return (data?.events ?? []).filter((e) => {
      if (!layers.has(e.kind)) return false;
      if (site !== "all") return !e.branchIds || e.branchIds.includes(site);
      return !e.branchIds || e.branchIds.some((id) => visibleSites.has(id));
    });
  }, [data, layers, site, sites]);

  const off = useMemo(() => {
    if (!layers.has("off")) return [];
    return scope
      .byEmployee(data?.off ?? [])
      .filter((o) => site === "all" || employeeById(o.employeeId)?.branchId === site);
  }, [data, layers, scope, site]);

  const byDay = useMemo(() => {
    const m = new Map<string, { events: CalendarEvent[]; off: CalendarOff[] }>();
    for (const d of days) m.set(d, { events: [], off: [] });
    for (const e of events)
      for (const d of days) if (d >= e.date && d <= e.endDate) m.get(d)!.events.push(e);
    for (const o of off) for (const d of o.dates) m.get(d)?.off.push(o);
    return m;
  }, [days, events, off]);

  const today = day(0);
  const sel = byDay.get(selected) ?? {
    events: (data?.events ?? []).filter((e) => selected >= e.date && selected <= e.endDate),
    off: [],
  };
  const monthList = useMemo(
    () => events.filter((e) => e.endDate >= `${month}-01` && e.date <= monthEnd(month)),
    [events, month],
  );

  // Talenta's side tabs: Time off, Birthday, All events.
  const [side, setSide] = useState<"off" | "birthdays" | "all">("off");
  const offMonth = useMemo(() => {
    const seen = new Set<string>();
    return off
      .filter((o) => o.dates.some((d) => d.startsWith(month)))
      .filter((o) => (seen.has(o.requestId) ? false : (seen.add(o.requestId), true)))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [off, month]);
  const birthdays = useMemo(() => {
    const mm = month.slice(5, 7);
    const year = Number(month.slice(0, 4));
    return employees
      .filter(
        (e) =>
          e.active &&
          scope.visibleEmployee(e) &&
          (site === "all" || e.branchId === site) &&
          e.birthDate.slice(5, 7) === mm,
      )
      .map((e) => ({
        e,
        date: `${month}-${e.birthDate.slice(8, 10)}`,
        age: year - Number(e.birthDate.slice(0, 4)),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [month, scope, site]);
  const allMonth = useMemo(
    () =>
      [
        ...monthList.map((e) => ({
          key: e.id,
          date: e.date,
          label: e.name,
          dot: KIND[e.kind].dot,
          extra:
            e.date !== e.endDate
              ? plural(
                  Math.round(
                    (parseYmd(e.endDate).getTime() - parseYmd(e.date).getTime()) / 86400000,
                  ) + 1,
                  "day",
                )
              : e.time,
        })),
        ...birthdays.map((b) => ({
          key: `bd-${b.e.id}`,
          date: b.date,
          label: `${b.e.fullName}'s birthday`,
          dot: "bg-plum",
          extra: undefined as string | undefined,
        })),
      ].sort((a, b) => a.date.localeCompare(b.date)),
    [monthList, birthdays],
  );

  const toggleLayer = (l: Layer) =>
    setLayers((prev) => {
      const next = new Set(prev);
      if (next.has(l)) next.delete(l);
      else next.add(l);
      return next;
    });

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await del.run(toDelete.id);
      toast.success(`${toDelete.name} removed from the calendar`);
      setToDelete(null);
    } catch (e) {
      onError(e);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <MonthPicker
          value={month}
          onChange={(m) => {
            setMonth(m);
            setSelected(m === monthKey(0) ? today : `${m}-01`);
          }}
        />
        <Button
          variant="outline"
          disabled={month === monthKey(0) && selected === today}
          onClick={() => {
            setMonth(monthKey(0));
            setSelected(today);
          }}
        >
          Today
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {LAYERS.map((l) => {
            const on = layers.has(l.value);
            return (
              <button
                key={l.value}
                type="button"
                aria-pressed={on}
                onClick={() => toggleLayer(l.value)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-[14px] transition-colors hover:bg-accent",
                  on ? "text-foreground" : "text-muted-foreground line-through decoration-1",
                )}
              >
                <span
                  className={cn("h-2 w-2 rounded-full", on ? l.dot : "bg-muted-foreground/40")}
                />
                {titleNode(l.label)}
              </button>
            );
          })}
        </div>
      </div>

      {/* The calendar sets the row height; the side column fills it and scrolls inside. */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel flush className="overflow-hidden">
          <div className="grid grid-cols-7 border-b bg-muted/40 text-xs font-medium text-muted-foreground">
            {WEEKDAYS.map((w, i) => (
              <div
                key={w}
                className={cn(
                  "px-1 py-2 text-center sm:px-2 sm:text-left",
                  i >= 5 && "text-muted-foreground/70",
                )}
              >
                {w}
              </div>
            ))}
          </div>
          {loading && !data ? (
            <LoadingBlock label="Loading calendar" className="h-[28rem]" />
          ) : (
            <div className="grid grid-cols-7">
              {days.map((d, i) => {
                const cell = byDay.get(d)!;
                const inMonth = d.startsWith(month);
                const holiday = cell.events.find((e) => e.kind !== "event");
                const weekend = i % 7 >= 5;
                const isSel = d === selected;
                const visibleEvents = cell.events.slice(0, 2);
                const more = cell.events.length - visibleEvents.length;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelected(d)}
                    aria-label={`${fmtDate(d)}${cell.events.length ? `, ${plural(cell.events.length, "event")}` : ""}${cell.off.length ? `, ${cell.off.length} off` : ""}`}
                    aria-pressed={isSel}
                    className={cn(
                      "group relative flex min-h-[4.25rem] cursor-pointer flex-col gap-1 border-b border-r p-1 text-left transition-colors sm:min-h-[7.25rem] sm:p-1.5",
                      i % 7 === 6 && "border-r-0",
                      !inMonth && "bg-muted/30",
                      weekend && inMonth && "bg-muted/20",
                      holiday && inMonth && "bg-danger-soft/25",
                      "hover:bg-accent/60",
                      isSel && "ring-2 ring-inset ring-primary",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium tabular-nums",
                        !inMonth && "text-muted-foreground/60",
                        inMonth && (holiday || i % 7 === 6) && "text-danger",
                        d === today && "bg-primary text-primary-foreground",
                      )}
                    >
                      {parseYmd(d).getDate()}
                    </span>
                    <div className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                      {visibleEvents.map((e) => (
                        <span
                          key={e.id}
                          className={cn(
                            "truncate rounded px-1.5 py-0.5 text-[12px] font-medium leading-tight",
                            KIND[e.kind].pill,
                            !inMonth && "opacity-60",
                          )}
                          title={e.name}
                        >
                          {e.name}
                        </span>
                      ))}
                      {more > 0 ? (
                        <span className="px-1 text-[12px] text-muted-foreground">{more} more</span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-0.5 sm:hidden">
                      {cell.events.slice(0, 3).map((e) => (
                        <span
                          key={e.id}
                          className={cn("h-1.5 w-1.5 rounded-full", KIND[e.kind].dot)}
                        />
                      ))}
                    </div>
                    {cell.off.length > 0 ? (
                      <span
                        className={cn(
                          "mt-auto inline-flex w-fit items-center gap-1 px-1 text-[12px] tabular-nums text-muted-foreground",
                          !inMonth && "opacity-60",
                        )}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-success" />
                        {cell.off.length}
                        <span className="hidden sm:inline">off</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </Panel>

        <div className="relative min-h-0">
          <div className="flex flex-col gap-4 xl:absolute xl:inset-0">
            <Panel
              className="flex min-h-0 shrink-0 flex-col xl:max-h-[48%]"
              title={`${LONG_DAYS[parseYmd(selected).getDay()]}, ${fmtDate(selected)}`}
              description={
                sel.events.some((e) => e.kind !== "event")
                  ? "Holiday"
                  : selected === today
                    ? "Today"
                    : undefined
              }
              bodyClassName="min-h-0 flex-1 space-y-4 overflow-y-auto"
            >
              {sel.events.length === 0 && sel.off.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nothing on the calendar for this day.
                </p>
              ) : null}
              {sel.events.length > 0 ? (
                <ul className="divide-y border-y">
                  {sel.events.map((e) => (
                    <li key={e.id} className="flex items-start gap-3 py-2.5">
                      <span
                        className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", KIND[e.kind].dot)}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{e.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {KIND[e.kind].label}
                          {e.date !== e.endDate ? `, ${rangeLabel(e.date, e.endDate)}` : ""}
                          {e.time ? `, ${e.time}` : ""}
                          {e.deductsLeave ? ", deducts annual leave" : ""}
                        </p>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3" /> {sitesLabel(e.branchIds)}
                        </p>
                        {e.note ? <p className="mt-1 text-xs">{e.note}</p> : null}
                      </div>
                      {e.kind !== "national" ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-muted-foreground"
                          aria-label={`Delete ${e.name}`}
                          onClick={() => setToDelete(e)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {sel.off.length > 0 ? (
                <div>
                  <p className="mb-2 text-sm font-semibold">
                    Off This Day{" "}
                    <span className="font-normal text-muted-foreground">({sel.off.length})</span>
                  </p>
                  <ul>
                    {sel.off.map((o) => {
                      const e = employeeById(o.employeeId);
                      if (!e) return null;
                      return (
                        <li
                          key={o.requestId}
                          className="flex h-10 items-center gap-2.5"
                          title={`${entityById(e.entityId)?.legalName ?? ""}, ${rangeLabel(o.startDate, o.endDate)}`}
                        >
                          <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={24} />
                          <span className="min-w-0 flex-1 truncate text-sm">{e.fullName}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            <PolicyLabel policyId={o.policyId} />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </Panel>

            <Panel
              title={`This month, ${monthTitle(month)}`}
              className="flex min-h-[20rem] flex-1 flex-col xl:min-h-0"
              bodyClassName="flex min-h-0 flex-1 flex-col p-0"
            >
              <div className="shrink-0 px-4 py-3">
                <Segmented
                  className="flex w-full [&>*]:flex-1 [&>*]:justify-center [&>*]:px-2"
                  variant="pill"
                  value={side}
                  onChange={setSide}
                  options={[
                    { value: "off", label: "Time off", count: offMonth.length },
                    { value: "birthdays", label: "Birthdays", count: birthdays.length },
                    { value: "all", label: "Events" },
                  ]}
                />
              </div>
              {side === "off" ? (
                offMonth.length === 0 ? (
                  <p className="px-6 py-4 text-sm text-muted-foreground">
                    Nobody is off this month.
                  </p>
                ) : (
                  <ul className="min-h-0 flex-1 divide-y overflow-y-auto border-t">
                    {offMonth.map((o) => {
                      const e = employeeById(o.employeeId)!;
                      return (
                        <li key={o.requestId}>
                          <button
                            type="button"
                            onClick={() =>
                              setSelected(o.startDate < `${month}-01` ? `${month}-01` : o.startDate)
                            }
                            className="flex w-full cursor-pointer items-center gap-2.5 px-6 py-2.5 text-left hover:bg-accent/50"
                          >
                            <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={24} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm">{e.fullName}</span>
                              <span className="block text-xs text-muted-foreground">
                                <PolicyLabel policyId={o.policyId} />
                              </span>
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground tabular">
                              {rangeLabel(o.startDate, o.endDate)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )
              ) : null}
              {side === "birthdays" ? (
                birthdays.length === 0 ? (
                  <p className="px-6 py-4 text-sm text-muted-foreground">
                    No birthdays this month.
                  </p>
                ) : (
                  <ul className="min-h-0 flex-1 divide-y overflow-y-auto border-t">
                    {birthdays.map((b) => (
                      <li key={b.e.id}>
                        <button
                          type="button"
                          onClick={() => setSelected(b.date)}
                          className="flex w-full cursor-pointer items-center gap-2.5 px-6 py-2.5 text-left hover:bg-accent/50"
                        >
                          <span className="w-12 shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                            {fmtDayMonth(b.date)}
                          </span>
                          <PersonAvatar
                            id={b.e.id}
                            name={b.e.fullName}
                            hue={b.e.avatarHue}
                            size={24}
                          />
                          <span className="min-w-0 flex-1 truncate text-sm">{b.e.fullName}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {b.date === today ? "Today" : `Turns ${b.age}`}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              ) : null}
              {side === "all" ? (
                allMonth.length === 0 ? (
                  <p className="px-6 py-4 text-sm text-muted-foreground">
                    No holidays, events or birthdays this month.
                  </p>
                ) : (
                  <ul className="min-h-0 flex-1 divide-y overflow-y-auto border-t">
                    {allMonth.map((x) => (
                      <li key={x.key}>
                        <button
                          type="button"
                          onClick={() =>
                            setSelected(x.date < `${month}-01` ? `${month}-01` : x.date)
                          }
                          className="flex w-full cursor-pointer items-center gap-3 px-6 py-2.5 text-left hover:bg-accent/50"
                        >
                          <span className="w-12 shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                            {fmtDayMonth(x.date)}
                          </span>
                          <span className={cn("h-2 w-2 shrink-0 rounded-full", x.dot)} />
                          <span className="min-w-0 flex-1 truncate text-sm">
                            {titleNode(x.label)}
                          </span>
                          {x.extra ? (
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {x.extra}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              ) : null}
            </Panel>
          </div>
        </div>
      </div>

      <EventDialog
        open={eventOpen}
        onOpenChange={onEventOpenChange}
        defaultDate={selected}
        sites={sites}
        onCreated={(ev) => {
          setMonth(ev.date.slice(0, 7));
          setSelected(ev.date);
        }}
      />
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {toDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete && toDelete.kind !== "event"
                ? "The day becomes a normal workday again on the roster and in attendance for the affected sites."
                : "The event is removed from everyone's calendar."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
              disabled={del.pending}
            >
              {del.pending ? <Loader2 className="animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

type NewKind = "event" | "company-holiday" | "collective";

function EventDialog({
  open,
  onOpenChange,
  defaultDate,
  sites,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultDate: string;
  sites: { id: string; name: string }[];
  onCreated: (ev: CalendarEvent) => void;
}) {
  const session = useSession();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<NewKind>("event");
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [deducts, setDeducts] = useState(true);
  const [notify, setNotify] = useState(false);
  const [start, setStart] = useState(defaultDate);
  const [end, setEnd] = useState(defaultDate);
  const [allSites, setAllSites] = useState(true);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(createEvent);
  useEffect(() => {
    if (open) {
      setName("");
      setKind("event");
      setAllDay(true);
      setStartTime("09:00");
      setEndTime("11:00");
      setDeducts(true);
      setNotify(false);
      setStart(defaultDate);
      setEnd(defaultDate);
      setAllSites(true);
      setPicked(new Set());
      setNote("");
      setError(null);
    }
  }, [open, defaultDate]);

  const submit = async () => {
    if (!allSites && picked.size === 0)
      return setError("Pick at least one site, or choose all sites.");
    if (kind === "event" && !allDay && endTime <= startTime)
      return setError("The end time must be after the start time.");
    try {
      const ev = await m.run(
        {
          name,
          kind,
          date: start,
          endDate: end < start ? start : end,
          branchIds: allSites ? null : [...picked],
          note,
          deductsLeave: kind === "collective" ? deducts : undefined,
          time: kind === "event" && !allDay ? `${startTime}–${endTime}` : undefined,
        },
        session.employee.id,
      );
      toast.success(
        notify
          ? `${ev.name} added and employees notified by email`
          : `${ev.name} added to the calendar`,
      );
      onCreated(ev);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add to the calendar</DialogTitle>
          <DialogDescription>
            A company holiday or collective leave is a day off on the roster. An event only shows on
            the calendar.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="ev-name">Name</Label>
            <Input
              id="ev-name"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="For example: quarterly town hall"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as NewKind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="event">Company event</SelectItem>
                <SelectItem value="company-holiday">Company holiday (day off)</SelectItem>
                <SelectItem value="collective">Collective leave (cuti bersama)</SelectItem>
              </SelectContent>
            </Select>
            {kind === "collective" ? (
              <label className="mt-2 flex items-start gap-2 text-sm">
                <Checkbox
                  checked={deducts}
                  onCheckedChange={(v) => setDeducts(v === true)}
                  className="mt-0.5"
                />
                <span>
                  Deduct annual leave
                  <span className="block text-xs text-muted-foreground">
                    Each day off takes one day from the employee's annual leave. Without enough
                    balance the day is still given.
                  </span>
                </span>
              </label>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Starts</Label>
              <DateField
                value={start}
                onChange={(d) => {
                  setStart(d);
                  if (end < d) setEnd(d);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Ends</Label>
              <DateField value={end} onChange={setEnd} min={start} />
            </div>
          </div>
          {kind === "event" ? (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={allDay} onCheckedChange={(v) => setAllDay(v === true)} /> All Day
              </label>
              {!allDay ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-from">From</Label>
                    <Input
                      id="ev-from"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-to">Until</Label>
                    <Input
                      id="ev-to"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="space-y-2">
            <Label>Sites</Label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={allSites} onCheckedChange={(v) => setAllSites(v === true)} /> All
              Sites
            </label>
            {!allSites ? (
              <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded-md border p-2.5 sm:grid-cols-2">
                {sites.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={picked.has(s.id)}
                      onCheckedChange={(v) =>
                        setPicked((prev) => {
                          const next = new Set(prev);
                          if (v === true) next.add(s.id);
                          else next.delete(s.id);
                          return next;
                        })
                      }
                    />
                    <span className="truncate">{s.name}</span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-note">Note</Label>
            <Textarea
              id="ev-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional, shown on the day"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={notify} onCheckedChange={(v) => setNotify(v === true)} /> Email the
            Employees It Applies to
          </label>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            {kind === "event"
              ? "Add event"
              : kind === "collective"
                ? "Add collective leave"
                : "Add holiday"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
