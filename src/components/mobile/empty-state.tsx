import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { TILE_TONES, type TileTone } from "@/components/mobile/icon-tile";

/**
 * Empty state with small layered "icon art": a soft halo, a floating tile and
 * two accent sparks. One sentence of body copy and the action that fills it.
 */
export function EmptyState({
  icon: Icon,
  tone = "plum",
  title,
  body,
  action,
  className,
}: {
  icon: LucideIcon;
  tone?: TileTone;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-8 py-12 text-center", className)}>
      <span
        aria-hidden
        className={cn(
          "mb-4 flex h-14 w-14 items-center justify-center rounded-[18px]",
          TILE_TONES[tone],
        )}
      >
        <Icon size={26} strokeWidth={1.9} />
      </span>
      <h3 className="text-[17px] leading-6 font-semibold text-app-ink">{title}</h3>
      {body && <p className="mt-1 max-w-[260px] text-app-subhead text-app-ink-2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
