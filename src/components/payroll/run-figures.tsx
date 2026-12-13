import type { ReactNode } from "react";

/** The figures row under a run's stepper, inside the same card. */
export function RunFigures({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-2 border-t lg:auto-cols-fr lg:grid-flow-col lg:divide-x">
      {children}
    </dl>
  );
}

export function RunFigure({ label, value, foot }: { label: string; value: string; foot: string }) {
  return (
    <div className="px-6 py-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular text-foreground">{value}</dd>
      <dd className="mt-0.5 text-xs text-muted-foreground">{foot}</dd>
    </div>
  );
}
