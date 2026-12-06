import { useEffect, useMemo, useState } from "react";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Panel, LoadingBlock } from "@/components/app/page";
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
import { DateField, FilterSelect, useErrorToast } from "@/components/time/shared";
import { PolicyLabel } from "@/components/time/time-off/views";
import { RequestTimeOffDialog } from "@/components/time/time-off/dialogs";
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
import { branches, branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { addDays, day, monthEnd, monthKey, parseYmd, ymd } from "@/mocks/dates";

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

export function CalendarPage({
  requestOpen,
  onRequestOpenChange,
  eventOpen,
  onEventOpenChange,
}: {
  requestOpen: boolean;
  onRequestOpenChange: (o: boolean) => void;
  eventOpen: boolean;
  onEventOpenChange: (o: boolean) => void;
}) {
  const scope = useScope();
  const [month, setMonth] = useState(monthKey(0));
  const [selected, setSelected] = useState(day(0));
  const [site, setSite] = useState("all");
  const [layers, setLayers] = useState<Set<Layer>>(() => new Set(LAYERS.map((l) => l.value)));
  const [toDelete, setToDelete] = useState<CalendarEvent | null>(null);
  const del = useMutation(deleteEvent);
  const onError = useErrorToast();

  const sites = useMemo(
    () => branches.filter((b) => scope.entityIds.includes(b.entityId)),
    [scope],
  );
  useEffect(() => {
    if (site !== "all" && !sites.some((s) => s.id === site)) setSite("all");
  }, [sites, site]);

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

  const monthStats = useMemo(() => {
    const inMonth = (d: string) => d.startsWith(month);
    const holidays = new Set<string>();
    let companyEvents = 0;
    for (const e of events) {
      if (e.kind === "event" && (inMonth(e.date) || inMonth(e.endDate))) companyEvents++;
      if (e.kind !== "event")
        for (const d of days) if (inMonth(d) && d >= e.date && d <= e.endDate) holidays.add(d);
    }
    const personDays = off.reduce((n, o) => n + o.dates.filter(inMonth).length, 0);
    return { holidays: holidays.size, companyEvents, personDays };
  }, [events, off, days, month]);

  const today = day(0);
  const sel = byDay.get(selected) ?? {
    events: (data?.events ?? []).filter((e) => selected >= e.date && selected <= e.endDate),
    off: [],
  };
  const monthList = useMemo(
    () => events.filter((e) => e.endDate >= `${month}-01` && e.date <= monthEnd(month)),
    [events, month],
  );

  const go = (n: number) => {
    const next = shiftMonth(month, n);
    setMonth(next);
    setSelected(next === monthKey(0) ? today : `${next}-01`);
  };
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
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => go(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" aria-label="Next month" onClick={() => go(1)}>
            <ChevronRight />
          </Button>
        </div>
        <h2 className="min-w-[9.5rem] text-lg font-semibold">{monthTitle(month)}</h2>
        <Button
          variant="outline"
          size="sm"
          disabled={month === monthKey(0) && selected === today}
          onClick={() => {
            setMonth(monthKey(0));
            setSelected(today);
          }}
        >
          Today
        </Button>
        <div className="ml-auto w-full sm:w-56">
          <FilterSelect
            value={site}
            onChange={setSite}
            allLabel="All sites"
            options={sites.map((s) => ({ value: s.id, label: s.name }))}
            className="w-full"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {LAYERS.map((l) => {
          const on = layers.has(l.value);
          return (
            <button
              key={l.value}
              type="button"
              aria-pressed={on}
              onClick={() => toggleLayer(l.value)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                on
                  ? "bg-card text-foreground shadow-sm"
                  : "border-dashed bg-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", on ? l.dot : "bg-muted-foreground/40")} />
              {l.label}
            </button>
          );
        })}
        <span className="ml-auto hidden text-xs text-muted-foreground md:inline">
          {plural(monthStats.holidays, "day")} off for holidays,{" "}
          {plural(monthStats.companyEvents, "company event")},{" "}
          {plural(monthStats.personDays, "person-day")} of time off
        </span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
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
                      holiday && inMonth && "bg-danger-soft/40",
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
                            "truncate rounded px-1.5 py-0.5 text-[11px] font-medium leading-tight",
                            KIND[e.kind].pill,
                            !inMonth && "opacity-60",
                          )}
                          title={e.name}
                        >
                          {e.name}
                        </span>
                      ))}
                      {more > 0 ? (
                        <span className="px-1 text-[11px] text-muted-foreground">{more} more</span>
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
                          "mt-auto inline-flex w-fit items-center gap-1 rounded-full bg-success-soft px-1.5 py-px text-[10px] font-semibold tabular-nums text-success sm:text-[11px]",
                          !inMonth && "opacity-60",
                        )}
                      >
                        <Users className="hidden h-3 w-3 sm:block" />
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

        <div className="space-y-4">
          <Panel
            title={`${LONG_DAYS[parseYmd(selected).getDay()]}, ${fmtDate(selected)}`}
            description={
              sel.events.some((e) => e.kind !== "event")
                ? "Holiday"
                : selected === today
                  ? "Today"
                  : undefined
            }
            actions={
              <Button size="sm" variant="outline" onClick={() => onRequestOpenChange(true)}>
                <Plus /> Time off
              </Button>
            }
            bodyClassName="space-y-4"
          >
            {sel.events.length === 0 && sel.off.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing on the calendar for this day.</p>
            ) : null}
            {sel.events.length > 0 ? (
              <ul className="space-y-2">
                {sel.events.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 rounded-lg border p-3">
                    <span
                      className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", KIND[e.kind].dot)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{e.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {KIND[e.kind].label}
                        {e.date !== e.endDate ? `, ${rangeLabel(e.date, e.endDate)}` : ""}
                        {e.deductsLeave ? ", deducts annual leave" : ""}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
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
                  Off this day{" "}
                  <span className="font-normal text-muted-foreground">({sel.off.length})</span>
                </p>
                <ul className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                  {sel.off.map((o) => {
                    const e = employeeById(o.employeeId);
                    if (!e) return null;
                    return (
                      <li key={o.requestId} className="flex items-center gap-2.5">
                        <PersonAvatar name={e.fullName} hue={e.avatarHue} size={28} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{e.fullName}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {branchById(e.branchId)?.name}
                          </p>
                        </div>
                        <div className="shrink-0 text-right text-xs">
                          <PolicyLabel policyId={o.policyId} />
                          <p className="text-muted-foreground">
                            {rangeLabel(o.startDate, o.endDate)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </Panel>

          <Panel
            title={`In ${monthTitle(month).split(" ")[0]}`}
            actions={
              <Button size="sm" variant="ghost" onClick={() => onEventOpenChange(true)}>
                <CalendarPlus /> Add event
              </Button>
            }
            bodyClassName="p-0"
          >
            {monthList.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">
                No holidays or events this month.
              </p>
            ) : (
              <ul className="divide-y">
                {monthList.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(e.date < `${month}-01` ? `${month}-01` : e.date)}
                      className="flex w-full cursor-pointer items-center gap-3 px-5 py-2.5 text-left hover:bg-accent/50"
                    >
                      <span className="w-12 shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                        {fmtDayMonth(e.date)}
                      </span>
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", KIND[e.kind].dot)} />
                      <span className="min-w-0 flex-1 truncate text-sm">{e.name}</span>
                      {e.date !== e.endDate ? (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {plural(
                            Math.round(
                              (parseYmd(e.endDate).getTime() - parseYmd(e.date).getTime()) /
                                86400000,
                            ) + 1,
                            "day",
                          )}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <RequestTimeOffDialog
        open={requestOpen}
        onOpenChange={onRequestOpenChange}
        defaultDate={selected >= today ? selected : undefined}
      />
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
  const [kind, setKind] = useState<"event" | "company-holiday">("event");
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
    try {
      const ev = await m.run(
        {
          name,
          kind,
          date: start,
          endDate: end < start ? start : end,
          branchIds: allSites ? null : [...picked],
          note,
        },
        session.employee.id,
      );
      toast.success(`${ev.name} added to the calendar`);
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
            Company holidays are days off on the roster and aren't counted as absence. Events show
            on the calendar only.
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
            <Select value={kind} onValueChange={(v) => setKind(v as "event" | "company-holiday")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="event">Company event</SelectItem>
                <SelectItem value="company-holiday">Company holiday (day off)</SelectItem>
              </SelectContent>
            </Select>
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
          <div className="space-y-2">
            <Label>Sites</Label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={allSites} onCheckedChange={(v) => setAllSites(v === true)} /> All
              sites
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
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            Add to calendar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
