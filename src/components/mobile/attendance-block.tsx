/**
 * Today's attendance on the dark top of Beranda, in a glass card with a
 * gradient edge, one state at a time:
 *
 * - Not clocked in: the time, large, and Clock in. Top right, when to be in;
 *   past the start (plus grace), how late instead.
 * - Clocked in: since when, the time worked, large, a bar through the shift,
 *   and Clock out. Top right, when to go home: a late start moves it back by
 *   the minutes late (the sheet behind the chip says so).
 * - Past the end of the shift: the full day, small, the bar full, and the
 *   time beyond it, large.
 * - Clocked out: the time worked and the two punches.
 *
 * One button: the next thing to do. The chip top right holds the one shift
 * time that matters now (none once the day is full); a late one explains
 * itself on tap.
 * Times are written "06.50", durations "3j 05m" with units the figure's
 * own size.
 */
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlarmClock,
  CalendarDays,
  Check,
  BriefcaseBusiness,
  FilePenLine,
  Info,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useAppNow } from "@/lib/app/clock";
import { holidayName } from "@/lib/app/describe";
import type { TodayCard } from "@/lib/api/app";
import { parseYmd } from "@/mocks/dates";
import { PillButton } from "@/components/mobile/pill-button";
import { Skeleton } from "@/components/mobile/skeleton";
import { haptic } from "@/components/mobile/haptics";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { HomeFilled } from "@/components/mobile/home-icon";

/** Clock in and Clock out, everywhere they appear: off to work, home. */
export const ClockInIcon = BriefcaseBusiness;
export const ClockOutIcon = HomeFilled;

const btn =
  "app-press flex h-[52px] w-full min-w-0 items-center justify-center gap-2 rounded-full px-3 text-[16px] whitespace-nowrap outline-none focus-visible:ring-4 focus-visible:ring-white/30";
const btnFilled =
  "bg-[linear-gradient(180deg,#e8389f,#c4007a)] font-bold text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85),inset_0_1px_0_rgb(255_255_255/0.3)]";
const btnLight = "bg-white font-bold text-[#3a0f36] shadow-[0_14px_30px_-14px_rgb(0_0_0/0.6)]";
const btnOff = "bg-white/[0.06] font-semibold text-white/40";

/** The shift's start and end as dates (an end before the start is next day). */
function shiftBounds(card: TodayCard) {
  const at = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    const d = parseYmd(card.date);
    d.setHours(h!, m!, 0, 0);
    return d;
  };
  const start = at(card.shift.start);
  const end = at(card.shift.end);
  if (end <= start) end.setDate(end.getDate() + 1);
  return { start, end };
}

const mins = (a: Date, b: Date) => Math.max(0, Math.floor((b.getTime() - a.getTime()) / 60_000));

export function AttendanceBlock({ card }: { card: TodayCard }) {
  const { t, lang } = useT();
  const f = useFmt();
  const now = useAppNow(1_000);
  const isWork = card.shift.kind === "work" && !["leave", "off", "holiday"].includes(card.state);
  const { start, end } = shiftBounds(card);
  const inAt = card.clockIn ? new Date(card.clockIn.at) : null;
  const outAt = card.clockOut ? new Date(card.clockOut.at) : null;

  // A day off, time off or a holiday: what the day is, the time, the calendar.
  if (!isWork) {
    const what =
      card.state === "leave"
        ? (card.timeOffName ?? t("today.state.leave"))
        : card.state === "holiday"
          ? card.holidayName
            ? holidayName(card.holidayName, t)
            : t("today.state.holiday")
          : t("today.state.off");
    return (
      <Glass label={what}>
        <Figure className="mt-4">{dotted(f.time(now))}</Figure>
        <Actions card={card} />
      </Glass>
    );
  }

  /**
   * The sheet behind a late chip: the minutes late move the end of the day back,
   * and the attendance incentive takes a cut (where it applies).
   */
  const lateSheet = (minutes: number, clockedIn: boolean): LateSheet => {
    const late = f.durationLong(minutes);
    const due = f.time(later(end, minutes));
    const pct = card.lateCut;
    return clockedIn
      ? {
          icon: ClockOutIcon,
          title: t("late.dueTitle", { due }),
          body: pct ? t("late.dueBodyCut", { late, pct }) : t("late.dueBody", { late }),
        }
      : {
          icon: AlarmClock,
          title: t("late.title", { late }),
          body: pct ? t("late.openBodyCut", { due, pct }) : t("late.openBody", { due }),
        };
  };

  // Clocked out: the day's hours, then the two punches side by side, each
  // with its time; a note only when something was off (late, or outside the
  // work area).
  if (card.state === "done") {
    const worked = inAt && outAt ? mins(inAt, outAt) : 0;
    return (
      <Glass
        label={t("today.worked")}
        aside={
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#3ddc97]/16 px-2.5 py-1 text-[13px] font-bold text-[#7fe0b6]">
            <Check size={14} strokeWidth={3} />
            {t("today.doneChip")}
          </span>
        }
      >
        <Figure className="mt-4">
          {inAt ? <Duration minutes={worked} /> : dotted(f.time(now))}
        </Figure>
        <div className="mt-5 flex rounded-[18px] bg-white/10">
          <Punch
            icon={ClockInIcon}
            label={t("today.punchIn")}
            time={inAt ? f.time(inAt) : "–"}
            note={
              card.lateMinutes > 0
                ? { text: t("today.lateShort", { d: f.duration(card.lateMinutes) }), warn: true }
                : card.clockIn?.inside === false && card.clockIn.place
                  ? { text: card.clockIn.place, warn: true }
                  : undefined
            }
          />
          <span aria-hidden className="my-3.5 w-px shrink-0 bg-white/15" />
          <Punch
            icon={ClockOutIcon}
            label={t("today.punchOut")}
            time={outAt ? f.time(outAt) : "–"}
            note={
              card.clockOut?.inside === false && card.clockOut.place
                ? { text: card.clockOut.place, warn: true }
                : undefined
            }
          />
        </div>
      </Glass>
    );
  }

  // Clocked in: the time worked, or past the end, the time beyond it.
  if (inAt) {
    const flagged = card.state === "flagged";
    // A late start moves the end back by as much: the day is full at `due`.
    const due = later(end, card.lateMinutes);
    if (now >= due) {
      const full = mins(start, end);
      return (
        <Glass label={t("clock.inAt", { time: f.time(inAt) })}>
          <p className="mt-4 text-[20px] leading-6 font-bold tracking-[-0.02em] text-white/75 tabular-nums">
            <Duration minutes={full} />
          </p>
          <Bar progress={1} tone="full" className="mt-3" />
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-[14px] font-semibold text-white/90">
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#3ddc97] text-[#0b3b2a]">
                <Check size={12} strokeWidth={3.4} />
              </span>
              {t("clock.full")}
            </span>
            <Figure size={34}>
              <Duration minutes={mins(due, now)} plus />
            </Figure>
          </div>
          <Actions card={card} />
        </Glass>
      );
    }
    const late = card.lateMinutes;
    const from = later(start, late);
    return (
      <Glass
        label={t("clock.inAt", { time: f.time(inAt) })}
        aside={
          <Chip tone={late ? "amber" : "plain"} more={late ? lateSheet(late, true) : undefined}>
            {t("clock.endsAt", { time: f.time(due) })}
          </Chip>
        }
      >
        <Figure className="mt-4">
          <Duration minutes={mins(inAt, now)} />
        </Figure>
        {flagged && <Badge tone="amber">{t("today.state.flagged")}</Badge>}
        <Bar
          progress={(now.getTime() - from.getTime()) / (due.getTime() - from.getTime())}
          tone="working"
          className="mt-5"
        />
        <Actions card={card} />
      </Glass>
    );
  }

  // Not clocked in: the time. Top right, when to be in, or once late, by how much,
  // with what it moves and costs on tap.
  const lateBy = card.state === "open" && now > start ? mins(start, now) : 0;
  const late = lateBy > 0 && now < end && lateBy > card.graceIn;
  const missed = card.state === "missed";
  return (
    <Glass
      label={missed ? t("today.state.missed") : t("today.state.open")}
      aside={
        missed ? null : late ? (
          <Chip tone="red" more={lateSheet(lateBy, false)}>
            {t("today.late", { time: short(lateBy, lang) })}
          </Chip>
        ) : (
          <Chip tone="plain">{t("clock.startsAt", { time: card.shift.start })}</Chip>
        )
      }
    >
      <Figure className="mt-4">{dotted(f.time(now))}</Figure>
      <Actions card={card} />
    </Glass>
  );
}

/** A short duration for a badge: "2j 15m", or "42m" under an hour. */
const short = (minutes: number, lang: string) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}${lang === "id" ? "j" : "h"} ${String(m).padStart(2, "0")}m` : `${m}m`;
};

/** A time some minutes after another. */
const later = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);

/** "06:50" → "06.50": the clock's own way of writing the time. */
const dotted = (time: string) => time.replace(":", ".");

/**
 * The glass card: a lightly blurred dark tint over the dark top, an edge that runs from
 * pink to nothing, the label (and the chip on the right), then the state.
 */
function Glass({
  label,
  aside,
  children,
}: {
  label: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="relative rounded-[26px] bg-[#4a1745]/40 p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_24px_40px_-24px_rgb(0_0_0/0.7)] backdrop-blur-[10px]">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[26px] p-px [background:linear-gradient(160deg,#ff6cc1,rgb(190_90_220/0.55)_40%,rgb(255_255_255/0.08)_80%)] [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]"
      />
      <div className="relative flex flex-col">
        <div className="flex items-center justify-between gap-3">
          <p className="truncate text-[15px] font-semibold text-white/80">{label}</p>
          {aside}
        </div>
        {children}
      </div>
    </div>
  );
}

/** The big figure: a time or a duration. */
function Figure({
  size = 42,
  className,
  children,
}: {
  size?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p
      role="timer"
      className={cn("font-bold tracking-[-0.035em] text-white tabular-nums", className)}
      style={{ fontSize: size, lineHeight: 1 }}
    >
      {children}
    </p>
  );
}

/** "3j 05m": units the figure's own size; `plus` for time beyond the shift. */
function Duration({ minutes, plus }: { minutes: number; plus?: boolean }) {
  const { lang } = useT();
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  return (
    <>
      {plus && <span className="text-[#7fe0b6]">+</span>}
      {h}
      {lang === "id" ? "j" : "h"}
      <span className="inline-block w-[0.28em]" />
      {m}m
    </>
  );
}

type LateSheet = { icon: LucideIcon; title: string; body: string };

/**
 * The chip top right: one shift time, or how late. With `more` it is a button that
 * opens a sheet saying what the lateness changes today.
 */
function Chip({
  tone,
  more,
  children,
}: {
  tone: "plain" | "amber" | "red";
  more?: LateSheet;
  children: React.ReactNode;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const look = cn(
    "flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-semibold whitespace-nowrap tabular-nums",
    tone === "red"
      ? "bg-[#ff5a6e]/18 text-[#ffb0ba]"
      : tone === "amber"
        ? "bg-[#ffc53d]/14 text-[#ffd27a]"
        : "bg-white/12 text-white/85",
  );
  if (!more) return <span className={look}>{children}</span>;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          haptic();
          setOpen(true);
        }}
        className={cn(look, "outline-none focus-visible:ring-2 focus-visible:ring-white/40")}
      >
        {children}
        <Info size={13} strokeWidth={2.4} className="opacity-80" />
      </button>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        icon={more.icon}
        tone={tone === "red" ? "rose" : "amber"}
        title={more.title}
        description={more.body}
        // The full width of the sheet, lines filled, no word left alone on the last.
        descriptionClassName="max-w-none text-pretty"
        // Text only: no body, so the gap to the button is the header's and the footer's.
        bodyClassName="hidden"
        footer={
          <PillButton block onClick={() => setOpen(false)}>
            {t("late.ok")}
          </PillButton>
        }
      />
    </>
  );
}

function Badge({ tone, children }: { tone: "red" | "amber"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "mt-3.5 inline-flex max-w-full items-center gap-1.5 self-start rounded-full px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap",
        tone === "red" ? "bg-[#ff5a6e]/18 text-[#ffb0ba]" : "bg-[#ffc53d]/14 text-[#ffd27a]",
      )}
    >
      <AlarmClock size={14} strokeWidth={2.4} className="shrink-0" />
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}

/** One punch on the clocked-out card: what it was, the time, a short note. */
function Punch({
  icon: Icon,
  label,
  time,
  note,
}: {
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  label: string;
  time: string;
  note?: { text: string; warn?: boolean };
}) {
  return (
    <div className="min-w-0 flex-1 px-3 py-3.5 text-center">
      <p className="flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-white/60">
        <Icon size={13} strokeWidth={2.4} className="shrink-0" />
        {label}
      </p>
      <p className="mt-1 text-[22px] leading-7 font-bold tracking-[-0.02em] text-white tabular-nums">
        {time}
      </p>
      {note && (
        <p
          className={cn(
            "mt-0.5 truncate text-[12.5px] leading-4 font-medium",
            note.warn ? "text-[#ffd27a]" : "text-white/55",
          )}
        >
          {note.text}
        </p>
      )}
    </div>
  );
}

/** A slim bar through the shift: pink while working, green once the day is full. */
function Bar({
  progress,
  tone,
  className,
}: {
  progress: number;
  tone: "working" | "full" | "done";
  className?: string;
}) {
  const p = Math.max(0, Math.min(1, progress));
  return (
    <div className={cn("h-1.5 rounded-full bg-white/12", className)} aria-hidden>
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-700",
          tone === "full"
            ? "bg-[#3ddc97] shadow-[0_0_12px_rgb(61_220_151/0.6)]"
            : tone === "done"
              ? "bg-white/40"
              : "bg-[linear-gradient(90deg,#ff6cc1,#ffc53d)] shadow-[0_0_12px_rgb(255_108_193/0.5)]",
        )}
        style={{ width: `${Math.max(p, tone === "working" ? 0.02 : 0) * 100}%` }}
      />
    </div>
  );
}

/** The one next step: Clock in, Clock out, a correction, or the calendar. */
function Actions({ card }: { card: TodayCard }) {
  return (
    <div className="mt-6">
      <AttendanceActions card={card} />
    </div>
  );
}

/**
 * The next attendance action as one button: Clock in before the clock-in,
 * Clock out after it; a correction for a missed day, the calendar on a day
 * off. For dark surfaces (Beranda and the Kehadiran top).
 */
export function AttendanceActions({ card }: { card: TodayCard }) {
  const { t } = useT();
  const navigate = useNavigate();
  const isWork = card.shift.kind === "work" && !["leave", "off", "holiday"].includes(card.state);
  const go = (to: string) => {
    haptic();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    navigate({ to: to as any });
  };
  if (!isWork)
    return (
      <PillButton
        block
        size="md"
        variant="glass"
        icon={CalendarDays}
        onClick={() => go("/app/kalender")}
      >
        {t("today.schedule")}
      </PillButton>
    );
  if (card.state === "missed")
    return (
      <PillButton
        block
        size="md"
        variant="light"
        icon={FilePenLine}
        onClick={() => go(`/app/kehadiran/riwayat/${card.date}`)}
      >
        {t("today.correction")}
      </PillButton>
    );
  if (card.state === "done") return null;
  if (card.clockIn)
    return (
      <button
        type="button"
        onClick={() => go("/app/kehadiran/lokasi")}
        className={cn(btn, btnLight)}
      >
        <ClockOutIcon size={19} strokeWidth={2.3} />
        {t("today.clockOut")}
      </button>
    );
  return (
    <button
      type="button"
      disabled={card.state === "scheduled"}
      onClick={() => go("/app/kehadiran/lokasi")}
      className={cn(btn, card.state === "scheduled" ? btnOff : btnFilled)}
    >
      <ClockInIcon size={19} strokeWidth={2.3} />
      {t("today.clockIn")}
    </button>
  );
}

/**
 * A breathing dot and the state, no container: amber while waiting for
 * clock-in, green once in.
 */
export function LiveBadge({ on, children }: { on: boolean; children: React.ReactNode }) {
  const c = on
    ? { dot: "#3ddc97", glow: "61 220 151", text: "text-[#7ef0bd]" }
    : { dot: "#f3b719", glow: "243 183 25", text: "text-[#ffd977]" };
  return (
    <span className="inline-flex items-center gap-2 text-[13px] font-semibold whitespace-nowrap">
      <span className="relative flex h-2 w-2">
        <span
          className="absolute inset-0 animate-ping rounded-full opacity-70"
          style={{ background: c.dot }}
        />
        <span
          className="relative h-2 w-2 rounded-full"
          style={{ background: c.dot, boxShadow: `0 0 8px 1px rgb(${c.glow} / 0.5)` }}
        />
      </span>
      <span className={c.text}>{children}</span>
    </span>
  );
}

export function AttendanceBlockSkeleton() {
  const sk = "bg-none bg-white/12 [animation:none]";
  return (
    <div className="flex flex-col rounded-[26px] bg-[#4a1745]/40 p-6">
      <div className="flex justify-between">
        <Skeleton className={cn("h-5 w-32 rounded-full", sk)} />
        <Skeleton className={cn("h-5 w-24 rounded-full", sk)} />
      </div>
      <Skeleton className={cn("mt-4 h-[42px] w-36", sk)} />
      <Skeleton className={cn("mt-6 h-[52px] w-full rounded-full", sk)} />
    </div>
  );
}

/**
 * The dark top behind the attendance block (Beranda and Kehadiran): plum
 * glows and the SBP butterfly as a faint watermark. Put it first inside a
 * `relative overflow-hidden bg-[#1f0b1d]` container.
 */
export function AttendanceBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-44 -right-24 h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,rgb(160_40_150/0.55)_0%,transparent_68%)]" />
      <div className="absolute -bottom-24 -left-28 h-[260px] w-[260px] rounded-full bg-[radial-gradient(circle,rgb(196_0_122/0.2)_0%,transparent_65%)]" />
      <img
        src="/brand/sbp-mark.png"
        alt=""
        className="absolute top-[calc(var(--app-sat)-16px)] -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.08] mix-blend-screen"
      />
    </div>
  );
}
