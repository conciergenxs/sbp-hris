import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { AppLink } from "@/components/mobile/app-link";
import { TILE_TONES, type TileTone } from "@/components/mobile/icon-tile";

/** Round shortcut tile with a label under it. Put 4 per row in a QuickActionGrid. */
export function QuickActionTile({
  icon: Icon,
  label,
  tone = "plum",
  to,
  onClick,
  badge,
}: {
  icon: LucideIcon;
  label: string;
  tone?: TileTone;
  to?: string;
  onClick?: () => void;
  /** Small count bubble on the tile. */
  badge?: number;
}) {
  const inner = (
    <>
      <span
        className={cn(
          "relative flex h-[58px] w-[58px] items-center justify-center rounded-[20px]",
          TILE_TONES[tone],
        )}
      >
        <Icon size={25} strokeWidth={2} />
        {!!badge && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-app-magenta px-1.5 text-[12px] font-bold text-white ring-2 ring-app-surface">
            {badge}
          </span>
        )}
      </span>
      <span className="line-clamp-2 w-full text-center text-[13px] leading-4 font-semibold text-app-ink">
        {label}
      </span>
    </>
  );
  const cls =
    "app-press flex min-w-0 flex-col items-center gap-2 rounded-[20px] py-1 outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20";
  if (to)
    return (
      <AppLink to={to} className={cls}>
        {inner}
      </AppLink>
    );
  return (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

export function QuickActionGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-4 gap-x-2 gap-y-4 rounded-app-card bg-app-surface px-3 py-4 shadow-app-card">
      {children}
    </div>
  );
}
