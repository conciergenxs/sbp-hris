import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Clock3, MapPin } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { PillButton, haptic, useStatusBar } from "@/components/mobile";
import { getFlow } from "@/components/mobile/attendance/flow";
import { shiftName } from "@/components/mobile/attendance/status";
import "@/components/mobile/attendance/attendance.css";

/**
 * T5 Result. Accepted: the celebration, with the server time, on time or
 * late, where it was taken, the note and what comes next. Flagged: "Sedang ditinjau HR",
 * calm, with what happens now. Errors before this point are sheets (T6).
 */
export const Route = createFileRoute("/app/kehadiran/hasil")({
  component: Result,
});

const CONFETTI = ["#c4007a", "#f3b719", "#f472b6", "#fbbf24", "#a855f7", "#ffffff"];

function Result() {
  useStatusBar("light");
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const [flow] = useState(getFlow);
  const result = flow?.result;

  useEffect(() => {
    if (!result) {
      navigate({ to: "/app/kehadiran", replace: true });
      return;
    }
    haptic(result.check === "passed" ? "success" : "tap");
  }, [result, navigate]);

  if (!result || !flow) return <div className="app-night-surface absolute inset-0" />;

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

  const next = flagged
    ? t("result.flaggedCalm")
    : result.noClockIn
      ? t("result.outNoIn")
      : isIn
        ? t(result.lateMinutes > 0 ? "result.inNextLate" : "result.inNext", {
            end: result.shift.end,
          })
        : result.workMinutes >= 30
          ? t("result.outNext", { dur: f.duration(result.workMinutes) })
          : t("result.outNextShort");

  return (
    <div className="app-night-surface absolute inset-0 flex flex-col overflow-hidden text-white">
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-[60%]",
          flagged
            ? "bg-[radial-gradient(60%_50%_at_50%_28%,rgb(243_183_25/0.22)_0%,transparent_70%)]"
            : "bg-[radial-gradient(60%_50%_at_50%_28%,rgb(196_0_122/0.42)_0%,transparent_70%)]",
        )}
      />

      <div className="app-no-scrollbar relative flex min-h-0 flex-1 flex-col overflow-y-auto px-7 pt-[calc(var(--app-sat)+16px)] pb-4 text-center">
        <div className="my-auto flex flex-col items-center">
          <Badge flagged={flagged} />

          <h1 className="att-rise mt-8 text-app-title1 [@media(max-height:700px)]:mt-5 text-white [animation-delay:220ms]">
            {flagged ? t("result.flaggedTitle") : t(isIn ? "result.inOk" : "result.outOk")}
          </h1>

          <p className="att-rise mt-2 text-[72px] leading-[76px] font-[750] tracking-[-0.05em] tabular-nums [animation-delay:320ms] [@media(max-height:700px)]:text-[56px] [@media(max-height:700px)]:leading-[60px]">
            {f.time(result.at)}
          </p>

          {chip && (
            <span
              className={cn(
                "att-rise mt-3 inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold [animation-delay:400ms]",
                chip.tone === "ok"
                  ? "bg-[#5fe0a8]/16 text-[#7ef0bd]"
                  : "bg-app-amber/18 text-app-amber",
              )}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  chip.tone === "ok" ? "bg-[#5fe0a8]" : "bg-app-amber",
                )}
              />
              {chip.text}
            </span>
          )}

          {flagged && (
            <p className="att-rise mt-3 max-w-[320px] text-app-body text-white/80 [animation-delay:400ms]">
              {t(
                result.flags.includes("location") ? "result.flaggedLocation" : "result.flaggedBody",
                { time: f.time(result.at) },
              )}
            </p>
          )}

          {/* Where and when */}
          <div className="att-rise mt-8 flex w-full max-w-[350px] items-center gap-3.5 rounded-[24px] bg-white/[0.08] p-3 text-left ring-1 ring-white/10 [animation-delay:480ms]">
            {flow.selfie ? (
              <img
                src={flow.selfie.url}
                alt=""
                className="h-[64px] w-[52px] shrink-0 rounded-[14px] object-cover"
              />
            ) : (
              <span className="flex h-[64px] w-[52px] shrink-0 items-center justify-center rounded-[14px] bg-white/10">
                <MapPin size={22} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-[16px] leading-[22px] font-semibold">
                <MapPin
                  size={15}
                  strokeWidth={2.4}
                  className={cn(
                    "shrink-0",
                    result.location.inside ? "text-[#5fe0a8]" : "text-app-amber",
                  )}
                />
                <span className="truncate">
                  {result.location.inside ? result.site.name : result.location.address}
                </span>
              </p>
              <p className="mt-0.5 truncate text-[14px] leading-5 text-white/65 tabular-nums">
                {t("loc.distance", {
                  d: f.distance(result.location.distance),
                  site: result.site.name,
                })}
              </p>
              <p className="mt-0.5 truncate text-[14px] leading-5 text-white/65">
                {t("result.shift", { name: shiftName(t, result.shift.code, result.shift.name) })},{" "}
                {result.shift.start}–{result.shift.end}
              </p>
            </div>
          </div>
          {result.note && (
            <p className="att-rise mt-2 w-full max-w-[350px] rounded-[18px] bg-white/[0.06] px-4 py-3 text-left text-[14px] leading-5 text-white/80 [animation-delay:520ms]">
              “{result.note}”
            </p>
          )}

          <p className="att-rise mt-5 max-w-[320px] text-[15px] leading-[22px] text-white/70 [animation-delay:560ms]">
            {next}
          </p>
        </div>
      </div>

      <div className="relative flex flex-col gap-2 px-5 pb-[calc(var(--app-sab)+14px)]">
        <PillButton block variant="light" onClick={() => finish("/app")}>
          {flagged ? t("result.understood") : t("result.home")}
        </PillButton>
        <PillButton
          block
          variant="ghost"
          className="text-white active:bg-white/10"
          onClick={() => finish("/app/kehadiran/riwayat")}
        >
          {t("result.history")}
        </PillButton>
      </div>
    </div>
  );
}

function Badge({ flagged }: { flagged: boolean }) {
  if (flagged)
    return (
      <div className="relative h-[120px] w-[120px]">
        <span className="att-ripple absolute inset-0 rounded-full border-2 border-app-amber/50" />
        <span className="absolute inset-0 flex animate-app-scale-in items-center justify-center rounded-full bg-app-amber/16 ring-1 ring-app-amber/40">
          <Clock3 size={52} strokeWidth={2} className="text-app-amber" />
        </span>
      </div>
    );
  return (
    <div className="relative h-[124px] w-[124px]">
      <span className="app-burst absolute inset-0">
        {Array.from({ length: 18 }, (_, i) => (
          <i
            key={i}
            style={
              {
                background: CONFETTI[i % CONFETTI.length],
                "--r": `${(360 / 18) * i}deg`,
                "--d": `${-84 - (i % 3) * 18}px`,
                borderRadius: i % 2 ? "50%" : 2,
              } as React.CSSProperties
            }
          />
        ))}
      </span>
      <span className="att-ripple absolute inset-0 rounded-full border-2 border-app-magenta/60 [animation-delay:600ms]" />
      <span className="absolute inset-0 animate-app-scale-in rounded-full bg-[linear-gradient(150deg,#c4007a_0%,#652761_100%)] shadow-[0_22px_50px_-12px_rgb(196_0_122/0.85)]" />
      <svg viewBox="0 0 120 120" className="absolute inset-0" aria-hidden>
        <path
          d="M38 62 L53 77 L83 45"
          fill="none"
          stroke="white"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="app-draw"
          style={{ "--len": 70, "--delay": "260ms" } as React.CSSProperties}
        />
      </svg>
    </div>
  );
}
