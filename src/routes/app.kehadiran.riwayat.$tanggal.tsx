import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CalendarOff, Fingerprint, Lock, MapPin, PenLine, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi } from "@/lib/use-api";
import { useT, type TFn } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { holidayName } from "@/lib/app/describe";
import { day } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { placeOf } from "@/mocks/time/geo";
import { shiftByCode } from "@/mocks/time/shifts";
import { getAttendance, type AttendanceRecord, type Punch } from "@/lib/api/time";
import { myCorrections } from "@/lib/api/app-attendance";
import {
  EmptyState,
  Header,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  StatusPill,
  type StatusTone,
} from "@/components/mobile";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";
import {
  HistoryGroup,
  HistoryPanel,
  Note,
  RowStatus,
  SummaryCard,
} from "@/components/mobile/requests";
import { StoredPhoto } from "@/components/mobile/attendance/shared";
import {
  CORRECTABLE,
  dayTone,
  shiftName,
  statusLabel,
} from "@/components/mobile/attendance/status";
import { correctionArt } from "@/components/mobile/attendance/correction-meta";

/**
 * T8 Day detail, like the request details: the shift, the day's status and
 * its figures on the plum card; each punch with its selfie, place and check
 * result, the corrections and HR's changes on the panel; a correction when
 * the day needs one.
 */
export const Route = createFileRoute("/app/kehadiran/riwayat/$tanggal")({
  component: DayDetail,
});

function DayDetail() {
  const { tanggal } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => getAttendance(me.id, tanggal), [me.id, tanggal]);
  const cors = useApi(() => myCorrections(me.id), [me.id]);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(tanggal);
  const r = q.data;

  const mine = (cors.data ?? []).filter((c) => c.date === tanggal);
  const live = mine.some((c) => c.status === "pending");
  const work = !!r?.scheduleIn;
  const canCorrect =
    !!r &&
    work &&
    !r.locked &&
    tanggal <= day(0) &&
    !live &&
    CORRECTABLE.includes(r.status) &&
    !(tanggal === day(0) && r.status === "Not clocked in");

  const footer = canCorrect ? (
    <PillButton
      block
      icon={PenLine}
      onClick={() =>
        navigate({
          to: "/app/kehadiran/koreksi/baru",
          search: {
            tanggal,
            ...(r?.review?.status === "rejected" ? { kategori: "rejected" } : {}),
          },
        })
      }
    >
      {t("day.correct")}
    </PillButton>
  ) : undefined;

  return (
    <Screen
      header={
        <Header
          title={valid ? f.weekdayDate(tanggal) : t("screen.kehadiran.riwayat.tanggal")}
          backTo="/app/kehadiran/riwayat"
        />
      }
      footer={footer}
    >
      <ScreenBody>
        {q.error || !valid ? (
          <EmptyState icon={CalendarOff} title={t("day.notFound")} />
        ) : !r ? (
          <>
            <SkeletonCard className="h-[220px]" />
            <Skeleton className="h-[360px] rounded-app-card" />
          </>
        ) : (
          <>
            <Summary r={r} />
            <HistoryPanel noFooter={!footer}>
              {r.review?.status === "rejected" && <Rejected r={r} />}
              {(work || r.clockIn) && (
                <section>
                  <SectionTitle title={t("day.punches")} />
                  <div className="grid grid-cols-2 items-start gap-3">
                    <PunchCard kind="in" punch={r.clockIn} r={r} />
                    <PunchCard kind="out" punch={r.clockOut} r={r} />
                  </div>
                </section>
              )}
              {mine.length > 0 && (
                <HistoryGroup title={t("day.corrections")}>
                  {mine.map((c) => (
                    <ListRow
                      key={c.id}
                      leading={<IllustratedTile name={correctionArt(c.category)} size={40} />}
                      title={t(`cor.cat.${c.category}`)}
                      subtitle={`${c.clockIn ?? "--:--"}–${c.clockOut ?? "--:--"}`}
                      meta={<RowStatus pill status={c.status} steps={c.steps} />}
                      to={`/app/kehadiran/koreksi/${c.id}`}
                    />
                  ))}
                </HistoryGroup>
              )}
              {r.log.length > 0 && <ChangeLog r={r} />}
              {r.locked && work && (
                <Note icon={Lock} tone="plum">
                  {t("day.locked")}
                </Note>
              )}
              {!work && !r.clockIn && !r.timeOff && !r.holiday && (
                <p className="px-1 py-6 text-center text-app-callout text-app-ink-2">
                  {t("day.offLine")}
                </p>
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Summary ─────────────────────────────────────────────────────────────────

const TONE_PILL: Record<ReturnType<typeof dayTone>, StatusTone> = {
  ok: "success",
  warn: "pending",
  bad: "danger",
  off: "neutral",
  idle: "neutral",
};

function Summary({ r }: { r: AttendanceRecord }) {
  const { t } = useT();
  const f = useFmt();
  const s = shiftByCode(r.shiftCode);
  const work = !!r.scheduleIn;
  const label =
    r.status === "Late"
      ? t("att.lateBy", { dur: f.durationLong(r.lateMinutes) })
      : r.status === "Early out"
        ? t("att.earlyBy", { dur: f.duration(r.earlyMinutes) })
        : statusLabel(t, r.status);
  const art: IllustratedKey = r.timeOff ? "leave" : work ? "clock" : "calendar";
  const title = r.timeOff
    ? t(`policy.${r.timeOff.policyId}`)
    : r.holiday
      ? holidayName(r.holiday, t)
      : work
        ? `${r.scheduleIn}–${r.scheduleOut}`
        : statusLabel(t, r.status);
  const figures: [string, string][] = [];
  if (r.workMinutes) figures.push([t("day.work"), f.duration(r.workMinutes)]);
  if (r.lateMinutes) figures.push([t("day.late"), f.duration(r.lateMinutes)]);
  if (r.earlyMinutes) figures.push([t("day.early"), f.duration(r.earlyMinutes)]);
  if (r.overtimeMinutes) figures.push([t("day.overtime"), f.duration(r.overtimeMinutes)]);
  return (
    <SummaryCard
      plum
      art={art}
      status={
        <StatusPill tone={TONE_PILL[dayTone(r.status)]} className="max-w-[60%]">
          {label}
        </StatusPill>
      }
      eyebrow={work ? shiftName(t, r.shiftCode, r.shiftName) : undefined}
      title={<span className="tabular-nums">{title}</span>}
      caption={
        work && s?.breakStart ? `${t("day.break")} ${s.breakStart}–${s.breakEnd}` : undefined
      }
    >
      {figures.length > 0 && (
        <div className="-mx-2 mt-4 flex rounded-[18px] bg-white/12">
          {figures.map(([k, v], i) => (
            <div key={k} className="flex min-w-0 flex-1">
              {i > 0 && <span aria-hidden className="my-3.5 w-px shrink-0 bg-white/18" />}
              <div className="min-w-0 flex-1 px-4 py-3">
                <p className="truncate text-[12.5px] font-semibold text-white/65">{k}</p>
                <p className="mt-0.5 text-[18px] leading-6 font-[750] tracking-[-0.02em] whitespace-nowrap text-white tabular-nums">
                  {v}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </SummaryCard>
  );
}

// ── Punch cards ─────────────────────────────────────────────────────────────

function checkPill(t: TFn, p: Punch): { tone: StatusTone; text: string } | null {
  if (p.check === "flagged") {
    const st = p.review?.status ?? "pending";
    return {
      tone: st === "accepted" ? "success" : st === "rejected" ? "danger" : "pending",
      text: t(`att.check.${st}`),
    };
  }
  if (p.check === "passed") return { tone: "success", text: t("att.check.passed") };
  return null;
}

function PunchCard({
  kind,
  punch,
  r,
}: {
  kind: "in" | "out";
  punch: Punch | null;
  r: AttendanceRecord;
}) {
  const { t } = useT();
  const f = useFmt();
  const me = useMe();
  const label = t(kind === "in" ? "day.clockIn" : "day.clockOut");
  if (!punch)
    return (
      <div className="flex min-h-[280px] flex-col rounded-[22px] border-2 border-dashed border-app-line p-4">
        <p className="text-[14px] font-semibold text-app-ink-2">{label}</p>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <span className="text-[28px] leading-9 font-[750] text-app-ink-3">--:--</span>
          <p className="mt-1 text-app-footnote text-app-ink-3">
            {t(kind === "in" ? "day.noneIn" : "day.noneOut")}
          </p>
        </div>
      </div>
    );
  const pill = checkPill(t, punch);
  const late = kind === "in" ? r.lateMinutes : r.earlyMinutes;
  const where =
    placeOf(punch.location, me.branchId) ??
    (punch.method === "Attendance machine import"
      ? t("day.machine")
      : r.source === "Correction request"
        ? t("day.correction")
        : t("day.manual"));
  const Icon =
    punch.method === "Attendance machine import"
      ? Fingerprint
      : punch.method === "Manual adjustment"
        ? PenLine
        : MapPin;
  return (
    <div className="flex flex-col overflow-hidden rounded-[22px] bg-app-surface ring-1 ring-app-line">
      <div
        className={cn("relative w-full bg-app-sunken", punch.selfie ? "aspect-[4/5]" : "h-[104px]")}
      >
        {punch.selfie ? (
          <StoredPhoto path={punch.selfie} alt={label} className="h-full w-full" />
        ) : (
          <span className="flex h-full w-full items-center justify-center pt-6 text-app-ink-3">
            <Icon size={30} strokeWidth={1.7} />
          </span>
        )}
        <span className="absolute top-2.5 left-2.5 rounded-full bg-app-plum-night/70 px-2.5 py-1 text-[12px] font-bold text-white backdrop-blur-md">
          {label}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <p className="text-[26px] leading-8 font-[750] tracking-[-0.03em] text-app-ink tabular-nums">
          {f.time(punch.at)}
        </p>
        <p
          className={cn(
            "text-[13px] leading-[18px] font-semibold",
            late ? "text-app-warning" : "text-app-ink-3",
          )}
        >
          {r.status === "Rejected"
            ? t("att.status.Rejected")
            : late
              ? t(kind === "in" ? "att.lateBy" : "att.earlyBy", { dur: f.durationLong(late) })
              : t("att.status.On time")}
        </p>
        <p className="mt-2 flex items-start gap-1.5 text-app-footnote text-app-ink-2">
          <Icon size={14} strokeWidth={2.2} className="mt-0.5 shrink-0 text-app-ink-3" />
          <span className="line-clamp-2">{where}</span>
        </p>
        {pill && (
          <StatusPill tone={pill.tone} className="mt-2.5 h-6 self-start px-2 text-[12px]">
            {pill.text}
          </StatusPill>
        )}
      </div>
      {punch.note && (
        <p className="mx-3.5 mb-3.5 text-app-footnote text-app-ink-2">“{punch.note}”</p>
      )}
      {/* A rejection's reason sits on the day's banner; an accepted review's note stays here. */}
      {punch.review?.status === "accepted" && punch.review.note && (
        <p className="mx-3.5 mb-3.5 rounded-[12px] bg-app-sunken px-3 py-2 text-app-footnote text-app-ink">
          {punch.review.note}
        </p>
      )}
    </div>
  );
}

/** The day's attendance HR rejected at review: it doesn't count until a correction is approved. */
function Rejected({ r }: { r: AttendanceRecord }) {
  const { t } = useT();
  const f = useFmt();
  const note = r.review?.note;
  return (
    <div className="rounded-[20px] bg-app-danger-tint p-4">
      <p className="flex items-center gap-1.5 text-app-headline text-app-danger">
        <ShieldAlert size={17} className="shrink-0" />
        {t("att.rejectedBanner", { date: f.dayMonth(r.date) })}
      </p>
      {note && (
        <p className="mt-1.5 text-app-subhead text-app-ink-2">
          <span className="font-semibold text-app-ink">{t("day.hrNote")}: </span>
          {note}
        </p>
      )}
      <p className="mt-1.5 text-app-subhead text-app-ink-2">{t("att.rejectedBannerLine")}</p>
    </div>
  );
}

/** HR's changes to the day. The dashboard logs in English, so map the known actions. */
function ChangeLog({ r }: { r: AttendanceRecord }) {
  const { t } = useT();
  const f = useFmt();
  const action = (a: string) =>
    a.startsWith("Correction request approved")
      ? t("day.correction")
      : a.startsWith("Attendance outside the area approved") ||
          a.startsWith("Flagged clock-in accepted")
        ? t("att.check.accepted")
        : a.startsWith("Attendance rejected") || a.startsWith("Flagged clock-in rejected")
          ? t("att.check.rejected")
          : t("day.manual");
  return (
    <HistoryGroup title={t("day.log")}>
      {[...r.log].reverse().map((l, i) => {
        const who = employeeById(l.by);
        return (
          <ListRow
            key={i}
            leading={<IllustratedTile name="dataChange" size={40} />}
            title={action(l.action)}
            subtitle={`${who?.fullName ?? ""}${who ? ", " : ""}${f.dayMonth(l.at)} ${f.time(l.at)}`}
          />
        );
      })}
    </HistoryGroup>
  );
}
