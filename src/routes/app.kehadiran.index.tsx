import { createFileRoute } from "@tanstack/react-router";
import { LogIn, LogOut, ChevronRight, ShieldAlert } from "lucide-react";
import { holidayName } from "@/lib/app/describe";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day, monthKey } from "@/mocks/dates";
import { getTodayCard, type TodayCard } from "@/lib/api/app";
import { employeeAttendance, getAttendance } from "@/lib/api/time";
import { myCorrections } from "@/lib/api/app-attendance";
import {
  Card,
  IconTile,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
} from "@/components/mobile";
import {
  AttendanceBackdrop,
  AttendanceActions,
  AttendanceBlockSkeleton,
  LiveBadge,
} from "@/components/mobile/attendance-block";
import { StoredPhoto } from "@/components/mobile/attendance/shared";
import { stationById } from "@/mocks/time/stations";

/**
 * T1 Kehadiran tab, laid out like Talenta's Live Attendance: the live clock,
 * today's schedule and the two buttons on a dark top (the same block as
 * Beranda), then today's attendance log (each punch with its selfie, the
 * station and the time; "Lihat log" opens the attendance log).
 */
export const Route = createFileRoute("/app/kehadiran/")({
  component: Attendance,
});

function Attendance() {
  const me = useMe();
  const { t } = useT();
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
        </header>
        <div className="relative mt-5 px-5">
          {today.data ? <KehadiranTop card={today.data} /> : <AttendanceBlockSkeleton />}
        </div>
      </div>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-canvas">
        <ScreenBody className="gap-8 px-4 pt-6">
          <Banner />
          <TodayLog />
        </ScreenBody>
      </div>
    </Screen>
  );
}

// ── Top: today's date and hours, the two buttons ───────────────────────────

/**
 * The Kehadiran top. Beranda already shows the big clock and the log below
 * shows the punches, so this shows the date with today's hours and status,
 * and the two buttons.
 */
function KehadiranTop({ card }: { card: TodayCard }) {
  const { t } = useT();
  const f = useFmt();
  const isWork = card.shift.kind === "work" && !["leave", "off", "holiday"].includes(card.state);
  const clockedIn = !!card.clockIn;
  const dayStatus =
    card.state === "leave"
      ? (card.timeOffName ?? t("today.state.leave"))
      : card.state === "holiday"
        ? card.holidayName
          ? holidayName(card.holidayName, t)
          : t("today.state.holiday")
        : t("today.state.off");
  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-white/60">{f.weekdayDate(card.date)}</p>
          <p className="mt-0.5 truncate text-[24px] leading-8 font-bold tracking-[-0.02em] text-white tabular-nums">
            {isWork ? `${card.shift.start} – ${card.shift.end}` : dayStatus}
          </p>
        </div>
        {isWork && (
          <span className="shrink-0 pb-1">
            <LiveBadge on={clockedIn}>
              {clockedIn ? t("home.badge.in") : t("today.state.open")}
            </LiveBadge>
          </span>
        )}
      </div>

      <div className="mt-5">
        <AttendanceActions card={card} />
      </div>
    </>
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
