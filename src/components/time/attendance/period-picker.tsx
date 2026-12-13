/**
 * One date control for attendance: a single day, a range or a whole month.
 * Presets on the left, a range calendar on the right. The arrows step by the
 * same length (a day, a month, or the range's length).
 */
import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDateDay, fmtMonth } from "@/lib/format";
import { addDays, day, daysBetween, parseYmd, ymd } from "@/mocks/dates";
import { titleNode } from "@/lib/title-case";

export interface Period {
  from: string;
  to: string;
}

const shift = (d: string, n: number) => ymd(addDays(parseYmd(d), n));
const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const monthEnd = (d: string) => {
  const x = parseYmd(monthStart(d));
  return ymd(new Date(x.getFullYear(), x.getMonth() + 1, 0));
};
const addMonth = (d: string, n: number) => {
  const x = parseYmd(monthStart(d));
  return ymd(new Date(x.getFullYear(), x.getMonth() + n, 1));
};
/** Monday of the week. */
const weekStart = (d: string) => {
  const x = parseYmd(d);
  return shift(d, -((x.getDay() + 6) % 7));
};

export const isSingleDay = (p: Period) => p.from === p.to;
export const isWholeMonth = (p: Period) =>
  p.from === monthStart(p.from) && p.to === monthEnd(p.from);

export function monthPeriod(d = day(0)): Period {
  return { from: monthStart(d), to: monthEnd(d) };
}

export function periodLabel(p: Period): string {
  if (isSingleDay(p)) return p.from === day(0) ? `Today, ${fmtDate(p.from)}` : fmtDateDay(p.from);
  if (isWholeMonth(p)) return fmtMonth(p.from.slice(0, 7));
  const a = parseYmd(p.from);
  const b = parseYmd(p.to);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth())
    return `${a.getDate()} to ${fmtDate(p.to)}`;
  return `${fmtDate(p.from)} to ${fmtDate(p.to)}`;
}

function presets(): { label: string; period: Period }[] {
  const t = day(0);
  const ws = weekStart(t);
  const lastMonth = addMonth(t, -1);
  return [
    { label: "Today", period: { from: t, to: t } },
    { label: "Yesterday", period: { from: shift(t, -1), to: shift(t, -1) } },
    { label: "This week", period: { from: ws, to: shift(ws, 6) } },
    { label: "Last week", period: { from: shift(ws, -7), to: shift(ws, -1) } },
    { label: "This month", period: monthPeriod(t) },
    { label: "Last month", period: monthPeriod(lastMonth) },
  ];
}

export function PeriodPicker({
  value,
  onChange,
  min,
  max,
}: {
  value: Period;
  onChange: (p: Period) => void;
  min?: string;
  max?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<{ from?: Date; to?: Date } | undefined>();

  const step = (dir: 1 | -1) => {
    let next: Period;
    if (isWholeMonth(value)) {
      const m = addMonth(value.from, dir);
      next = monthPeriod(m);
    } else {
      const len = daysBetween(value.from, value.to) + 1;
      next = { from: shift(value.from, dir * len), to: shift(value.to, dir * len) };
    }
    if ((min && next.to < min) || (max && next.from > max)) return;
    onChange(next);
  };
  const pick = (p: Period) => {
    onChange(p);
    setOpen(false);
  };
  const sameAs = (p: Period) => p.from === value.from && p.to === value.to;
  const draftReady = !!draft?.from;

  return (
    <div className="inline-flex items-center rounded-md border bg-card shadow-sm">
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-r-none"
        onClick={() => step(-1)}
        aria-label="Previous period"
      >
        <ChevronLeft />
      </Button>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) setDraft({ from: parseYmd(value.from), to: parseYmd(value.to) });
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex h-9 min-w-[13rem] cursor-pointer items-center gap-2 border-x px-3 text-sm font-medium hover:bg-accent data-[state=open]:bg-accent"
          >
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1 text-left">{periodLabel(value)}</span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="flex w-auto p-0" align="start">
          <div className="flex w-36 flex-col gap-0.5 border-r p-2">
            {presets().map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => pick(p.period)}
                className={cn(
                  "cursor-pointer rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-accent",
                  sameAs(p.period) && "bg-accent font-medium",
                )}
              >
                {titleNode(p.label)}
              </button>
            ))}
          </div>
          <div>
            <Calendar
              mode="range"
              weekStartsOn={1}
              selected={draft as { from: Date; to?: Date } | undefined}
              defaultMonth={parseYmd(value.from)}
              onSelect={(r) => setDraft(r ?? undefined)}
              disabled={(d) => (!!min && ymd(d) < min) || (!!max && ymd(d) > max)}
            />
            <div className="flex items-center justify-end gap-2 border-t px-3 py-2">
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!draftReady}
                onClick={() => {
                  if (!draft?.from) return;
                  const from = ymd(draft.from);
                  pick({ from, to: draft.to ? ymd(draft.to) : from });
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-l-none"
        onClick={() => step(1)}
        aria-label="Next period"
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
