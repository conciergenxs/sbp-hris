/**
 * Month at a glance: one cell per day, tinted by the day's attendance status.
 * `MonthStrip` is the compact row on the Kehadiran tab; `MonthHeatmap` is the
 * calendar on Riwayat absen (tap a day for its detail).
 */
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { day, parseYmd } from "@/mocks/dates";
import type { AttendanceRecord } from "@/lib/api/time";
import { AppLink } from "@/components/mobile/app-link";
import { dayTone, type DayTone } from "@/components/mobile/attendance/status";

const DOT: Record<DayTone, string> = {
  ok: "bg-app-success",
  warn: "bg-app-warning",
  bad: "bg-app-danger",
  off: "bg-app-ink-3/35",
  idle: "bg-app-sunken",
};

const CELL: Record<DayTone, string> = {
  ok: "bg-app-success-tint text-app-success",
  warn: "bg-app-warning-tint text-app-warning",
  bad: "bg-app-danger-tint text-app-danger",
  off: "bg-app-sunken text-app-ink-3",
  idle: "bg-transparent text-app-ink-2",
};

function daysOf(monthKey: string) {
  const [y, m] = monthKey.split("-").map(Number);
  const n = new Date(y!, m!, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${monthKey}-${String(i + 1).padStart(2, "0")}`);
}

/** A row of small bars, one per day of the month. */
export function MonthStrip({ monthKey, days }: { monthKey: string; days: AttendanceRecord[] }) {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const today = day(0);
  return (
    <div className="flex h-9 items-end gap-[3px]" aria-hidden>
      {daysOf(monthKey).map((d) => {
        const r = byDate.get(d);
        const future = d > today;
        const tone: DayTone = !r || future ? "idle" : dayTone(r.status);
        const work = r && r.status !== "Day off" && r.status !== "Holiday";
        return (
          <span
            key={d}
            className={cn(
              "flex-1 rounded-full",
              DOT[tone],
              work || future ? "h-full" : "h-1/2",
              future && "opacity-60",
              d === today && "ring-2 ring-app-plum ring-offset-2 ring-offset-app-surface",
            )}
          />
        );
      })}
    </div>
  );
}

/** Calendar grid of the month, Monday first. */
export function MonthHeatmap({
  monthKey,
  days,
  highlight,
}: {
  monthKey: string;
  days: AttendanceRecord[];
  /** Dim days that don't match the active filter. */
  highlight?: (r: AttendanceRecord) => boolean;
}) {
  const { lang } = useT();
  const f = useFmt();
  const byDate = new Map(days.map((d) => [d.date, d]));
  const all = daysOf(monthKey);
  const lead = (parseYmd(all[0]!).getDay() + 6) % 7;
  const today = day(0);
  const heads = [1, 2, 3, 4, 5, 6, 0].map((i) => f.daysShort[i]!.slice(0, lang === "id" ? 3 : 2));
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 pb-2">
        {heads.map((h) => (
          <span key={h} className="text-center text-[12px] font-semibold text-app-ink-3">
            {h}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`x${i}`} />
        ))}
        {all.map((d) => {
          const r = byDate.get(d);
          const future = d > today;
          const tone: DayTone = !r || future ? "idle" : dayTone(r.status);
          const dim = highlight && r && !future && !highlight(r);
          const n = parseYmd(d).getDate();
          const cls = cn(
            "relative flex aspect-square items-center justify-center rounded-[12px] text-[15px] font-semibold tabular-nums transition-opacity",
            CELL[tone],
            future && "text-app-ink-3/70",
            dim && "opacity-30",
            d === today && "ring-2 ring-app-plum",
          );
          if (!r || future)
            return (
              <span key={d} className={cls}>
                {n}
              </span>
            );
          return (
            <AppLink
              key={d}
              to={`/app/kehadiran/riwayat/${d}`}
              className={cn(cls, "app-press")}
              aria-label={f.weekdayDate(d)}
            >
              {n}
              {(r.clockIn?.check === "flagged" || r.rejectedIn) && (
                <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-app-magenta" />
              )}
            </AppLink>
          );
        })}
      </div>
    </div>
  );
}

export function HeatLegend() {
  const { t } = useT();
  const items: [DayTone, string][] = [
    ["ok", "log.legend.ok"],
    ["warn", "log.legend.warn"],
    ["bad", "log.legend.bad"],
    ["off", "log.legend.off"],
  ];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map(([tone, k]) => (
        <span
          key={k}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-app-ink-2"
        >
          <span className={cn("h-2.5 w-2.5 rounded-[4px]", DOT[tone])} />
          {t(k)}
        </span>
      ))}
    </div>
  );
}
