import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Loader2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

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
    <div className={cn("mb-6 flex flex-wrap items-center justify-between gap-4", className)}>
      <div className="min-w-0">
        {breadcrumb?.length ? (
          <nav className="mb-1.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            {breadcrumb.map((b, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                {i > 0 ? <ChevronRight className="h-3 w-3" /> : null}
                {b.to ? (
                  <Link to={b.to} className="hover:text-foreground">
                    {b.label}
                  </Link>
                ) : (
                  <span>{b.label}</span>
                )}
              </span>
            ))}
          </nav>
        ) : null}
        <h1 className="text-2xl font-bold leading-tight tracking-[-0.02em] text-foreground">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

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
  return (
    <section
      className={cn("rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.04)]", className)}
    >
      {title || actions ? (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-[0.95rem] font-semibold text-foreground">{title}</h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn(flush ? "" : "p-5", bodyClassName)}>{children}</div>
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
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex flex-col items-stretch justify-start rounded-xl border bg-card px-4 py-3 text-left",
        onClick && "cursor-pointer transition-colors hover:border-primary/30",
        active && "border-primary/50 ring-1 ring-primary/30",
        className,
      )}
    >
      <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        {marker ? <span className={cn("h-1.5 w-1.5 rounded-full", marker)} /> : null}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 text-[1.4rem] font-semibold leading-tight tracking-[-0.02em] text-foreground tabular">
        {value}
      </div>
      {foot ? <div className="mt-0.5 truncate text-xs text-muted-foreground">{foot}</div> : null}
    </Comp>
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
      <p className="text-sm font-semibold text-foreground">{title}</p>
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
      {label}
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
          <dt className="text-xs text-muted-foreground">{it.label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
            {it.value ?? "-"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Tab-like segmented links/buttons used for sub-views inside a page. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  variant = "tabs",
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
  /** "tabs": underlined view switch (default). "pill": compact toggle inside a panel or toolbar. */
  variant?: "tabs" | "pill";
  className?: string;
}) {
  if (variant === "pill") {
    return (
      <div className={cn("inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5", className)}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition-colors",
              value === o.value
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
            {o.count !== undefined ? (
              <span className="text-muted-foreground tabular">{o.count}</span>
            ) : null}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div
      role="tablist"
      className={cn(
        "flex w-full items-center gap-6 overflow-x-auto border-b scrollbar-thin",
        className,
      )}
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
              "relative -mb-px inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 pb-2.5 pt-1 text-sm font-medium transition-colors",
              on
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
            {o.count !== undefined ? (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[11px] font-semibold tabular",
                  on ? "bg-magenta-soft text-primary" : "bg-muted text-muted-foreground",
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
