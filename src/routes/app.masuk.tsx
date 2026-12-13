import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Mail, UserRound } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { DEMO_EMPLOYEE, useAppSession } from "@/lib/app/session";
import { workEmailOf } from "@/lib/api/app-account";
import { employeeById } from "@/mocks/data/employees";
import { useStatusBar } from "@/components/mobile/device";
import { PillButton } from "@/components/mobile/pill-button";
import { TextField } from "@/components/mobile/fields";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { appToast } from "@/components/mobile/toast";
import { haptic } from "@/components/mobile/haptics";

/**
 * Sign-in. For the demo the fields come filled in with the demo employee
 * (Wulan Santoso) and "Masuk" goes straight to her Beranda: nothing is
 * checked and there is no PIN step.
 */
export const Route = createFileRoute("/app/masuk")({
  component: SignIn,
});

const DEMO = DEMO_EMPLOYEE ? employeeById(DEMO_EMPLOYEE) : undefined;

function SignIn() {
  useStatusBar("light");
  const { t } = useT();
  const { signIn } = useAppSession();
  const navigate = useNavigate();
  const [id, setId] = useState(DEMO ? workEmailOf(DEMO) : "");
  const [password, setPassword] = useState(DEMO ? "sbp2026" : "");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!DEMO) return;
    setBusy(true);
    haptic("success");
    signIn(DEMO.id);
    navigate({ to: "/app", replace: true });
  };

  return (
    <div className="app-night-surface app-no-scrollbar absolute inset-0 flex flex-col overflow-y-auto">
      <div className="relative flex flex-1 flex-col overflow-hidden px-7 pt-[var(--app-sat)] pb-9">
        {/* The SBP butterfly, large and faint behind the top, as on Beranda. */}
        <img
          src="/brand/sbp-mark.png"
          alt=""
          aria-hidden
          draggable={false}
          className="pointer-events-none absolute top-[calc(var(--app-sat)+4px)] -right-[96px] w-[340px] rotate-[-8deg] opacity-[0.12] mix-blend-screen"
        />
        <div className="relative mt-auto">
          <span className="flex items-center gap-2.5">
            <img src="/brand/sbp-mark.png" alt="" draggable={false} className="h-10 w-10" />
            <span className="text-[20px] font-bold tracking-[-0.02em] text-white">SBP People</span>
          </span>
          <h1 className="mt-5 max-w-[300px] text-[28px] leading-[34px] font-[750] tracking-[-0.03em] text-white">
            {t("auth.hello")}
          </h1>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="sbp-app relative rounded-t-[32px] bg-app-surface px-6 pt-8 pb-[calc(var(--app-sab)+24px)] shadow-app-sheet"
      >
        <h2 className="text-app-title2 text-app-ink">{t("auth.title")}</h2>
        <div className="mt-6 flex flex-col gap-4">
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
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setForgotEmail(id.includes("@") ? id : "");
              setForgot(true);
            }}
            className="app-press rounded-full px-1 py-1.5 text-[14px] font-semibold text-app-magenta"
          >
            {t("auth.forgot")}
          </button>
        </div>
        <PillButton type="submit" block loading={busy} className="mt-5">
          {t("auth.submit")}
        </PillButton>
      </form>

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
