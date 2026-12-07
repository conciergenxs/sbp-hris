import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Mail, UserRound } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useAppSession } from "@/lib/app/session";
import { appSignIn, featuredAccounts } from "@/lib/api/app";
import { useStatusBar } from "@/components/mobile/device";
import { PillButton } from "@/components/mobile/pill-button";
import { TextField } from "@/components/mobile/fields";
import { BottomSheet, SheetOption } from "@/components/mobile/bottom-sheet";
import { Avatar } from "@/components/mobile/avatar";
import { appToast } from "@/components/mobile/toast";
import { haptic } from "@/components/mobile/haptics";

export const Route = createFileRoute("/app/masuk")({
  component: SignIn,
});

const ERRORS: Record<string, string> = {
  "not-found": "auth.err.notFound",
  inactive: "auth.err.inactive",
  "wrong-password": "auth.err.password",
};

function SignIn() {
  useStatusBar("light");
  const { t, lang } = useT();
  const { signIn } = useAppSession();
  const navigate = useNavigate();
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const press = useRef<number | null>(null);

  const submit = async (idValue = id, pw = password) => {
    setError(null);
    if (!idValue.trim() || !pw) {
      setError(t("auth.err.empty"));
      return;
    }
    setBusy(true);
    try {
      const e = await appSignIn(idValue, pw);
      haptic("success");
      signIn(e.id);
      navigate({ to: "/app/pin", replace: true });
    } catch (err) {
      haptic("error");
      const code = err instanceof Error ? err.message : "";
      setError(t(ERRORS[code] ?? "auth.err.password"));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  // Long-press the logo for the account picker.
  const startPress = () => {
    press.current = window.setTimeout(() => {
      haptic("success");
      setPicker(true);
    }, 650);
  };
  const endPress = () => {
    if (press.current) window.clearTimeout(press.current);
    press.current = null;
  };

  return (
    <div className="app-night-surface absolute inset-0 flex flex-col overflow-y-auto app-no-scrollbar">
      <div className="relative flex flex-1 flex-col justify-end px-7 pt-[calc(var(--app-sat)+24px)] pb-9">
        <button
          type="button"
          aria-label={t("auth.pickAccount")}
          onPointerDown={startPress}
          onPointerUp={endPress}
          onPointerLeave={endPress}
          onContextMenu={(e) => e.preventDefault()}
          className="relative mb-auto flex h-[88px] w-[88px] items-center justify-center self-start rounded-full outline-none [-webkit-touch-callout:none]"
        >
          <span className="absolute inset-0 rounded-full border border-dashed border-white/25" />
          <span className="absolute inset-[9px] rounded-full bg-white/8" />
          <img
            src="/brand/sbp-mark.png"
            alt=""
            draggable={false}
            className="relative h-14 w-14 drop-shadow-[0_10px_24px_rgba(196,0,122,0.45)]"
          />
        </button>
        <h1 className="mt-10 text-[36px] leading-[40px] font-[750] tracking-[-0.035em] text-white">
          {t("auth.hello")}
        </h1>
        <p className="mt-3 max-w-[290px] text-[16px] leading-6 text-white/70">
          {t("auth.tagline")}
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="sbp-app relative rounded-t-[32px] bg-app-surface px-6 pt-7 pb-[calc(var(--app-sab)+18px)] shadow-app-sheet"
      >
        <h2 className="text-app-title2 text-app-ink">{t("auth.title")}</h2>
        <div className="mt-5 flex flex-col gap-4">
          <TextField
            label={t("auth.id")}
            icon={UserRound}
            placeholder={t("auth.idPlaceholder")}
            autoComplete="username"
            autoCapitalize="none"
            value={id}
            onChange={(e) => setId(e.target.value)}
          />
          <TextField
            label={t("auth.password")}
            icon={KeyRound}
            type={show ? "text" : "password"}
            placeholder={t("auth.passwordPlaceholder")}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error}
            trailing={
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? t("auth.hide") : t("auth.show")}
                className="app-press -mr-2 flex h-10 w-10 items-center justify-center rounded-full text-app-ink-3"
              >
                {show ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            }
          />
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setForgotEmail(id.includes("@") ? id : "");
              setForgot(true);
            }}
            className="app-press rounded-full px-1 py-1 text-[15px] font-semibold text-app-magenta"
          >
            {t("auth.forgot")}
          </button>
        </div>
        <PillButton type="submit" block loading={busy} className="mt-4">
          {t("auth.submit")}
        </PillButton>
        <div className="mt-5 flex items-center justify-between gap-4">
          <p className="text-app-footnote text-app-ink-3">{t("auth.help")}</p>
          <button
            type="button"
            onClick={() => setPicker(true)}
            className="app-press shrink-0 rounded-full px-1 py-1 text-[13px] font-semibold text-app-ink-3"
          >
            {t("auth.pickAccount")}
          </button>
        </div>
      </form>

      <BottomSheet
        open={picker}
        onOpenChange={setPicker}
        title={t("auth.pickAccount")}
        description={t("auth.pickAccountHint")}
      >
        <div className="-mx-2 flex flex-col gap-0.5">
          {featuredAccounts().map((a) => (
            <SheetOption
              key={a.employeeId}
              leading={<Avatar employee={a.employee} size={44} />}
              title={a.employee.fullName}
              hint={`${a.role[lang]}, ${a.employee.employeeId}`}
              onClick={() => {
                setPicker(false);
                setId(a.employee.employeeId);
                setPassword("sbp2026");
                void submit(a.employee.employeeId, "sbp2026");
              }}
            />
          ))}
        </div>
      </BottomSheet>

      <BottomSheet
        open={forgot}
        onOpenChange={setForgot}
        icon={Mail}
        tone="magenta"
        title={t("auth.forgotTitle")}
        description={t("auth.forgotBody")}
        footer={
          <PillButton
            block
            disabled={!forgotEmail.includes("@")}
            onClick={() => {
              setForgot(false);
              appToast.success(t("auth.forgotSent"), { description: forgotEmail });
            }}
          >
            {t("auth.forgotSend")}
          </PillButton>
        }
      >
        <div className="pt-3">
          <TextField
            type="email"
            icon={Mail}
            placeholder="nama@sbpgroup.id"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
          />
        </div>
      </BottomSheet>
    </div>
  );
}
