import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/app/cn";
import { AppLink } from "@/components/mobile/app-link";

const base = "rounded-app-card bg-app-surface shadow-app-card";

/**
 * White surface on the canvas. Pass `to` (or `onClick`) to make the whole
 * card pressable. `padded={false}` for cards that hold full-bleed content.
 */
export function Card({
  to,
  onClick,
  padded = true,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { to?: string; padded?: boolean; children: ReactNode }) {
  const cls = cn(base, padded && "p-5", className);
  if (to)
    return (
      <AppLink to={to} className={cn("app-press block outline-none", cls)}>
        {children}
      </AppLink>
    );
  if (onClick)
    return (
      <button
        type="button"
        onClick={onClick as never}
        className={cn("app-press block w-full text-left outline-none", cls)}
      >
        {children}
      </button>
    );
  return (
    <div className={cls} {...rest}>
      {children}
    </div>
  );
}

/**
 * The deep-plum hero surface with the brand glow. One per screen, at most.
 * Text on it is white; use `PillButton variant="primary" | "light" | "glass"`.
 */
export function HeroCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        "app-hero-surface relative isolate overflow-hidden rounded-app-hero p-5 text-white shadow-app-hero",
        className,
      )}
    >
      {/* Fine top highlight, like light catching the card edge. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
      />
      {children}
    </section>
  );
}
