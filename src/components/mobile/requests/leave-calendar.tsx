/**
 * Inline range calendar for the time-off form. Unlike the kit's DateField it
 * shows what is already on each day: public holidays (red numerals, as on an
 * Indonesian wall calendar, with their names under the grid), the person's
 * rest days, and leave already requested or approved, which can't be picked.
 */
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { holidayName } from "@/lib/app/describe";
import { parseYmd, ymd } from "@/mocks/dates";
import { haptic } from "@/components/mobile/haptics";
import type { DateRange } from "@/components/mobile/fields";
import type { DayMark } from "@/lib/api/app-requests";

export function LeaveCalendar({
  value,
  onChange,
  marks,
  min,
  max,
  today,
  single,
}: {
  value: DateRange | null;
  onChange: (v: DateRange | null) => void;
  marks: Record<string, DayMark>;
  min?: string;
  max?: string;
  today: string;
  /** Pick one day only (half day). */
  single?: boolean;
}) {
  const { t } = useT();
  const f = useFmt();
  const [cursor, setCursor] = useState(() => {
    const d = parseYmd(value?.start ?? today);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [anchor, setAnchor] = useState<string | null>(null);

  const cells = useMemo(() => {
    const lead = (cursor.getDay() + 6) % 7;
    const n = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let i = 1; i <= n; i++)
      out.push(ymd(new Date(cursor.getFullYear(), cursor.getMonth(), i)));
    return out;
  }, [cursor]);

  const monthKey = ymd(cursor).slice(0, 7);
  const holidays = Object.entries(marks)
    .filter(([d, m]) => d.startsWith(monthKey) && m.kind === "holiday")
    .sort(([a], [b]) => a.localeCompare(b));
  const here = Object.entries(marks).filter(
    ([d, m]) => d.startsWith(monthKey) && m.kind === "leave",
  );
  const leaveHere = here.length > 0;
  const hasApproved = here.some(([, m]) => m.kind === "leave" && m.status === "approved");
  const hasPending = here.some(([, m]) => m.kind === "leave" && m.status === "pending");

  const prevOk = !min || ymd(new Date(cursor.getFullYear(), cursor.getMonth(), 0)) >= min;
  const nextOk = !max || ymd(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)) <= max;
  const shift = (n: number) => {
    haptic();
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1));
  };

  const pick = (d: string) => {
    haptic();
    if (single) {
      onChange({ start: d, end: d });
      return;
    }
    if (!anchor) {
      setAnchor(d);
      onChange({ start: d, end: d });
      return;
    }
    const start = d < anchor ? d : anchor;
    const end = d < anchor ? anchor : d;
    // A range can't run across leave that's already on file.
    const blocked = Object.entries(marks).some(
      ([x, m]) => m.kind === "leave" && x >= start && x <= end,
    );
    if (blocked) {
      setAnchor(d);
      onChange({ start: d, end: d });
      return;
    }
    setAnchor(null);
    onChange({ start, end });
  };

  const weekdays = [1, 2, 3, 4, 5, 6, 0].map((i) => f.daysShort[i]!);
  const sel = value;

  return (
    <div className="rounded-app-card bg-app-surface p-4 pb-3 shadow-app-card">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label={t("fields.prevMonth")}
          disabled={!prevOk}
          onClick={() => shift(-1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink disabled:opacity-35"
        >
          <ChevronLeft size={20} />
        </button>
        <p className="text-app-headline text-app-ink" aria-live="polite">
          {f.month(cursor)}
        </p>
        <button
          type="button"
          aria-label={t("fields.nextMonth")}
          disabled={!nextOk}
          onClick={() => shift(1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink disabled:opacity-35"
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {weekdays.map((w, i) => (
          <span
            key={w}
            className={cn(
              "pb-2 text-[13px] font-semibold",
              i === 6 ? "text-[#be2848]/70" : "text-app-ink-3",
            )}
          >
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const m = marks[d];
          const out = (min && d < min) || (max && d > max);
          const leave = m?.kind === "leave" ? m : null;
          const disabled = !!out || !!leave;
          const isStart = !!sel && d === sel.start;
          const isEnd = !!sel && d === sel.end;
          const inside = !!sel && d > sel.start && d < sel.end;
          const ends = isStart || isEnd;
          const multi = !!sel && sel.start !== sel.end;
          const holiday = m?.kind === "holiday";
          const off = m?.kind === "off";
          const sunday = parseYmd(d).getDay() === 0;
          return (
            <div
              key={d}
              className={cn(
                "relative flex h-[46px] items-center justify-center",
                inside && "bg-app-plum-tint",
                multi &&
                  isStart &&
                  "bg-gradient-to-r from-transparent from-50% to-app-plum-tint to-50%",
                multi &&
                  isEnd &&
                  "bg-gradient-to-l from-transparent from-50% to-app-plum-tint to-50%",
              )}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => pick(d)}
                aria-pressed={ends}
                aria-label={`${f.weekdayDate(d)}${holiday ? `, ${holidayName(m.name, t)}` : ""}${leave ? `, ${t("req.cal.taken")}` : ""}`}
                className={cn(
                  "app-press relative flex h-11 w-11 flex-col items-center justify-center rounded-full text-[16px] font-semibold tabular-nums outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20",
                  ends
                    ? "bg-app-plum text-white shadow-[0_6px_14px_-6px_rgb(101_39_97/0.7)]"
                    : leave
                      ? leave.status === "approved"
                        ? "bg-[#e6eefc] text-[#2a5db0]"
                        : "bg-app-warning-tint text-app-warning"
                      : holiday || sunday
                        ? "text-[#be2848]"
                        : off
                          ? "text-app-ink-3"
                          : "text-app-ink",
                  out && !ends && "opacity-35",
                  !ends && !disabled && "active:bg-app-sunken",
                )}
              >
                <span className="leading-none">{parseYmd(d).getDate()}</span>
                {(holiday || d === today) && !ends && (
                  <span
                    className={cn(
                      "absolute bottom-[7px] h-1 w-1 rounded-full",
                      holiday ? "bg-[#be2848]" : "bg-app-magenta",
                    )}
                  />
                )}
              </button>
            </div>
          );
        })}
      </div>

      {(holidays.length > 0 || leaveHere) && (
        <div className="mt-3 flex flex-col gap-2 border-t border-app-line px-1 pt-3">
          {holidays.map(([d, m]) => (
            <p key={d} className="flex items-center gap-2.5 text-app-footnote text-app-ink-2">
              <span className="w-12 shrink-0 font-semibold text-[#be2848] tabular-nums">
                {f.dayMonth(d)}
              </span>
              <span className="truncate">{m.kind === "holiday" ? holidayName(m.name, t) : ""}</span>
            </p>
          ))}
          {leaveHere && (
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-0.5 text-app-footnote text-app-ink-2">
              {hasApproved && (
                <Legend className="bg-[#e6eefc] ring-[#2a5db0]/30" label={t("req.cal.approved")} />
              )}
              {hasPending && (
                <Legend
                  className="bg-app-warning-tint ring-app-warning/30"
                  label={t("req.cal.pending")}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-3 w-3 rounded-full ring-1", className)} />
      {label}
    </span>
  );
}
