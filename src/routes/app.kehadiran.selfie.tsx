import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronLeft, MapPin, NotebookPen, RotateCcw, SwitchCamera } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useAppNow } from "@/lib/app/clock";
import {
  BottomSheet,
  IconButton,
  PillButton,
  TextAreaField,
  haptic,
  useStatusBar,
} from "@/components/mobile";
import { ClockErrorSheet, type FlowError } from "@/components/mobile/attendance/error-sheet";
import { captureFrame, useCamera } from "@/components/mobile/attendance/use-camera";
import { SELFIE_SESSION_MS, getFlow, updateFlow } from "@/components/mobile/attendance/flow";
import { usePunchSubmit } from "@/components/mobile/attendance/submit";
import "@/components/mobile/attendance/attendance.css";

/**
 * T3 Selfie. Opens the front camera straight after the location step. Live
 * only: no gallery, no file picker. Then the note (required outside the
 * attendance area) and send.
 */
export const Route = createFileRoute("/app/kehadiran/selfie")({
  component: Selfie,
});

function Selfie() {
  useStatusBar("light");
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const now = useAppNow();
  const [flow] = useState(getFlow);
  const [shot, setShot] = useState(flow?.selfie ?? null);
  const [flash, setFlash] = useState(0);
  const [busy, setBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState(flow?.note ?? "");
  const [error, setError] = useState<FlowError | null>(null);
  const submit = usePunchSubmit();
  // Front camera by default; switch to the back one if the front fails or
  // the person flips it (the selfie is then taken by someone else).
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const cam = useCamera(facing, !!flow && !shot);

  // Opened without the location step: start over.
  useEffect(() => {
    if (!flow) navigate({ to: "/app/kehadiran/lokasi", replace: true });
  }, [flow, navigate]);

  useEffect(() => {
    if (cam.state === "unavailable" || cam.state === "error") {
      if (facing === "user") setFacing("environment");
      else setError("camera");
    } else if (cam.state === "denied") setError("camera");
  }, [cam.state, facing]);

  // Selfie session: 2 minutes from the scan.
  const left = flow ? Math.ceil((flow.scannedMs + SELFIE_SESSION_MS - Date.now()) / 1000) : 0;
  useEffect(() => {
    if (flow && !shot && left <= 0 && !error) setError("timeout");
  }, [left, flow, shot, error]);

  if (!flow) return <div className="app-night-surface absolute inset-0" />;
  const { site, location } = flow;
  const kind = flow.kind;
  // Outside the area the note says why; HR reads it.
  const needsNote = !location.inside && !note.trim();

  const capture = async () => {
    const v = cam.videoRef.current;
    if (!v || cam.state !== "live" || busy) return;
    setBusy(true);
    haptic("success");
    setFlash((n) => n + 1);
    const ratio = v.clientWidth / Math.max(1, v.clientHeight);
    const { blob, dark } = await captureFrame(v, facing === "user", ratio);
    const selfie = { blob, url: URL.createObjectURL(blob), dark };
    updateFlow({ selfie });
    setShot(selfie);
    setBusy(false);
  };

  const retake = () => {
    haptic();
    updateFlow({ selfie: null });
    setShot(null);
  };

  const send = () => {
    haptic();
    updateFlow({ note });
    void submit.send();
  };

  return (
    <div className="app-night-surface absolute inset-0 overflow-hidden text-white">
      {shot ? (
        <img
          src={shot.url}
          alt=""
          className="absolute inset-0 h-full w-full animate-app-fade object-cover"
        />
      ) : (
        <video
          ref={cam.videoRef}
          muted
          playsInline
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-500",
            facing === "user" && "-scale-x-100",
            cam.state === "live" ? "opacity-100" : "opacity-0",
          )}
        />
      )}

      {/* Soft vignette: the background stays visible, edges calm down. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_40%,transparent_45%,rgb(20_4_18/0.55)_100%)]"
      />

      {/* Face guide */}
      {!shot && <FaceGuide live={cam.state === "live"} />}
      {flash > 0 && (
        <span
          key={flash}
          aria-hidden
          className="att-flash pointer-events-none absolute inset-0 z-30 bg-white"
        />
      )}

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/50 to-transparent pt-[var(--app-sat)] pb-8">
        <div className="flex h-[52px] items-center gap-2 px-4">
          <IconButton
            icon={ChevronLeft}
            label={t("common.back")}
            tone="glass"
            onClick={() => navigate({ to: "/app/kehadiran/lokasi", replace: true })}
          />
          <div className="flex min-w-0 flex-1 justify-center">
            <span className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-full bg-white/14 pr-3.5 pl-2.5 text-[14px] font-semibold backdrop-blur-md">
              <MapPin
                size={16}
                strokeWidth={2.4}
                className={cn("shrink-0", location.inside ? "text-[#5fe0a8]" : "text-app-amber")}
              />
              <span className="truncate">{location.inside ? site.name : t("loc.outside")}</span>
            </span>
          </div>
          <span className="flex w-10 justify-end">
            {!shot && left <= 30 && left > 0 && (
              <span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-app-amber px-2 text-[14px] font-bold text-app-plum-night tabular-nums">
                {left}
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Bottom */}
      <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/60 via-black/30 to-transparent px-4 pt-16 pb-[calc(var(--app-sab)+16px)]">
        {!shot ? (
          <div className="flex flex-col items-center">
            <div className="mb-6 max-w-[300px] text-center">
              <p className="text-[17px] leading-6 font-semibold text-white">
                {left <= 30 && left > 0 ? t("selfie.timeLeft", { s: left }) : t("selfie.hint")}
              </p>
              <p className="mt-1 text-[14px] leading-5 text-white/70">{t("selfie.hintSub")}</p>
            </div>
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center">
              <span />
              <button
                type="button"
                aria-label={t("selfie.shutter")}
                disabled={cam.state !== "live" || busy}
                onClick={capture}
                className="app-press flex h-[84px] w-[84px] items-center justify-center rounded-full border-[5px] border-white/90 outline-none disabled:opacity-40"
              >
                <span className="h-[64px] w-[64px] rounded-full bg-white shadow-[0_6px_20px_-6px_rgb(0_0_0/0.5)] transition-transform duration-150 active:scale-90" />
              </button>
              <span className="flex justify-center">
                <button
                  type="button"
                  aria-label={t("selfie.switchCam")}
                  onClick={() => {
                    haptic();
                    setFacing((f) => (f === "user" ? "environment" : "user"));
                  }}
                  className="app-press flex h-12 w-12 items-center justify-center rounded-full bg-white/16 text-white backdrop-blur-md outline-none focus-visible:ring-4 focus-visible:ring-white/30"
                >
                  <SwitchCamera size={22} strokeWidth={2} />
                </button>
              </span>
            </div>
          </div>
        ) : (
          <div className="animate-app-rise rounded-[30px] bg-[#1c0619]/60 p-4 ring-1 ring-white/10 backdrop-blur-xl">
            <div className="flex items-end justify-between gap-3 px-1">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-white/60">{t("selfie.serverTime")}</p>
                <p className="text-[40px] leading-[44px] font-[750] tracking-[-0.04em] tabular-nums">
                  {f.time(now)}
                </p>
              </div>
              <div className="min-w-0 max-w-[55%] pb-1 text-right">
                <p className="truncate text-[15px] font-semibold">
                  {location.inside ? site.name : location.address}
                </p>
                <p className="truncate text-[13px] text-white/60 tabular-nums">
                  {t(kind === "in" ? "today.clockIn" : "today.clockOut")},{" "}
                  {f.distance(location.distance)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className={cn(
                "app-press mt-3 flex min-h-11 w-full items-center gap-2.5 rounded-[16px] px-3.5 text-left text-[14px] font-medium",
                needsNote
                  ? "bg-app-amber/15 text-[#ffd977] ring-1 ring-app-amber/50"
                  : "bg-white/8 text-white/80",
              )}
            >
              <NotebookPen
                size={18}
                className={cn("shrink-0", needsNote ? "text-app-amber" : "text-white/60")}
              />
              <span className="min-w-0 flex-1 truncate">
                {note || t(needsNote ? "selfie.noteNeeded" : "selfie.note")}
              </span>
            </button>
            <div className="mt-3 flex gap-2">
              <PillButton variant="glass" icon={RotateCcw} onClick={retake} className="px-5">
                {t("selfie.retake")}
              </PillButton>
              <PillButton
                block
                loading={submit.sending}
                onClick={needsNote ? () => setNoteOpen(true) : send}
                className="flex-1"
              >
                {t(kind === "in" ? "selfie.sendIn" : "selfie.sendOut")}
              </PillButton>
            </div>
          </div>
        )}
      </div>

      <BottomSheet
        open={noteOpen}
        onOpenChange={setNoteOpen}
        title={t("selfie.noteTitle")}
        footer={
          <PillButton block onClick={() => setNoteOpen(false)}>
            {t("selfie.noteSave")}
          </PillButton>
        }
      >
        <TextAreaField
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 200))}
          placeholder={t("selfie.notePlaceholder")}
          maxLength={200}
        />
      </BottomSheet>

      <ClockErrorSheet
        error={error}
        onClose={() => {
          const e = error;
          setError(null);
          if (e === "timeout") navigate({ to: "/app/kehadiran/lokasi", replace: true });
        }}
        onRetry={() => {
          setError(null);
          cam.retry();
        }}
      />
      <ClockErrorSheet
        error={submit.error}
        onRetry={submit.clearError}
        onClose={() => {
          submit.clearError();
          navigate({ to: "/app/kehadiran", replace: true });
        }}
      />
    </div>
  );
}

/** Oval outline with marching dashes; the area around it stays clear. */
function FaceGuide({ live }: { live: boolean }) {
  const { t } = useT();
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 z-10 flex h-[40%] max-h-[320px] justify-center"
      style={{ top: "calc(var(--app-sat) + 96px)" }}
    >
      <svg
        viewBox="0 0 250 320"
        className="h-full w-auto overflow-visible drop-shadow-[0_2px_10px_rgb(0_0_0/0.35)]"
      >
        <ellipse
          cx="125"
          cy="160"
          rx="118"
          ry="152"
          fill="none"
          stroke="white"
          strokeOpacity={live ? 0.45 : 0.25}
          strokeWidth="2"
        />
        <ellipse
          cx="125"
          cy="160"
          rx="118"
          ry="152"
          fill="none"
          stroke="white"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="16 18"
          className={cn(live && "att-march", "transition-opacity duration-500")}
          opacity={live ? 1 : 0.35}
        />
      </svg>
      <p className="sr-only">{t("selfie.flip")}</p>
    </div>
  );
}
