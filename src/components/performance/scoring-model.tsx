import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { BANDS, REVIEWER_LABEL, type ReviewerType } from "@/lib/api/performance";
import { cn } from "@/lib/utils";
import { REVIEWER_COLOR } from "@/components/performance/common";

/** Explains, step by step, how a final score is built for a cycle. */
export function ScoringModel({
  weights,
  reviewerWeights,
  reviewerTypes,
  anonymous,
  minAnonymous,
  compact,
}: {
  weights: { kpi: number; competency: number };
  reviewerWeights: Record<ReviewerType, number>;
  reviewerTypes: ReviewerType[];
  anonymous: { peer: boolean; report: boolean };
  minAnonymous: number;
  compact?: boolean;
}) {
  const anonTypes = reviewerTypes.filter(
    (t) => (t === "peer" && anonymous.peer) || (t === "report" && anonymous.report),
  );
  return (
    <div className={cn("grid gap-4", compact ? "lg:grid-cols-2" : "lg:grid-cols-4")}>
      <Step n={1} title={`KPI score (${weights.kpi}%)`}>
        <p>
          Each KPI's achievement becomes a 1–5 rating. Hitting 100% of target scores 3.00; every
          12.5 points above or below moves it by 1.00.
        </p>
        <div className="mt-2 grid grid-cols-5 overflow-hidden rounded-md border text-center text-[11px]">
          {[
            ["≤75%", "1.00"],
            ["87.5%", "2.00"],
            ["100%", "3.00"],
            ["112.5%", "4.00"],
            ["≥125%", "5.00"],
          ].map(([a, r]) => (
            <div key={a} className="border-r last:border-r-0">
              <div className="bg-muted/60 px-1 py-1 text-muted-foreground">{a}</div>
              <div className="px-1 py-1 font-semibold tabular">{r}</div>
            </div>
          ))}
        </div>
        <p className="mt-2">
          Ratings are averaged using each KPI's weight. Cumulative KPIs are measured against pace
          until the period closes.
        </p>
      </Step>
      <Step n={2} title={`360 score (${weights.competency}%)`}>
        <p>
          Every reviewer rates each competency 1–5. Each group's competency averages are combined
          using these weights:
        </p>
        <div className="mt-2 flex h-2.5 overflow-hidden rounded-full">
          {reviewerTypes.map((t) => (
            <div
              key={t}
              style={{ width: `${reviewerWeights[t]}%`, background: REVIEWER_COLOR[t] }}
            />
          ))}
        </div>
        <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          {reviewerTypes.map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: REVIEWER_COLOR[t] }} />
              {REVIEWER_LABEL[t]}{" "}
              <span className="ml-auto font-semibold tabular text-foreground">
                {reviewerWeights[t]}%
              </span>
            </li>
          ))}
        </ul>
        {anonTypes.length ? (
          <p className="mt-2">
            {anonTypes.map((t) => REVIEWER_LABEL[t]).join(" and ")} stay anonymous and count only
            with {minAnonymous}+ responses. A group without usable responses hands its weight to the
            others pro rata.
          </p>
        ) : (
          <p className="mt-2">A group without responses hands its weight to the others pro rata.</p>
        )}
      </Step>
      <Step n={3} title="Final score">
        <div className="rounded-md bg-muted/60 px-3 py-2 font-mono text-[12px] leading-relaxed text-foreground">
          KPI × {weights.kpi}%
          <br />+ 360 × {weights.competency}%
          <br />= final score (1.00–5.00)
        </div>
        <p className="mt-2">
          Shown to two decimals. While reviews are open, results are provisional and update as
          reviews come in.
        </p>
      </Step>
      <Step n={4} title="Rating band and calibration">
        <ul className="space-y-1">
          {BANDS.map((b) => (
            <li key={b.key} className="flex items-center gap-2 text-[11px]">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: b.color }} />
              <span className="flex-1 text-foreground">{b.label}</span>
              <span className="tabular">
                {b.min.toFixed(2)}–{b.max.toFixed(2)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex items-start gap-1">
          <ArrowRight className="mt-0.5 h-3 w-3 shrink-0" /> Calibration can move a band up or down
          with a recorded reason; the score itself is never edited.
        </p>
      </Step>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-4 text-xs leading-relaxed text-muted-foreground">
      <div className="mb-2 flex items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-plum text-[11px] font-bold text-white">
          {n}
        </span>
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      </div>
      {children}
    </div>
  );
}
