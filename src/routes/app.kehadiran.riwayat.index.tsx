import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { ChevronLeft, ChevronRight, ShieldAlert, History } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { holidayName } from "@/lib/app/describe";
import { day, monthKey, parseYmd } from "@/mocks/dates";
import { employeeAttendance, type AttendanceRecord } from "@/lib/api/time";
import { stationById } from "@/mocks/time/stations";
import {
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  StatusPill,
  haptic,
} from "@/components/mobile";
import { HeatLegend, MonthHeatmap } from "@/components/mobile/attendance/month-dots";
import { PROBLEM, dayTone, shiftName, statusLabel } from "@/components/mobile/attendance/status";

/**
 * T7 Riwayat absen: one month (the payroll period) as a calendar heatmap,
 * the month's figures as filter chips, and one row per day.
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
  const offsets = Array.from({ length: -MIN_OFFSET + 1 }, (_, i) => monthKey(MIN_OFFSET + i));
  const idx = Math.max(0, offsets.indexOf(key));
  const q = useApi(() => employeeAttendance(me.id, key), [me.id, key]);

  const setSearch = (patch: { status?: Filter; bulan?: string }) => {
    haptic();
    navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
    });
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

  const recap = q.data?.recap;

  return (
    <Screen
      header={<Header large title={t("screen.kehadiran.riwayat")} backTo="/app/kehadiran" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody className="pt-0">
        {/* Month switcher */}
        <div className="-mt-1 flex items-center justify-between gap-2">
          <MonthButton
            dir="prev"
            disabled={idx <= 0}
            onClick={() => setSearch({ bulan: offsets[idx - 1] })}
          />
          <p className="text-app-title3 text-app-ink">{f.month(key)}</p>
          <MonthButton
            dir="next"
            disabled={idx >= offsets.length - 1}
            onClick={() => setSearch({ bulan: offsets[idx + 1] })}
          />
        </div>

        {/* Calendar + figures */}
        {!q.data || !recap ? (
          <Skeleton className="h-[420px] rounded-app-card" />
        ) : (
          <section className="rounded-app-card bg-app-surface shadow-app-card">
            <div className="grid grid-cols-3 px-2 pt-4 pb-3">
              <Stat label={t("log.rate")} value={`${Math.round(recap.attendanceRate)}%`} />
              <Stat label={t("log.workTime")} value={f.duration(recap.workMinutes)} divider />
              <Stat
                label={t("log.late")}
                value={recap.lateMinutes ? f.duration(recap.lateMinutes) : "0"}
                tone={recap.lateMinutes ? "text-app-warning" : undefined}
                divider
              />
            </div>
            <div className="border-t border-app-line px-4 pt-4 pb-4">
              <MonthHeatmap
                monthKey={key}
                days={q.data.days}
                highlight={filter === "all" ? undefined : (r) => matches(filter, r)}
              />
              <div className="mt-4">
                <HeatLegend />
              </div>
            </div>
          </section>
        )}

        {/* Insight chips (filters) */}
        <div className="app-no-scrollbar -mx-5 -my-2 flex gap-2 overflow-x-auto px-5 py-2">
          {FILTERS.map((k) => {
            const on = filter === k;
            const n = counts[k];
            if (k !== "all" && !n && !on) return null;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setSearch({ status: k === "all" ? undefined : k })}
                className={cn(
                  "app-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap outline-none",
                  on ? "bg-app-plum text-white" : "bg-app-surface text-app-ink shadow-app-card",
                )}
              >
                {t(`log.${k}`)}
                {k !== "all" && (
                  <span className={cn("tabular-nums", on ? "text-white/70" : "text-app-ink-3")}>
                    {n}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Days */}
        {!q.data ? (
          <SkeletonList rows={6} />
        ) : !rows.length ? (
          <EmptyState
            icon={History}
            tone="plum"
            title={t("log.empty")}
            body={filter === "all" ? t("log.emptyLine") : t("log.emptyFilter")}
          />
        ) : (
          <ListGroup>
            {rows.map((r) => (
              <DayRow key={r.date} r={r} />
            ))}
          </ListGroup>
        )}
      </ScreenBody>
    </Screen>
  );
}

function MonthButton({
  dir,
  disabled,
  onClick,
}: {
  dir: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  const { t } = useT();
  const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={t(dir === "prev" ? "log.prev" : "log.next")}
      disabled={disabled}
      onClick={onClick}
      className="app-press flex h-11 w-11 items-center justify-center rounded-full bg-app-surface text-app-ink shadow-app-card outline-none disabled:opacity-35"
    >
      <Icon size={20} strokeWidth={2.2} />
    </button>
  );
}

function Stat({
  label,
  value,
  tone,
  divider,
}: {
  label: string;
  value: string;
  tone?: string;
  divider?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center px-1",
        divider &&
          "relative before:absolute before:top-1 before:bottom-1 before:left-0 before:w-px before:bg-app-line",
      )}
    >
      <span
        className={cn(
          "text-[22px] leading-7 font-[750] tracking-[-0.03em] whitespace-nowrap tabular-nums",
          tone ?? "text-app-ink",
        )}
      >
        {value}
      </span>
      <span className="mt-0.5 text-[13px] font-semibold text-app-ink-2">{label}</span>
    </div>
  );
}

/** One day: date tile, times, shift and station, and a chip only for problems. */
function DayRow({ r }: { r: AttendanceRecord }) {
  const { t } = useT();
  const f = useFmt();
  const d = parseYmd(r.date);
  const tone = dayTone(r.status);
  const off = r.status === "Day off" || r.status === "Holiday";
  const station = stationById(r.clockIn?.stationId ?? r.clockOut?.stationId)?.name;
  const title = r.clockIn
    ? r.clockOut
      ? `${f.time(r.clockIn.at)} – ${f.time(r.clockOut.at)}`
      : t("log.inOnly", { time: f.time(r.clockIn.at) })
    : r.status === "Time off"
      ? r.timeOff
        ? t(`policy.${r.timeOff.policyId}`)
        : statusLabel(t, r.status)
      : r.status === "Holiday" && r.holiday
        ? holidayName(r.holiday, t)
        : statusLabel(t, r.status);
  const subtitle = off
    ? r.clockIn
      ? statusLabel(t, r.status)
      : undefined
    : [shiftName(t, r.shiftCode, r.shiftName), station].filter(Boolean).join(", ");
  const flagged = r.clockIn?.check === "flagged" || !!r.rejectedIn;
  const problem = PROBLEM.includes(r.status);
  return (
    <ListRow
      to={`/app/kehadiran/riwayat/${r.date}`}
      leading={
        <span
          className={cn(
            "flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px]",
            r.date === day(0) ? "bg-app-plum text-white" : "bg-app-sunken text-app-ink",
          )}
        >
          <span
            className={cn(
              "text-[11px] leading-3 font-bold",
              r.date === day(0) ? "text-white/70" : "text-app-ink-3",
            )}
          >
            {f.weekdayShort(r.date)}
          </span>
          <span className="text-[18px] leading-6 font-[750] tabular-nums">{d.getDate()}</span>
        </span>
      }
      title={
        <span className={cn("tabular-nums", off && !r.clockIn && "text-app-ink-2")}>{title}</span>
      }
      subtitle={subtitle}
      meta={
        problem ? (
          <StatusPill tone={tone === "bad" ? "danger" : "pending"} className="h-6 px-2">
            {/* Short in the list (the day screen spells it out). */}
            {r.status === "Late"
              ? `+${f.duration(r.lateMinutes)}`
              : r.status === "Early out"
                ? `−${f.duration(r.earlyMinutes)}`
                : statusLabel(t, r.status)}
          </StatusPill>
        ) : undefined
      }
      trailing={
        flagged ? (
          <ShieldAlert
            size={18}
            strokeWidth={2.2}
            className="shrink-0 text-app-magenta"
            aria-label={t("log.review")}
          />
        ) : undefined
      }
    />
  );
}
