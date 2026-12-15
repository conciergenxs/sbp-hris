/**
 * Small chart building blocks shared by the report tabs: tooltip card,
 * legend, ranked bars, segmented bars and the toolbar row. Marks follow the
 * data-viz rules: thin bars with a 4px rounded data end, 2px lines, hairline
 * solid grid, values in text colours (never the series colour).
 */
import { useState, type ReactNode } from "react";
import { Rectangle, type RectangleProps } from "recharts";
import { cn } from "@/lib/utils";
import { CHART } from "@/lib/chart-colors";
import { TEXT } from "@/components/reports/chart-theme";
import type { Period } from "@/lib/api/reports";
import { useApi } from "@/lib/use-api";
import { titleNode } from "@/lib/title-case";

export interface TipRow {
  key: string;
  label: string;
  value: string;
  color?: string;
  shape?: "line" | "dot";
}

/** Tooltip card: the value leads, the series name follows, keyed by a short line. */
export function TooltipCard({ title, rows }: { title: string; rows: TipRow[] }) {
  return (
    <div className="pointer-events-none min-w-[10rem] rounded-lg border bg-card px-3 py-2 text-xs shadow-md">
      <div className="mb-1 text-muted-foreground">{titleNode(title)}</div>
      <ul className="space-y-0.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2 whitespace-nowrap">
            {r.color ? (
              <span
                className={cn("shrink-0", r.shape === "dot" ? "h-2 w-2 rounded-full" : "h-0.5 w-3")}
                style={{ background: r.color }}
              />
            ) : null}
            <span className="font-semibold text-foreground tabular-nums">{r.value}</span>
            <span className="text-muted-foreground">{titleNode(r.label)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Legend for two or more series. Mirrors the mark: a square for bars, a line for lines. */
export function ChartLegend({
  items,
  className,
}: {
  items: { label: string; color: string; shape?: "square" | "line" }[];
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground",
        className,
      )}
    >
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            className={i.shape === "line" ? "h-0.5 w-3.5 rounded" : "h-2.5 w-2.5 rounded-[3px]"}
            style={{ background: i.color }}
          />
          {titleNode(i.label)}
        </li>
      ))}
    </ul>
  );
}

export interface RankedRow {
  key: string;
  label: ReactNode;
  value: number;
  /** Text printed at the bar's end. */
  display: string;
  /** Extra lines for the hover card. */
  tip?: TipRow[];
}

/**
 * Horizontal bars on one baseline, one hue. The value sits at the bar's end;
 * hovering or focusing a row shows the detail card. Rows keep the order given.
 */
export function RankedBars({
  rows,
  color = CHART.plum,
  colorOf,
  labelWidth = "11rem",
  title,
}: {
  rows: RankedRow[];
  color?: string;
  colorOf?: (row: RankedRow) => string;
  labelWidth?: string;
  /** Tooltip heading, from the row. */
  title?: (row: RankedRow) => string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1" onMouseLeave={() => setHover(null)}>
      {rows.map((r) => {
        const on = hover === r.key;
        return (
          <li
            key={r.key}
            tabIndex={0}
            aria-label={`${typeof r.label === "string" ? r.label : r.key}: ${r.display}`}
            onMouseEnter={() => setHover(r.key)}
            onFocus={() => setHover(r.key)}
            onBlur={() => setHover(null)}
            className={cn(
              "relative grid cursor-default grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 outline-none transition-colors sm:grid-cols-[var(--lw)_minmax(0,1fr)_4.75rem] sm:py-1",
              on && "bg-muted/60",
            )}
            style={{ ["--lw" as string]: labelWidth }}
          >
            <span className="truncate text-[14px] text-foreground">{titleNode(r.label)}</span>
            <span className="order-last col-span-2 h-3 sm:order-none sm:col-span-1">
              <span
                className="block h-full rounded-full transition-opacity"
                style={{
                  width: `${Math.max(0.5, (r.value / max) * 100)}%`,
                  background: colorOf ? colorOf(r) : color,
                  opacity: hover && !on ? 0.55 : 1,
                }}
              />
            </span>
            <span className="text-right text-[14px] font-medium tabular-nums text-foreground">
              {r.display}
            </span>
            {on && r.tip?.length ? (
              <div className="absolute bottom-full right-2 z-10 mb-1">
                <TooltipCard
                  title={title ? title(r) : typeof r.label === "string" ? r.label : ""}
                  rows={r.tip}
                />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export interface Part {
  key: string;
  label: string;
  value: number;
  color: string;
  /** Near-black label on light fills (amber), white otherwise. */
  darkText?: boolean;
}

/** One whole split into a few parts: a tall segmented bar with the share printed where it fits. */
export function SegmentedBar({
  parts,
  name,
  format = (v) => String(v),
}: {
  parts: Part[];
  name: string;
  format?: (v: number) => string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const total = parts.reduce((s, p) => s + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div
      className="relative flex h-7 w-full gap-[2px]"
      role="img"
      aria-label={`${name}: ${shown.map((p) => `${p.label} ${format(p.value)}`).join(", ")}`}
      onMouseLeave={() => setHover(null)}
    >
      {total === 0 ? <div className="h-full w-full rounded bg-muted" /> : null}
      {shown.map((p) => {
        const share = (p.value / total) * 100;
        return (
          <div
            key={p.key}
            tabIndex={0}
            onMouseEnter={() => setHover(p.key)}
            onFocus={() => setHover(p.key)}
            onBlur={() => setHover(null)}
            className="relative flex h-full min-w-[3px] items-center overflow-visible rounded-[4px] px-2 outline-none transition-opacity"
            style={{
              width: `${share}%`,
              background: p.color,
              opacity: hover && hover !== p.key ? 0.6 : 1,
            }}
          >
            {share >= 14 ? (
              <span
                className="text-xs font-semibold tabular-nums"
                style={{ color: p.darkText ? TEXT : "#fff" }}
              >
                {Math.round(share)}%
              </span>
            ) : null}
            {hover === p.key ? (
              <div className="absolute bottom-full left-0 z-10 mb-1.5">
                <TooltipCard
                  title={name}
                  rows={[
                    {
                      key: p.key,
                      label: `${p.label}, ${Math.round(share)}%`,
                      value: format(p.value),
                      color: p.color,
                      shape: "dot",
                    },
                  ]}
                />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** The date filter every Reports tab takes from the page. */
export interface ReportFilter {
  period: Period;
  onPeriod: (p: Period) => void;
}

/** Loads a report for the period. */
export function useReport<T>(
  load: (p: Period) => Promise<T>,
  f: Pick<ReportFilter, "period">,
  deps: unknown[],
) {
  // Every tab calls useApi from this same line, so the loader's source joins
  // the deps: it keeps one tab's cached report from answering another's.
  const which = load.toString();
  return useApi(() => load(f.period), [which, f.period.from, f.period.to, ...deps]);
}

/** The filter row under the tabs: tab-specific controls on the right. */
export function ReportToolbar({ children, note }: { children?: ReactNode; note?: ReactNode }) {
  if (!children && !note) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {note ? <span className="text-[13px] text-muted-foreground">{note}</span> : null}
      {children ? (
        <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
      ) : null}
    </div>
  );
}

/** Wraps chart content so a refetch dims the previous render instead of flashing. */
export function Refetching({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div className={cn("transition-opacity", busy && "pointer-events-none opacity-60")}>
      {children}
    </div>
  );
}

/**
 * Shape for one segment of a stacked bar: the stack's two ends are rounded,
 * whichever segments they land on. A segment rounds its top when nothing is
 * stacked above it in that column, and its bottom when nothing is below.
 */
export function stackSegment(below: string[], above: string[], r = 4) {
  return function StackSegment(props: unknown) {
    const p = props as RectangleProps & { payload?: Record<string, unknown> };
    const empty = (keys: string[]) => keys.every((k) => !Number(p.payload?.[k] ?? 0));
    const top = empty(above) ? r : 0;
    const bottom = empty(below) ? r : 0;
    return <Rectangle {...p} radius={[top, top, bottom, bottom]} />;
  };
}
