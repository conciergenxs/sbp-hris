import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Check, ScanFace } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useAppSession } from "@/lib/app/session";
import { useStatusBar } from "@/components/mobile/device";
import { PinDots, PinPad } from "@/components/mobile/pin-pad";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";
import { ListGroup, ListRow } from "@/components/mobile/list";
import { Toggle } from "@/components/mobile/fields";
import { Avatar } from "@/components/mobile/avatar";
import { appToast } from "@/components/mobile/toast";
import { haptic } from "@/components/mobile/haptics";

export const Route = createFileRoute("/app/pin")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next: typeof s.next === "string" && s.next.startsWith("/app") ? s.next : undefined,
  }),
  component: PinScreen,
});

const LEN = 6;
const MAX_TRIES = 5;

function PinScreen() {
  useStatusBar("light");
  const { t } = useT();
  const { session, employee, setPin, setBiometric, unlock, signOut } = useAppSession();
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const creating = !session?.pin;

  const [step, setStep] = useState<"create" | "confirm" | "enter">(creating ? "create" : "enter");
  const [first, setFirst] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [tries, setTries] = useState(0);
  const [bioSheet, setBioSheet] = useState(false);
  const [bioOn, setBioOn] = useState(true);
  const [scanning, setScanning] = useState<"idle" | "scan" | "ok">("idle");

  const finish = useCallback(() => {
    unlock();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    navigate({ to: (next ?? "/app") as any, replace: true });
  }, [unlock, navigate, next]);

  const fail = (msg: string) => {
    haptic("error");
    setError(msg);
    setShake((n) => n + 1);
    window.setTimeout(() => setValue(""), 380);
  };

  const complete = (pin: string) => {
    if (step === "create") {
      setFirst(pin);
      window.setTimeout(() => {
        setValue("");
        setStep("confirm");
      }, 180);
    } else if (step === "confirm") {
      if (pin !== first) {
        fail(t("pin.mismatch"));
        window.setTimeout(() => setStep("create"), 380);
        return;
      }
      setPin(pin);
      haptic("success");
      setBioSheet(true);
    } else {
      if (pin === session?.pin) {
        haptic("success");
        finish();
        return;
      }
      const used = tries + 1;
      setTries(used);
      if (used >= MAX_TRIES) {
        signOut();
        appToast.error(t("pin.locked"));
        return;
      }
      fail(t("pin.wrong", { left: MAX_TRIES - used }));
    }
  };

  const onDigit = (d: string) => {
    if (value.length >= LEN || bioSheet || scanning !== "idle") return;
    setError(null);
    const v = value + d;
    setValue(v);
    if (v.length === LEN) window.setTimeout(() => complete(v), 120);
  };
  const onDelete = () => setValue((v) => v.slice(0, -1));

  const runBiometric = useCallback(() => {
    setScanning("scan");
    window.setTimeout(() => {
      haptic("success");
      setScanning("ok");
      window.setTimeout(finish, 520);
    }, 1100);
  }, [finish]);

  // Offer biometrics straight away when it's on.
  useEffect(() => {
    if (step === "enter" && session?.biometric) {
      const id = window.setTimeout(runBiometric, 450);
      return () => window.clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!session || !employee) return null;

  const title =
    step === "create"
      ? t("pin.createTitle")
      : step === "confirm"
        ? t("pin.confirmTitle")
        : t("pin.enterTitle", { name: employee.firstName });
  const body =
    step === "create"
      ? t("pin.createBody")
      : step === "confirm"
        ? t("pin.confirmBody")
        : t("pin.enterBody");

  return (
    <div className="app-night-surface absolute inset-0 flex flex-col items-center px-8 pt-[calc(var(--app-sat)+40px)] pb-[calc(var(--app-sab)+18px)] text-white">
      {step === "enter" ? (
        <Avatar employee={employee} size={76} className="ring-4 ring-white/15" />
      ) : (
        <img src="/brand/sbp-mark.png" alt="" className="h-14 w-14" />
      )}
      <h1 key={step} className="mt-6 animate-app-rise text-center text-app-title2 text-white">
        {title}
      </h1>
      <p className="mt-2 text-center text-[15px] text-white/65">{body}</p>

      <div className="mt-9" key={shake}>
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

      <div className="mt-auto">
        <PinPad
          onDigit={onDigit}
          onDelete={onDelete}
          onBiometric={step === "enter" && session.biometric ? runBiometric : undefined}
          biometricLabel={t("pin.useBiometric")}
        />
      </div>

      {step === "enter" && (
        <button
          type="button"
          onClick={() => {
            signOut();
            navigate({ to: "/app/masuk", replace: true });
          }}
          className="app-press mt-6 rounded-full px-3 py-1.5 text-[15px] font-semibold text-white/70"
        >
          {t("pin.notYou")}
        </button>
      )}

      {scanning !== "idle" && (
        <div className="absolute inset-0 z-10 flex animate-app-fade items-center justify-center bg-[#140611]/55 backdrop-blur-sm">
          <div className="flex h-[168px] w-[168px] animate-app-scale-in flex-col items-center justify-center gap-3 rounded-[36px] bg-white/12 backdrop-blur-xl">
            {scanning === "ok" ? (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#4ade9b] text-[#0b3d27]">
                <Check size={34} strokeWidth={3} />
              </span>
            ) : (
              <ScanFace size={64} strokeWidth={1.4} className="animate-pulse text-white" />
            )}
            <p className="text-[14px] font-semibold text-white/85">
              {scanning === "ok" ? "Face ID" : t("pin.scanning")}
            </p>
          </div>
        </div>
      )}

      <BottomSheet
        open={bioSheet}
        onOpenChange={(o) => {
          if (!o) {
            setBiometric(bioOn);
            finish();
          }
        }}
        icon={ScanFace}
        tone="plum"
        title={t("pin.biometricTitle")}
        description={t("pin.biometricBody")}
        footer={
          <PillButton
            block
            onClick={() => {
              setBiometric(bioOn);
              setBioSheet(false);
              appToast.success(t("pin.ready"));
              finish();
            }}
          >
            {t("common.next")}
          </PillButton>
        }
      >
        <ListGroup className="mt-3">
          <ListRow
            icon={ScanFace}
            tone="plum"
            title={t("pin.biometricToggle")}
            trailing={
              <Toggle checked={bioOn} onChange={setBioOn} label={t("pin.biometricToggle")} />
            }
          />
        </ListGroup>
      </BottomSheet>
    </div>
  );
}
