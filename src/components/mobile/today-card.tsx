/**
 * The Today card: today's shift, a live clock, the clock-in state and the
 * day's one primary action. Shared by Beranda and the Kehadiran tab.
 * The shift timeline is drawn as a seam: the solid thread is the part of the
 * shift already worked, the stitches are what's left.
 */
import { useNavigate } from "@tanstack/react-router";
import { useAppNow } from "@/lib/app/clock";
import { holidayName } from "@/lib/app/describe";
import { CalendarDays, History, ScanLine, FilePenLine } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { day, parseYmd } from "@/mocks/dates";
import type { TodayCard as TodayCardData } from "@/lib/api/app";
import { HeroCard } from "@/components/mobile/card";
import { PillButton } from "@/components/mobile/pill-button";
import { Skeleton } from "@/components/mobile/skeleton";
import { haptic } from "@/components/mobile/haptics";

const atTime = (date: string, hhmm: string) => {
  const d = parseYmd(date);
  const [h, m] = hhmm.split(":").map(Number);
  d.setHours(h!, m!, 0, 0);
  return d;
};

type Dot = "ok" | "warn" | "danger" | "idle";

export function TodayCard({ card, className }: { card: TodayCardData; className?: string }) {
  const { t } = useT();
  const f = useFmt();
  const now = useAppNow();
  const navigate = useNavigate();
  const isWork = card.shift.kind === "work" && !["leave", "off", "holiday"].includes(card.state);

  const start = atTime(card.date, card.shift.start);
  const end = atTime(card.date, card.shift.end);
  const span = end.getTime() - start.getTime();
  const progress = Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / span));
  const inAt = card.clockIn ? new Date(card.clockIn.at) : null;
  const inPos = inAt ? Math.min(1, Math.max(0, (inAt.getTime() - start.getTime()) / span)) : null;
  const minsLeft = Math.round((end.getTime() - now.getTime()) / 60000);

  const status: { dot: Dot; text: string; sub?: string } = (() => {
    switch (card.state) {
      case "scheduled":
        return {
          dot: "idle",
          text: t("today.state.scheduled"),
          sub: card.windowOpensAt
            ? t("today.opensAt", { time: f.time(card.windowOpensAt) })
            : undefined,
        };
      case "open":
        return { dot: "warn", text: t("today.state.open") };
      case "in":
        return {
          dot: "ok",
          text: t("today.state.in", { time: f.time(card.clockIn!.at) }),
          sub:
            card.lateMinutes > 0
              ? t("today.late", { time: f.durationLong(card.lateMinutes) })
              : card.clockIn!.station
                ? t("today.at", { station: card.clockIn!.station })
                : undefined,
        };
      case "flagged":
        return {
          dot: "warn",
          text: t("today.state.flagged"),
          sub: t("today.state.in", { time: f.time(card.clockIn!.at) }),
        };
      case "done":
        return {
          dot: "ok",
          text: t("today.state.done"),
          sub: card.clockIn
            ? t("today.doneLine", {
                in: f.time(card.clockIn.at),
                out: f.time(card.clockOut!.at),
              })
            : t("today.outOnly", { out: f.time(card.clockOut!.at) }),
        };
      case "missed":
        return { dot: "danger", text: t("today.state.missed"), sub: t("today.missedLine") };
      case "leave":
        return { dot: "idle", text: card.timeOffName ?? t("today.state.leave") };
      case "holiday":
        return {
          dot: "idle",
          text: card.holidayName ? holidayName(card.holidayName, t) : t("today.state.holiday"),
        };
      default:
        return { dot: "idle", text: t("today.state.off") };
    }
  })();

  const nextShiftLine = card.nextShift
    ? t("today.nextShift", {
        day:
          card.nextShift.date === day(1)
            ? t("common.tomorrow").toLowerCase()
            : f.weekday(card.nextShift.date).toLowerCase(),
        start: card.nextShift.start,
        end: card.nextShift.end,
      })
    : null;

  const go = (to: string) => {
    haptic();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    navigate({ to: to as any });
  };

  return (
    <HeroCard className={cn("pt-5 pb-5", className)}>
      <div className="@container flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[15px] font-semibold text-white/72">
          {/* Narrow phones get "Sel, 8 Des" so the shift chip keeps its line. */}
          <span className="hidden @[18.5rem]:inline">{f.weekdayDate(card.date)}</span>
          <span className="@[18.5rem]:hidden">
            {f.weekdayShort(card.date)}, {f.dayMonth(card.date)}
          </span>
        </p>
        {isWork && (
          <span className="flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-white/10 pr-2.5 pl-1 text-[13px] font-semibold whitespace-nowrap text-white/85 tabular-nums">
            <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
              {card.shift.code}
            </span>
            {card.shift.start}–{card.shift.end}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-baseline gap-1 tabular-nums">
        <span className="text-[58px] leading-[60px] font-[750] tracking-[-0.045em] text-white">
          {f.time(now)}
        </span>
        <span className="text-[22px] font-semibold tracking-[-0.02em] text-white/40">
          :{String(now.getSeconds()).padStart(2, "0")}
        </span>
      </div>

      <div className="mt-2 flex items-start gap-2.5">
        <StatusDot tone={status.dot} />
        <div className="min-w-0">
          <p className="text-[16px] leading-[22px] font-semibold text-white">{status.text}</p>
          {status.sub && <p className="mt-0.5 text-[14px] leading-5 text-white/62">{status.sub}</p>}
          {!isWork && nextShiftLine && (
            <p className="mt-0.5 text-[14px] leading-5 text-white/62">{nextShiftLine}</p>
          )}
        </div>
      </div>

      {isWork && card.state !== "missed" && (
        <ShiftSeam
          progress={card.state === "done" ? 1 : progress}
          inPos={inPos}
          startLabel={card.shift.start}
          endLabel={card.shift.end}
          centre={
            card.state === "done" || card.state === "scheduled"
              ? null
              : minsLeft > 0
                ? t("today.left", { dur: f.duration(minsLeft) })
                : t("today.overtimeNow", { dur: f.duration(-minsLeft) })
          }
          inLabel={t("today.in")}
          outLabel={t("today.out")}
        />
      )}

      <div className="mt-5">
        {(card.state === "open" || card.state === "scheduled") && (
          <PillButton
            block
            icon={ScanLine}
            disabled={card.state === "scheduled"}
            onClick={() => go("/app/kehadiran/scan")}
          >
            {t("today.clockIn")}
          </PillButton>
        )}
        {(card.state === "in" || card.state === "flagged") && (
          <PillButton block icon={ScanLine} onClick={() => go("/app/kehadiran/scan")}>
            {t("today.clockOut")}
          </PillButton>
        )}
        {card.state === "missed" && (
          <PillButton
            block
            variant="light"
            icon={FilePenLine}
            onClick={() => go("/app/kehadiran/koreksi/baru")}
          >
            {t("today.correction")}
          </PillButton>
        )}
        {card.state === "done" && (
          <PillButton
            block
            variant="glass"
            icon={History}
            onClick={() => go("/app/kehadiran/riwayat")}
          >
            {t("today.history")}
          </PillButton>
        )}
        {(card.state === "leave" || card.state === "off" || card.state === "holiday") && (
          <PillButton block variant="glass" icon={CalendarDays} onClick={() => go("/app/jadwal")}>
            {t("today.schedule")}
          </PillButton>
        )}
        {(card.state === "open" || card.state === "in" || card.state === "flagged") && (
          <p className="mt-2.5 text-center text-[13px] font-medium text-white/50">
            {t("today.scanHint")}
          </p>
        )}
      </div>
    </HeroCard>
  );
}

function StatusDot({ tone }: { tone: Dot }) {
  const color =
    tone === "ok"
      ? "bg-[#4ade9b] text-[#4ade9b]"
      : tone === "warn"
        ? "bg-app-amber text-app-amber"
        : tone === "danger"
          ? "bg-[#ff8f86] text-[#ff8f86]"
          : "bg-white/40 text-white/40";
  return (
    <span className="relative mt-[7px] flex h-2 w-2 shrink-0">
      {tone !== "idle" && (
        <span className={cn("absolute inset-0 animate-app-live rounded-full", color)} />
      )}
      <span className={cn("h-2 w-2 rounded-full", color)} />
    </span>
  );
}

/** The shift as a seam: solid thread for time worked, stitches for the rest. */
function ShiftSeam({
  progress,
  inPos,
  startLabel,
  endLabel,
  centre,
  inLabel,
  outLabel,
}: {
  progress: number;
  inPos: number | null;
  startLabel: string;
  endLabel: string;
  centre: string | null;
  inLabel: string;
  outLabel: string;
}) {
  const pct = `${(progress * 100).toFixed(2)}%`;
  return (
    <div className="mt-5" aria-hidden>
      <div className="relative h-4">
        {/* stitches (remaining) */}
        <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-[repeating-linear-gradient(90deg,rgb(255_255_255/0.32)_0_7px,transparent_7px_12px)]" />
        {/* thread (worked) */}
        <span
          className="absolute top-1/2 left-0 h-[4px] -translate-y-1/2 rounded-full bg-gradient-to-r from-app-magenta to-app-amber shadow-[0_0_12px_rgb(243_183_25/0.45)] transition-[width] duration-1000"
          style={{ width: pct }}
        />
        {inPos !== null && (
          <span
            className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-app-magenta"
            style={{ left: `${inPos * 100}%` }}
          />
        )}
        {/* needle (now) */}
        {progress > 0 && progress < 1 && (
          <span
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_4px_rgb(255_255_255/0.18)]"
            style={{ left: pct }}
          />
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[13px] font-medium whitespace-nowrap text-white/55 tabular-nums">
        <span>
          {inLabel} {startLabel}
        </span>
        {centre && <span className="font-semibold text-white/85">{centre}</span>}
        <span>
          {outLabel} {endLabel}
        </span>
      </div>
    </div>
  );
}

export function TodayCardSkeleton() {
  return (
    <div className="app-hero-surface rounded-app-hero p-5 shadow-app-hero">
      <Skeleton className="h-4 w-40 bg-none bg-white/12 [animation:none]" />
      <Skeleton className="mt-4 h-14 w-44 bg-none bg-white/12 [animation:none]" />
      <Skeleton className="mt-4 h-4 w-52 bg-none bg-white/12 [animation:none]" />
      <Skeleton className="mt-8 h-14 w-full rounded-full bg-none bg-white/12 [animation:none]" />
    </div>
  );
}
