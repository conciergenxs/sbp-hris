import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronRight, Loader2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { MetricIconTile } from "@/components/app/metric-icon";
import { titleCase, titleNode } from "@/lib/title-case";

/** Page title block: breadcrumb, title, description, actions on the right. */
export function PageHeader({
  title,
  description,
  breadcrumb,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  breadcrumb?: { label: string; to?: string; search?: Record<string, string> }[];
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-7 flex flex-wrap items-center justify-between gap-4", className)}>
      <div className="min-w-0">
        {breadcrumb?.length ? (
          <nav className="mb-1.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            {breadcrumb.map((b, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                {i > 0 ? <ChevronRight className="h-3 w-3" /> : null}
                {b.to ? (
                  <Link to={b.to} search={b.search} className="hover:text-foreground">
                    {titleCase(b.label)}
                  </Link>
                ) : (
                  <span>{titleCase(b.label)}</span>
                )}
              </span>
            ))}
          </nav>
        ) : null}
        <h1 className="text-2xl font-bold leading-tight tracking-[-0.02em] text-foreground">
          {titleNode(title)}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className="flex min-h-9 flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

/**
 * Inside `InsetDividers`, a panel's lines stop short of its edges: the line
 * under the header and the lines between table or list rows are inset by the
 * panel padding. Used on the employee profile.
 */
const PanelInset = createContext(false);

export function InsetDividers({ children }: { children: ReactNode }) {
  return <PanelInset.Provider value={true}>{children}</PanelInset.Provider>;
}

/** Flush content keeps its rows, but the panel supplies the side padding. */
const INSET_FLUSH =
  "px-6 [&_.px-6]:px-0 [&_td:first-child]:pl-0 [&_th:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:last-child]:pr-0 [&_thead_tr]:bg-transparent [&_thead_tr:hover]:bg-transparent";

/** White panel with an optional header row. */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  flush,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** No body padding (for tables that run edge to edge). */
  flush?: boolean;
}) {
  const inset = useContext(PanelInset);
  return (
    <section
      className={cn("rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)]", className)}
    >
      {title || actions ? (
        <header
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 px-6 py-4",
            !inset && "border-b",
          )}
        >
          <div className="min-w-0">
            {title ? (
              <h2 className="text-[1.0625rem] font-semibold text-foreground">{titleNode(title)}</h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      {/* A flush body starts with its own row lines, so the header needs none. */}
      {inset && (title || actions) && !flush ? <div className="mx-6 border-b" /> : null}
      <div className={cn(flush ? (inset ? INSET_FLUSH : "") : "p-6", bodyClassName)}>
        {children}
      </div>
    </section>
  );
}

/** A metric: value with a label underneath and optional delta/foot. */
export function Metric({
  label,
  value,
  foot,
  icon,
  tone = "default",
  onClick,
  active,
  arrow,
  className,
}: {
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  /** The icon in the tile; picked from the label when left out. */
  icon?: LucideIcon;
  /** Tints the icon tile when the metric needs attention. Numbers stay neutral. */
  tone?: "default" | "brand" | "warning" | "danger" | "success";
  /** Makes the metric a filter toggle for the content below. */
  onClick?: () => void;
  active?: boolean;
  /** Shows a small ↗ in the corner: the card opens more detail when clicked. */
  arrow?: boolean;
  className?: string;
}) {
  const Comp = onClick ? "button" : "div";
  const card = (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "group/metric relative flex flex-col items-stretch justify-start rounded-xl border bg-card px-5 py-4 text-left",
        onClick && "cursor-pointer transition-colors hover:border-primary/30",
        active && "border-primary/50 ring-1 ring-primary/30",
        className,
      )}
    >
      {arrow ? (
        <span
          aria-hidden
          className="absolute right-3.5 top-3.5 flex h-7 w-7 items-center justify-center rounded-full border bg-card text-muted-foreground transition-colors group-hover/metric:border-primary/40 group-hover/metric:bg-magenta-soft/50 group-hover/metric:text-primary"
        >
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.25} />
        </span>
      ) : null}
      <div
        className={cn(
          "flex items-center gap-2.5 text-[14px] text-muted-foreground",
          arrow && "pr-9",
        )}
      >
        <MetricIconTile label={label} icon={icon} tone={tone} />
        <span className="truncate">{titleCase(label)}</span>
      </div>
      <div className="mt-3 text-[1.625rem] font-semibold leading-tight tracking-[-0.02em] text-foreground tabular">
        {value}
      </div>
      {foot ? <div className="mt-1 truncate text-xs text-muted-foreground">{foot}</div> : null}
    </Comp>
  );
  return card;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}
    >
      {Icon ? (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-plum">
          <Icon className="h-5 w-5" />
        </div>
      ) : null}
      <p className="text-sm font-semibold text-foreground">{titleCase(title)}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/**
 * A spinner for data still on its way. It keeps its space but only shows
 * after a moment, so a page whose data comes back quickly doesn't flash it.
 */
export function LoadingBlock({
  label = "Loading",
  className,
}: {
  label?: string;
  className?: string;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setShown(true), 250);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div
      aria-busy
      className={cn(
        "flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground transition-opacity duration-200",
        shown ? "opacity-100" : "opacity-0",
        className,
      )}
    >
      <Loader2 className="h-4 w-4 animate-spin" />
      {titleNode(label)}
    </div>
  );
}

/** Label/value pairs in a responsive grid, for detail views. */
export function DetailList({
  items,
  columns = 2,
  className,
}: {
  items: { label: string; value: ReactNode }[];
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid gap-x-8 gap-y-4",
        columns === 1
          ? "grid-cols-1"
          : columns === 2
            ? "grid-cols-1 sm:grid-cols-2"
            : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {items.map((it, i) => (
        <div key={i} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{titleCase(it.label)}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
            {it.value ?? "-"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One tab style for the whole dashboard: plain labels on a hairline, the
 * active tab dark with a magenta underline, counts in a small square badge.
 */
export const TAB_LIST =
  "inline-flex max-w-full items-end gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--border)] scrollbar-thin";

export function tabItem(on: boolean) {
  return cn(
    "relative inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-3 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
    on
      ? "border-primary text-foreground"
      : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
  );
}

/** Count inside a tab: a small square badge, filled magenta on the active tab. */
export function TabCount({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] px-1 text-[11.5px] font-semibold tabular transition-colors",
        on ? "bg-primary text-white" : "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/**
 * Second-level switch under a Segmented (e.g. Personal / Employment under General):
 * no track, the active item sits on a soft chip, so the two levels never look alike.
 */
export function SubTabs<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn("flex max-w-full items-center gap-1 overflow-x-auto scrollbar-thin", className)}
    >
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            {titleNode(o.label)}
            {o.count !== undefined ? (
              <span
                className={cn(
                  "text-[12.5px] tabular",
                  on ? "text-primary" : "text-muted-foreground",
                )}
              >
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
  /** Kept for existing call sites; every tab switch uses the same style. */
  variant?: "tabs" | "pill";
  className?: string;
}) {
  return (
    <div role="tablist" className={cn(TAB_LIST, className)}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={tabItem(on)}
          >
            {titleNode(o.label)}
            {o.count !== undefined ? <TabCount on={on}>{o.count}</TabCount> : null}
          </button>
        );
      })}
    </div>
  );
}
