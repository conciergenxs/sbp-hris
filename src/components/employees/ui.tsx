import type { ReactNode } from "react";
import { ChevronDown, MoreHorizontal, X } from "lucide-react";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

/**
 * Employment status as a badge, every status alike so a column of them reads
 * evenly. Permanent is green; the others carry an end date HR acts on.
 */
const STATUS_TONE: Record<string, Tone> = {
  Permanent: "success",
  Internship: "brand",
  Contract: "info",
  Probation: "plum",
};

export function EmploymentStatus({ status }: { status: string }) {
  return <StatusBadge tone={STATUS_TONE[status] ?? "neutral"}>{status}</StatusBadge>;
}

/** A removable chip that shows a filter applied from outside the table (a metric, a link). */
export function FilterChip({ children, onClear }: { children: ReactNode; onClear: () => void }) {
  return (
    <span className="inline-flex h-8 items-center gap-1 rounded-full bg-magenta-soft pl-3 pr-1 text-[14px] font-medium text-primary">
      {children}
      <button
        type="button"
        onClick={onClear}
        aria-label="Clear filter"
        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-primary/10"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

/** Row-level overflow menu; stops the click from opening the row. */
export function RowMenu({
  label,
  children,
  className,
  trigger = "icon",
}: {
  label: string;
  children: ReactNode;
  className?: string;
  /** "button": a labelled "Actions" button, as on Talenta's employee list. */
  trigger?: "icon" | "button";
}) {
  return (
    <div onClick={(e) => e.stopPropagation()} className={cn("flex justify-end", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {trigger === "button" ? (
            <Button size="sm" variant="outline" className="h-8 gap-1 pr-2" aria-label={label}>
              Actions <ChevronDown className="opacity-70" />
            </Button>
          ) : (
            <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={label}>
              <MoreHorizontal />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Row cell with one clear text action plus an optional overflow menu. */
export function RowActions({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex items-center justify-end gap-1 whitespace-nowrap"
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  );
}

/** Thin progress bar with the count next to it, on one line. */
export function InlineProgress({
  value,
  total,
  className,
}: {
  value: number;
  total: number;
  className?: string;
}) {
  const p = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${p}%` }} />
      </div>
      <span className="text-[14px] text-muted-foreground tabular">
        {value} of {total}
      </span>
    </div>
  );
}

/** Slim summary strip: label/value pairs in one bordered row divided by lines. */
export function StatStrip({
  items,
  className,
}: {
  items: { label: string; value: ReactNode; foot?: ReactNode }[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid divide-y rounded-xl border bg-card sm:divide-x sm:divide-y-0",
        items.length === 4
          ? "sm:grid-cols-4"
          : items.length === 3
            ? "sm:grid-cols-3"
            : "sm:grid-cols-2",
        className,
      )}
    >
      {items.map((it) => (
        <div key={it.label} className="min-w-0 px-6 py-3">
          <div className="truncate text-[14px] text-muted-foreground">{titleNode(it.label)}</div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-lg font-semibold tabular">{it.value}</span>
            {it.foot ? (
              <span className="truncate text-xs text-muted-foreground">{it.foot}</span>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
