import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarClock,
  CalendarDays,
  ChevronRight,
  History,
  Repeat2,
  ShieldAlert,
  TreePalm,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day, monthKey, parseYmd, weekStart, ymd } from "@/mocks/dates";
import { getTodayCard } from "@/lib/api/app";
import { employeeAttendance } from "@/lib/api/time";
import { myCorrections, myShiftChanges, mySchedule } from "@/lib/api/app-attendance";
import {
  AppLink,
  Card,
  Header,
  IconTile,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  IconButton,
} from "@/components/mobile";
import { useNavigate } from "@tanstack/react-router";
import { AttendanceBlock, AttendanceBlockSkeleton } from "@/components/mobile/attendance-block";
import { MonthStrip } from "@/components/mobile/attendance/month-dots";

/**
 * T1 Kehadiran tab: today's card (the day's one action), this month at a
 * glance, this week's shifts, and the way into history, corrections and
 * the schedule.
 */
export const Route = createFileRoute("/app/kehadiran/")({
  component: Attendance,
});

function Attendance() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const today = useApi(() => getTodayCard(me.id), [me.id]);
  return (
    <Screen
      header={
        <Header
          large
          back={false}
          title={t("screen.kehadiran")}
          action={
            <IconButton
              icon={CalendarDays}
              label={t("att.schedule")}
              onClick={() => navigate({ to: "/app/jadwal" })}
            />
          }
        />
      }
      onRefresh={async () => {
        invalidate();
        await today.reload();
      }}
    >
      <ScreenBody className="gap-8 pt-0">
        <Banner />
        <div className="app-hero-surface rounded-app-hero px-5 pt-6 pb-5 shadow-app-hero">
          {today.data ? <AttendanceBlock card={today.data} /> : <AttendanceBlockSkeleton />}
        </div>
        <Month />
        <Week />
        <More />
      </ScreenBody>
    </Screen>
  );
}

// ── Banner: a clock-in HR rejected and not corrected yet ───────────────────

function Banner() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const month = useApi(() => employeeAttendance(me.id, monthKey(0)), [me.id]);
  const cors = useApi(() => myCorrections(me.id), [me.id]);
  if (!month.data || !cors.data) return null;
  const rejected = month.data.days
    .filter((d) => d.rejectedIn && d.date >= day(-7))
    .filter(
      (d) =>
        !cors.data!.some(
          (c) => c.date === d.date && (c.status === "pending" || c.status === "approved"),
        ),
    )
    .at(-1);
  if (!rejected) return null;
  return (
    <Card
      to={`/app/kehadiran/koreksi/baru?tanggal=${rejected.date}&kategori=rejected`}
      className="flex items-center gap-3.5 p-4"
    >
      <IconTile icon={ShieldAlert} tone="rose" size="lg" />
      <div className="min-w-0 flex-1">
        <p className="text-app-headline text-app-ink">
          {t("att.rejectedBanner", { date: f.dayMonth(rejected.date) })}
        </p>
        <p className="mt-0.5 text-app-subhead text-app-ink-2">{t("att.rejectedBannerLine")}</p>
      </div>
      <ChevronRight size={18} className="shrink-0 text-app-ink-3" />
    </Card>
  );
}

// ── This month ──────────────────────────────────────────────────────────────

function Month() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const key = monthKey(0);
  const { data } = useApi(() => employeeAttendance(me.id, key), [me.id, key]);
  const cells = data
    ? ([
        ["onTime", data.recap.onTimeDays, "text-app-success"],
        ["late", data.recap.lateCount, "text-app-warning"],
        ["absent", data.recap.absentDays, "text-app-danger"],
        ["leave", data.recap.leaveDays, "text-app-info"],
      ] as const)
    : null;
  return (
    <section>
      <SectionTitle
        title={t("att.month")}
        action={t("att.monthLink")}
        to="/app/kehadiran/riwayat"
      />
      {!data || !cells ? (
        <Skeleton className="h-[204px] rounded-app-card" />
      ) : (
        <div className="rounded-app-card bg-app-surface shadow-app-card">
          <AppLink to="/app/kehadiran/riwayat" className="app-press block px-5 pt-5 pb-4">
            <div className="flex items-end justify-between gap-3">
              <p className="flex items-baseline gap-1.5">
                <span className="text-[44px] leading-[44px] font-[750] tracking-[-0.045em] text-app-ink tabular-nums">
                  {Math.round(data.recap.attendanceRate)}
                  <span className="text-[26px] tracking-[-0.02em]">%</span>
                </span>
                <span className="text-[15px] font-semibold text-app-ink-2">{t("att.rate")}</span>
              </p>
              <p className="pb-1 text-[14px] font-semibold text-app-ink-3">{f.month(key)}</p>
            </div>
            <div className="mt-4">
              <MonthStrip monthKey={key} days={data.days} />
            </div>
          </AppLink>
          <div className="grid grid-cols-4 border-t border-app-line px-2 py-2">
            {cells.map(([k, n, tone], i) => (
              <AppLink
                key={k}
                to={`/app/kehadiran/riwayat?status=${k}`}
                className={cn(
                  "app-press flex flex-col items-center rounded-[18px] py-2.5 active:bg-app-sunken",
                  i > 0 &&
                    "relative before:absolute before:top-3 before:bottom-3 before:left-0 before:w-px before:bg-app-line",
                )}
              >
                <span
                  className={cn(
                    "text-[24px] leading-8 font-[750] tracking-[-0.03em] tabular-nums",
                    n ? tone : "text-app-ink-3",
                  )}
                >
                  {n}
                </span>
                <span className="text-center text-[13px] leading-4 font-semibold whitespace-nowrap text-app-ink-2">
                  {t(`log.${k}`)}
                </span>
              </AppLink>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// ── This week ───────────────────────────────────────────────────────────────

function Week() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const from = ymd(weekStart());
  const { data } = useApi(() => mySchedule(me.id, from, 7), [me.id, from]);
  const today = day(0);
  return (
    <section>
      <SectionTitle title={t("att.week")} action={t("att.weekLink")} to="/app/jadwal" />
      {!data ? (
        <Skeleton className="h-[112px] rounded-app-card" />
      ) : (
        <AppLink
          to="/app/jadwal"
          className="app-press grid grid-cols-7 gap-1 rounded-app-card bg-app-surface p-2 shadow-app-card"
        >
          {data.map((d) => {
            const isToday = d.date === today;
            const work = d.kind === "work";
            return (
              <span
                key={d.date}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-[18px] py-3",
                  isToday && "bg-app-plum text-white",
                )}
              >
                <span
                  className={cn(
                    "text-[12px] font-semibold",
                    isToday ? "text-white/75" : "text-app-ink-3",
                  )}
                >
                  {f.weekdayShort(d.date)}
                </span>
                <span
                  className={cn(
                    "text-[18px] leading-6 font-bold tabular-nums",
                    isToday ? "text-white" : d.date < today ? "text-app-ink-2" : "text-app-ink",
                  )}
                >
                  {parseYmd(d.date).getDate()}
                </span>
                <span
                  className={cn(
                    "mt-0.5 rounded-full px-1.5 py-0.5 text-[11px] leading-[14px] font-bold",
                    isToday
                      ? "bg-white/18 text-white"
                      : work
                        ? "bg-app-sunken text-app-ink-2"
                        : "text-app-ink-3",
                  )}
                >
                  {d.timeOff ? (
                    <TreePalm size={12} strokeWidth={2.4} className="my-px" />
                  ) : work ? (
                    d.code
                  ) : (
                    "–"
                  )}
                </span>
              </span>
            );
          })}
        </AppLink>
      )}
    </section>
  );
}

// ── More ────────────────────────────────────────────────────────────────────

function More() {
  const me = useMe();
  const { t } = useT();
  const cors = useApi(() => myCorrections(me.id), [me.id]);
  const shifts = useApi(() => myShiftChanges(me.id), [me.id]);
  const pc = cors.data?.filter((c) => c.status === "pending").length ?? 0;
  const ps = shifts.data?.filter((c) => c.status === "pending").length ?? 0;
  return (
    <ListGroup title={t("att.more")}>
      <ListRow
        icon={History}
        tone="plum"
        title={t("att.history")}
        subtitle={t("att.historyHint")}
        to="/app/kehadiran/riwayat"
      />
      <ListRow
        icon={CalendarClock}
        tone="orange"
        title={t("att.corrections")}
        subtitle={pc ? undefined : t("att.correctionsHint")}
        meta={pc ? <span className="text-app-warning">{t("att.pendingN", { n: pc })}</span> : null}
        to="/app/kehadiran/koreksi"
      />
      <ListRow
        icon={CalendarDays}
        tone="teal"
        title={t("att.schedule")}
        subtitle={t("att.scheduleHint")}
        to="/app/jadwal"
      />
      <ListRow
        icon={Repeat2}
        tone="teal"
        title={t("att.shiftRequests")}
        subtitle={ps ? undefined : t("att.shiftRequestsHint")}
        meta={ps ? <span className="text-app-warning">{t("att.pendingN", { n: ps })}</span> : null}
        to="/app/jadwal/pengajuan"
      />
    </ListGroup>
  );
}
