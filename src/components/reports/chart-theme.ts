/** Chart constants and axis helpers shared by the report tabs. */
import { CHART } from "@/lib/chart-colors";

export const TEXT = "#241a22";
export const MUTED = "#74656f";
export const TICK = { fill: MUTED, fontSize: 13 } as const;
export const GRID = CHART.grid;
/** Hover wash behind the bar group under the pointer. */
export const BAR_CURSOR = { fill: "rgba(101,39,97,0.05)" } as const;
export const BAR_MAX = 24;

/** Compact axis number: 1,200 → "1.2K", 180,000,000 → "180M". */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(n / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`;
  if (a >= 1e4) return `${+(n / 1e3).toFixed(0)}K`;
  return new Intl.NumberFormat("en-US").format(n);
}

/**
 * Evenly spaced, round axis ticks (steps of 1, 2, 2.5 or 5 × 10ⁿ) covering
 * [min, max], about `count` of them. Returns the ticks; the domain is their ends.
 */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (max <= min) max = min + 1;
  const mag = 10 ** Math.floor(Math.log10((max - min) / count));
  const steps = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20].map((m) => m * mag);
  const step = steps.find((s) => Math.ceil(max / s) - Math.floor(min / s) <= count + 1)!;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/** Keeps the first `keep` rows and folds the rest into one row built by `other`. */
export function foldTail<T>(rows: T[], keep: number, other: (rest: T[]) => T): T[] {
  if (rows.length <= keep + 1) return rows;
  return [...rows.slice(0, keep), other(rows.slice(keep))];
}
