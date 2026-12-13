import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Clock3, Timer } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { PillButton, haptic, useStatusBar } from "@/components/mobile";
import { getFlow } from "@/components/mobile/attendance/flow";
import "@/components/mobile/attendance/attendance.css";

/**
 * T5 Result, staged like an e-wallet's "payment done": the brand colour
 * opens from the middle, the check pops in the centre, then rises while the
 * receipt slides up with what was recorded. Flagged ("Sedang ditinjau HR")
 * runs the same in amber with a clock. Errors before this point are sheets.
 */
export const Route = createFileRoute("/app/kehadiran/hasil")({
  component: Result,
});

/** When the check has had its moment and the receipt comes up. */
const SETTLE_MS = 1050;

/** Plum like the cards (with the brand's pink and amber glow); amber when flagged. */
const BG = {
  ok: [
    "radial-gradient(75% 45% at 90% 0%, rgb(236 74 166 / 0.6) 0%, transparent 65%)",
    "radial-gradient(65% 40% at 0% 55%, rgb(255 181 71 / 0.3) 0%, transparent 70%)",
    "linear-gradient(165deg, #8c3284 0%, #5c1a57 72%)",
  ].join(","),
  flagged: [
    "radial-gradient(75% 45% at 90% 0%, rgb(255 222 140 / 0.55) 0%, transparent 65%)",
    "radial-gradient(65% 40% at 0% 55%, rgb(236 74 166 / 0.22) 0%, transparent 70%)",
    "linear-gradient(165deg, #cf870e 0%, #94560a 75%)",
  ].join(","),
};

function Result() {
  useStatusBar("light");
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const [flow] = useState(getFlow);
  const result = flow?.result;
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!result) {
      navigate({ to: "/app/kehadiran", replace: true });
      return;
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const buzz = window.setTimeout(
      () => haptic(result.check === "passed" ? "success" : "tap"),
      reduce ? 0 : 520,
    );
    const settle = window.setTimeout(() => setSettled(true), reduce ? 0 : SETTLE_MS);
    return () => {
      window.clearTimeout(buzz);
      window.clearTimeout(settle);
    };
  }, [result, navigate]);

  if (!result || !flow) return <div className="absolute inset-0 bg-app-magenta" />;

  const flagged = result.check === "flagged";
  const isIn = result.kind === "in";
  const finish = (to: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    navigate({ to: to as any, replace: true });
  };

  const chip = flagged
    ? null
    : result.noClockIn
      ? { tone: "warn", text: t("home.noIn") }
      : isIn
        ? result.lateMinutes > 0
          ? { tone: "warn", text: t("result.late", { dur: f.durationLong(result.lateMinutes) }) }
          : { tone: "ok", text: t("result.onTime") }
        : result.earlyMinutes > 0
          ? { tone: "warn", text: t("result.early", { dur: f.duration(result.earlyMinutes) }) }
          : { tone: "ok", text: t("result.onTime") };

  // Kept short: the day, where, and (after clocking in) from when the
  // clock-out opens. Selfie and note stay out of it.
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: t("result.r.date"), value: f.weekdayDate(result.at) },
    {
      label: t("result.r.place"),
      value: (
        <>
          <span className="block">
            {result.location.inside ? result.site.name : result.location.address}
          </span>
          <span
            className={cn(
              "block text-[13px] font-medium",
              result.location.inside ? "text-[#12805c]" : "text-[#a35f00]",
            )}
          >
            {t(result.location.inside ? "loc.inside" : "loc.outside")} ·{" "}
            {f.distance(result.location.distance)}
          </span>
        </>
      ),
    },
    ...(result.overtime
      ? [
          {
            label: t("result.r.overtime"),
            value: (
              <>
                <span className="block tabular-nums">
                  {result.shift.end} – {f.time(result.at)} ({f.duration(result.overtime.minutes)})
                </span>
                <span className="block text-[13px] font-medium text-[#a35f00]">
                  {t("result.r.otWaiting", { pay: f.money(result.overtime.pay) })}
                </span>
              </>
            ),
          },
        ]
      : []),
    ...(isIn
      ? [
          {
            label: t("result.r.outFrom"),
            value: (
              <span className="tabular-nums">
                {t("result.r.outAt", { time: result.shift.end })}
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="absolute inset-0 overflow-hidden bg-app-surface">
      {/* The colour opens out from where the check lands. */}
      <div
        aria-hidden
        className="att-reveal absolute inset-0 overflow-hidden"
        style={{ background: flagged ? BG.flagged : BG.ok }}
      >
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="absolute top-[calc(var(--app-sat)-24px)] -right-[86px] w-[270px] rotate-[-10deg] opacity-[0.13] mix-blend-screen"
        />
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="absolute top-[46%] -left-[70px] w-[150px] scale-x-[-1] rotate-[14deg] opacity-[0.08] mix-blend-screen"
        />
      </div>

      {/* Hero: centred and large first, then up to make room for the receipt. */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 flex flex-col items-center px-6 pt-[calc(var(--app-sat)+60px)] text-center text-white",
          "transition-transform duration-[650ms] ease-app-spring",
          settled ? "translate-y-0 scale-100" : "translate-y-[190px] scale-[1.2]",
        )}
      >
        <div className="relative flex h-[88px] w-[88px] items-center justify-center">
          {/* Two rings going out as it lands */}
          {[0, 1].map((i) => (
            <span
              key={i}
              aria-hidden
              className="att-ring absolute inset-0 rounded-full border-2 border-white/60"
              style={{ animationDelay: `${480 + i * 260}ms` }}
            />
          ))}
          {/* Quiet rings behind the check, for depth. */}
          {[180, 272, 372].map((d) => (
            <span
              key={d}
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.08]"
              style={{ width: d, height: d }}
            />
          ))}
          <span
            className="att-pop absolute inset-0 rounded-full bg-white shadow-[0_14px_30px_-10px_rgb(60_0_40/0.45)]"
            style={{ animationDelay: "300ms" }}
          />
          {flagged ? (
            <Clock3
              size={42}
              strokeWidth={2.4}
              className="att-pop relative text-[#c27400]"
              style={{ animationDelay: "480ms" }}
            />
          ) : (
            <svg viewBox="0 0 88 88" className="relative h-[88px] w-[88px]" aria-hidden>
              <path
                d="M27 45 L39 57 L62 33"
                fill="none"
                stroke="#c4007a"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="app-draw"
                style={{ "--len": 56, "--delay": "520ms" } as React.CSSProperties}
              />
            </svg>
          )}
        </div>

        <div
          className={cn(
            "mt-5 flex flex-col items-center transition-[opacity,transform] duration-500 ease-app-out",
            settled ? "translate-y-0 opacity-100 delay-150" : "translate-y-3 opacity-0",
          )}
        >
          <p className="text-[17px] font-semibold text-white/90">
            {flagged ? t("result.flaggedTitle") : t(isIn ? "result.inOk" : "result.outOk")}
          </p>
          <p className="mt-0.5 text-[60px] leading-[64px] font-[750] tracking-[-0.045em] tabular-nums">
            {f.time(result.at)}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {chip && (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/18 px-3.5 text-[14px] font-semibold backdrop-blur-sm">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    chip.tone === "ok" ? "bg-[#7ef0bd]" : "bg-[#ffd27a]",
                  )}
                />
                {chip.text}
              </span>
            )}
            {/* Clocked out with an overtime claim: say so up here too. */}
            {result.overtime && (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3.5 text-[14px] font-bold text-app-magenta">
                <Timer size={15} strokeWidth={2.5} />
                {t("result.otClaimed", { dur: f.duration(result.overtime.minutes) })}
              </span>
            )}
          </div>
          {flagged && (
            <p className="mt-2 max-w-[320px] text-[15px] leading-[21px] text-white/85">
              {t(
                result.flags.includes("location") ? "result.flaggedLocation" : "result.flaggedBody",
                { time: f.time(result.at) },
              )}
            </p>
          )}
        </div>
      </div>

      {/* The receipt */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 flex max-h-[62%] flex-col rounded-t-[28px] bg-app-surface shadow-[0_-16px_40px_-20px_rgb(60_0_40/0.5)]",
          "transition-transform duration-[650ms] ease-app-spring",
          settled ? "translate-y-0 delay-100" : "translate-y-[105%]",
        )}
      >
        <div className="app-no-scrollbar min-h-0 flex-1 overflow-y-auto px-6 pt-6">
          <p className="text-[16px] font-bold text-app-ink">{t("result.r.title")}</p>
          <dl className="mt-2 pb-3">
            {rows.map((r) => (
              <div key={r.label} className="flex items-start justify-between gap-6 py-2.5">
                <dt className="shrink-0 text-[15px] text-app-ink-2">{r.label}</dt>
                <dd className="min-w-0 text-right text-[15px] leading-[21px] font-semibold text-app-ink">
                  {r.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-col gap-2.5 px-5 pt-1 pb-[calc(var(--app-sab)+12px)]">
          <PillButton block onClick={() => finish("/app")}>
            {flagged ? t("result.understood") : t("result.home")}
          </PillButton>
          <PillButton block variant="outline" onClick={() => finish("/app/kehadiran/riwayat")}>
            {t("result.history")}
          </PillButton>
        </div>
      </div>
    </div>
  );
}
