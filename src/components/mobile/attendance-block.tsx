/**
 * Today's attendance, for dark surfaces (/board/absen-4, option 2, styled as
 * /board/absen option 1): the date, a live clock, a status line that says where the day stands (starts in 8 min, 12 min late, worked
 * 5 h 41 m and 2 h 25 m to go, 25 min past the end time, done), a hairline
 * shift bar, and two buttons, Clock in and Clock out (as in Talenta), the
 * next one filled. Shared by Beranda (on its dark top) and the Kehadiran tab.
 *
 * Clock out before any clock-in asks first; "Clock out anyway" records a
 * clock-out only.
 */
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, Check, FilePenLine, LogIn, LogOut, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useAppNow } from "@/lib/app/clock";
import { holidayName } from "@/lib/app/describe";
import type { TodayCard } from "@/lib/api/app";
import { parseYmd } from "@/mocks/dates";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";
import { Skeleton } from "@/components/mobile/skeleton";
import { haptic } from "@/components/mobile/haptics";

const btn =
  "app-press flex h-[50px] min-w-0 items-center justify-center gap-2 rounded-full px-3 text-[16px] whitespace-nowrap outline-none focus-visible:ring-4 focus-visible:ring-white/30";
const btnFilled =
  "bg-[linear-gradient(180deg,#e8389f,#c4007a)] font-bold text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85),inset_0_1px_0_rgb(255_255_255/0.3)]";
const btnQuiet =
  "bg-white/[0.07] font-semibold text-white ring-1 ring-white/[0.12] shadow-[inset_0_1px_0_rgb(255_255_255/0.15)] backdrop-blur-xl active:bg-white/15";
const btnDone = "bg-white/[0.06] font-semibold text-white/65";
const btnOff = "bg-white/[0.04] font-semibold text-white/35 ring-1 ring-white/[0.08]";

type Tone = "amber" | "red" | "green" | "plain";
const TONES: Record<Tone, { chip: string; dot: string }> = {
  amber: { chip: "bg-[#ffc53d]/15 text-[#ffd76a]", dot: "#ffc53d" },
  red: { chip: "bg-[#ff5a6e]/15 text-[#ff9aa8]", dot: "#ff5a6e" },
  green: { chip: "bg-[#2fb27f]/20 text-[#7fe0b6]", dot: "#4fd69c" },
  plain: { chip: "bg-white/10 text-white/85", dot: "" },
};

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

const mins = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 60_000);

/**
 * Where a work day stands, as one short status and an optional second part:
 * before the start, late, working (and time left), past the end time, done.
 */
function useDayStatus(card: TodayCard, now: Date) {
  const { t } = useT();
  const f = useFmt();
  const dur = (m: number) => (Math.abs(m) < 60 ? f.durationLong(m) : f.duration(m));
  const { start, end } = shiftBounds(card);
  const schedule = `${t("home.schedule")} ${card.shift.start} – ${card.shift.end}`;
  const inAt = card.clockIn ? new Date(card.clockIn.at) : null;
  const outAt = card.clockOut ? new Date(card.clockOut.at) : null;

  let lead: string;
  let tail: string | null = schedule;
  let tone: Tone;
  if (card.state === "done") {
    tone = "plain";
    tail = null;
    lead =
      inAt && outAt
        ? t("today.smart.done", { dur: dur(mins(inAt, outAt)) })
        : t("today.outOnly", { out: outAt ? f.time(outAt) : "" });
  } else if (card.state === "missed") {
    tone = "red";
    lead = t("today.state.missed");
  } else if (inAt) {
    const worked = mins(inAt, now);
    if (now < end) {
      tone = "green";
      lead = worked < 1 ? t("today.smart.justIn") : t("today.smart.working", { dur: dur(worked) });
      tail = t("today.smart.left", { dur: dur(mins(now, end)) });
    } else {
      tone = "amber";
      lead = t("today.smart.over", { dur: dur(mins(end, now)) });
      tail = worked < 1 ? t("today.smart.justIn") : t("today.smart.working", { dur: dur(worked) });
    }
  } else if (now < start) {
    tone = "amber";
    lead = t("today.smart.startsIn", { dur: dur(mins(now, start)) });
  } else if (now < end) {
    tone = "red";
    lead = t("today.late", { time: dur(mins(start, now)) });
  } else {
    // The shift is over without a clock-in: no running lateness count.
    tone = "red";
    lead = t("today.state.open");
  }

  const span = end.getTime() - start.getTime();
  const p = (now.getTime() - start.getTime()) / span;
  return {
    lead,
    tail,
    tone,
    /** Share of the shift elapsed (clamped), and whether the end has passed. */
    progress: card.state === "done" ? 1 : Math.max(0, Math.min(1, p)),
    over: !!inAt && card.state !== "done" && p > 1,
    startLabel: inAt ? t("home.inAt", { time: f.time(inAt) }) : card.shift.start,
    endLabel: outAt ? t("home.outAt", { time: f.time(outAt) }) : card.shift.end,
  };
}

export function AttendanceBlock({ card }: { card: TodayCard }) {
  const { t } = useT();
  const f = useFmt();
  const now = useAppNow(5_000);
  const isWork = card.shift.kind === "work" && !["leave", "off", "holiday"].includes(card.state);
  const day = useDayStatus(card, now);

  const dayStatus =
    card.state === "leave"
      ? (card.timeOffName ?? t("today.state.leave"))
      : card.state === "holiday"
        ? card.holidayName
          ? holidayName(card.holidayName, t)
          : t("today.state.holiday")
        : t("today.state.off");

  return (
    <div>
      <div className="flex flex-col items-center text-center">
        <span className="text-[14px] font-semibold text-white/70">{f.weekdayDate(card.date)}</span>
        <BigClock time={f.time(now)} />
        <div className="@container mt-3 flex w-full justify-center">
          {isWork ? (
            <StatusPill tone={day.tone} lead={day.lead} tail={day.tail} />
          ) : (
            <span className="text-[14px] font-semibold text-white/75">{dayStatus}</span>
          )}
        </div>
      </div>

      {isWork && card.state !== "missed" ? (
        <ShiftBar
          progress={day.progress}
          over={day.over}
          done={card.state === "done"}
          late={day.tone === "red"}
          start={day.startLabel}
          end={day.endLabel}
        />
      ) : (
        <div className="h-6" />
      )}

      <AttendanceActions card={card} />
    </div>
  );
}

/** The time, large, with a pink colon. */
function BigClock({ time }: { time: string }) {
  const [h, m] = time.split(":");
  const digits = "bg-gradient-to-b from-white to-white/75 bg-clip-text text-transparent";
  return (
    <p
      role="timer"
      aria-label={time}
      className="mt-1 flex items-center text-[44px] leading-[48px] font-bold tracking-[-0.04em] tabular-nums"
    >
      <span className={digits}>{h}</span>
      <span aria-hidden className="mx-[2px] -mt-1 text-[#ff6cc1]">
        :
      </span>
      <span className={digits}>{m}</span>
    </p>
  );
}

/** The day's status as a tinted chip, then a quiet second part: no container. */
function StatusPill({ tone, lead, tail }: { tone: Tone; lead: string; tail: string | null }) {
  const c = TONES[tone];
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-2.5 text-[13px] font-semibold whitespace-nowrap",
      )}
    >
      <span className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-0.5", c.chip)}>
        {tone === "plain" ? (
          <Check size={13} strokeWidth={2.8} className="text-[#7fe0b6]" />
        ) : (
          <span className="relative flex h-1.5 w-1.5">
            <span
              className="absolute inset-0 animate-ping rounded-full opacity-70"
              style={{ background: c.dot }}
            />
            <span
              className="relative h-1.5 w-1.5 rounded-full"
              style={{ background: c.dot, boxShadow: `0 0 8px ${c.dot}` }}
            />
          </span>
        )}
        {lead}
      </span>
      {/* Narrow phones drop the second part so the pill keeps one line. */}
      {tail && <span className="hidden truncate text-white/60 @[20rem]:inline">{tail}</span>}
    </span>
  );
}

/** A hairline shift bar: elapsed time, a glowing tip, start and end below. */
function ShiftBar({
  progress,
  over,
  done,
  late,
  start,
  end,
}: {
  progress: number;
  over: boolean;
  done: boolean;
  late: boolean;
  start: string;
  end: string;
}) {
  return (
    <div className="mt-5 mb-4 px-1" aria-hidden>
      <div className="relative h-[3px] rounded-full bg-white/12">
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-[width] duration-700",
            done
              ? "bg-white/45"
              : late
                ? "bg-[#ff5a6e]"
                : "bg-[linear-gradient(90deg,#ff6cc1,#ffc53d)]",
          )}
          style={{ width: `${progress * 100}%` }}
        />
        {!done && (
          <span
            className={cn(
              "absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left] duration-700",
              over
                ? "bg-[#ffc53d] shadow-[0_0_10px_#ffc53d]"
                : "bg-white shadow-[0_0_10px_rgb(255_108_193/0.9)]",
            )}
            style={{ left: `${progress * 100}%` }}
          />
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[12px] font-semibold text-white/45 tabular-nums">
        <span>{start}</span>
        <span>{end}</span>
      </div>
    </div>
  );
}

/**
 * Clock in / Clock out as two equal buttons (or the one action of a day off
 * or a missed day), with the "clock out before clock in" confirmation.
 * For dark surfaces. Used by the attendance block and the Kehadiran top.
 */
export function AttendanceActions({ card }: { card: TodayCard }) {
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const isWork = card.shift.kind === "work" && !["leave", "off", "holiday"].includes(card.state);
  const clockedIn = !!card.clockIn;
  const go = (to: string) => {
    haptic();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    navigate({ to: to as any });
  };
  return (
    <>
      {isWork && card.state !== "missed" ? (
        <div className="grid grid-cols-2 gap-2.5">
          {card.clockIn ? (
            <span className={cn(btn, btnDone)}>
              <Check size={16} strokeWidth={2.6} />
              {t("home.inAt", { time: f.time(card.clockIn.at) })}
            </span>
          ) : card.state === "done" ? (
            <span className={cn(btn, btnOff)}>{t("home.noIn")}</span>
          ) : (
            <button
              type="button"
              disabled={card.state === "scheduled"}
              onClick={() => go("/app/kehadiran/lokasi")}
              className={cn(btn, card.state === "scheduled" ? btnOff : btnFilled)}
            >
              <LogIn size={17} strokeWidth={2.3} />
              {t("today.clockIn")}
            </button>
          )}
          {card.clockOut ? (
            <span className={cn(btn, btnDone)}>
              <Check size={16} strokeWidth={2.6} />
              {t("home.outAt", { time: f.time(card.clockOut.at) })}
            </span>
          ) : (
            <button
              type="button"
              disabled={card.state === "scheduled"}
              onClick={() => {
                if (card.state === "open") {
                  haptic();
                  setConfirm(true);
                } else go("/app/kehadiran/lokasi");
              }}
              className={cn(
                btn,
                card.state === "scheduled" ? btnOff : clockedIn ? btnFilled : btnQuiet,
              )}
            >
              <LogOut size={17} strokeWidth={2.2} />
              {t("today.clockOut")}
            </button>
          )}
        </div>
      ) : card.state === "missed" ? (
        <PillButton
          block
          size="md"
          variant="light"
          icon={FilePenLine}
          onClick={() => go("/app/kehadiran/koreksi/baru")}
        >
          {t("today.correction")}
        </PillButton>
      ) : (
        <PillButton
          block
          size="md"
          variant="glass"
          icon={CalendarDays}
          onClick={() => go("/app/kalender")}
        >
          {t("today.schedule")}
        </PillButton>
      )}

      <BottomSheet
        open={confirm}
        onOpenChange={setConfirm}
        icon={TriangleAlert}
        tone="amber"
        title={t("home.confirmOut.title")}
        description={t("home.confirmOut.body")}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <PillButton block variant="secondary" onClick={() => setConfirm(false)}>
              {t("common.cancel")}
            </PillButton>
            <PillButton
              block
              onClick={() => {
                setConfirm(false);
                go("/app/kehadiran/lokasi?out=1");
              }}
            >
              {t("home.confirmOut.go")}
            </PillButton>
          </div>
        }
      />
    </>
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
    <div className="flex flex-col items-center">
      <Skeleton className={cn("h-7 w-40 rounded-full", sk)} />
      <Skeleton className={cn("mt-3 h-[56px] w-36", sk)} />
      <Skeleton className={cn("mt-3 h-8 w-64 rounded-full", sk)} />
      <Skeleton className={cn("mt-6 h-[3px] w-full", sk)} />
      <div className="mt-9 grid w-full grid-cols-2 gap-2.5">
        <Skeleton className={cn("h-[50px] rounded-full", sk)} />
        <Skeleton className={cn("h-[50px] rounded-full", sk)} />
      </div>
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
