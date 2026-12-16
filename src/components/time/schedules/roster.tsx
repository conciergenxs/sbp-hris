import { useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { toast } from "sonner";
import { Panel, LoadingBlock, EmptyState, Segmented } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateField, FilterSelect, ShiftChip } from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDayMonth, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { assignShift, getRoster, listShifts, type RosterRow, type Shift } from "@/lib/api/time";
import { branches, departments } from "@/mocks/data/company";
import { activeSchedules, SCHEDULES, employeeById } from "@/mocks/data/employees";
import { addDays, day, parseYmd, weekStart, ymd } from "@/mocks/dates";
import { calendarEvents } from "@/mocks/time/holidays";
import { titleNode } from "@/lib/title-case";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PAGE = 30;

export function RosterView({
  assignOpen,
  onAssignOpenChange,
}: {
  assignOpen: boolean;
  onAssignOpenChange: (o: boolean) => void;
}) {
  const session = useSession();
  const scope = useScope();
  const sites = branches.filter((b) => scope.entityIds.includes(b.entityId));
  const [site, setSite] = useState(
    sites.find((b) => b.id === "br-cikupa")?.id ?? sites[0]?.id ?? "br-asemka",
  );
  const [from, setFrom] = useState(ymd(weekStart()));
  // Talenta's period filter: one week or two weeks at a time.
  const [span, setSpan] = useState<"7" | "14">("7");
  const days = Number(span);
  const [dept, setDept] = useState("all");
  const [pattern, setPattern] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (!sites.some((b) => b.id === site) && sites[0]) setSite(sites[0].id);
  }, [sites, site]);
  const { data, loading } = useApi(() => getRoster(site, from, days), [site, from, days]);
  const { data: shiftList } = useApi(listShifts, []);
  const assign = useMutation(assignShift);
  const activeShifts = (shiftList ?? []).filter((s) => s.active && s.kind !== "holiday");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.rows ?? []).filter((r) => {
      const e = employeeById(r.employeeId);
      if (!e || !scope.visibleEmployee(e)) return false;
      if (dept !== "all" && r.departmentId !== dept) return false;
      if (pattern !== "all" && r.scheduleId !== pattern) return false;
      if (needle && !`${e.fullName} ${e.employeeId}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [data, scope, dept, pattern, q]);
  useEffect(() => setPage(0), [site, dept, pattern, q]);
  const pageRows = rows.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));

  const coverage = useMemo(() => {
    const dates = data?.dates ?? [];
    return dates.map((d, i) => {
      const counts: Record<string, number> = {};
      for (const r of rows) {
        const c = r.cells[i]!;
        if (c.timeOff) continue;
        counts[c.code] = (counts[c.code] ?? 0) + 1;
      }
      return { date: d, counts };
    });
  }, [data, rows]);
  const codesInUse = useMemo(() => {
    const set = new Set<string>();
    coverage.forEach((c) => Object.keys(c.counts).forEach((k) => set.add(k)));
    return [...set].filter((c) => c !== "OFF" && c !== "HOL").sort();
  }, [coverage]);

  const setCell = async (employeeId: string, date: string, code: string) => {
    try {
      await assign.run([employeeId], [date], code, session.employee.id);
      toast.success(`Shift updated for ${employeeById(employeeId)?.firstName}, ${fmtDate(date)}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    }
  };

  const weekLabel = `${fmtDayMonth(from)} to ${fmtDate(ymd(addDays(parseYmd(from), days - 1)))}`;
  const holidayFor = (d: string) =>
    calendarEvents.find(
      (e) =>
        e.kind !== "event" &&
        d >= e.date &&
        d <= e.endDate &&
        (!e.branchIds || e.branchIds.includes(site)),
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          value={site}
          onChange={(v) => v !== "all" && setSite(v)}
          allLabel="Pick a site"
          options={sites.map((b) => ({ value: b.id, label: b.name }))}
        />
        <div className="inline-flex items-center rounded-md border bg-card shadow-sm">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-r-none"
            onClick={() => setFrom(ymd(addDays(parseYmd(from), -days)))}
            aria-label="Previous week"
          >
            <ChevronLeft />
          </Button>
          <WeekPicker from={from} onChange={setFrom} label={weekLabel} />
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-l-none"
            onClick={() => setFrom(ymd(addDays(parseYmd(from), days)))}
            aria-label="Next week"
          >
            <ChevronRight />
          </Button>
        </div>
        <Segmented
          variant="pill"
          value={span}
          onChange={setSpan}
          options={[
            { value: "7", label: "1 week" },
            { value: "14", label: "2 weeks" },
          ]}
        />
        {from !== ymd(weekStart()) ? (
          <Button variant="ghost" size="sm" onClick={() => setFrom(ymd(weekStart()))}>
            This week
          </Button>
        ) : null}
        <FilterSelect
          value={dept}
          onChange={setDept}
          allLabel="All departments"
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
        />
        <FilterSelect
          value={pattern}
          onChange={setPattern}
          allLabel="All schedules"
          options={activeSchedules().map((s) => ({ value: s.id, label: s.name }))}
        />
        <div className="relative w-full sm:ml-auto sm:w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search employees"
            className="h-9 pl-8"
          />
        </div>
      </div>

      <Panel flush>
        {loading && !data ? (
          <LoadingBlock />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No employees match"
            description="Try another site, department or schedule."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="sticky left-0 z-10 w-56 bg-card px-4 py-2 text-left align-bottom font-medium">
                    Employee
                  </th>
                  {data!.dates.map((d) => {
                    const dt = parseYmd(d);
                    const hol = holidayFor(d);
                    return (
                      <th
                        key={d}
                        className={cn(
                          "px-2 py-2 text-left align-bottom font-medium",
                          d === day(0) && "text-primary",
                        )}
                      >
                        <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                          {DOW[dt.getDay()]}
                          <span
                            className={cn(
                              "text-sm font-semibold",
                              d === day(0) ? "text-primary" : "text-foreground",
                            )}
                          >
                            {dt.getDate()}
                          </span>
                        </span>
                        {hol ? (
                          <span
                            className="block max-w-[7rem] truncate text-[12px] font-normal text-danger"
                            title={hol.name}
                          >
                            {hol.name}
                          </span>
                        ) : null}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <RosterLine
                    key={r.employeeId}
                    row={r}
                    shifts={activeShifts}
                    onSet={setCell}
                    busy={assign.pending}
                  />
                ))}
              </tbody>
              <tfoot>
                {codesInUse.map((code) => (
                  <tr key={code} className="border-t bg-muted/30 text-xs">
                    <td className="sticky left-0 z-10 bg-muted px-4 py-1.5">
                      <span className="inline-flex items-center gap-2 whitespace-nowrap text-muted-foreground">
                        On shift <ShiftChip code={code} small showTime={false} />
                      </span>
                    </td>
                    {coverage.map((c) => (
                      <td key={c.date} className="px-2 py-1.5 tabular text-muted-foreground">
                        {c.counts[code] ? (
                          <span className="font-semibold text-foreground">{c.counts[code]}</span>
                        ) : (
                          "-"
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
          <span>{num(rows.length)} employees</span>
          {pages > 1 ? (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft />
              </Button>
              <span className="px-2 tabular">
                Page {page + 1} of {pages}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={page >= pages - 1}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Next page"
              >
                <ChevronRight />
              </Button>
            </div>
          ) : null}
        </div>
      </Panel>

      <AssignDialog
        open={assignOpen}
        onOpenChange={onAssignOpenChange}
        site={site}
        rows={rows}
        shifts={activeShifts}
      />
    </div>
  );
}

function RosterLine({
  row,
  shifts,
  onSet,
  busy,
}: {
  row: RosterRow;
  shifts: Shift[];
  onSet: (emp: string, date: string, code: string) => void;
  busy: boolean;
}) {
  const e = employeeById(row.employeeId)!;
  return (
    <tr className="h-11 border-b last:border-b-0 hover:bg-accent/30">
      <td
        className="sticky left-0 z-10 max-w-56 bg-card px-4 py-1.5"
        title={SCHEDULES.find((s) => s.id === e.scheduleId)?.name}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={28} />
          <span className="truncate font-medium">{e.fullName}</span>
        </div>
      </td>
      {row.cells.map((c) => (
        <RosterCell
          key={c.date}
          employeeId={row.employeeId}
          cell={c}
          shifts={shifts}
          onSet={onSet}
          busy={busy}
        />
      ))}
    </tr>
  );
}

function RosterCell({
  employeeId,
  cell,
  shifts,
  onSet,
  busy,
}: {
  employeeId: string;
  cell: RosterRow["cells"][number];
  shifts: Shift[];
  onSet: (emp: string, date: string, code: string) => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const past = cell.date < day(0);
  const content = (
    <span className="relative inline-flex">
      {cell.timeOff ? (
        <span
          className="inline-flex h-[18px] items-center rounded bg-info-soft px-1.5 text-[12px] font-semibold text-info"
          title="Approved time off"
        >
          {cell.timeOff}
        </span>
      ) : (
        <ShiftChip code={cell.code} small />
      )}
      {cell.overridden ? (
        <span
          className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-primary"
          title="Changed from the pattern"
        />
      ) : null}
    </span>
  );
  if (past) return <td className="px-2 py-1.5 opacity-50">{content}</td>;
  return (
    <td className={cn("px-2 py-1.5", cell.date === day(0) && "bg-magenta-soft/30")}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="cursor-pointer rounded-md px-1 py-0.5 -mx-1 hover:bg-accent"
            aria-label="Change shift"
          >
            {content}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-60 p-1.5" align="start">
          <p className="px-2 pb-1.5 pt-1 text-xs font-medium text-muted-foreground">
            Shift on {fmtDate(cell.date)}
          </p>
          {shifts.map((s) => (
            <button
              key={s.code}
              type="button"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                if (s.code !== cell.code) onSet(employeeId, cell.date, s.code);
              }}
              className={cn(
                "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent",
                s.code === cell.code && "bg-accent",
              )}
            >
              <span className="truncate">{s.name}</span>
              <ShiftChip code={s.code} small showTime={s.kind === "work"} />
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </td>
  );
}

function AssignDialog({
  open,
  onOpenChange,
  site,
  rows,
  shifts,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  site: string;
  rows: RosterRow[];
  shifts: Shift[];
}) {
  const session = useSession();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [from, setFrom] = useState(day(1));
  const [to, setTo] = useState(day(7));
  const [code, setCode] = useState("");
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(assignShift);
  useEffect(() => {
    if (open) {
      setSelected(new Set());
      setFrom(day(1));
      setTo(day(7));
      setCode("");
      setError(null);
      setFilter("");
    }
  }, [open]);
  const list = rows.filter((r) =>
    (employeeById(r.employeeId)?.fullName ?? "").toLowerCase().includes(filter.toLowerCase()),
  );
  const submit = async () => {
    if (!selected.size) return setError("Pick at least one employee.");
    if (!code) return setError("Pick a shift.");
    if (to < from) return setError("The end date must be on or after the start date.");
    const dates: string[] = [];
    for (let d = parseYmd(from); ymd(d) <= to; d = addDays(d, 1)) dates.push(ymd(d));
    try {
      const n = await m.run([...selected], dates, code, session.employee.id);
      toast.success(`${num(n)} shifts assigned`);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign shift</DialogTitle>
          <DialogDescription>
            Overrides the schedule pattern at {branches.find((b) => b.id === site)?.name}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Shift</Label>
            <Select value={code} onValueChange={setCode}>
              <SelectTrigger>
                <SelectValue placeholder="Select shift" />
              </SelectTrigger>
              <SelectContent>
                {shifts.map((s) => (
                  <SelectItem key={s.code} value={s.code}>
                    {s.name}
                    {s.kind === "work" ? `, ${s.start}–${s.end}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>From</Label>
              <DateField value={from} onChange={setFrom} min={day(0)} />
            </div>
            <div className="space-y-1.5">
              <Label>Until</Label>
              <DateField value={to} onChange={setTo} min={from} />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Employees ({selected.size} selected)</Label>
              <button
                type="button"
                className="cursor-pointer text-xs text-primary hover:underline"
                onClick={() => setSelected(new Set(list.map((r) => r.employeeId)))}
              >
                Select All Shown
              </button>
            </div>
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search employees"
              className="h-8"
            />
            <div className="max-h-52 overflow-y-auto rounded-md border">
              {list.map((r) => {
                const e = employeeById(r.employeeId)!;
                return (
                  <label
                    key={r.employeeId}
                    className="flex cursor-pointer items-center gap-2.5 border-b px-3 py-1.5 text-sm last:border-b-0 hover:bg-muted/40"
                  >
                    <Checkbox
                      checked={selected.has(r.employeeId)}
                      onCheckedChange={(v) =>
                        setSelected((s) => {
                          const n = new Set(s);
                          if (v) n.add(r.employeeId);
                          else n.delete(r.employeeId);
                          return n;
                        })
                      }
                    />
                    <span className="truncate">{e.fullName}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{e.employeeId}</span>
                  </label>
                );
              })}
            </div>
          </div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            {selected.size ? `Assign to ${num(selected.size)} employees` : "Assign shift"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The week label doubles as a calendar: pick any day to jump to its week. */
function WeekPicker({
  from,
  onChange,
  label,
}: {
  from: string;
  onChange: (monday: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const toMonday = (d: Date) => {
    const x = new Date(d);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return ymd(x);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Pick a week"
          className="inline-flex h-9 cursor-pointer items-center gap-2 border-x px-3 text-sm font-medium hover:bg-accent data-[state=open]:bg-accent"
        >
          <CalendarRange className="h-4 w-4 text-muted-foreground" />
          {titleNode(label)}
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="range"
          captionLayout="dropdown"
          weekStartsOn={1}
          selected={{ from: parseYmd(from), to: addDays(parseYmd(from), 6) }}
          defaultMonth={parseYmd(from)}
          onDayClick={(d) => {
            onChange(toMonday(d));
            setOpen(false);
          }}
        />
        <div className="flex items-center justify-between border-t px-3 py-2">
          <span className="text-xs text-muted-foreground">Pick any day of the week</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => {
              onChange(ymd(weekStart()));
              setOpen(false);
            }}
          >
            This week
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
