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
    <div className={cn("flex flex-col items-center px-8 py-10 text-center", className)}>
      <div aria-hidden className="relative mb-6 h-[120px] w-[120px]">
        <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgb(101_39_97/0.10)_0%,transparent_70%)]" />
        <span className="absolute inset-[18px] rounded-full border border-dashed border-app-plum/20" />
        <span
          className={cn(
            "absolute inset-[30px] flex rotate-[-6deg] items-center justify-center rounded-[22px] shadow-app-raised",
            TILE_TONES[tone],
          )}
        >
          <span className="absolute inset-0 rounded-[22px] bg-gradient-to-b from-white/50 to-transparent" />
          <Icon size={30} strokeWidth={1.9} className="relative" />
        </span>
        <span className="absolute top-[14px] right-[16px] h-2.5 w-2.5 rounded-full bg-app-amber" />
        <span className="absolute bottom-[18px] left-[12px] h-3 w-3 rounded-full border-2 border-app-magenta/50" />
        <span className="absolute top-[40px] left-[6px] h-1.5 w-1.5 rounded-full bg-app-plum/30" />
      </div>
      <h3 className="text-app-title3 text-app-ink">{title}</h3>
      {body && <p className="mt-2 max-w-[280px] text-app-callout text-app-ink-2">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
