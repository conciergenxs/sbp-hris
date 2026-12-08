import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CameraOff,
  Check,
  Clock3,
  Flashlight,
  FlashlightOff,
  Keyboard,
  List,
  MapPin,
  X,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  checkStation,
  clockPrecheck,
  type Precheck,
  type StationLite,
} from "@/lib/api/app-attendance";
import {
  BottomSheet,
  IconButton,
  PillButton,
  SheetOption,
  TextField,
  haptic,
  useGoBack,
  useStatusBar,
} from "@/components/mobile";
import { ClockErrorSheet, type FlowError } from "@/components/mobile/attendance/error-sheet";
import { createQrReader, useCamera } from "@/components/mobile/attendance/use-camera";
import { startFlow } from "@/components/mobile/attendance/flow";
import "@/components/mobile/attendance/attendance.css";

/**
 * T2 QR scanner. Full screen, rear camera, auto-detect (no shutter). A valid
 * station moves straight on to the selfie. Without a camera: type the code
 * printed under the QR, or pick the station from the site's list.
 */
export const Route = createFileRoute("/app/kehadiran/scan")({
  // `out=1`: "Clock out anyway" from the home screen, before any clock-in.
  validateSearch: (s: Record<string, unknown>): { out?: boolean } =>
    s.out === true || s.out === "1" || s.out === 1 ? { out: true } : {},
  component: Scan,
});

const FRAME = 248;

function Scan() {
  useStatusBar("light");
  const { t } = useT();
  const f = useFmt();
  const me = useMe();
  const { out: forceOut = false } = Route.useSearch();
  const navigate = useNavigate();
  const goBack = useGoBack("/app/kehadiran");

  const [pre, setPre] = useState<Precheck | null>(null);
  const [early, setEarly] = useState(false);
  const [error, setError] = useState<{ code: FlowError; vars: Record<string, string> } | null>(
    null,
  );
  const [found, setFound] = useState<StationLite | null>(null);
  const [sheet, setSheet] = useState<"code" | "pick" | null>(null);

  // Pre-checks first: no point opening the camera on a day off.
  useEffect(() => {
    let live = true;
    void clockPrecheck(me.id, forceOut).then((p) => {
      if (!live) return;
      setPre(p);
      if (!p.ok) setError({ code: p.error, vars: p.vars });
      // Already confirmed on the home screen: no second "leaving early" sheet.
      else if (p.kind === "out" && p.earlyMinutes > 0 && !forceOut) setEarly(true);
    });
    return () => {
      live = false;
    };
  }, [me.id, forceOut]);

  const ready = !!pre?.ok && !early;
  const paused = !ready || !!error || !!found || !!sheet;
  const cam = useCamera("environment", !!pre?.ok);

  const accept = useCallback(
    (s: StationLite) => {
      if (!pre?.ok) return;
      haptic("success");
      setSheet(null);
      setFound(s);
      startFlow(pre.kind, s);
      window.setTimeout(() => navigate({ to: "/app/kehadiran/selfie", replace: true }), 900);
    },
    [pre, navigate],
  );

  const submit = useCallback(
    async (value: string, typed: boolean) => {
      const r = await checkStation(me.id, value, typed);
      if (r.ok) accept(r.station);
      else {
        haptic("error");
        if (typed) return r;
        setError({ code: r.error, vars: r.vars });
      }
      return r;
    },
    [me.id, accept],
  );

  // Decode loop.
  const lastBad = useRef<{ value: string; at: number } | null>(null);
  useEffect(() => {
    if (paused || cam.state !== "live") return;
    const read = createQrReader();
    let stop = false;
    let timer = 0;
    const tick = async () => {
      if (stop) return;
      const v = cam.videoRef.current;
      const value = v ? await read(v).catch(() => null) : null;
      if (stop) return;
      if (value) {
        const bad = lastBad.current;
        if (!(bad && bad.value === value && Date.now() - bad.at < 8000)) {
          const r = await submit(value, false);
          if (!r.ok) lastBad.current = { value, at: Date.now() };
          return;
        }
      }
      timer = window.setTimeout(tick, 160);
    };
    timer = window.setTimeout(tick, 300);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [paused, cam.state, cam.videoRef, submit]);

  const kind = pre?.ok ? pre.kind : "in";
  const noCamera = cam.state === "denied" || cam.state === "unavailable" || cam.state === "error";
  const stations = pre?.ok ? pre.stations : [];

  return (
    <div className="app-night-surface absolute inset-0 overflow-hidden text-white">
      {/* Camera */}
      <video
        ref={cam.videoRef}
        muted
        playsInline
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-opacity duration-500",
          cam.state === "live" ? "opacity-100" : "opacity-0",
        )}
      />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/45 to-transparent pt-[var(--app-sat)] pb-6">
        <div className="flex h-[52px] items-center gap-2 px-4">
          <IconButton icon={X} label={t("common.cancel")} tone="glass" onClick={goBack} />
          <h1 className="min-w-0 flex-1 truncate text-center text-[17px] font-bold tracking-[-0.015em]">
            {t(kind === "out" ? "scan.titleOut" : "scan.titleIn")}
          </h1>
          {cam.torch.supported ? (
            <IconButton
              icon={cam.torch.on ? FlashlightOff : Flashlight}
              label={t(cam.torch.on ? "scan.torchOff" : "scan.torchOn")}
              tone="glass"
              onClick={() => {
                haptic();
                void cam.toggleTorch();
              }}
              className={cn(cam.torch.on && "bg-white text-app-plum-night")}
            />
          ) : (
            <span className="w-10" />
          )}
        </div>
      </div>

      {/* Viewfinder */}
      <div
        className="absolute left-1/2 z-10 -translate-x-1/2"
        style={{ top: "calc(var(--app-sat) + 128px)", width: FRAME, height: FRAME }}
      >
        {noCamera ? (
          <div className="flex h-full w-full flex-col items-center justify-center rounded-[36px] border border-white/12 bg-white/[0.06] px-6 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-white/10">
              <CameraOff size={30} strokeWidth={1.9} className="text-white/80" />
            </span>
            <p className="mt-4 text-[17px] leading-6 font-bold">{t("scan.noCamera")}</p>
            <p className="mt-1.5 text-[14px] leading-5 text-white/65">{t("scan.noCameraLine")}</p>
          </div>
        ) : (
          <>
            {/* Dims everything outside the frame. */}
            <span
              aria-hidden
              className={cn(
                "absolute inset-0 rounded-[36px] transition-shadow duration-500",
                cam.state === "live"
                  ? "shadow-[0_0_0_200vmax_rgb(26_6_24/0.58)]"
                  : "shadow-[0_0_0_200vmax_rgb(26_6_24/0)]",
              )}
            />
            <Corners state={found ? "found" : cam.state === "live" ? "live" : "idle"} />
            {cam.state === "live" && !found && (
              <span
                aria-hidden
                className="att-sweep absolute inset-x-5 top-3 h-[3px] rounded-full bg-gradient-to-r from-transparent via-app-amber to-transparent shadow-[0_0_18px_4px_rgb(243_183_25/0.45)]"
                style={{ "--att-sweep": `${FRAME - 30}px` } as React.CSSProperties}
              />
            )}
            {cam.state === "starting" && pre?.ok && (
              <p className="absolute inset-0 flex items-center justify-center text-[15px] font-medium text-white/70">
                {t("scan.starting")}
              </p>
            )}
            {found && (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-20 w-20 animate-app-scale-in items-center justify-center rounded-full bg-[linear-gradient(150deg,#c4007a_0%,#652761_100%)] shadow-[0_18px_40px_-12px_rgb(196_0_122/0.8)]">
                  <Check size={40} strokeWidth={3} />
                </span>
              </span>
            )}
          </>
        )}
      </div>

      {!noCamera && (
        <p
          className="absolute inset-x-0 z-10 px-10 text-center text-[15px] leading-[21px] font-medium text-white/85"
          style={{ top: `calc(var(--app-sat) + ${128 + FRAME + 24}px)` }}
        >
          {found ? t("scan.found") : t("scan.hint")}
        </p>
      )}

      {/* Bottom panel */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-[calc(var(--app-sab)+16px)]">
        {found ? (
          <div className="animate-app-rise rounded-[28px] bg-white/12 p-4 backdrop-blur-xl">
            <div className="flex items-center gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-white text-app-plum">
                <MapPin size={24} strokeWidth={2.2} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[18px] leading-6 font-bold">{found.name}</p>
                <p className="truncate text-[14px] leading-5 text-white/70">
                  {found.code}, {found.siteName}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-[28px] bg-[#1c0619]/55 p-4 ring-1 ring-white/10 backdrop-blur-xl">
            <div className="flex items-center gap-2.5 px-1">
              <MapPin size={18} className="shrink-0 text-app-amber" />
              <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                {pre?.ok ? t("scan.site", { site: pre.siteName }) : " "}
              </p>
              {pre?.ok && (
                <span className="shrink-0 text-[14px] font-medium text-white/60">
                  {t("scan.stationsN", { n: stations.length })}
                </span>
              )}
            </div>
            {pre?.ok && (
              <p className="mt-1 truncate px-1 pl-8 text-[13px] text-white/55">
                {stations.map((s) => s.name).join(", ")}
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <PillButton
                size="md"
                variant={noCamera ? "light" : "glass"}
                icon={Keyboard}
                disabled={!ready}
                onClick={() => setSheet("code")}
              >
                {t("scan.typeCode")}
              </PillButton>
              <PillButton
                size="md"
                variant="glass"
                icon={List}
                disabled={!ready}
                onClick={() => setSheet("pick")}
              >
                {t("scan.pick")}
              </PillButton>
            </div>
            {noCamera && (
              <button
                type="button"
                onClick={cam.retry}
                className="app-press mx-auto mt-3 block rounded-full px-3 py-1.5 text-[14px] font-semibold text-white/75"
              >
                {t("scan.retryCamera")}
              </button>
            )}
          </div>
        )}
      </div>

      <CodeSheet
        open={sheet === "code"}
        onOpenChange={(o) => setSheet(o ? "code" : null)}
        example={stations[0]?.code ?? "CKP-01"}
        onSubmit={async (v) => {
          const r = await submit(v, true);
          return r.ok ? null : t(`err.${r.error}.body`, r.vars);
        }}
      />

      <BottomSheet
        open={sheet === "pick"}
        onOpenChange={(o) => setSheet(o ? "pick" : null)}
        title={t("scan.pickTitle")}
        description={pre?.ok ? t("scan.pickLine", { site: pre.siteName }) : undefined}
      >
        <div className="-mx-2 flex flex-col gap-0.5">
          {stations.map((s) => (
            <SheetOption
              key={s.id}
              icon={MapPin}
              tone="plum"
              title={s.name}
              hint={s.code}
              onClick={() => {
                haptic();
                void submit(s.code, true);
              }}
            />
          ))}
        </div>
      </BottomSheet>

      {pre?.ok && pre.kind === "out" && (
        <BottomSheet
          open={early}
          onOpenChange={(o) => !o && goBack()}
          icon={Clock3}
          tone="amber"
          title={t("scan.earlyTitle", { dur: f.duration(pre.earlyMinutes) })}
          description={t("scan.earlyLine", { end: pre.card.shift.end })}
          footer={
            <div className="flex flex-col gap-2">
              <PillButton
                block
                onClick={() => {
                  haptic();
                  setEarly(false);
                }}
              >
                {t("scan.earlyYes")}
              </PillButton>
              <PillButton block variant="ghost" onClick={goBack}>
                {t("common.cancel")}
              </PillButton>
            </div>
          }
        />
      )}

      <ClockErrorSheet
        error={error?.code ?? null}
        vars={error?.vars}
        onClose={() => {
          const code = error?.code;
          setError(null);
          // Pre-check errors end the flow; QR errors resume scanning.
          if (!pre?.ok || (code && !["notSbp", "expired", "inactive", "otherSite"].includes(code)))
            goBack();
        }}
      />
    </div>
  );
}

/** The four corner brackets of the viewfinder, with rounded caps. */
function Corners({ state }: { state: "idle" | "live" | "found" }) {
  const r = 36;
  const l = 50;
  const w = FRAME;
  const d = [
    `M3 ${l} V${r} Q3 3 ${r} 3 H${l}`,
    `M${w - l} 3 H${w - r} Q${w - 3} 3 ${w - 3} ${r} V${l}`,
    `M3 ${w - l} V${w - r} Q3 ${w - 3} ${r} ${w - 3} H${l}`,
    `M${w - l} ${w - 3} H${w - r} Q${w - 3} ${w - 3} ${w - 3} ${w - r} V${w - l}`,
  ];
  return (
    <svg
      aria-hidden
      width={w}
      height={w}
      viewBox={`0 0 ${w} ${w}`}
      className={cn(
        "absolute inset-0 overflow-visible transition-opacity duration-300",
        state === "idle" && "opacity-40",
        state === "live" && "att-breathe",
        state === "found" && "att-lock",
      )}
    >
      {d.map((p) => (
        <path
          key={p}
          d={p}
          fill="none"
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function CodeSheet({
  open,
  onOpenChange,
  example,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  example: string;
  onSubmit: (v: string) => Promise<string | null>;
}) {
  const { t } = useT();
  const [value, setValue] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    setErr(null);
    const id = window.setTimeout(() => inputRef.current?.focus(), 380);
    return () => window.clearTimeout(id);
  }, [open]);
  const go = async () => {
    if (!value.trim()) {
      setErr(t("scan.codeEmpty"));
      return;
    }
    setBusy(true);
    const e = await onSubmit(value);
    setBusy(false);
    setErr(e);
  };
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={Keyboard}
      tone="plum"
      title={t("scan.codeTitle")}
      description={t("scan.codeLine", { code: example })}
      footer={
        <PillButton block loading={busy} onClick={go}>
          {t("common.next")}
        </PillButton>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
        className="pt-3"
      >
        <TextField
          ref={inputRef}
          aria-label={t("scan.codeLabel")}
          value={value}
          error={err}
          onChange={(e) => {
            setValue(e.target.value.toUpperCase());
            setErr(null);
          }}
          placeholder={example}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          className="[&_input]:text-center [&_input]:text-[24px] [&_input]:font-bold [&_input]:tracking-[0.12em] [&_input]:placeholder:font-semibold [&_input]:placeholder:text-app-ink-3/60"
        />
      </form>
    </BottomSheet>
  );
}
