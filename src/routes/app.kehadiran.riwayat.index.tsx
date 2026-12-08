import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CalendarDays, Check, ChevronDown, ChevronRight, ShieldAlert, History } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { holidayName } from "@/lib/app/describe";
import { day, monthKey, parseYmd } from "@/mocks/dates";
import { employeeAttendance, type AttendanceRecord } from "@/lib/api/time";
import {
  AppLink,
  BottomSheet,
  EmptyState,
  Header,
  SheetOption,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { PROBLEM, dayTone, shiftName, statusLabel } from "@/components/mobile/attendance/status";

/**
 * T7 Log absen, laid out like Talenta's attendance log: pick a month, see
 * the period and its figures (late, left early, absent, no clock-out; "show
 * more" adds on time and time off), each a filter; then one row
 * per day with the clock-in and clock-out times.
 */
type Filter = "all" | "onTime" | "late" | "early" | "absent" | "noOut" | "leave" | "review";
const FILTERS: Filter[] = ["all", "onTime", "late", "early", "absent", "noOut", "leave", "review"];

export const Route = createFileRoute("/app/kehadiran/riwayat/")({
  validateSearch: (s: Record<string, unknown>): { status?: Filter; bulan?: string } => ({
    status: FILTERS.includes(s.status as Filter) ? (s.status as Filter) : undefined,
    bulan: typeof s.bulan === "string" && /^\d{4}-\d{2}$/.test(s.bulan) ? s.bulan : undefined,
  }),
  component: History_,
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
      return r.status === "Absent";
    case "noOut":
      return r.status === "No clock out";
    case "leave":
      return r.status === "Time off";
    case "review":
      return !!(r.clockIn?.check === "flagged" || r.rejectedIn);
    default:
      return true;
  }
}

function History_() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate({ from: "/app/kehadiran/riwayat/" });
  const search = Route.useSearch();
  const filter = search.status ?? "all";
  const key = search.bulan ?? monthKey(0);
  const months = Array.from({ length: -MIN_OFFSET + 1 }, (_, i) => monthKey(-i));
  const q = useApi(() => employeeAttendance(me.id, key), [me.id, key]);
  const [picker, setPicker] = useState(false);
  const [more, setMore] = useState(false);

  const setSearch = (patch: { status?: Filter; bulan?: string }) => {
    haptic();
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });
  };

  const rows = useMemo(
    () =>
      (q.data?.days ?? [])
        .filter((d) => d.date <= day(0) && d.status !== "Scheduled")
        .filter((d) => matches(filter, d))
        .reverse(),
    [q.data, filter],
  );

  const counts = useMemo(() => {
    const days = (q.data?.days ?? []).filter((d) => d.date <= day(0));
    return Object.fromEntries(
      FILTERS.map((k) => [k, days.filter((d) => matches(k, d)).length]),
    ) as Record<Filter, number>;
  }, [q.data]);

  const first = `${key}-01`;
  const last = (() => {
    const d = parseYmd(first);
    return new Date(d.getFullYear(), d.getMonth() + 1, 0);
  })();
  const main: Filter[] = ["late", "early", "absent", "noOut"];
  const extra: Filter[] = ["onTime", "leave"];
  const toggle = (k: Filter) => setSearch({ status: filter === k ? undefined : k });

  return (
    <Screen
      header={<Header title={t("log.title")} backTo="/app/kehadiran" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody className="gap-5 pt-2">
        {/* Period and figures, like Talenta's attendance log header. */}
        <section className="rounded-app-card bg-app-surface p-4 shadow-app-card">
          <button
            type="button"
            onClick={() => {
              haptic();
              setPicker(true);
            }}
            className="app-press flex h-12 w-full items-center gap-3 rounded-[16px] border border-app-line px-3.5 text-left outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/15"
          >
            <CalendarDays size={20} className="shrink-0 text-app-plum" />
            <span className="flex-1 text-[16px] font-semibold text-app-ink">{f.month(key)}</span>
            <ChevronDown size={18} className="text-app-ink-3" />
          </button>
          <p className="mt-3 px-1 text-[13px] font-semibold text-app-ink-2 tabular-nums">
            {f.date(first)} – {f.date(last)}
          </p>
          {!q.data ? (
            <Skeleton className="mt-3 h-[52px] rounded-[14px]" />
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[...main, ...(more ? extra : [])].map((k) => (
                  <Figure
                    key={k}
                    label={t(`log.${k}`)}
                    value={counts[k]}
                    on={filter === k}
                    warn={k !== "onTime" && k !== "leave"}
                    onClick={() => toggle(k)}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMore((m) => !m)}
                className="app-press mx-auto mt-2 block rounded-full px-3 py-1.5 text-[14px] font-semibold text-app-magenta outline-none"
              >
                {more ? t("log.less") : t("log.more")}
              </button>
            </>
          )}
        </section>

        {/* Days */}
        {!q.data ? (
          <SkeletonList rows={6} />
        ) : !rows.length ? (
          <EmptyState
            icon={History}
            tone="plum"
            title={filter === "all" ? t("log.empty") : t("log.emptyFilter")}
          />
        ) : (
          // Edge to edge, like a table: no card, no side gutters.
          <section className="-mx-5 border-y border-app-line bg-app-surface">
            <div className="grid grid-cols-[1fr_64px_64px_16px] items-center gap-2 border-b border-app-line bg-app-sunken/50 px-5 py-2 text-[12px] font-semibold text-app-ink-3">
              <span>{t("log.date")}</span>
              <span className="text-center">{t("log.in")}</span>
              <span className="text-center">{t("log.out")}</span>
              <span />
            </div>
            {rows.map((r, i) => (
              <LogRow key={r.date} r={r} divider={i > 0} />
            ))}
          </section>
        )}
      </ScreenBody>

      <BottomSheet open={picker} onOpenChange={setPicker} title={t("log.chooseMonth")}>
        <div className="-mx-2 flex flex-col gap-0.5">
          {months.map((m) => (
            <SheetOption
              key={m}
              title={f.month(m)}
              selected={m === key}
              onClick={() => {
                setPicker(false);
                setSearch({ bulan: m === monthKey(0) ? undefined : m, status: undefined });
              }}
              trailing={m === key ? <Check size={18} className="text-app-plum" /> : undefined}
            />
          ))}
        </div>
      </BottomSheet>
    </Screen>
  );
}

/** A figure that filters the list when tapped (tap again to clear). */
function Figure({
  label,
  value,
  on,
  warn,
  onClick,
}: {
  label: string;
  value: number;
  on: boolean;
  warn: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "app-press flex h-12 min-w-0 items-center justify-between gap-2 rounded-[14px] px-3.5 text-left outline-none",
        on ? "bg-app-plum-tint ring-1 ring-app-plum/25" : "bg-app-sunken/70",
      )}
    >
      <span className="min-w-0 truncate text-[14px] font-medium text-app-ink-2">{label}</span>
      <span
        className={cn(
          "text-[18px] leading-6 font-bold tabular-nums",
          value && warn ? "text-app-magenta" : value ? "text-app-ink" : "text-app-ink-3",
        )}
      >
        {value}
      </span>
    </button>
  );
}

/** One day: date and day status, clock-in and clock-out times. */
function LogRow({ r, divider }: { r: AttendanceRecord; divider: boolean }) {
  const { t } = useT();
  const f = useFmt();
  const off = r.status === "Day off" || r.status === "Holiday";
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
  const tone = dayTone(r.status);
  const review = r.clockIn?.check === "flagged" && r.clockIn.review?.status !== "accepted";
  const time = (p: AttendanceRecord["clockIn"], late?: boolean) => (
    <span
      className={cn(
        "text-center text-[15px] font-semibold tabular-nums",
        p ? (late ? "text-app-warning" : "text-app-ink") : "text-app-ink-3",
      )}
    >
      {p ? f.time(p.at) : "–"}
    </span>
  );
  return (
    <AppLink
      to={`/app/kehadiran/riwayat/${r.date}`}
      className={cn(
        "app-press-row grid min-h-[60px] grid-cols-[1fr_64px_64px_16px] items-center gap-2 px-5 py-2.5 outline-none",
        divider && "border-t border-app-line",
      )}
    >
      <span className="min-w-0">
        <span
          className={cn(
            "block text-[15px] font-semibold",
            off ? "text-app-danger" : r.date === day(0) ? "text-app-plum" : "text-app-ink",
          )}
        >
          {f.weekdayShort(r.date)}, {f.dayMonth(r.date)}
        </span>
        <span
          className={cn(
            "mt-0.5 flex items-center gap-1 truncate text-[13px]",
            off
              ? "text-app-danger/80"
              : tone === "bad"
                ? "font-semibold text-app-danger"
                : tone === "warn"
                  ? "font-semibold text-app-warning"
                  : "text-app-ink-2",
          )}
        >
          {review && <ShieldAlert size={13} className="shrink-0 text-app-warning" />}
          <span className="truncate">{status}</span>
        </span>
      </span>
      {time(r.clockIn, r.status === "Late")}
      {time(r.clockOut, r.status === "Early out")}
      <ChevronRight size={18} className="text-app-ink-3" />
    </AppLink>
  );
}
