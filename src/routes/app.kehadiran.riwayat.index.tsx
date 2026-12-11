import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  ShieldAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { holidayName } from "@/lib/app/describe";
import { day, monthKey, parseYmd } from "@/mocks/dates";
import { employeeAttendance, type AttendanceRecord } from "@/lib/api/time";
import {
  BottomSheet,
  EmptyState,
  Header,
  ListRow,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { HistoryGroup, HistoryPanel, LoadError, PlumCard } from "@/components/mobile/requests";
import { PROBLEM, dayTone, shiftName, statusLabel } from "@/components/mobile/attendance/status";

/**
 * T7 Log absen, laid out like Lembur: the month on the plum card with the
 * days present, hours worked and the problem counts (late, left early,
 * absent, no clock-out), each a filter; then one row per day with the
 * clock-in and clock-out times.
 */
type Filter = "all" | "onTime" | "late" | "early" | "absent" | "noOut" | "leave" | "review";
const FILTERS: Filter[] = ["all", "onTime", "late", "early", "absent", "noOut", "leave", "review"];
const MAIN: Filter[] = ["late", "early", "absent", "noOut"];

export const Route = createFileRoute("/app/kehadiran/riwayat/")({
  validateSearch: (s: Record<string, unknown>): { status?: Filter; bulan?: string } => ({
    status: FILTERS.includes(s.status as Filter) ? (s.status as Filter) : undefined,
    bulan: typeof s.bulan === "string" && /^\d{4}-\d{2}$/.test(s.bulan) ? s.bulan : undefined,
  }),
  component: AttendanceLog,
});

const MIN_OFFSET = -3;

function matches(f: Filter, r: AttendanceRecord) {
  switch (f) {
    case "onTime":
      return r.status === "On time";
    case "late":
      return r.lateMinutes > 0;
    case "early":
      return r.earlyMinutes > 0;
    case "absent":
      return r.status === "Absent" || r.status === "Rejected";
    case "noOut":
      return r.status === "No clock out";
    case "leave":
      return r.status === "Time off";
    case "review":
      return !!r.review;
    default:
      return true;
  }
}

function AttendanceLog() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate({ from: "/app/kehadiran/riwayat/" });
  const search = Route.useSearch();
  const filter = search.status ?? "all";
  const key = search.bulan ?? monthKey(0);
  const q = useApi(() => employeeAttendance(me.id, key), [me.id, key]);
  const [picker, setPicker] = useState(false);

  const setSearch = (patch: { status?: Filter; bulan?: string }) => {
    haptic();
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });
  };

  // Days so far, latest first (days still to come are left out).
  const past = useMemo(
    () =>
      (q.data?.days ?? []).filter((d) => d.date <= day(0) && d.status !== "Scheduled").reverse(),
    [q.data],
  );
  const rows = useMemo(() => past.filter((d) => matches(filter, d)), [past, filter]);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((k) => [k, past.filter((d) => matches(k, d)).length]),
      ) as Record<Filter, number>,
    [past],
  );

  return (
    <Screen
      header={<Header large title={t("log.title")} backTo="/app/kehadiran" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[260px] rounded-app-card" />
            <SkeletonList rows={6} />
          </>
        ) : (
          <>
            <LogCard
              month={key}
              days={past}
              counts={counts}
              filter={filter}
              onMonth={() => {
                haptic();
                setPicker(true);
              }}
              onFilter={(k) => setSearch({ status: filter === k ? undefined : k })}
            />
            <HistoryPanel noFooter>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[16px] font-bold text-app-ink">
                  {filter === "all" ? t("log.days") : t(`log.${filter}`)}{" "}
                  <span className="font-semibold text-app-ink-3">· {rows.length}</span>
                </p>
                {filter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSearch({ status: undefined })}
                    className="app-press -my-1 flex h-9 items-center gap-1 rounded-full bg-app-sunken px-3 text-[14px] font-semibold text-app-ink-2 outline-none"
                  >
                    <X size={15} strokeWidth={2.4} />
                    {t("log.clear")}
                  </button>
                )}
              </div>
              {!rows.length ? (
                <EmptyState
                  icon={History}
                  tone="plum"
                  title={filter === "all" ? t("log.empty") : t("log.emptyFilter")}
                  className="py-8"
                />
              ) : (
                <HistoryGroup>
                  {rows.map((r) => (
                    <LogRow key={r.date} r={r} />
                  ))}
                </HistoryGroup>
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>

      <MonthGridSheet
        open={picker}
        onOpenChange={setPicker}
        value={key}
        onPick={(m) => {
          setPicker(false);
          setSearch({ bulan: m === monthKey(0) ? undefined : m, status: undefined });
        }}
      />
    </Screen>
  );
}

// ── Summary card ──────────────────────────────────────────────────────────

function LogCard({
  month,
  days,
  counts,
  filter,
  onMonth,
  onFilter,
}: {
  month: string;
  days: AttendanceRecord[];
  counts: Record<Filter, number>;
  filter: Filter;
  onMonth: () => void;
  onFilter: (k: Filter) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  // Working days that count: scheduled, not on leave, and not today before clocking in.
  const work = days.filter(
    (d) =>
      !!d.scheduleIn &&
      d.status !== "Time off" &&
      !(d.date === day(0) && d.status === "Not clocked in"),
  );
  const present = work.filter((d) => d.clockIn).length;
  const minutes = days.reduce((s, d) => s + (d.workMinutes ?? 0), 0);
  const last = (() => {
    const d = parseYmd(`${month}-01`);
    return new Date(d.getFullYear(), d.getMonth() + 1, 0);
  })();

  return (
    <PlumCard>
      <div className="px-5 pt-5 pb-4">
        <button
          type="button"
          onClick={onMonth}
          className="app-press flex h-11 w-full items-center gap-2.5 rounded-full bg-white/14 px-4 text-[15px] font-semibold text-white outline-none"
        >
          <CalendarDays size={18} className="shrink-0 text-white/80" />
          <span className="flex-1 truncate text-left">{f.month(month)}</span>
          <ChevronDown size={18} className="shrink-0 text-white/70" />
        </button>
        <div className="mt-4 flex items-center gap-3.5">
          <IllustratedTile name="history" size={50} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {t("log.card.present")}
            </p>
            <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums">
              {t("log.card.days", { n: present, total: work.length })}
            </p>
          </div>
        </div>
        <p className="mt-2 text-[13.5px] leading-[18px] text-white/70">
          {t("log.card.hours", { dur: f.duration(minutes) })} ·{" "}
          {`${f.dayMonth(`${month}-01`)} – ${f.date(last)}`}
        </p>
      </div>

      {/* The problems, each a filter for the list below. */}
      <div className="mx-3 mb-3 grid grid-cols-2 gap-1 rounded-[18px] bg-white/12 p-1.5">
        {MAIN.map((k) => {
          const on = filter === k;
          const n = counts[k];
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter(k)}
              className={cn(
                "app-press flex h-12 min-w-0 items-center justify-between gap-2 rounded-[14px] px-3 text-left outline-none",
                on ? "bg-white text-app-plum" : "text-white",
              )}
            >
              <span
                className={cn(
                  "min-w-0 truncate text-[14px] font-semibold",
                  on ? "text-app-plum" : "text-white/80",
                )}
              >
                {t(`log.${k}`)}
              </span>
              <span
                className={cn(
                  "text-[19px] leading-6 font-[750] tabular-nums",
                  on ? "text-app-plum" : n ? "text-white" : "text-white/40",
                )}
              >
                {n}
              </span>
            </button>
          );
        })}
      </div>
    </PlumCard>
  );
}

// ── Days ──────────────────────────────────────────────────────────────────

/** One day: the clock-in and clock-out times, and the shift or what went wrong. */
function LogRow({ r }: { r: AttendanceRecord }) {
  const { t } = useT();
  const f = useFmt();
  const off = r.status === "Day off" || r.status === "Holiday";
  const today = r.date === day(0);
  const tone = dayTone(r.status);
  const punched = !!(r.clockIn || r.clockOut);
  const status =
    r.status === "Time off"
      ? r.timeOff
        ? t(`policy.${r.timeOff.policyId}`)
        : statusLabel(t, r.status)
      : r.status === "Holiday" && r.holiday
        ? holidayName(r.holiday, t)
        : r.status === "Late"
          ? t("att.lateBy", { dur: f.duration(r.lateMinutes) })
          : r.status === "Early out"
            ? t("att.earlyBy", { dur: f.duration(r.earlyMinutes) })
            : PROBLEM.includes(r.status)
              ? statusLabel(t, r.status)
              : shiftName(t, r.shiftCode, r.shiftName);
  const review = r.review?.status === "pending";
  const time = (p: AttendanceRecord["clockIn"], warn: boolean) => (
    <span className={cn(!p ? "text-app-ink-3" : warn ? "text-app-warning" : "text-app-ink")}>
      {p ? f.time(p.at) : "--:--"}
    </span>
  );
  return (
    <ListRow
      leading={
        <span
          className={cn(
            "flex h-11 w-10 shrink-0 flex-col items-center justify-center rounded-[12px]",
            today ? "bg-app-plum text-white" : "bg-app-sunken",
            !today && (off ? "text-app-ink-3" : "text-app-ink"),
          )}
        >
          <span
            className={cn(
              "text-[11px] leading-3 font-bold",
              today ? "text-white/75" : "text-app-ink-3",
            )}
          >
            {f.weekdayShort(r.date)}
          </span>
          <span className="text-[17px] leading-[22px] font-[750] tabular-nums">
            {parseYmd(r.date).getDate()}
          </span>
        </span>
      }
      title={
        punched ? (
          <span className="tabular-nums">
            {time(r.clockIn, r.lateMinutes > 0)}
            <span className="px-1.5 text-app-ink-3">–</span>
            {time(r.clockOut, r.earlyMinutes > 0)}
          </span>
        ) : (
          <span className={cn(off ? "text-app-ink-3" : tone === "bad" && "text-app-danger")}>
            {r.status === "Day off" ? t("sch.off") : status}
          </span>
        )
      }
      subtitle={
        punched ? (
          <span
            className={cn(
              "inline-flex max-w-full items-center gap-1",
              tone === "bad"
                ? "font-semibold text-app-danger"
                : tone === "warn"
                  ? "font-semibold text-app-warning"
                  : undefined,
            )}
          >
            {review && <ShieldAlert size={13} className="shrink-0 text-app-warning" />}
            <span className="truncate">{status}</span>
          </span>
        ) : undefined
      }
      to={`/app/kehadiran/riwayat/${r.date}`}
    />
  );
}

/**
 * Month picker: a year switcher over a 3 x 4 grid. Months without records
 * (before the history starts, or still to come) are shown but disabled.
 */
function MonthGridSheet({
  open,
  onOpenChange,
  value,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string;
  onPick: (month: string) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const min = monthKey(MIN_OFFSET);
  const max = monthKey(0);
  const [year, setYear] = useState(() => Number(value.slice(0, 4)));
  const minYear = Number(min.slice(0, 4));
  const maxYear = Number(max.slice(0, 4));
  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => {
        if (o) setYear(Number(value.slice(0, 4)));
        onOpenChange(o);
      }}
      title={t("log.chooseMonth")}
    >
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          aria-label={t("log.prevYear")}
          disabled={year <= minYear}
          onClick={() => setYear((y) => y - 1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink outline-none disabled:opacity-35"
        >
          <ChevronLeft size={19} />
        </button>
        <span className="text-[17px] font-bold tabular-nums">{year}</span>
        <button
          type="button"
          aria-label={t("log.nextYear")}
          disabled={year >= maxYear}
          onClick={() => setYear((y) => y + 1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink outline-none disabled:opacity-35"
        >
          <ChevronRight size={19} />
        </button>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 pb-1">
        {f.monthsShort.map((label, i) => {
          const m = `${year}-${String(i + 1).padStart(2, "0")}`;
          const on = m === value;
          const off = m < min || m > max;
          return (
            <button
              key={m}
              type="button"
              disabled={off}
              aria-pressed={on}
              onClick={() => {
                haptic();
                onPick(m);
              }}
              className={cn(
                "app-press h-12 rounded-[14px] text-[15px] font-semibold outline-none disabled:opacity-35",
                on ? "bg-app-magenta text-white" : "bg-app-sunken/70 text-app-ink",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}
