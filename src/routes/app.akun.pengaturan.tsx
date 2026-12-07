import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  AlarmClock,
  Cake,
  Check,
  ClipboardCheck,
  Clock3,
  Fingerprint,
  KeyRound,
  Languages,
  LockKeyhole,
  LogIn,
  LogOut,
  Megaphone,
  ScanFace,
  Smartphone,
  Timer,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { translate, useT, type Lang } from "@/lib/app/i18n";
import { useAppSession, useMe } from "@/lib/app/session";
import { todayCardSync } from "@/lib/api/app";
import { changePassword } from "@/lib/api/app-account";
import { ApiError } from "@/lib/api-error";
import {
  BottomSheet,
  Header,
  ListGroup,
  ListRow,
  PillButton,
  PinDots,
  PinPad,
  Screen,
  ScreenBody,
  SheetOption,
  TextField,
  Toggle,
  appToast,
  haptic,
} from "@/components/mobile";
import {
  NOTIFY_KEYS,
  useAppPrefs,
  type AppPrefs,
  type NotifyKey,
} from "@/components/mobile/account/prefs";

export const Route = createFileRoute("/app/akun/pengaturan")({
  component: SettingsScreen,
});

const NOTIFY_ICON: Record<NotifyKey, LucideIcon> = {
  approvals: ClipboardCheck,
  payslip: Wallet,
  attendance: Clock3,
  announcements: Megaphone,
  birthdays: Cake,
};

function SettingsScreen() {
  const me = useMe();
  const { t, lang, setLang } = useT();
  const { session, setBiometric, signOut } = useAppSession();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useAppPrefs(me.id);
  const [sheet, setSheet] = useState<null | "pin" | "password" | "minutes" | "lock" | "out">(null);
  const close = () => setSheet(null);
  const set = (p: Partial<AppPrefs>) => setPrefs({ ...prefs, ...p });
  const next = useMemo(() => todayCardSync(me.id).nextShift, [me.id]);

  const pickLang = (l: Lang) => {
    if (l === lang) return;
    haptic();
    setLang(l);
    appToast.success(translate(l, "settings.langChanged"));
  };

  const reminderAt = (() => {
    if (!next || !prefs.reminders.clockIn) return null;
    const [h, m] = next.start.split(":").map(Number);
    const total = h! * 60 + m! - prefs.reminders.minutes;
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  })();

  return (
    <Screen header={<Header title={t("screen.akun.pengaturan")} large backTo="/app/akun" />}>
      <ScreenBody className="pt-0">
        <ListGroup title={t("settings.language")} footer={t("settings.languageNote")}>
          {(["id", "en"] as const).map((l) => (
            <ListRow
              key={l}
              icon={Languages}
              tone={lang === l ? "plum" : "slate"}
              title={l === "id" ? "Bahasa Indonesia" : "English"}
              subtitle={l === "id" ? "Indonesian" : "Bahasa Inggris"}
              onClick={() => pickLang(l)}
              chevron={false}
              trailing={
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all duration-300 ease-app-spring",
                    lang === l
                      ? "scale-100 bg-app-plum text-white"
                      : "scale-90 border-2 border-app-line",
                  )}
                >
                  {lang === l && <Check size={16} strokeWidth={3} />}
                </span>
              }
            />
          ))}
        </ListGroup>

        <ListGroup title={t("settings.security")}>
          <ListRow
            icon={KeyRound}
            tone="plum"
            title={t("settings.changePin")}
            subtitle={t("settings.changePinHint")}
            onClick={() => setSheet("pin")}
          />
          <ListRow
            icon={session?.biometric ? ScanFace : Fingerprint}
            tone="plum"
            title={t("settings.biometric")}
            subtitle={t("settings.biometricHint")}
            trailing={
              <Toggle
                checked={!!session?.biometric}
                label={t("settings.biometric")}
                onChange={(v) => {
                  setBiometric(v);
                  appToast.success(v ? t("settings.biometricOn") : t("settings.biometricOff"));
                }}
              />
            }
          />
          <ListRow
            icon={LockKeyhole}
            tone="plum"
            title={t("settings.autoLock")}
            subtitle={t("settings.autoLockHint")}
            value={t(`settings.lock.${prefs.autoLock}`)}
            onClick={() => setSheet("lock")}
          />
          <ListRow
            icon={LogIn}
            tone="plum"
            title={t("settings.password")}
            subtitle={t("settings.passwordHint")}
            onClick={() => setSheet("password")}
          />
        </ListGroup>

        <ListGroup
          title={t("settings.reminders")}
          footer={
            reminderAt && next
              ? t("settings.reminderPreview", { time: reminderAt, shift: next.start })
              : t("settings.remindersNote")
          }
        >
          <ListRow
            icon={AlarmClock}
            tone="magenta"
            title={t("settings.remindIn")}
            subtitle={t("settings.remindInHint")}
            trailing={
              <Toggle
                checked={prefs.reminders.clockIn}
                label={t("settings.remindIn")}
                onChange={(v) => set({ reminders: { ...prefs.reminders, clockIn: v } })}
              />
            }
          />
          <ListRow
            icon={AlarmClock}
            tone="violet"
            title={t("settings.remindOut")}
            subtitle={t("settings.remindOutHint")}
            trailing={
              <Toggle
                checked={prefs.reminders.clockOut}
                label={t("settings.remindOut")}
                onChange={(v) => set({ reminders: { ...prefs.reminders, clockOut: v } })}
              />
            }
          />
          <ListRow
            icon={Timer}
            tone="slate"
            title={t("settings.remindBefore")}
            value={t("settings.minutes", { n: prefs.reminders.minutes })}
            onClick={() => setSheet("minutes")}
          />
        </ListGroup>

        <ListGroup title={t("settings.notifications")}>
          {NOTIFY_KEYS.map((k) => (
            <ListRow
              key={k}
              icon={NOTIFY_ICON[k]}
              tone="slate"
              title={t(`settings.notify.${k}`)}
              subtitle={t(`settings.notify.${k}.hint`)}
              trailing={
                <Toggle
                  checked={prefs.notifications[k]}
                  label={t(`settings.notify.${k}`)}
                  onChange={(v) => set({ notifications: { ...prefs.notifications, [k]: v } })}
                />
              }
            />
          ))}
        </ListGroup>

        <ListGroup title={t("settings.about")}>
          <ListRow
            icon={Smartphone}
            tone="slate"
            title={t("settings.version")}
            value="1.0 (2026.12)"
          />
        </ListGroup>

        <ListGroup>
          <ListRow
            icon={LogOut}
            title={t("account.signOut")}
            destructive
            chevron={false}
            onClick={() => setSheet("out")}
          />
        </ListGroup>
      </ScreenBody>

      <ChangePinSheet open={sheet === "pin"} onClose={close} />
      <PasswordSheet open={sheet === "password"} onClose={close} />

      <BottomSheet
        open={sheet === "minutes"}
        onOpenChange={(o) => !o && close()}
        title={t("settings.remindBefore")}
      >
        <div className="-mx-2 flex flex-col gap-0.5">
          {([5, 10, 15, 30] as const).map((n) => (
            <SheetOption
              key={n}
              title={t("settings.minutes", { n })}
              selected={prefs.reminders.minutes === n}
              trailing={
                prefs.reminders.minutes === n ? (
                  <Check size={22} strokeWidth={2.6} className="shrink-0 text-app-plum" />
                ) : null
              }
              onClick={() => {
                haptic();
                set({ reminders: { ...prefs.reminders, minutes: n } });
                close();
              }}
            />
          ))}
        </div>
      </BottomSheet>

      <BottomSheet
        open={sheet === "lock"}
        onOpenChange={(o) => !o && close()}
        title={t("settings.autoLock")}
      >
        <div className="-mx-2 flex flex-col gap-0.5">
          {([0, 1, 5, 15] as const).map((n) => (
            <SheetOption
              key={n}
              title={t(`settings.lock.${n}`)}
              selected={prefs.autoLock === n}
              trailing={
                prefs.autoLock === n ? (
                  <Check size={22} strokeWidth={2.6} className="shrink-0 text-app-plum" />
                ) : null
              }
              onClick={() => {
                haptic();
                set({ autoLock: n });
                close();
              }}
            />
          ))}
        </div>
      </BottomSheet>

      <BottomSheet
        open={sheet === "out"}
        onOpenChange={(o) => !o && close()}
        icon={LogOut}
        tone="rose"
        title={t("account.signOutTitle")}
        description={t("account.signOutBody")}
        footer={
          <>
            <PillButton
              block
              variant="destructive"
              onClick={() => {
                close();
                signOut();
                navigate({ to: "/app/masuk", replace: true });
              }}
            >
              {t("account.signOut")}
            </PillButton>
            <PillButton block variant="ghost" onClick={close}>
              {t("common.cancel")}
            </PillButton>
          </>
        }
      />
    </Screen>
  );
}

// ── Change PIN: current, new, confirm ──────────────────────────────────────

function ChangePinSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const { session, setPin } = useAppSession();
  const [step, setStep] = useState<"current" | "new" | "confirm">("current");
  const [value, setValue] = useState("");
  const [first, setFirst] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);

  const reset = () => {
    setStep("current");
    setValue("");
    setFirst("");
    setError(null);
  };

  const wrong = (msg: string) => {
    haptic("error");
    setError(msg);
    setShake((n) => n + 1);
    window.setTimeout(() => setValue(""), 360);
  };

  const complete = (pin: string) => {
    if (step === "current") {
      if (pin !== session?.pin) return wrong(t("settings.pinWrong"));
      setValue("");
      setStep("new");
    } else if (step === "new") {
      if (pin === session?.pin) return wrong(t("settings.pinSame"));
      if (/^(\d)\1{5}$/.test(pin) || "0123456789".includes(pin) || "9876543210".includes(pin))
        return wrong(t("settings.pinWeak"));
      setFirst(pin);
      setValue("");
      setStep("confirm");
    } else {
      if (pin !== first) {
        wrong(t("settings.pinMismatch"));
        window.setTimeout(() => setStep("new"), 360);
        return;
      }
      setPin(pin);
      haptic("success");
      appToast.success(t("settings.pinChanged"));
      onClose();
      window.setTimeout(reset, 400);
    }
  };

  const onDigit = (d: string) => {
    if (!open || value.length >= 6) return;
    setError(null);
    const v = value + d;
    setValue(v);
    if (v.length === 6) window.setTimeout(() => complete(v), 120);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          window.setTimeout(reset, 400);
        }
      }}
      title={t("settings.changePin")}
    >
      <div className="flex flex-col items-center pb-2 text-center">
        <p key={step} className="animate-app-rise text-app-headline text-app-ink">
          {t(`settings.pinStep.${step}`)}
        </p>
        <div className="mt-6" key={shake}>
          <PinDots filled={value.length} error={!!error} tone="dark" />
        </div>
        <p
          role="alert"
          className={cn(
            "mt-3 h-5 text-app-footnote font-semibold text-app-danger transition-opacity",
            error ? "opacity-100" : "opacity-0",
          )}
        >
          {error}
        </p>
        <div className="mt-3 scale-[0.9]">
          {open && (
            <PinPad
              tone="dark"
              onDigit={onDigit}
              onDelete={() => setValue((v) => v.slice(0, -1))}
            />
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

// ── Change password ────────────────────────────────────────────────────────

function PasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const rules = [
    { key: "len", ok: next.length >= 8 },
    { key: "upper", ok: /[A-Z]/.test(next) },
    { key: "lower", ok: /[a-z]/.test(next) },
    { key: "digit", ok: /\d/.test(next) },
  ];

  const reset = () => {
    setCur("");
    setNext("");
    setAgain("");
    setErrors({});
  };

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!cur) e.cur = t("settings.pwCurrentRequired");
    if (rules.some((r) => !r.ok)) e.next = t("settings.pwWeak");
    if (next !== again) e.again = t("settings.pwMismatch");
    setErrors(e);
    if (Object.keys(e).length) return;
    setPending(true);
    try {
      await changePassword(cur, next);
      appToast.success(t("settings.pwChanged"));
      onClose();
      window.setTimeout(reset, 400);
    } catch (err) {
      const code = err instanceof ApiError ? err.message : "";
      if (code === "wrong-current") setErrors({ cur: t("settings.pwCurrentWrong") });
      else if (code === "same") setErrors({ next: t("settings.pwSame") });
      else appToast.error(t("common.loadFailed"));
    } finally {
      setPending(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          window.setTimeout(reset, 400);
        }
      }}
      title={t("settings.password")}
      footer={
        <PillButton block loading={pending} onClick={submit}>
          {t("settings.pwSave")}
        </PillButton>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <TextField
          label={t("settings.pwCurrent")}
          type="password"
          autoComplete="current-password"
          value={cur}
          onChange={(e) => setCur(e.target.value)}
          error={errors.cur}
        />
        <TextField
          label={t("settings.pwNew")}
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          error={errors.next}
        />
        <div className="-mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5 px-1">
          {rules.map((r) => (
            <span
              key={r.key}
              className={cn(
                "flex items-center gap-1.5 text-app-footnote font-semibold transition-colors",
                r.ok ? "text-app-success" : "text-app-ink-3",
              )}
            >
              <span
                className={cn(
                  "flex h-4 w-4 items-center justify-center rounded-full transition-colors",
                  r.ok ? "bg-app-success text-white" : "border-[1.5px] border-app-ink-3/50",
                )}
              >
                {r.ok && <Check size={11} strokeWidth={3.4} />}
              </span>
              {t(`settings.pwRule.${r.key}`)}
            </span>
          ))}
        </div>
        <TextField
          label={t("settings.pwAgain")}
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          error={errors.again}
        />
      </div>
    </BottomSheet>
  );
}
