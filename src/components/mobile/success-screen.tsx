import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppViewport, useStatusBar } from "@/components/mobile/device";
import { PillButton } from "@/components/mobile/pill-button";
import { haptic } from "@/components/mobile/haptics";

const CONFETTI = ["#c4007a", "#f3b719", "#652761", "#f472b6", "#fbbf24", "#a855f7"];

/**
 * Full-screen celebration after a request is sent or approved: the check
 * draws itself, a small burst of brand confetti, then the next step.
 *
 *   {done && <SuccessScreen title="Cuti diajukan" message="…"
 *      primary={{ label: t("common.done"), onClick: () => navigate(...) }} />}
 */
export function SuccessScreen({
  title,
  message,
  children,
  primary,
  secondary,
}: {
  title: string;
  message?: ReactNode;
  /** Optional summary (e.g. a small ListGroup of what was sent). */
  children?: ReactNode;
  primary: { label: string; onClick: () => void };
  secondary?: { label: string; onClick: () => void };
}) {
  const { container } = useAppViewport();
  useEffect(() => haptic("success"), []);
  if (!container) return null;
  return createPortal(
    <SuccessBody {...{ title, message, children, primary, secondary }} />,
    container,
  );
}

function SuccessBody({
  title,
  message,
  children,
  primary,
  secondary,
}: Parameters<typeof SuccessScreen>[0]) {
  useStatusBar("dark");
  return (
    <div
      role="alertdialog"
      aria-labelledby="app-success-title"
      className="sbp-app absolute inset-0 z-[80] flex animate-app-fade flex-col bg-app-surface"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[55%] bg-[radial-gradient(70%_60%_at_50%_30%,rgb(196_0_122/0.10)_0%,transparent_70%)]"
      />
      <div className="relative flex flex-1 flex-col items-center justify-center px-8 pt-[var(--app-sat)] text-center">
        <div className="relative h-[120px] w-[120px]">
          <span className="app-burst absolute inset-0">
            {Array.from({ length: 14 }, (_, i) => (
              <i
                key={i}
                style={
                  {
                    background: CONFETTI[i % CONFETTI.length],
                    "--r": `${(360 / 14) * i}deg`,
                    "--d": `${-78 - (i % 3) * 14}px`,
                    borderRadius: i % 2 ? "50%" : 2,
                  } as React.CSSProperties
                }
              />
            ))}
          </span>
          <span className="absolute inset-0 animate-app-scale-in rounded-full bg-[linear-gradient(150deg,#c4007a_0%,#652761_100%)] shadow-[0_22px_40px_-14px_rgb(196_0_122/0.7)]" />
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
        <h1
          id="app-success-title"
          className="mt-9 animate-app-rise text-app-title1 text-app-ink [animation-delay:200ms]"
        >
          {title}
        </h1>
        {message && (
          <p className="mt-3 max-w-[300px] animate-app-rise text-app-body text-app-ink-2 [animation-delay:280ms]">
            {message}
          </p>
        )}
        {children && (
          <div className="mt-8 w-full animate-app-rise text-left [animation-delay:360ms]">
            {children}
          </div>
        )}
      </div>
      <div className="relative flex flex-col gap-2 px-5 pb-[calc(var(--app-sab)+14px)]">
        <PillButton block onClick={primary.onClick}>
          {primary.label}
        </PillButton>
        {secondary && (
          <PillButton block variant="secondary" onClick={secondary.onClick}>
            {secondary.label}
          </PillButton>
        )}
      </div>
    </div>
  );
}
