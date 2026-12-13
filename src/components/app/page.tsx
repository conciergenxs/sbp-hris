import { createContext, useContext, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, Loader2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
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
  breadcrumb?: { label: string; to?: string }[];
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
                  <Link to={b.to} className="hover:text-foreground">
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
  icon: _icon,
  tone = "default",
  onClick,
  active,
  onOpen,
  className,
}: {
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  /** Kept for API compatibility; metrics no longer show icons. */
  icon?: LucideIcon;
  /** Marks the metric as needing attention with a small coloured marker. Numbers stay neutral. */
  tone?: "default" | "brand" | "warning" | "danger" | "success";
  /** Makes the metric a filter toggle for the content below. */
  onClick?: () => void;
  active?: boolean;
  /** Adds an arrow button (top right) that opens the metric's breakdown. */
  onOpen?: () => void;
  className?: string;
}) {
  const marker = {
    default: null,
    brand: "bg-primary",
    warning: "bg-warning",
    danger: "bg-danger",
    success: null,
  }[tone];
  const Comp = onClick ? "button" : "div";
  const card = (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex flex-col items-stretch justify-start rounded-xl border bg-card px-5 py-4 text-left",
        onClick && "cursor-pointer transition-colors hover:border-primary/30",
        active && "border-primary/50 ring-1 ring-primary/30",
        className,
      )}
    >
      <div className="flex items-center gap-1.5 text-[14px] text-muted-foreground">
        {marker ? <span className={cn("h-1.5 w-1.5 rounded-full", marker)} /> : null}
        <span className="truncate">{titleCase(label)}</span>
      </div>
      <div className="mt-1.5 text-[1.625rem] font-semibold leading-tight tracking-[-0.02em] text-foreground tabular">
        {value}
      </div>
      {foot ? <div className="mt-1 truncate text-xs text-muted-foreground">{foot}</div> : null}
    </Comp>
  );
  if (!onOpen) return card;
  return (
    <div className="relative [&>:first-child]:h-full [&>:first-child]:w-full [&>:first-child>:first-child]:pr-10">
      {card}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${label} breakdown`}
        title="See breakdown"
        className="absolute right-3.5 top-3.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:bg-magenta-soft/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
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

export function LoadingBlock({
  label = "Loading",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground",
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

/** Tab-like segmented links/buttons used for sub-views inside a page. */
/** One tab style for the whole dashboard: a muted track with a raised active tab. */
export const TAB_LIST =
  "inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-muted p-1 scrollbar-thin";

export function tabItem(on: boolean) {
  return cn(
    "inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on
      ? "bg-card text-foreground shadow-[0_1px_2px_rgba(58,18,54,0.12)]"
      : "text-muted-foreground hover:text-foreground",
  );
}

/** Count inside a tab: magenta on a soft magenta circle when active, plain muted otherwise. */
export function TabCount({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[12.5px] font-semibold tabular transition-colors",
        on ? "bg-primary/12 text-primary" : "text-muted-foreground",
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
