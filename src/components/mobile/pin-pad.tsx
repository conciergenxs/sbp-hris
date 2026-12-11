import { useEffect } from "react";
import { Delete, ScanFace } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { haptic } from "@/components/mobile/haptics";
import { useT } from "@/lib/app/i18n";

/** Six PIN dots. `error` shakes them; `tone="light"` for dark backgrounds. */
export function PinDots({
  length = 6,
  filled,
  error,
  tone = "light",
}: {
  length?: number;
  filled: number;
  error?: boolean;
  tone?: "light" | "dark";
}) {
  return (
    <div
      role="status"
      aria-label={`${filled}/${length}`}
      className={cn("flex items-center justify-center gap-4", error && "animate-app-shake")}
    >
      {Array.from({ length }, (_, i) => {
        const on = i < filled;
        return (
          <span
            key={i}
            className={cn(
              "h-3.5 w-3.5 rounded-full transition-all duration-200 ease-app-spring",
              tone === "light"
                ? on
                  ? "scale-110 bg-white"
                  : "bg-white/22"
                : on
                  ? "scale-110 bg-app-magenta"
                  : "bg-app-ink/12",
              error && (tone === "light" ? "bg-[#ff8f86]" : "bg-app-danger"),
            )}
          />
        );
      })}
    </div>
  );
}

/**
 * Custom numeric keypad (no system keyboard). Keys are 76px on a normal
 * phone and shrink with the screen height (cqh) on short ones (360×640). Also listens to the physical
 * keyboard so the presenter can type on a laptop.
 */
export function PinPad({
  onDigit,
  onDelete,
  onBiometric,
  biometricLabel,
  tone = "light",
  disabled,
}: {
  onDigit: (d: string) => void;
  onDelete: () => void;
  onBiometric?: () => void;
  biometricLabel?: string;
  tone?: "light" | "dark";
  disabled?: boolean;
}) {
  const { t } = useT();
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) onDigit(e.key);
      else if (e.key === "Backspace") onDelete();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDigit, onDelete, disabled]);

  const key = cn(
    "app-press flex size-[min(76px,10.4cqh)] items-center justify-center justify-self-center rounded-full text-[min(30px,4.1cqh)] font-semibold tabular-nums outline-none",
    tone === "light"
      ? "bg-white/10 text-white active:bg-white/25 focus-visible:ring-2 focus-visible:ring-white/50"
      : "bg-app-surface text-app-ink shadow-app-card active:bg-app-sunken",
  );
  const plain = cn(
    "app-press flex size-[min(76px,10.4cqh)] items-center justify-center justify-self-center rounded-full outline-none",
    tone === "light" ? "text-white active:bg-white/10" : "text-app-ink active:bg-app-sunken",
  );
  const press = (d: string) => {
    haptic();
    onDigit(d);
  };
  return (
    <div
      className="grid grid-cols-3 gap-x-[min(24px,6cqw)] gap-y-[min(16px,1.6cqh)]"
      aria-disabled={disabled}
    >
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <button key={d} type="button" className={key} disabled={disabled} onClick={() => press(d)}>
          {d}
        </button>
      ))}
      {onBiometric ? (
        <button
          type="button"
          className={plain}
          aria-label={biometricLabel}
          disabled={disabled}
          onClick={onBiometric}
        >
          <ScanFace size={32} strokeWidth={1.7} />
        </button>
      ) : (
        <span />
      )}
      <button type="button" className={key} disabled={disabled} onClick={() => press("0")}>
        0
      </button>
      <button
        type="button"
        className={plain}
        aria-label={t("common.delete")}
        disabled={disabled}
        onClick={() => {
          haptic();
          onDelete();
        }}
      >
        <Delete size={28} strokeWidth={1.8} />
      </button>
    </div>
  );
}
