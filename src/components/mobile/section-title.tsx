import type { ReactNode } from "react";
import { cn } from "@/lib/app/cn";
import { AppLink } from "@/components/mobile/app-link";

/** Section heading on the canvas, with an optional "Lihat semua" link. */
export function SectionTitle({
  title,
  count,
  action,
  to,
  onAction,
  className,
}: {
  title: ReactNode;
  /** Small count after the title, e.g. pending items. */
  count?: number;
  /** Link label, usually t("common.seeAll"). */
  action?: string;
  to?: string;
  onAction?: () => void;
  className?: string;
}) {
  const link = "app-press -my-1 rounded-full px-1 py-1 text-[15px] font-semibold text-app-magenta";
  return (
    <div className={cn("mb-3 flex items-baseline justify-between gap-3 px-1", className)}>
      <h2 className="flex items-baseline gap-2 text-app-title3 text-app-ink">
        {title}
        {count !== undefined && (
          <span className="text-[15px] font-semibold text-app-ink-3 tabular-nums">{count}</span>
        )}
      </h2>
      {action && to && (
        <AppLink to={to} className={link}>
          {action}
        </AppLink>
      )}
      {action && !to && onAction && (
        <button type="button" onClick={onAction} className={link}>
          {action}
        </button>
      )}
    </div>
  );
}
