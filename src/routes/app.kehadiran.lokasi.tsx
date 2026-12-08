import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Camera, Clock3, LocateFixed, MapPin, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useAppNow } from "@/lib/app/clock";
import { useMe } from "@/lib/app/session";
import { photoOf } from "@/lib/api/app";
import { clockPrecheck, locateMe, type Precheck } from "@/lib/api/app-attendance";
import type { GeoFix } from "@/mocks/time/geo";
import {
  BottomSheet,
  IconButton,
  PillButton,
  haptic,
  useGoBack,
  useStatusBar,
} from "@/components/mobile";
import { ClockErrorSheet, type FlowError } from "@/components/mobile/attendance/error-sheet";
import { startFlow } from "@/components/mobile/attendance/flow";
import { SiteMap } from "@/components/geo/site-map";

/**
 * T2 Location (Talenta's Live Attendance): a map with the site's attendance
 * circle and where the phone is, then the selfie. Outside the circle the
 * punch still goes through, with a note, and HR reviews it.
 *
 * The demo has no GPS at the site, so the phone is placed just inside it a
 * moment after the screen opens. `?luar=1` places it a couple of kilometres
 * away instead, to show the outside-the-area path.
 */
export const Route = createFileRoute("/app/kehadiran/lokasi")({
  // `out=1`: "Clock out anyway" from the home screen, before any clock-in.
  validateSearch: (s: Record<string, unknown>): { out?: boolean; luar?: boolean } => {
    const yes = (v: unknown) => v === true || v === "1" || v === 1;
    return {
      ...(yes(s.out) ? { out: true } : {}),
      ...(yes(s.luar) ? { luar: true } : {}),
    };
  },
  component: Lokasi,
});

function Lokasi() {
  useStatusBar("dark");
  const { t } = useT();
  const f = useFmt();
  const me = useMe();
  const now = useAppNow();
  const { out: forceOut = false, luar = false } = Route.useSearch();
  const navigate = useNavigate();
  const goBack = useGoBack("/app/kehadiran");

  const [pre, setPre] = useState<Precheck | null>(null);
  const [early, setEarly] = useState(false);
  const [error, setError] = useState<{ code: FlowError; vars: Record<string, string> } | null>(
    null,
  );
  const [fix, setFix] = useState<GeoFix | null>(null);
  const [locating, setLocating] = useState(false);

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

  const locate = useCallback(() => {
    setLocating(true);
    void locateMe(me.id, luar)
      .then((g) => {
        setFix(g);
        haptic(g.inside ? "success" : "error");
      })
      .catch(() => setError({ code: "noLocation", vars: {} }))
      .finally(() => setLocating(false));
  }, [me.id, luar]);

  useEffect(() => {
    if (pre?.ok) locate();
  }, [pre, locate]);

  const next = () => {
    if (!pre?.ok || !fix) return;
    haptic();
    startFlow(pre.kind, pre.site, fix);
    navigate({ to: "/app/kehadiran/selfie", replace: true });
  };

  const site = pre?.ok ? pre.site : null;
  const kind = pre?.ok ? pre.kind : "in";

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#ecebe6]">
      {site && (
        <SiteMap
          className="absolute inset-0"
          site={site}
          siteLabel={site.name}
          fit
          zoom={18}
          insetTop={110}
          insetBottom={fix && !fix.inside ? 360 : 330}
          padding={32}
          label={t("screen.kehadiran.lokasi")}
          pins={
            fix
              ? [
                  {
                    id: "me",
                    kind: "me",
                    lat: fix.lat,
                    lng: fix.lng,
                    accuracy: fix.accuracy,
                    photo: photoOf(me),
                  },
                ]
              : []
          }
        />
      )}
      {/* Keeps the status bar and buttons readable over the tiles. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--app-sat)+96px)] bg-gradient-to-b from-white/85 via-white/40 to-transparent"
      />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-20 pt-[var(--app-sat)]">
        <div className="flex h-[52px] items-center gap-2 px-4">
          <IconButton icon={X} label={t("common.cancel")} onClick={goBack} />
          <h1 className="min-w-0 flex-1 truncate text-center text-[17px] font-bold tracking-[-0.015em] text-app-ink">
            {t(kind === "out" ? "loc.titleOut" : "loc.titleIn")}
          </h1>
          <IconButton
            icon={LocateFixed}
            label={t("loc.refresh")}
            disabled={!site || locating}
            onClick={() => {
              haptic();
              locate();
            }}
          />
        </div>
      </div>

      {/* Bottom card */}
      <div className="absolute inset-x-2 bottom-2 z-20 rounded-[34px] bg-app-surface p-5 pb-[calc(max(var(--app-sab)_-_8px,0px)_+_18px)] shadow-[0_-10px_40px_-18px_rgb(42_13_39/0.45)]">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[13px] font-medium text-app-ink-2">{f.weekdayDate(now)}</p>
            <p className="text-[34px] leading-[38px] font-bold tracking-[-0.03em] text-app-ink tabular-nums">
              {f.time(now)}
            </p>
          </div>
          {pre?.ok && (
            <p className="pb-1 text-[13px] font-medium text-app-ink-2 tabular-nums">
              {t("home.schedule")} {pre.card.shift.start} – {pre.card.shift.end}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-start gap-3 rounded-[22px] bg-app-sunken p-3.5">
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]",
              !fix || locating
                ? "bg-app-surface text-app-ink-3"
                : fix.inside
                  ? "bg-[#e2f4ec] text-[#12805c]"
                  : "bg-[#fef4d6] text-[#a35f00]",
            )}
          >
            <MapPin size={20} strokeWidth={2.2} className={cn(locating && "animate-pulse")} />
          </span>
          <div className="min-w-0 flex-1">
            {!fix || locating ? (
              <>
                <p className="text-[15px] leading-5 font-semibold text-app-ink">
                  {t("loc.locating")}
                </p>
                <span className="mt-2 block h-3 w-40 animate-pulse rounded-full bg-app-line" />
              </>
            ) : (
              <>
                <p
                  className={cn(
                    "text-[13px] leading-[18px] font-semibold",
                    fix.inside ? "text-[#12805c]" : "text-[#a35f00]",
                  )}
                >
                  {t(fix.inside ? "loc.inside" : "loc.outside")}
                </p>
                <p className="mt-0.5 truncate text-[16px] leading-[22px] font-bold text-app-ink">
                  {fix.inside ? site?.name : fix.address}
                </p>
                <p className="mt-0.5 text-[13px] leading-[18px] text-app-ink-2 tabular-nums">
                  {t("loc.distance", { d: f.distance(fix.distance), site: site?.name ?? "" })}
                </p>
              </>
            )}
          </div>
        </div>
        {fix && !fix.inside && !locating && (
          <p className="mt-3 px-1 text-[13px] leading-[19px] text-app-ink-2">
            {t("loc.outsideLine")}
          </p>
        )}

        <PillButton
          block
          icon={Camera}
          className="mt-4"
          disabled={!fix || locating || !pre?.ok || early}
          onClick={next}
        >
          {t("loc.next")}
        </PillButton>
      </div>

      {pre?.ok && pre.kind === "out" && (
        <BottomSheet
          open={early}
          onOpenChange={(o) => !o && goBack()}
          icon={Clock3}
          tone="amber"
          title={t("loc.earlyTitle", { dur: f.duration(pre.earlyMinutes) })}
          description={t("loc.earlyLine", { end: pre.card.shift.end })}
          footer={
            <div className="flex flex-col gap-2">
              <PillButton
                block
                onClick={() => {
                  haptic();
                  setEarly(false);
                }}
              >
                {t("loc.earlyYes")}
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
        onRetry={() => {
          setError(null);
          locate();
        }}
        onClose={() => {
          const code = error?.code;
          setError(null);
          if (code !== "noLocation") goBack();
        }}
      />
    </div>
  );
}
