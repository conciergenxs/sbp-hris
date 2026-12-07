import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  DoorOpen,
  ListChecks,
  TreePalm,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { holidayName } from "@/lib/app/describe";
import { addDays, day, monthKey, parseYmd, weekStart, ymd } from "@/mocks/dates";
import { mySchedule, shiftmates, type ScheduleDay } from "@/lib/api/app-attendance";
import { toMin } from "@/lib/api/time";
import {
  AvatarStack,
  BottomSheet,
  DetailRow,
  Header,
  IconButton,
  ListGroup,
  ListRow,
  LiveStatus,
  PillButton,
  Screen,
  ScreenBody,
  SegmentedPills,
  Skeleton,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { shiftName } from "@/components/mobile/attendance/status";

/**
 * S1 Jadwal saya: this week by default (day rows), or the month as a
 * calendar. Tap a day for the shift detail (S2), and ask for a change there.
 */
export const Route = createFileRoute("/app/jadwal/")({
  validateSearch: (s: Record<string, unknown>): { tampilan?: "bulan" } => ({
    tampilan: s.tampilan === "bulan" ? "bulan" : undefined,
  }),
  component: Schedule,
});

const WEEKS_BACK = 4;
const WEEKS_AHEAD = 8;

function workMinutes(d: ScheduleDay) {
  if (d.kind !== "work") return 0;
  let m = toMin(d.end) - toMin(d.start);
  if (m <= 0) m += 1440;
  if (d.breakStart && d.breakEnd) m -= toMin(d.breakEnd) - toMin(d.breakStart);
  return m;
}

function Schedule() {
  const { t } = useT();
  const navigate = useNavigate({ from: "/app/jadwal/" });
  const { tampilan } = Route.useSearch();
  const view = tampilan === "bulan" ? "month" : "week";
  const [open, setOpen] = useState<ScheduleDay | null>(null);

  return (
    <Screen
      header={
        <Header
          large
          title={t("screen.jadwal")}
          backTo="/app/kehadiran"
          action={
            <IconButton
              icon={ListChecks}
              label={t("sch.requests")}
              onClick={() => navigate({ to: "/app/jadwal/pengajuan" })}
            />
          }
        />
      }
      footer={
        <PillButton block onClick={() => navigate({ to: "/app/jadwal/tukar" })}>
          {t("sch.request")}
        </PillButton>
      }
      onRefresh={() => invalidate()}
    >
      <ScreenBody className="pt-0">
        <SegmentedPills
          value={view}
          onChange={(v) => {
            haptic();
            navigate({
              search: { tampilan: v === "month" ? "bulan" : undefined },
              replace: true,
            });
          }}
          options={[
            { value: "week", label: t("sch.week") },
            { value: "month", label: t("sch.month") },
          ]}
        />
        {view === "week" ? <WeekView onOpen={setOpen} /> : <MonthView onOpen={setOpen} />}
      </ScreenBody>
      <ShiftSheet day={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}

// ── Week ────────────────────────────────────────────────────────────────────

function WeekView({ onOpen }: { onOpen: (d: ScheduleDay) => void }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const [offset, setOffset] = useState(0);
  const from = ymd(addDays(weekStart(), offset * 7));
  const to = ymd(addDays(weekStart(), offset * 7 + 6));
  const { data } = useApi(() => mySchedule(me.id, from, 7), [me.id, from]);
  const today = day(0);
  const work = data?.filter((d) => d.kind === "work" && !d.timeOff) ?? [];
  const minutes = work.reduce((a, d) => a + workMinutes(d), 0);

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <NavButton
          dir="prev"
          label={t("sch.prevWeek")}
          disabled={offset <= -WEEKS_BACK}
          onClick={() => setOffset((o) => o - 1)}
        />
        <div className="text-center">
          <p className="text-app-title3 text-app-ink">{f.range(from, to)}</p>
          <p className="text-app-footnote text-app-ink-2">
            {data
              ? `${t("sch.workDays", { n: work.length })}, ${t("sch.hoursTotal", { dur: f.duration(minutes) })}`
              : " "}
          </p>
        </div>
        <NavButton
          dir="next"
          label={t("sch.nextWeek")}
          disabled={offset >= WEEKS_AHEAD}
          onClick={() => setOffset((o) => o + 1)}
        />
      </div>

      {!data ? (
        <SkeletonList rows={7} />
      ) : (
        <ListGroup>
          {data.map((d) => (
            <DayRow key={d.date} d={d} today={today} onClick={() => onOpen(d)} />
          ))}
        </ListGroup>
      )}
    </>
  );
}

function DayRow({ d, today, onClick }: { d: ScheduleDay; today: string; onClick: () => void }) {
  const { t } = useT();
  const f = useFmt();
  const isToday = d.date === today;
  const work = d.kind === "work";
  const title = d.timeOff
    ? t(`policy.${d.timeOff}`)
    : d.kind === "holiday"
      ? d.holiday
        ? holidayName(d.holiday, t)
        : t("sch.holiday")
      : work
        ? shiftName(t, d.code, d.name)
        : t("sch.off");
  return (
    <ListRow
      onClick={onClick}
      leading={
        <span
          className={cn(
            "flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px]",
            isToday ? "bg-app-plum text-white" : "bg-app-sunken text-app-ink",
            d.date < today && !isToday && "opacity-60",
          )}
        >
          <span
            className={cn(
              "text-[11px] leading-3 font-bold",
              isToday ? "text-white/70" : "text-app-ink-3",
            )}
          >
            {f.weekdayShort(d.date)}
          </span>
          <span className="text-[18px] leading-6 font-[750] tabular-nums">
            {parseYmd(d.date).getDate()}
          </span>
        </span>
      }
      title={
        <span className={cn(!work && !d.timeOff && "text-app-ink-2")}>
          {title}
          {d.changed && (
            <span className="ml-2 rounded-full bg-app-plum-tint px-2 py-0.5 align-[2px] text-[12px] font-bold text-app-plum">
              {t("sch.changed")}
            </span>
          )}
        </span>
      }
      subtitle={work && !d.timeOff ? `${d.start}–${d.end}` : undefined}
      meta={
        d.pending ? (
          <LiveStatus>{t("sch.pendingTo", { code: d.pending.toShift })}</LiveStatus>
        ) : undefined
      }
      trailing={<CodeChip d={d} />}
      className={cn(
        d.pending && "outline-2 -outline-offset-4 outline-app-warning/40 outline-dashed",
      )}
    />
  );
}

function CodeChip({ d }: { d: ScheduleDay }) {
  if (d.timeOff)
    return (
      <span className="flex h-7 items-center rounded-full bg-app-info-tint px-2.5 text-app-info">
        <TreePalm size={15} strokeWidth={2.4} />
      </span>
    );
  if (d.kind !== "work")
    return <span className="w-10 text-center text-[13px] font-bold text-app-ink-3">–</span>;
  return (
    <span className="flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-app-sunken pr-2.5 pl-2 text-[13px] font-bold text-app-ink">
      <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
      {d.code}
    </span>
  );
}

function NavButton({
  dir,
  label,
  disabled,
  onClick,
}: {
  dir: "prev" | "next";
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        haptic();
        onClick();
      }}
      className="app-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-app-surface text-app-ink shadow-app-card outline-none disabled:opacity-35"
    >
      <Icon size={20} strokeWidth={2.2} />
    </button>
  );
}

// ── Month ───────────────────────────────────────────────────────────────────

function MonthView({ onOpen }: { onOpen: (d: ScheduleDay) => void }) {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const [offset, setOffset] = useState(0);
  const key = monthKey(offset);
  const first = `${key}-01`;
  const len = new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0).getDate();
  const { data } = useApi(() => mySchedule(me.id, first, len), [me.id, first, len]);
  const today = day(0);
  const lead = (parseYmd(first).getDay() + 6) % 7;
  const heads = [1, 2, 3, 4, 5, 6, 0].map((i) => f.daysShort[i]!.slice(0, lang === "id" ? 3 : 2));
  const codes = useMemo(() => {
    const m = new Map<string, ScheduleDay>();
    for (const d of data ?? []) if (d.kind === "work" && !m.has(d.code)) m.set(d.code, d);
    return [...m.values()];
  }, [data]);

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <NavButton
          dir="prev"
          label={t("log.prev")}
          disabled={offset <= -1}
          onClick={() => setOffset((o) => o - 1)}
        />
        <p className="text-app-title3 text-app-ink">{f.month(key)}</p>
        <NavButton
          dir="next"
          label={t("log.next")}
          disabled={offset >= 2}
          onClick={() => setOffset((o) => o + 1)}
        />
      </div>
      {!data ? (
        <Skeleton className="h-[380px] rounded-app-card" />
      ) : (
        <section className="rounded-app-card bg-app-surface p-4 shadow-app-card">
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
            {data.map((d) => {
              const work = d.kind === "work" && !d.timeOff;
              const isToday = d.date === today;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => {
                    haptic();
                    onOpen(d);
                  }}
                  aria-label={f.weekdayDate(d.date)}
                  className={cn(
                    "app-press relative flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-[12px] outline-none",
                    isToday ? "bg-app-plum text-white" : work ? "bg-app-sunken" : "",
                    d.date < today && !isToday && "opacity-55",
                    d.pending && "outline-2 -outline-offset-2 outline-app-warning outline-dashed",
                  )}
                >
                  <span
                    className={cn(
                      "text-[15px] leading-5 font-semibold tabular-nums",
                      !isToday && (work ? "text-app-ink" : "text-app-ink-3"),
                    )}
                  >
                    {parseYmd(d.date).getDate()}
                  </span>
                  {d.timeOff ? (
                    <TreePalm
                      size={12}
                      strokeWidth={2.6}
                      className={isToday ? "text-white" : "text-app-info"}
                    />
                  ) : work ? (
                    <span
                      className={cn("h-1.5 w-4 rounded-full", isToday && "ring-1 ring-white/70")}
                      style={{ background: d.color }}
                    />
                  ) : d.kind === "holiday" ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-app-success" />
                  ) : (
                    <span className="h-1.5" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-app-line pt-4">
            {codes.map((d) => (
              <span
                key={d.code}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-app-ink-2"
              >
                <span className="h-1.5 w-4 rounded-full" style={{ background: d.color }} />
                <span className="font-bold text-app-ink">{d.code}</span>
                {shiftName(t, d.code, d.name)}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-app-ink-2">
              <TreePalm size={13} strokeWidth={2.4} className="text-app-info" />
              {t("sch.leaveDay")}
            </span>
          </div>
        </section>
      )}
    </>
  );
}

// ── S2 Shift detail sheet ───────────────────────────────────────────────────

function ShiftSheet({ day: d, onClose }: { day: ScheduleDay | null; onClose: () => void }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const mates = useApi(
    () => (d && d.kind === "work" ? shiftmates(me.id, d.date) : Promise.resolve([])),
    [me.id, d?.date],
  );
  const [last, setLast] = useState<ScheduleDay | null>(null);
  if (d && d !== last) setLast(d);
  const s = d ?? last;
  const work = s?.kind === "work";
  const future = !!s && s.date >= day(0);
  const opens =
    s && work
      ? (() => {
          const m = (toMin(s.start) - 60 + 1440) % 1440;
          return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
        })()
      : null;
  const title = !s
    ? ""
    : s.timeOff
      ? t(`policy.${s.timeOff}`)
      : s.kind === "holiday"
        ? s.holiday
          ? holidayName(s.holiday, t)
          : t("sch.holiday")
        : work
          ? shiftName(t, s.code, s.name)
          : t("sch.off");
  return (
    <BottomSheet
      open={!!d}
      onOpenChange={(o) => !o && onClose()}
      icon={s?.timeOff ? TreePalm : CalendarDays}
      tone={s?.timeOff ? "blue" : "teal"}
      title={title}
      description={s ? f.weekdayDate(s.date) : undefined}
      footer={
        future ? (
          <PillButton
            block
            onClick={() => {
              onClose();
              navigate({ to: "/app/jadwal/tukar", search: { tanggal: s!.date } });
            }}
          >
            {t("sch.request")}
          </PillButton>
        ) : (
          <p className="pb-1 text-center text-app-footnote text-app-ink-3">{t("sch.pastDay")}</p>
        )
      }
    >
      {s && work && (
        <div className="mt-2 flex flex-col gap-4">
          <div className="overflow-hidden rounded-[20px] bg-app-sunken/60">
            <DetailRow
              label={
                <span className="inline-flex items-center gap-2">
                  <Clock3 size={17} className="text-app-ink-3" />
                  {t("sch.hours")}
                </span>
              }
              value={`${s.start}–${s.end}`}
            />
            <DetailRow
              label={
                <span className="inline-flex items-center gap-2">
                  <Coffee size={17} className="text-app-ink-3" />
                  {t("sch.break")}
                </span>
              }
              value={s.breakStart ? `${s.breakStart}–${s.breakEnd}` : t("sch.noBreak")}
            />
            <DetailRow
              label={
                <span className="inline-flex items-center gap-2">
                  <Clock3 size={17} className="text-app-ink-3" />
                  {t("sch.grace")}
                </span>
              }
              value={t("sch.graceN", { n: s.graceIn })}
            />
            {opens && (
              <DetailRow
                label={
                  <span className="inline-flex items-center gap-2">
                    <DoorOpen size={17} className="text-app-ink-3" />
                    {t("sch.opens")}
                  </span>
                }
                value={opens}
              />
            )}
          </div>
          <div className="flex items-center gap-3 rounded-[20px] bg-app-sunken/60 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-app-ink">{t("sch.mates")}</p>
              <p className="text-app-subhead text-app-ink-2">
                {mates.data?.length
                  ? t("sch.matesN", { n: mates.data.length })
                  : t("sch.matesNone")}
              </p>
            </div>
            {!!mates.data?.length && <AvatarStack people={mates.data} max={4} size={30} />}
          </div>
          {s.pending && <LiveStatus>{t("sch.pendingTo", { code: s.pending.toShift })}</LiveStatus>}
        </div>
      )}
    </BottomSheet>
  );
}
