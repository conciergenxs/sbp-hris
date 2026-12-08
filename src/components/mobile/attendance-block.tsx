/**
 * Today's attendance, for dark surfaces: the date, a live clock, the schedule
 * next to a live status badge, and two equal buttons, Clock in and Clock out
 * (as in Talenta). Shared by Beranda (on its dark top) and the Kehadiran tab
 * (inside a dark card), so both always look the same.
 *
 * The badge has two states only: not clocked in (amber) and clocked in
 * (green). Clock out before any clock-in asks first; "Clock out anyway"
 * records a clock-out only.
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
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";
import { Skeleton } from "@/components/mobile/skeleton";
import { haptic } from "@/components/mobile/haptics";

const btn =
  "app-press flex h-11 min-w-0 items-center justify-center gap-2 rounded-full px-3 text-[15px] whitespace-nowrap outline-none focus-visible:ring-4 focus-visible:ring-white/30";
const btnFilled =
  "bg-white font-bold text-app-magenta shadow-[0_12px_26px_-14px_rgb(196_0_122/0.9)]";
const btnQuiet = "border border-white/15 bg-white/8 font-semibold text-white active:bg-white/15";
const btnDone = "bg-white/8 font-semibold text-white/70";
const btnOff = "border border-white/10 bg-white/5 font-semibold text-white/35";

export function AttendanceBlock({ card }: { card: TodayCard }) {
  const { t } = useT();
  const f = useFmt();
  const now = useAppNow(5_000);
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
    <div>
      <div className="flex flex-col items-center text-center">
        <p className="text-[14px] font-medium text-white/60">{f.weekdayDate(card.date)}</p>
        <ClockTiles time={f.time(now)} />
        <div className="@container mt-3.5 flex w-full justify-center">
          {isWork ? (
            <div className="flex items-center gap-3">
              <span className="text-[13px] font-medium whitespace-nowrap text-white/55 tabular-nums">
                {/* Narrow phones drop the label so the row keeps one line. */}
                <span className="hidden @[21rem]:inline">{t("home.schedule")} </span>
                {card.shift.start} – {card.shift.end}
              </span>
              <span aria-hidden className="h-4 w-px bg-white/15" />
              <LiveBadge on={clockedIn}>
                {clockedIn ? t("home.badge.in") : t("today.state.open")}
              </LiveBadge>
            </div>
          ) : (
            <span className="text-[14px] font-semibold text-white/75">{dayStatus}</span>
          )}
        </div>
      </div>

      <div className="mt-6">
        <AttendanceActions card={card} />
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
          onClick={() => go("/app/jadwal")}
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
 * The time with each digit on its own plain frosted-glass tile, kept to the
 * size of a plain 44px clock.
 */
function ClockTiles({ time }: { time: string }) {
  const [h0, h1, , m0, m1] = time.split("");
  const tile = (d: string | undefined, k: string) => (
    <span
      key={k}
      className="flex h-[60px] w-[46px] items-center justify-center rounded-[14px] border border-white/15 bg-white/8 text-[38px] leading-none font-bold tracking-[-0.03em] text-white tabular-nums backdrop-blur-md"
    >
      {d}
    </span>
  );
  return (
    <div className="mt-2.5 flex items-center gap-1.5" role="timer" aria-label={time}>
      {tile(h0, "h0")}
      {tile(h1, "h1")}
      <span aria-hidden className="mx-1 flex flex-col gap-[7px]">
        <span className="h-[5px] w-[5px] rounded-full bg-white/70" />
        <span className="h-[5px] w-[5px] rounded-full bg-white/70" />
      </span>
      {tile(m0, "m0")}
      {tile(m1, "m1")}
    </div>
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
      <Skeleton className={cn("h-3.5 w-32", sk)} />
      <Skeleton className={cn("mt-3 h-11 w-28", sk)} />
      <Skeleton className={cn("mt-3 h-5 w-52", sk)} />
      <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
        <Skeleton className={cn("h-11 rounded-full", sk)} />
        <Skeleton className={cn("h-11 rounded-full", sk)} />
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
