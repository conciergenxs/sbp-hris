import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { holidayName } from "@/lib/app/describe";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day } from "@/mocks/dates";
import { getTodayCard, type TodayCard } from "@/lib/api/app";
import { getAttendance } from "@/lib/api/time";
import {
  IconButton,
  IconTile,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  useGoBack,
} from "@/components/mobile";
import {
  AttendanceBackdrop,
  AttendanceActions,
  ClockInIcon,
  ClockOutIcon,
  AttendanceBlockSkeleton,
  LiveBadge,
} from "@/components/mobile/attendance-block";
import { StoredPhoto } from "@/components/mobile/attendance/shared";
import { RejectedAttendanceBanner } from "@/components/mobile/attendance/rejected-banner";
import { placeOf } from "@/mocks/time/geo";

/**
 * T1 Kehadiran tab, laid out like Talenta's Live Attendance: the live clock,
 * today's schedule and the two buttons on a dark top (the same block as
 * Beranda), then today's attendance log (each punch with its selfie, the
 * place and the time; "Lihat log" opens the attendance log).
 */
export const Route = createFileRoute("/app/kehadiran/")({
  component: Attendance,
});

function Attendance() {
  const me = useMe();
  const { t } = useT();
  const today = useApi(() => getTodayCard(me.id), [me.id]);
  const goBack = useGoBack("/app");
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
        <header className="relative flex items-center gap-3 px-5 pt-[calc(max(var(--app-sat),12px)+10px)]">
          <IconButton icon={ChevronLeft} label={t("common.back")} tone="glass" onClick={goBack} />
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
          <RejectedAttendanceBanner />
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
            // The day is under review while a punch outside the area waits for HR.
            const review = p.check === "flagged" && p.review?.status === "pending";
            return (
              <ListRow
                key={kind}
                leading={
                  p.selfie ? (
                    <StoredPhoto path={p.selfie} alt="" className="h-11 w-11 rounded-[12px]" />
                  ) : (
                    <IconTile icon={kind === "in" ? ClockInIcon : ClockOutIcon} tone="plum" />
                  )
                }
                title={t(kind === "in" ? "today.clockIn" : "today.clockOut")}
                subtitle={placeOf(p.location, me.branchId) ?? undefined}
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
