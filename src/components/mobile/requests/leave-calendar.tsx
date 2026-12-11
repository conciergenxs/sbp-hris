/**
 * Inline range calendar for the time-off form: a plain month grid, first tap
 * the start, second tap the end. Holidays and leave already on file are not
 * drawn on it (too much for the person picking); the form's own checks say
 * when a range overlaps leave or has no working days.
 */
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { parseYmd, ymd } from "@/mocks/dates";
import { haptic } from "@/components/mobile/haptics";
import type { DateRange } from "@/components/mobile/fields";

export function LeaveCalendar({
  value,
  onChange,
  min,
  max,
  today,
  single,
}: {
  value: DateRange | null;
  onChange: (v: DateRange | null) => void;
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
          <span key={w} className={cn("pb-2 text-[13px] font-semibold", "text-app-ink-3")}>
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const out = (min && d < min) || (max && d > max);
          const disabled = !!out;
          const isStart = !!sel && d === sel.start;
          const isEnd = !!sel && d === sel.end;
          const inside = !!sel && d > sel.start && d < sel.end;
          const ends = isStart || isEnd;
          const multi = !!sel && sel.start !== sel.end;
          return (
            <div
              key={d}
              className={cn(
                "relative flex h-[46px] items-center justify-center",
                inside && "bg-app-magenta-tint",
                multi &&
                  isStart &&
                  "bg-gradient-to-r from-transparent from-50% to-app-magenta-tint to-50%",
                multi &&
                  isEnd &&
                  "bg-gradient-to-l from-transparent from-50% to-app-magenta-tint to-50%",
              )}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => pick(d)}
                aria-pressed={ends}
                aria-label={f.weekdayDate(d)}
                className={cn(
                  "app-press relative flex h-11 w-11 flex-col items-center justify-center rounded-full text-[16px] font-semibold tabular-nums outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20",
                  ends
                    ? "bg-app-magenta text-white shadow-[0_6px_14px_-6px_rgb(196_0_122/0.55)]"
                    : "text-app-ink",
                  out && !ends && "opacity-35",
                  !ends && !disabled && "active:bg-app-sunken",
                )}
              >
                <span className="leading-none">{parseYmd(d).getDate()}</span>
                {d === today && !ends && (
                  <span className="absolute bottom-[7px] h-1 w-1 rounded-full bg-app-magenta" />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
