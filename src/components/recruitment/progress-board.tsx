import { Loader2 } from "lucide-react";
import { StatusBadge } from "@/components/app/status-badge";
import { cn } from "@/lib/utils";
import { fmtDate, idr } from "@/lib/format";
import { STAGE_LABEL, STAGES, type Candidate } from "@/lib/api/recruitment";
import { CandidatePhoto, SCORE_SORTED, SourceLabel, cardStatus, currentScore } from "./shared";

const isNew = (c: Candidate) => !c.firstOpenedAt;

function CandidateCard({ c, onOpen }: { c: Candidate; onOpen: () => void }) {
  const status = cardStatus(c);
  const fresh = isNew(c);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${c.name}`}
      className={cn(
        "flex w-56 shrink-0 flex-col overflow-hidden rounded-xl border bg-card text-left shadow-[0_1px_2px_rgba(58,18,54,0.05)] transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_6px_16px_rgba(58,18,54,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        c.excluded && "opacity-50",
        fresh && "ring-2 ring-success/60",
      )}
    >
      <div className="relative">
        <CandidatePhoto c={c} className="aspect-[4/3] w-full text-3xl" />
        {fresh ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-success px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            New
          </span>
        ) : null}
        {currentScore(c) !== null && !c.analyzing ? (
          <span className="absolute right-2 top-2 rounded-full bg-card/95 px-2 py-0.5 text-[11px] font-semibold tabular text-foreground shadow-sm">
            {currentScore(c)}/100
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="truncate text-sm font-semibold">{c.name}</p>
        <SourceLabel c={c} />
        {c.excluded ? (
          <div>
            <StatusBadge tone="danger">Rejected</StatusBadge>
          </div>
        ) : null}
        <p className="text-xs tabular text-foreground/85">
          {c.currentSalary ? idr(c.currentSalary) : "-"}
        </p>
        <p className="text-xs tabular text-foreground/85">
          {c.expectedSalary ? idr(c.expectedSalary) : "-"}
        </p>
        <div>
          <StatusBadge tone={c.employmentStatus === "Employed" ? "neutral" : "plum"} dot={false}>
            {c.employmentStatus}
          </StatusBadge>
        </div>
        {c.expectedJoin ? (
          <p className="text-xs text-foreground/85">Expected join: {fmtDate(c.expectedJoin)}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">{fmtDate(c.appliedAt)}</p>
        {status ? (
          <p className="mt-auto flex items-start gap-1.5 border-t pt-2 text-xs leading-snug text-muted-foreground">
            {status.spinning ? (
              <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-primary" />
            ) : null}
            <span>{status.text}</span>
          </p>
        ) : null}
      </div>
    </button>
  );
}

/** Eight stacked stage sections, each a horizontal row of candidate cards. */
export function ProgressBoard({
  candidates,
  onOpen,
}: {
  candidates: Candidate[];
  onOpen: (c: Candidate) => void;
}) {
  return (
    <div className="space-y-3">
      {STAGES.map((stage) => {
        const byScore = SCORE_SORTED.has(stage);
        const items = candidates
          .filter((c) => c.stage === stage)
          .sort(
            (a, b) =>
              Number(a.excluded) - Number(b.excluded) ||
              (byScore
                ? (currentScore(b) ?? -1) - (currentScore(a) ?? -1)
                : b.stageAt.localeCompare(a.stageAt)),
          );
        const newCount = items.filter(isNew).length;
        return (
          <section
            key={stage}
            aria-label={STAGE_LABEL[stage]}
            data-stage={stage}
            className="space-y-3 rounded-xl border bg-card p-3 shadow-[0_1px_2px_rgba(58,18,54,0.04)]"
          >
            <header className="flex items-center justify-between gap-2 px-1">
              <h3 className="text-sm font-semibold">{STAGE_LABEL[stage]}</h3>
              <div className="flex items-center gap-1.5">
                {newCount > 0 ? (
                  <span className="rounded-full border border-success/20 bg-success-soft px-2 py-0.5 text-xs font-medium text-success">
                    {newCount} new
                  </span>
                ) : null}
                <span className="min-w-7 rounded-full border bg-muted/60 px-2 py-0.5 text-center text-xs font-semibold tabular">
                  {items.length}
                </span>
              </div>
            </header>
            {items.length ? (
              <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1.5">
                {items.map((c) => (
                  <CandidateCard key={c.id} c={c} onOpen={() => onOpen(c)} />
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed bg-muted/30 p-4 text-center text-xs text-muted-foreground">
                No candidates
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
