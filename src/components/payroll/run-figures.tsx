import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/title-case";
import { InfoTip } from "@/components/home/card";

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

/** One figure of a run, as its own card. */
export interface RunCard {
  label: string;
  value: string;
  foot: ReactNode;
  /** What the figure is, shown on hover of the ⓘ. */
  info: string;
}

function FigureCard({ c, highlight }: { c: RunCard; highlight?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-xl border px-5 py-4",
        highlight ? "border-primary/25 bg-magenta-soft/50" : "bg-card",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-1.5 text-sm",
          highlight ? "font-medium text-foreground" : "text-muted-foreground",
        )}
      >
        {titleCase(c.label)}
        <InfoTip text={c.info} />
      </div>
      <p
        className={cn(
          "mt-1.5 font-semibold tracking-[-0.01em] tabular",
          highlight ? "text-2xl text-primary" : "text-xl text-foreground",
        )}
      >
        {c.value}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{c.foot}</p>
    </div>
  );
}

/**
 * The run's figures as separate cards, three to a row: what employees earn
 * and take home, then what goes to the tax office and BPJS and the total the
 * company spends, which is highlighted.
 */
export function RunCards({ cards, total }: { cards: RunCard[]; total?: RunCard }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((c) => (
        <FigureCard key={c.label} c={c} />
      ))}
      {total ? <FigureCard c={total} highlight /> : null}
    </div>
  );
}
