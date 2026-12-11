import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Check, Loader2, MapPin } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { invalidate } from "@/lib/use-api";
import { submitPunch, type ClockError } from "@/lib/api/app-attendance";
import { haptic, useStatusBar } from "@/components/mobile";
import { ClockErrorSheet, type FlowError } from "@/components/mobile/attendance/error-sheet";
import { getFlow, updateFlow } from "@/components/mobile/attendance/flow";
import "@/components/mobile/attendance/attendance.css";

/**
 * T4 Submit. Sends the punch with the selfie and shows the short check
 * ("Memeriksa wajah & lokasi…") while the server matches the face, checks
 * the location against the site's radius and stamps the server time. Then
 * the result.
 */
export const Route = createFileRoute("/app/kehadiran/kirim")({
  component: Submit,
});

const STEP_MS = 640;
const KNOWN: ClockError[] = [
  "tooEarly",
  "tooLate",
  "outClosed",
  "dayOff",
  "onLeave",
  "alreadyDone",
  "noteRequired",
];

function Submit() {
  useStatusBar("light");
  const { t } = useT();
  const me = useMe();
  const navigate = useNavigate();
  const [flow] = useState(getFlow);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<FlowError | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!flow) {
      navigate({ to: "/app/kehadiran/lokasi", replace: true });
      return;
    }
    if (started.current) return;
    started.current = true;
    // Already sent (the screen was opened again): show the result.
    if (flow.result) {
      navigate({ to: "/app/kehadiran/hasil", replace: true });
      return;
    }
    void submitPunch({
      employeeId: me.id,
      kind: flow.kind,
      location: flow.location,
      selfie: flow.selfie?.blob ?? null,
      note: flow.note,
      dark: flow.selfie?.dark ?? false,
      overtime: flow.overtime ?? undefined,
    })
      .then((result) => {
        updateFlow({ result });
        invalidate();
        setDone(true);
      })
      .catch((e: unknown) => {
        haptic("error");
        const msg = e instanceof Error ? e.message : "";
        setError((KNOWN as string[]).includes(msg) ? (msg as FlowError) : "generic");
      });
  }, [flow, me.id, navigate]);

  // The three checks tick in order; the last waits for the server.
  useEffect(() => {
    if (step >= 2) return;
    const id = window.setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => window.clearTimeout(id);
  }, [step]);
  useEffect(() => {
    if (!done || step < 2) return;
    setStep(3);
    const id = window.setTimeout(
      () => navigate({ to: "/app/kehadiran/hasil", replace: true }),
      STEP_MS,
    );
    return () => window.clearTimeout(id);
  }, [done, step, navigate]);

  if (!flow) return <div className="app-night-surface absolute inset-0" />;

  const steps = [
    ...(flow.selfie ? [t("submit.face")] : []),
    flow.location.inside ? t("submit.place", { site: flow.site.name }) : t("submit.placeOut"),
    t("submit.time", {
      kind: t(flow.kind === "in" ? "today.clockIn" : "today.clockOut").toLowerCase(),
    }),
  ];

  return (
    <div className="app-night-surface absolute inset-0 flex flex-col items-center overflow-hidden px-8 pt-[calc(var(--app-sat)+72px)] text-white">
      <div className="relative h-[296px] w-[228px] animate-app-scale-in">
        {flow.selfie ? (
          <img
            src={flow.selfie.url}
            alt=""
            className="h-full w-full rounded-[44px] object-cover shadow-[0_30px_60px_-24px_rgb(0_0_0/0.8)]"
          />
        ) : (
          // No selfie (optional): the place stands in for the photo.
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-[44px] bg-white/[0.06] px-6 text-center shadow-[0_30px_60px_-24px_rgb(0_0_0/0.8)]">
            <MapPin size={56} strokeWidth={1.6} className="text-white/85" />
            <span className="text-[15px] leading-5 font-semibold text-white/85">
              {flow.location.inside ? flow.site.name : t("loc.outside")}
            </span>
          </div>
        )}
        <span className="absolute inset-0 rounded-[44px] ring-1 ring-white/15 ring-inset" />
        {/* Scan sweep over the photo */}
        {step < 3 && (
          <span className="absolute inset-0 overflow-hidden rounded-[44px]">
            <span
              className="att-sweep absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-app-magenta/35 to-transparent"
              style={{ "--att-sweep": "210px" } as React.CSSProperties}
            />
          </span>
        )}
        {/* Face brackets */}
        {flow.selfie ? (
          <span aria-hidden className="absolute inset-x-12 top-16 bottom-24">
            {[
              "top-0 left-0 border-t-[3px] border-l-[3px] rounded-tl-[14px]",
              "top-0 right-0 border-t-[3px] border-r-[3px] rounded-tr-[14px]",
              "bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-[14px]",
              "right-0 bottom-0 border-r-[3px] border-b-[3px] rounded-br-[14px]",
            ].map((c) => (
              <span
                key={c}
                className={cn(
                  "absolute h-6 w-6 transition-colors duration-500",
                  step >= 1 ? "border-[#5fe0a8]" : "border-white/80",
                  c,
                )}
              />
            ))}
          </span>
        ) : null}
        {step >= 3 && (
          <span className="absolute -right-3 -bottom-3 flex h-14 w-14 animate-app-scale-in items-center justify-center rounded-full bg-[linear-gradient(150deg,#c4007a_0%,#652761_100%)] ring-4 ring-[#2a0d27]">
            <Check size={28} strokeWidth={3} />
          </span>
        )}
      </div>

      <h1 className="mt-10 text-center text-app-title2 text-white">{t("submit.title")}</h1>

      <ol className="mt-6 flex w-full max-w-[310px] flex-col gap-3.5">
        {steps.map((label, i) => {
          const state = step > i ? "done" : step === i ? "active" : "idle";
          return (
            <li key={i} className="flex items-center gap-3">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors duration-300",
                  state === "done" ? "bg-[#5fe0a8] text-[#0b3b2a]" : "bg-white/10 text-white/70",
                )}
              >
                {state === "done" ? (
                  <Check size={16} strokeWidth={3} />
                ) : state === "active" ? (
                  <Loader2 size={16} strokeWidth={2.6} className="animate-spin" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
                )}
              </span>
              <span
                className={cn(
                  "text-[15px] leading-[21px] font-medium transition-colors duration-300",
                  state === "idle" ? "text-white/45" : "text-white/90",
                )}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      <ClockErrorSheet
        error={error}
        onClose={() => {
          setError(null);
          navigate({ to: "/app/kehadiran", replace: true });
        }}
        onRetry={() => {
          setError(null);
          navigate({
            to: flow.selfie ? "/app/kehadiran/selfie" : "/app/kehadiran/lokasi",
            replace: true,
          });
        }}
      />
    </div>
  );
}
