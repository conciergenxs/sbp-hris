/**
 * Schedule patterns (Time › Schedules › Settings): the weekly cycles
 * employees follow. HR adds patterns and edits them; an edit to the cycle
 * takes an effective date, so days already worked keep the cycle they were
 * worked on.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CalendarClock, Check, ChevronDown, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { SheetActions } from "@/components/app/sheet-actions";
import { Banner, Section } from "@/components/time/detail-sheet";
import { DateField } from "@/components/time/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  cancelPatternChange,
  createPattern,
  listPatterns,
  setPatternActive,
  updatePattern,
  type PatternRow,
  type PatternVersion,
} from "@/lib/api/time-scheduler";
import { listShifts } from "@/lib/api/time";
import { branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  anchorFor,
  cycleWeek,
  mondayOf,
  shiftByCode,
  shiftWorkMinutes,
  versionOn,
} from "@/mocks/time/shifts";
import { day } from "@/mocks/dates";
import { fmtDate, fmtDuration, num } from "@/lib/format";
import { titleCase } from "@/lib/title-case";
import { cn } from "@/lib/utils";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const OFF = "OFF";
const DOW_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const cycleLabel = (weeks: number) => (weeks === 1 ? "Same every week" : `${weeks}-week rotation`);

/** Work time in one week of a cycle. */
const weekMinutes = (w: string[]) =>
  w.reduce((sum, c) => {
    const s = shiftByCode(c);
    return sum + (s?.kind === "work" ? shiftWorkMinutes(s) : 0);
  }, 0);

// ── List ───────────────────────────────────────────────────────────────────

/** "Mon–Fri" for a run of days. */
const dayRun = (from: number, to: number) => (from === to ? DOW[from]! : `${DOW[from]}–${DOW[to]}`);
const shortName = (code: string) => (shiftByCode(code)?.name ?? code).replace(/ shift$/i, "");

/** One week in words: "Mon–Fri Normal" or "Mon–Fri Morning, Sat Normal". */
function weekInWords(w: string[]): string {
  const parts: string[] = [];
  let i = 0;
  while (i < 7) {
    if (w[i] === OFF) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < 7 && w[j + 1] === w[i]) j++;
    parts.push(`${dayRun(i, j)} ${shortName(w[i]!)}`);
    i = j + 1;
  }
  return parts.join(", ") || "All days off";
}

/** The whole cycle in words, for one table cell. */
function cycleInWords(weeks: string[][]): string {
  if (weeks.length === 1) return weekInWords(weeks[0]!);
  const single = weeks.map((w) => [...new Set(w.filter((c) => c !== OFF))]);
  const days = weeks.map((w) => w.map((c) => c !== OFF).join());
  if (single.every((x) => x.length === 1) && new Set(days).size === 1)
    return single.map((x) => shortName(x[0]!)).join(" → ");
  return weeks.map((w, i) => `Week ${i + 1}: ${weekInWords(w)}`).join("; ");
}

/** A row of seven colour blocks, one per day. */
function WeekStrip({ weeks }: { weeks: string[][] }) {
  return (
    <span className="inline-flex flex-col gap-0.5">
      {weeks.map((w, wi) => (
        <span key={wi} className="inline-flex gap-0.5">
          {w.map((c, d) => {
            const s = shiftByCode(c);
            const work = s?.kind === "work";
            return (
              <span
                key={d}
                title={`${weeks.length > 1 ? `Week ${wi + 1}, ` : ""}${DOW[d]}: ${work ? s!.name : "Off"}`}
                className={cn("h-2.5 w-3.5 rounded-[3px]", !work && "bg-muted")}
                style={work ? { backgroundColor: s!.color } : undefined}
              />
            );
          })}
        </span>
      ))}
    </span>
  );
}

export function PatternsView({
  newOpen,
  onNewOpenChange,
}: {
  newOpen: boolean;
  onNewOpenChange: (o: boolean) => void;
}) {
  const { data, loading } = useApi(listPatterns, []);
  const toggle = useMutation(setPatternActive);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<PatternRow | null>(null);
  const rows = useMemo(
    () => [...(data ?? [])].sort((a, b) => Number(b.active) - Number(a.active)),
    [data],
  );
  const open = data?.find((p) => p.id === openId);

  const columns: Column<PatternRow>[] = [
    {
      key: "name",
      header: "Pattern",
      cell: (p) => (
        <span className="inline-flex items-center gap-2">
          <span className="font-medium">{p.name}</span>
          {p.isDefault ? <StatusBadge tone="neutral">Default</StatusBadge> : null}
          {p.next ? (
            <StatusBadge tone="warning">{`Changes ${fmtDate(p.next.from)}`}</StatusBadge>
          ) : null}
        </span>
      ),
      sort: (p) => p.name,
    },
    {
      key: "days",
      header: "Days",
      icon: null,
      cell: (p) => (
        <span className="inline-flex items-center gap-3">
          <WeekStrip weeks={p.current.weeks} />
          <span className="truncate text-muted-foreground" title={cycleInWords(p.current.weeks)}>
            {cycleInWords(p.current.weeks)}
          </span>
        </span>
      ),
      maxWidth: 420,
    },
    {
      key: "week",
      header: "Work week",
      cell: (p) => (
        <span className="tabular">
          {p.workWeek} days, {weekHours(p.current.weeks)}
        </span>
      ),
      sort: (p) => weekMinutes(p.current.weeks[0]!),
    },
    {
      key: "employees",
      header: "Employees",
      cell: (p) =>
        p.employees ? (
          <span
            className="tabular"
            title={p.sites.map((x) => branchById(x.branchId)?.name).join(", ")}
          >
            {num(p.employees)}
          </span>
        ) : (
          <span className="text-muted-foreground">None yet</span>
        ),
      sort: (p) => p.employees,
    },
    {
      key: "active",
      header: "Active",
      cell: (p) =>
        p.isDefault ? (
          <span className="text-muted-foreground">Default</span>
        ) : (
          <span onClick={(e) => e.stopPropagation()}>
            <Switch
              checked={p.active}
              disabled={toggle.pending}
              onCheckedChange={async (v) => {
                try {
                  await toggle.run(p.id, v);
                  toast.success(v ? `${p.name} activated` : `${p.name} deactivated`);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Something went wrong");
                }
              }}
              aria-label={`Toggle ${p.name}`}
            />
          </span>
        ),
    },
  ];

  if (loading && !data) return <LoadingBlock />;
  return (
    <>
      <DataTable
        layout="detached"
        rows={rows}
        loading={loading}
        columns={columns}
        rowKey={(p) => p.id}
        onRowClick={(p) => setOpenId(p.id)}
        pageSize={50}
        hidePager
      />
      <PatternSheet p={open} onClose={() => setOpenId(null)} onEdit={(p) => setEditing(p)} />
      <PatternDialog
        open={newOpen || !!editing}
        pattern={editing}
        onClose={() => {
          onNewOpenChange(false);
          setEditing(null);
        }}
        onCreated={(id) => setOpenId(id)}
      />
    </>
  );
}

/** Hours a week, as a range when the weeks of a rotation differ. */
const weekHours = (weeks: string[][]) => {
  const m = weeks.map(weekMinutes);
  const lo = Math.min(...m);
  const hi = Math.max(...m);
  return lo === hi ? fmtDuration(lo) : `${fmtDuration(lo)}–${fmtDuration(hi)}`;
};

/** One day's shift, short enough for a 7-column grid. */
function DayChip({ code }: { code: string }) {
  const s = shiftByCode(code);
  if (!s || s.kind !== "work") return <span className="text-xs text-muted-foreground">Off</span>;
  return (
    <span
      className="flex min-w-0 items-center gap-1.5 text-xs"
      title={`${s.name}, ${s.start}–${s.end}`}
    >
      <span
        aria-hidden
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: s.color }}
      />
      <span className="truncate">{s.name.replace(/ shift$/i, "")}</span>
    </span>
  );
}

/** The cycle as a week-by-day table of shifts. */
function CycleGrid({ weeks, className }: { weeks: string[][]; className?: string }) {
  const many = weeks.length > 1;
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full min-w-[480px] table-fixed text-xs">
        <thead>
          <tr className="text-muted-foreground">
            {many ? <th className="w-16 pb-2 text-left font-medium" /> : null}
            {DOW.map((d) => (
              <th key={d} className="pb-2 text-left font-medium">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, i) => (
            <tr key={i}>
              {many ? (
                <td className="py-1 pr-2 text-muted-foreground">{titleCase(`Week ${i + 1}`)}</td>
              ) : null}
              {w.map((c, d) => (
                <td key={d} className="py-1 pr-2">
                  <DayChip code={c} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Detail ─────────────────────────────────────────────────────────────────

function PatternSheet({
  p,
  onClose,
  onEdit,
}: {
  p?: PatternRow;
  onClose: () => void;
  onEdit: (p: PatternRow) => void;
}) {
  const toggle = useMutation(setPatternActive);
  const cancel = useMutation(cancelPatternChange);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    }
  };
  const history = p ? [...p.versions].reverse() : [];

  return (
    <Sheet open={!!p} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        {p ? (
          <>
            <SheetHeader className="space-y-1.5 border-b px-6 pb-4 pt-5 text-left">
              <div className="flex flex-wrap items-center gap-2 pr-10">
                <SheetTitle className="text-lg">{p.name}</SheetTitle>
                {p.isDefault ? <StatusBadge tone="neutral">Default</StatusBadge> : null}
                {p.active ? (
                  <StatusBadge tone="success">Active</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Inactive</StatusBadge>
                )}
              </div>
              <SheetDescription>{p.description || "No description"}</SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <dl className="grid grid-cols-3 divide-x rounded-xl border text-sm">
                <Fact label="Cycle" value={cycleLabel(p.current.weeks.length)} />
                <Fact
                  label="Work week"
                  value={
                    <>
                      {p.workWeek} days
                      <span className="block text-[12px] font-normal text-muted-foreground">
                        {weekHours(p.current.weeks)} a week
                      </span>
                    </>
                  }
                />
                <Fact
                  label="Public holidays"
                  value={p.current.observesHolidays ? "Day off" : "Worked as usual"}
                />
              </dl>

              <Section title="Cycle" aside={`Since ${fmtDate(p.current.from)}`}>
                <div className="rounded-xl border px-4 py-3">
                  <CycleGrid weeks={p.current.weeks} />
                </div>
                {p.current.weeks.length > 1 ? (
                  <p className="mt-2 text-[13px] text-muted-foreground">
                    Everyone on it moves to the next week of the cycle each Monday, then back to
                    week 1.
                  </p>
                ) : null}
              </Section>

              {p.next ? (
                <Section title="Upcoming change">
                  <div className="space-y-3 rounded-xl border border-warning/40 bg-warning-soft/40 px-4 py-3">
                    <p className="flex items-start gap-2 text-sm">
                      <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        From <span className="font-medium">{fmtDate(p.next.from)}</span>
                        {p.next.observesHolidays !== p.current.observesHolidays
                          ? p.next.observesHolidays
                            ? ", public holidays become days off"
                            : ", public holidays are worked as usual"
                          : ""}
                        . Until then everyone keeps the cycle above.
                        {p.next.note ? (
                          <span className="block text-muted-foreground">“{p.next.note}”</span>
                        ) : null}
                      </span>
                    </p>
                    <CycleGrid weeks={p.next.weeks} />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={cancel.pending}
                      onClick={() =>
                        run(() => cancel.run(p.id), `Change on ${fmtDate(p.next!.from)} cancelled`)
                      }
                    >
                      Cancel this change
                    </Button>
                  </div>
                </Section>
              ) : null}

              <Section title="History">
                <ol className="space-y-3">
                  {history.map((v, i) => (
                    <HistoryItem
                      key={v.from + i}
                      v={v}
                      first={i === history.length - 1}
                      state={v.from > day(0) ? "next" : v === p.current ? "current" : "past"}
                    />
                  ))}
                </ol>
              </Section>
            </div>

            <SheetActions>
              {!p.isDefault ? (
                <Button
                  variant="outline"
                  disabled={toggle.pending}
                  onClick={() =>
                    run(
                      () => toggle.run(p.id, !p.active),
                      p.active ? `${p.name} deactivated` : `${p.name} activated`,
                    )
                  }
                >
                  {p.active ? "Deactivate" : "Activate"}
                </Button>
              ) : null}
              <Button onClick={() => onEdit(p)} disabled={!p.active}>
                Edit pattern
              </Button>
            </SheetActions>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function HistoryItem({
  v,
  first,
  state,
}: {
  v: PatternVersion;
  first: boolean;
  state: "past" | "current" | "next";
}) {
  const by = v.byId ? employeeById(v.byId)?.fullName : null;
  return (
    <li className="flex gap-3 text-sm">
      <span
        className={cn(
          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
          state === "current" ? "bg-primary" : state === "next" ? "bg-warning" : "bg-border",
        )}
      />
      <div className="min-w-0">
        <p className="font-medium">
          {first ? "Set up" : "Cycle changed"}, from {fmtDate(v.from)}
          {state === "current" ? (
            <span className="ml-2 text-[13px] font-normal text-muted-foreground">In force</span>
          ) : state === "next" ? (
            <span className="ml-2 text-[13px] font-normal text-amber-700">Upcoming</span>
          ) : null}
        </p>
        <p className="text-[13px] text-muted-foreground">
          {cycleLabel(v.weeks.length)}, {weekHours(v.weeks)} a week
          {v.observesHolidays ? "" : ", holidays worked"}
          {by ? `. By ${by}` : ""}
          {v.at ? ` on ${fmtDate(v.at.slice(0, 10))}` : ""}
          {v.note ? `. “${v.note}”` : ""}
        </p>
      </div>
    </li>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 px-3.5 py-3">
      <dt className="text-[12px] text-muted-foreground">{titleCase(label)}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

// ── Create and edit ────────────────────────────────────────────────────────

const officeWeek = (code: string) => [code, code, code, code, code, OFF, OFF];

function PatternDialog({
  open,
  pattern,
  onClose,
  onCreated,
}: {
  open: boolean;
  /** Set when editing; otherwise a new pattern. */
  pattern: PatternRow | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const session = useSession();
  const create = useMutation(createPattern);
  const update = useMutation(updatePattern);
  const { data: shiftList } = useApi(listShifts, []);
  const workShifts = (shiftList ?? []).filter((s) => s.kind === "work" && s.active && !s.custom);

  const latest = pattern?.versions[pattern.versions.length - 1];
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [weeks, setWeeks] = useState<string[][]>([officeWeek("OFC")]);
  const [holidays, setHolidays] = useState(true);
  const [from, setFrom] = useState(day(0));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const w = latest ? latest.weeks.map((x) => [...x]) : [officeWeek("OFC")];
    setName(pattern?.name ?? "");
    setDescription(pattern?.description ?? "");
    setWeeks(w);
    setHolidays(latest?.observesHolidays ?? true);
    setFrom(day(0));
    setNote("");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pattern?.id]);

  const rotates = weeks.length > 1;
  const cycleChanged =
    !!latest &&
    (latest.observesHolidays !== holidays ||
      JSON.stringify(latest.weeks) !== JSON.stringify(weeks));
  const pending = create.pending || update.pending;
  // Where a rotation stands on the effective date: it carries on unless its length changes.
  const anchor = pattern ? anchorFor(pattern, from, weeks.length) : "";
  const rotation =
    !rotates || !pattern
      ? ""
      : anchor === mondayOf(from) && versionOn(pattern, from).weeks.length !== weeks.length
        ? `The rotation starts over: week 1 begins ${fmtDate(anchor)}.`
        : `The rotation carries on: that week is week ${cycleWeek({ weeks, anchor }, from) + 1}.`;

  const setMode = (rotate: boolean) =>
    setWeeks((ws) => (rotate ? (ws.length > 1 ? ws : [ws[0]!, [...ws[0]!]]) : [ws[0]!]));
  const setDay = (w: number, d: number, code: string) =>
    setWeeks((ws) => ws.map((row, i) => (i === w ? row.map((c, j) => (j === d ? code : c)) : row)));
  /** Sets Mon–Fri (or Mon–Sat) to one shift and the rest of the week off. */
  const fillWeek = (w: number, days: 5 | 6, code: string) =>
    setWeeks((ws) =>
      ws.map((row, i) => (i === w ? row.map((_, j) => (j < days ? code : OFF)) : row)),
    );
  const addWeek = () => setWeeks((ws) => [...ws, [...ws[ws.length - 1]!]]);
  const removeWeek = (w: number) => setWeeks((ws) => ws.filter((_, i) => i !== w));

  const submit = async () => {
    setError(null);
    const input = { name, description, weeks, observesHolidays: holidays };
    try {
      if (pattern) {
        const changed = await update.run(pattern.id, input, from, session.employee.id, note);
        toast.success(
          changed
            ? from === day(0)
              ? `${name.trim()} updated from today`
              : `${name.trim()} changes on ${fmtDate(from)}`
            : `${name.trim()} saved`,
        );
      } else {
        const id = await create.run(input, session.employee.id);
        toast.success(`${name.trim()} added. Assign it from the Schedule tab.`);
        onCreated(id);
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{pattern ? "Edit pattern" : "New schedule pattern"}</DialogTitle>
          <DialogDescription>
            {pattern
              ? `${num(pattern.employees)} ${pattern.employees === 1 ? "employee follows" : "employees follow"} this pattern.`
              : "Which shift each day of the week. You assign it to employees on the Schedule tab."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pat-name">Name</Label>
              <Input
                id="pat-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Morning shift (Mon–Sat)"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pat-desc">Description (optional)</Label>
              <Input
                id="pat-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Who it's for"
              />
            </div>
          </div>

          <section className="space-y-2.5">
            <h3 className="text-sm font-medium">
              {titleCase("Does it change from week to week?")}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <ModeCard
                on={!rotates}
                onClick={() => setMode(false)}
                title="Same every week"
                example="e.g. normal shift Monday to Friday"
              />
              <ModeCard
                on={rotates}
                onClick={() => setMode(true)}
                title="Rotates week by week"
                example="e.g. a week of morning, a week of afternoon, a week of night"
              />
            </div>
          </section>

          <section className="space-y-2.5">
            <div>
              <h3 className="text-sm font-medium">{titleCase("Shifts")}</h3>
              <p className="text-[13px] text-muted-foreground">
                Click a day to choose its shift, or fill the whole week at once.
              </p>
            </div>

            <div className="space-y-2">
              {weeks.map((w, wi) => {
                const mins = weekMinutes(w);
                const daysOn = w.filter((c) => c !== OFF).length;
                return (
                  <div key={wi} className="rounded-xl border p-3">
                    <div className="mb-2.5 flex items-center justify-between gap-3">
                      <p className="text-[13px]">
                        <span className="font-medium">
                          {rotates ? titleCase(`Week ${wi + 1}`) : titleCase("Every week")}
                        </span>
                        <span
                          className={cn(
                            "ml-2",
                            mins > 40 * 60 ? "text-amber-700" : "text-muted-foreground",
                          )}
                        >
                          {daysOn} {daysOn === 1 ? "day" : "days"}, {fmtDuration(mins)}
                          {mins > 40 * 60 ? ". Over 40 hours: the rest is overtime" : ""}
                        </span>
                      </p>
                      <span className="flex items-center gap-1">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="outline" className="h-8 gap-1.5">
                              Fill week <ChevronDown className="-mr-0.5 opacity-60" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-64">
                            {([5, 6] as const).map((days, gi) => (
                              <div key={days}>
                                {gi ? <DropdownMenuSeparator /> : null}
                                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                                  {days === 5 ? "Mon–Fri, weekend off" : "Mon–Sat, Sunday off"}
                                </DropdownMenuLabel>
                                {workShifts.map((s) => (
                                  <DropdownMenuItem
                                    key={s.code}
                                    onClick={() => fillWeek(wi, days, s.code)}
                                  >
                                    <ShiftOption code={s.code} />
                                  </DropdownMenuItem>
                                ))}
                              </div>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                        {rotates && weeks.length > 2 ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => removeWeek(wi)}
                            aria-label={`Remove week ${wi + 1}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {w.map((c, d) => {
                        const s = shiftByCode(c);
                        const work = s?.kind === "work";
                        return (
                          <DropdownMenu key={d}>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`${rotates ? `Week ${wi + 1} ` : ""}${DOW[d]}: ${work ? s!.name : "Off"}`}
                                className={cn(
                                  "group flex h-[60px] min-w-0 flex-col items-start justify-between rounded-lg border px-2 py-1.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:ring-2 data-[state=open]:ring-primary/40",
                                  work ? "hover:brightness-95" : "border-dashed hover:bg-muted/60",
                                )}
                                style={
                                  work
                                    ? {
                                        backgroundColor: `${s!.color}1F`,
                                        borderColor: `${s!.color}66`,
                                      }
                                    : undefined
                                }
                              >
                                <span className="flex w-full items-center justify-between text-[11px] text-muted-foreground">
                                  {DOW[d]}
                                  <ChevronDown className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-60" />
                                </span>
                                <span className="w-full min-w-0">
                                  <span
                                    className={cn(
                                      "block truncate text-xs",
                                      work ? "font-medium" : "text-muted-foreground",
                                    )}
                                  >
                                    {work ? shortName(c) : "Off"}
                                  </span>
                                  {work ? (
                                    <span className="block truncate text-[10px] text-muted-foreground tabular">
                                      {s!.start}–{s!.end}
                                    </span>
                                  ) : null}
                                </span>
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-64">
                              <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                                {rotates ? `Week ${wi + 1}, ` : ""}
                                {DOW_LONG[d]}
                              </DropdownMenuLabel>
                              {workShifts.map((s) => (
                                <DropdownMenuItem
                                  key={s.code}
                                  onClick={() => setDay(wi, d, s.code)}
                                >
                                  <ShiftOption code={s.code} />
                                  {c === s.code ? (
                                    <Check className="ml-1 h-4 w-4" />
                                  ) : (
                                    <span className="ml-1 w-4" />
                                  )}
                                </DropdownMenuItem>
                              ))}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setDay(wi, d, OFF)}>
                                <span className="flex-1">Day off</span>
                                {c === OFF ? (
                                  <Check className="ml-1 h-4 w-4" />
                                ) : (
                                  <span className="ml-1 w-4" />
                                )}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            {rotates ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[13px] text-muted-foreground">
                  Everyone on it moves to the next week every Monday; after the last week it goes
                  back to week 1.
                </p>
                {weeks.length < 4 ? (
                  <Button size="sm" variant="outline" onClick={addWeek}>
                    <Plus /> Add week
                  </Button>
                ) : null}
              </div>
            ) : null}
          </section>

          <label className="flex items-start justify-between gap-4 rounded-xl border px-4 py-3">
            <span>
              <span className="block text-sm font-medium">Public holidays are days off</span>
              <span className="block text-[13px] text-muted-foreground">
                Turn off for lines that keep running on holidays; those hours are paid at the
                holiday overtime rate.
              </span>
            </span>
            <Switch checked={holidays} onCheckedChange={setHolidays} />
          </label>

          {pattern && cycleChanged ? (
            <div className="grid gap-4 rounded-xl border bg-muted/30 p-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Effective date</Label>
                <DateField value={from} onChange={setFrom} min={day(0)} />
                <p className="text-[13px] text-muted-foreground">
                  {from === day(0)
                    ? "Applies from today."
                    : "Until then everyone keeps the current days."}{" "}
                  {rotation}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-note">Reason (optional)</Label>
                <Textarea
                  id="pat-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Line 2 works Saturdays for the Lebaran peak"
                />
              </div>
              <div className="sm:col-span-2">
                <Banner tone="info">
                  Days before {fmtDate(from)} stay as they were worked, so attendance, overtime and
                  payroll already done don't change. Days changed by hand on the roster stay too.
                  {pattern.next && from <= pattern.next.from
                    ? ` This replaces the change set for ${fmtDate(pattern.next.from)}.`
                    : ""}
                </Banner>
              </div>
            </div>
          ) : null}

          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {pattern ? "Save changes" : "Add pattern"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A shift in a menu: colour, name and hours. */
function ShiftOption({ code }: { code: string }) {
  const s = shiftByCode(code)!;
  return (
    <span className="flex flex-1 items-center gap-2">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
      <span className="flex-1">{s.name}</span>
      <span className="text-xs text-muted-foreground tabular">
        {s.start}–{s.end}
      </span>
    </span>
  );
}

function ModeCard({
  on,
  onClick,
  title,
  example,
}: {
  on: boolean;
  onClick: () => void;
  title: string;
  example: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
        on ? "border-primary bg-magenta-soft/40" : "hover:bg-muted/50",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
          on ? "border-primary" : "border-muted-foreground/40",
        )}
      >
        {on ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
      </span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-[13px] text-muted-foreground">{example}</span>
      </span>
    </button>
  );
}
