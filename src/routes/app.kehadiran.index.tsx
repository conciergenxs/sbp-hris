import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarClock,
  CalendarDays,
  LogIn,
  LogOut,
  ChevronRight,
  History,
  Repeat2,
  ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day, monthKey } from "@/mocks/dates";
import { getTodayCard } from "@/lib/api/app";
import { employeeAttendance, getAttendance } from "@/lib/api/time";
import { myCorrections, myShiftChanges } from "@/lib/api/app-attendance";
import {
  AppLink,
  Card,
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
import {
  AttendanceBackdrop,
  AttendanceBlock,
  AttendanceBlockSkeleton,
} from "@/components/mobile/attendance-block";
import { StoredPhoto } from "@/components/mobile/attendance/shared";
import { stationById } from "@/mocks/time/stations";
import { MonthStrip } from "@/components/mobile/attendance/month-dots";

/**
 * T1 Kehadiran tab, laid out like Talenta's Live Attendance: the live clock,
 * today's schedule and the two buttons on a dark top (the same block as
 * Beranda), then today's attendance log (each punch with its selfie, the
 * station and the time; "Lihat log" opens the history), this month at a
 * glance, and the way into corrections and shift changes.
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
      statusBar="light"
      bleed
      onRefresh={async () => {
        invalidate();
        await today.reload();
      }}
    >
      <div className="relative overflow-hidden bg-[#1f0b1d] pb-12">
        <AttendanceBackdrop />
        <header className="relative flex items-center justify-between gap-3 px-5 pt-[calc(max(var(--app-sat),12px)+10px)]">
          <h1 className="text-[22px] leading-7 font-bold tracking-[-0.02em] text-white">
            {t("screen.kehadiran")}
          </h1>
          <IconButton
            icon={CalendarDays}
            label={t("att.schedule")}
            tone="glass"
            onClick={() => navigate({ to: "/app/jadwal" })}
          />
        </header>
        <div className="relative mt-5 px-5">
          {today.data ? <AttendanceBlock card={today.data} /> : <AttendanceBlockSkeleton />}
        </div>
      </div>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-canvas">
        <ScreenBody className="gap-8 px-4 pt-6">
          <Banner />
          <TodayLog />
          <Month />
          <More />
        </ScreenBody>
      </div>
    </Screen>
  );
}

// ── Today's attendance log ──────────────────────────────────────────────────

function TodayLog() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const date = day(0);
  const rec = useApi(() => getAttendance(me.id, date).catch(() => null), [me.id, date]);
  const punches = rec.data
    ? (
        [
          ["in", rec.data.clockIn],
          ["out", rec.data.clockOut],
        ] as const
      ).filter((x): x is readonly ["in" | "out", NonNullable<(typeof x)[1]>] => !!x[1])
    : [];
  return (
    <section>
      <SectionTitle title={t("att.log")} action={t("att.viewLog")} to="/app/kehadiran/riwayat" />
      {rec.loading && !rec.data ? (
        <Skeleton className="h-[72px] rounded-app-card" />
      ) : punches.length ? (
        <ListGroup>
          {punches.map(([kind, p]) => {
            const review = p.check === "flagged" && p.review?.status !== "accepted";
            return (
              <ListRow
                key={kind}
                leading={
                  p.selfie ? (
                    <StoredPhoto path={p.selfie} alt="" className="h-11 w-11 rounded-[12px]" />
                  ) : (
                    <IconTile icon={kind === "in" ? LogIn : LogOut} tone="plum" />
                  )
                }
                title={t(kind === "in" ? "today.clockIn" : "today.clockOut")}
                subtitle={stationById(p.stationId)?.name ?? undefined}
                value={f.time(p.at)}
                meta={
                  review ? <span className="text-app-warning">{t("att.inReview")}</span> : undefined
                }
                to={`/app/kehadiran/riwayat/${date}`}
              />
            );
          })}
        </ListGroup>
      ) : (
        <p className="rounded-app-card bg-app-surface px-4 py-5 text-center text-app-subhead text-app-ink-2 shadow-app-card">
          {t("att.logEmpty")}
        </p>
      )}
    </section>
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
        to="/app/kehadiran/riwayat"
      />
      <ListRow
        icon={CalendarClock}
        tone="orange"
        title={t("att.corrections")}
        meta={pc ? <span className="text-app-warning">{t("att.pendingN", { n: pc })}</span> : null}
        to="/app/kehadiran/koreksi"
      />
      <ListRow
        icon={Repeat2}
        tone="teal"
        title={t("att.shiftRequests")}
        meta={ps ? <span className="text-app-warning">{t("att.pendingN", { n: ps })}</span> : null}
        to="/app/jadwal/pengajuan"
      />
    </ListGroup>
  );
}
