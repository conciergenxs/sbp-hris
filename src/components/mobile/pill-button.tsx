import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Loader2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";

export type PillVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "destructive"
  /** White pill for dark (hero / night) surfaces. */
  | "light"
  /** Frosted pill for dark surfaces, secondary to `light`. */
  | "glass"
  /** The same as `secondary` (kept for older call sites). */
  | "outline";
export type PillSize = "lg" | "md" | "sm";

const VARIANTS: Record<PillVariant, string> = {
  primary:
    "bg-app-magenta text-white shadow-[0_1px_0_rgb(255_255_255/0.2)_inset,0_10px_20px_-10px_rgb(196_0_122/0.7)] active:bg-app-magenta-press",
  // Every second action looks the same: no fill, a magenta stroke.
  secondary:
    "bg-transparent text-app-magenta ring-[1.5px] ring-app-magenta/45 ring-inset active:bg-app-magenta-tint",
  ghost: "bg-transparent text-app-ink active:bg-app-sunken",
  destructive: "bg-app-danger-tint text-app-danger active:bg-[#fbdcd9]",
  light: "bg-white text-app-plum-night shadow-[0_10px_24px_-12px_rgb(0_0_0/0.5)]",
  glass: "bg-white/12 text-white backdrop-blur-md active:bg-white/20",
  outline:
    "bg-transparent text-app-magenta ring-[1.5px] ring-app-magenta/45 ring-inset active:bg-app-magenta-tint",
};

const SIZES: Record<PillSize, string> = {
  lg: "h-14 px-7 text-[17px] gap-2.5 font-[650]",
  md: "h-12 px-5 text-[16px] gap-2 font-semibold",
  sm: "h-9 px-4 text-[14px] gap-1.5 font-semibold",
};

export function pillButtonClass({
  variant = "primary",
  size = "lg",
  block = false,
  className,
}: {
  variant?: PillVariant;
  size?: PillSize;
  block?: boolean;
  className?: string;
} = {}) {
  return cn(
    "app-press inline-flex shrink-0 items-center justify-center rounded-full tracking-[-0.01em] whitespace-nowrap outline-none select-none",
    "focus-visible:ring-4 focus-visible:ring-app-magenta/25 disabled:pointer-events-none disabled:opacity-45",
    VARIANTS[variant],
    SIZES[size],
    block && "w-full",
    className,
  );
}

export interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PillVariant;
  size?: PillSize;
  block?: boolean;
  icon?: LucideIcon;
  loading?: boolean;
  children?: ReactNode;
}

/** The app's only button. One `primary` per screen. */
export const PillButton = forwardRef<HTMLButtonElement, PillButtonProps>(function PillButton(
  {
    variant,
    size = "lg",
    block,
    icon: Icon,
    loading,
    disabled,
    className,
    children,
    type,
    ...rest
  },
  ref,
) {
  const iconSize = size === "sm" ? 16 : 20;
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={pillButtonClass({ variant, size, block, className })}
      {...rest}
    >
      {loading ? (
        <Loader2 size={iconSize} className="animate-spin" />
      ) : Icon ? (
        <Icon size={iconSize} strokeWidth={2.2} />
      ) : null}
      {children}
    </button>
  );
});

/** Round icon-only button: back, close, header actions. */
export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    icon: LucideIcon;
    label: string;
    tone?: "surface" | "plain" | "glass" | "brand";
    badge?: boolean;
  }
>(function IconButton({ icon: Icon, label, tone = "surface", badge, className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cn(
        "app-press relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/25",
        tone === "surface" && "bg-app-surface text-app-ink shadow-app-card",
        tone === "plain" && "text-app-ink active:bg-app-sunken",
        tone === "glass" && "bg-white/14 text-white backdrop-blur-md",
        tone === "brand" &&
          "bg-app-magenta text-white shadow-[0_6px_14px_-6px_rgb(196_0_122/0.55)] active:bg-app-magenta-press",
        className,
      )}
      {...rest}
    >
      <Icon size={20} strokeWidth={2.1} />
      {badge && (
        <span className="absolute top-[9px] right-[10px] h-2 w-2 rounded-full bg-app-magenta ring-2 ring-app-surface" />
      )}
    </button>
  );
});
