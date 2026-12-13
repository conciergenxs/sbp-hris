import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { AppLink } from "@/components/mobile/app-link";
import { IconTile, type TileTone } from "@/components/mobile/icon-tile";
import { SectionTitle } from "@/components/mobile/section-title";

/**
 * iOS-style grouped list: a white card of rows with inset hairlines.
 * Use for menus, settings, request histories and detail fields.
 */
export function ListGroup({
  title,
  action,
  to,
  footer,
  divider = "inset",
  className,
  children,
}: {
  title?: ReactNode;
  action?: string;
  to?: string;
  /** Small note under the group. */
  footer?: ReactNode;
  /**
   * "inset" starts the hairline at the row text; "edge" keeps 16px on both
   * sides; "text" starts at the row text and stops 16px short of the right.
   */
  divider?: "inset" | "edge" | "text";
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={className}>
      {title && <SectionTitle title={title} action={action} to={to} />}
      <div
        className={cn(
          "overflow-hidden rounded-app-card bg-app-surface shadow-app-card [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:h-px [&>*+*]:before:bg-app-line [&>*+*]:before:content-['']",
          divider === "edge"
            ? "[&>*+*]:before:right-4 [&>*+*]:before:left-4"
            : divider === "text"
              ? "[&>*+*]:before:right-4 [&>*+*]:before:left-[var(--inset,16px)]"
              : "[&>*+*]:before:right-0 [&>*+*]:before:left-[var(--inset,16px)]",
        )}
      >
        {children}
      </div>
      {footer && <p className="mt-2 px-4 text-app-footnote text-app-ink-2">{footer}</p>}
    </section>
  );
}

export interface ListRowProps {
  icon?: LucideIcon;
  tone?: TileTone;
  /** Custom leading element (an Avatar…) instead of an icon tile. */
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Third line under the subtitle (e.g. who a request is waiting on). */
  meta?: ReactNode;
  /** Put `meta` under the subtitle instead of on the right (when titles are long). */
  metaBelow?: boolean;
  /** Right-aligned value, e.g. "8 hari" or a time. */
  value?: ReactNode;
  /** Custom trailing element (StatusPill, Switch…). */
  trailing?: ReactNode;
  to?: string;
  onClick?: () => void;
  /** Show the chevron (default: when `to` or `onClick` is set). */
  chevron?: boolean;
  destructive?: boolean;
  className?: string;
}

/** One row of a ListGroup. Tappable when `to` or `onClick` is set. */
export function ListRow({
  icon,
  tone = "plum",
  leading,
  title,
  subtitle,
  meta,
  metaBelow,
  value,
  trailing,
  to,
  onClick,
  chevron,
  destructive,
  className,
}: ListRowProps) {
  const interactive = !!to || !!onClick;
  const showChevron = chevron ?? interactive;
  const hasLead = !!(leading || icon);
  const body = (
    <>
      {leading ?? (icon && <IconTile icon={icon} tone={destructive ? "rose" : tone} size="md" />)}
      <span className="min-w-0 flex-1 py-0.5">
        <span
          className={cn(
            "block truncate text-[16px] leading-[22px] font-semibold tracking-[-0.01em]",
            destructive ? "text-app-danger" : "text-app-ink",
          )}
        >
          {title}
        </span>
        {subtitle && (
          <span className="mt-0.5 block truncate text-app-subhead text-app-ink-2">{subtitle}</span>
        )}
        {meta && metaBelow && (
          <span className="mt-1.5 block text-app-footnote font-semibold">{meta}</span>
        )}
      </span>
      {/* Value and status sit on the right, so a row is never more than two lines. */}
      {(value !== undefined || (meta && !metaBelow)) && (
        <span className="flex max-w-[42%] shrink-0 flex-col items-end gap-1 text-right">
          {value !== undefined && (
            <span className="text-[15px] font-medium text-app-ink-2 tabular-nums">{value}</span>
          )}
          {meta && !metaBelow && (
            <span className="max-w-full truncate text-app-footnote font-semibold">{meta}</span>
          )}
        </span>
      )}
      {trailing}
      {showChevron && (
        <ChevronRight size={18} strokeWidth={2.2} className="-mr-1 shrink-0 text-app-ink-3" />
      )}
    </>
  );
  const cls = cn(
    "relative flex min-h-[64px] w-full items-center gap-3.5 px-4 py-2.5 text-left outline-none",
    interactive && "app-press-row transition-colors focus-visible:bg-app-sunken",
    className,
  );
  const style = { "--inset": hasLead ? "70px" : "16px" } as React.CSSProperties;
  if (to)
    return (
      <AppLink to={to} className={cls} style={style}>
        {body}
      </AppLink>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls} style={style}>
        {body}
      </button>
    );
  return (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

/** Label/value pair row for detail screens (no icon, value on the right). */
export function DetailRow({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="relative flex min-h-[52px] items-start justify-between gap-4 px-4 py-3.5">
      <span className="shrink-0 text-[15px] text-app-ink-2">{label}</span>
      <span className="min-w-0 text-right text-[15px] font-semibold text-app-ink">{value}</span>
    </div>
  );
}
