/**
 * P1: the payslip section asks for the app PIN (or Face ID) every time it
 * is opened, and again after 5 minutes in the background. Moving between
 * the list, a payslip and the tax slips doesn't ask again.
 */
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, KeyRound, LockKeyhole, ScanFace } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useAppSession } from "@/lib/app/session";
import { Header, Screen } from "@/components/mobile/screen";
import { PinDots, PinPad } from "@/components/mobile/pin-pad";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";
import { appToast } from "@/components/mobile/toast";
import { haptic } from "@/components/mobile/haptics";

const BACKGROUND_LIMIT_MS = 5 * 60_000;
const MAX_TRIES = 3;

let unlocked = false;
let mounted = 0;
let hiddenAt: number | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function setUnlocked(v: boolean) {
  unlocked = v;
  emit();
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > BACKGROUND_LIMIT_MS) setUnlocked(false);
  });
}

function useSectionLock() {
  const isUnlocked = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => unlocked,
    () => false,
  );
  useEffect(() => {
    mounted += 1;
    return () => {
      mounted -= 1;
      // Lock once the person leaves the section (no payslip screen mounted).
      window.setTimeout(() => {
        if (mounted === 0) setUnlocked(false);
      }, 80);
    };
  }, []);
  return isUnlocked;
}

/** Wrap every payslip screen. Shows the PIN lock until unlocked. */
export function PayslipGate({
  backTo = "/app",
  children,
}: {
  backTo?: string;
  children: ReactNode;
}) {
  const isUnlocked = useSectionLock();
  if (!isUnlocked) return <PinLock backTo={backTo} onUnlock={() => setUnlocked(true)} />;
  return <>{children}</>;
}

function PinLock({ backTo, onUnlock }: { backTo: string; onUnlock: () => void }) {
  const { t } = useT();
  const { session, signOut } = useAppSession();
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [tries, setTries] = useState(0);
  const [scan, setScan] = useState<"idle" | "scan" | "ok">("idle");
  const [forgot, setForgot] = useState(false);

  const leave = useCallback(() => {
    signOut();
    navigate({ to: "/app/masuk", replace: true });
  }, [signOut, navigate]);

  const runBiometric = useCallback(() => {
    setScan("scan");
    window.setTimeout(() => {
      haptic("success");
      setScan("ok");
      window.setTimeout(onUnlock, 480);
    }, 1000);
  }, [onUnlock]);

  useEffect(() => {
    if (!session?.biometric) return;
    const id = window.setTimeout(runBiometric, 420);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const check = (pin: string) => {
    if (pin === session?.pin) {
      haptic("success");
      onUnlock();
      return;
    }
    const used = tries + 1;
    setTries(used);
    haptic("error");
    if (used >= MAX_TRIES) {
      appToast.error(t("payslip.lock.locked"));
      leave();
      return;
    }
    setError(t("payslip.lock.wrong", { n: MAX_TRIES - used }));
    setShake((n) => n + 1);
    window.setTimeout(() => setValue(""), 380);
  };

  const onDigit = (d: string) => {
    if (value.length >= 6 || scan !== "idle" || forgot) return;
    setError(null);
    const v = value + d;
    setValue(v);
    if (v.length === 6) window.setTimeout(() => check(v), 120);
  };

  return (
    <Screen
      background="night"
      statusBar="light"
      header={<Header tone="light" backTo={backTo} />}
      className="flex min-h-full flex-col"
    >
      <div className="flex min-h-[calc(100dvh-var(--app-sat)-var(--app-sab)-120px)] flex-col items-center px-8 pb-2 [@media(min-width:501px)]:min-h-[640px]">
        <div className="relative mt-2 flex h-[76px] w-[76px] shrink-0 items-center [@media(max-height:720px)]:h-16 [@media(max-height:720px)]:w-16 justify-center rounded-[26px] bg-white/10 ring-1 ring-white/15 backdrop-blur">
          <LockKeyhole size={34} strokeWidth={1.8} className="text-white" />
          <span className="absolute -right-1 -bottom-1 h-4 w-4 rounded-full bg-app-amber ring-4 ring-[#2a0d27]" />
        </div>
        <h1 className="mt-6 text-center text-app-title2 text-white">{t("payslip.lock.title")}</h1>
        <p className="mt-2 max-w-[280px] text-center text-[15px] leading-[21px] text-white/65">
          {t("payslip.lock.body")}
        </p>
        <div className="mt-8" key={shake}>
          <PinDots filled={value.length} error={!!error} />
        </div>
        <p
          role="alert"
          className={cn(
            "mt-4 h-5 text-center text-[14px] font-semibold text-[#ff9b93] transition-opacity",
            error ? "opacity-100" : "opacity-0",
          )}
        >
          {error}
        </p>
        <div className="mt-auto origin-bottom pt-4 [@media(max-height:720px)]:-mt-10 [@media(max-height:720px)]:scale-[0.82]">
          <PinPad
            onDigit={onDigit}
            onDelete={() => setValue((v) => v.slice(0, -1))}
            onBiometric={session?.biometric ? runBiometric : undefined}
            biometricLabel={t("pin.useBiometric")}
          />
        </div>
        <button
          type="button"
          onClick={() => setForgot(true)}
          className="app-press mt-5 rounded-full px-3 py-1.5 text-[15px] font-semibold text-white/70"
        >
          {t("payslip.lock.forgot")}
        </button>
      </div>

      {scan !== "idle" && (
        <div className="absolute inset-0 z-40 flex animate-app-fade items-center justify-center bg-[#140611]/55 backdrop-blur-sm">
          <div className="flex h-[168px] w-[168px] animate-app-scale-in flex-col items-center justify-center gap-3 rounded-[36px] bg-white/12 backdrop-blur-xl">
            {scan === "ok" ? (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#4ade9b] text-[#0b3d27]">
                <Check size={34} strokeWidth={3} />
              </span>
            ) : (
              <ScanFace size={64} strokeWidth={1.4} className="animate-pulse text-white" />
            )}
            <p className="text-[14px] font-semibold text-white/85">
              {scan === "ok" ? "Face ID" : t("pin.scanning")}
            </p>
          </div>
        </div>
      )}

      <BottomSheet
        open={forgot}
        onOpenChange={setForgot}
        icon={KeyRound}
        tone="plum"
        title={t("payslip.lock.forgotTitle")}
        description={t("payslip.lock.forgotBody")}
        footer={
          <>
            <PillButton block onClick={leave}>
              {t("payslip.lock.signInAgain")}
            </PillButton>
            <PillButton block variant="ghost" onClick={() => setForgot(false)}>
              {t("common.cancel")}
            </PillButton>
          </>
        }
      />
    </Screen>
  );
}
