import { Loader2 } from "lucide-react";
import { StatusBadge } from "@/components/app/status-badge";
import { cn } from "@/lib/utils";
import { fmtDate, idr } from "@/lib/format";
import { STAGE_LABEL, STAGES, type Candidate } from "@/lib/api/recruitment";
import {
  CandidatePhoto,
  SCORE_SORTED,
  SourceIcon,
  cardStatus,
  currentScore,
  needsHr,
  scoreBar,
  sourceDetail,
} from "./shared";
import { SOURCE_LABEL } from "@/lib/api/recruitment";

const isNew = (c: Candidate) => !c.firstOpenedAt;

function CandidateCard({ c, onOpen }: { c: Candidate; onOpen: () => void }) {
  const status = cardStatus(c);
  const fresh = isNew(c);
  const score = c.analyzing ? null : currentScore(c);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${c.name}`}
      className={cn(
        "flex w-60 shrink-0 cursor-pointer flex-col rounded-xl border bg-card text-left transition-colors hover:border-primary/40 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        c.excluded && "opacity-55",
      )}
    >
      <div className="flex items-center gap-2.5 px-3 pt-3">
        <span className="relative shrink-0">
          <CandidatePhoto c={c} round className="h-9 w-9 text-xs" />
          {fresh ? (
            <span
              className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-success"
              title="New, not opened yet"
            />
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{c.name}</p>
          <p
            className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
            title={sourceDetail(c)}
          >
            <SourceIcon source={c.source} className="h-3 w-3" />
            <span className="truncate">{SOURCE_LABEL[c.source]}</span>
          </p>
        </div>
        {score !== null ? (
          <span
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold tabular"
            title={`CV match ${score}/100`}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", scoreBar(score))} />
            {score}
          </span>
        ) : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 px-3 pb-3 pt-2.5 text-xs">
        <dt className="text-muted-foreground">Expects</dt>
        <dd className="truncate text-right tabular">
          {c.expectedSalary ? idr(c.expectedSalary) : "-"}
        </dd>
        <dt className="text-muted-foreground">Can join</dt>
        <dd className="truncate text-right tabular">
          {c.expectedJoin ? fmtDate(c.expectedJoin) : "-"}
        </dd>
      </dl>
      <div className="mt-auto flex min-h-9 items-center gap-1.5 border-t px-3 py-2 text-xs">
        {c.excluded ? (
          <StatusBadge tone="danger">Rejected</StatusBadge>
        ) : status ? (
          <>
            {status.hr ? (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
            ) : status.spinning ? (
              <Loader2 className="h-3 w-3 shrink-0 animate-spin text-muted-foreground" />
            ) : null}
            <span
              className={cn(
                "truncate",
                status.hr ? "font-medium text-primary" : "text-muted-foreground",
              )}
              title={status.text}
            >
              {status.text}
            </span>
          </>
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
    <div className="divide-y">
      {STAGES.map((stage) => {
        const byScore = SCORE_SORTED.has(stage);
        const items = candidates
          .filter((c) => c.stage === stage)
          .sort(
            (a, b) =>
              Number(a.excluded) - Number(b.excluded) ||
              Number(needsHr(b)) - Number(needsHr(a)) ||
              (byScore
                ? (currentScore(b) ?? -1) - (currentScore(a) ?? -1)
                : b.stageAt.localeCompare(a.stageAt)),
          );
        const newCount = items.filter(isNew).length;
        const todo = items.filter(needsHr).length;
        return (
          <section
            key={stage}
            aria-label={STAGE_LABEL[stage]}
            data-stage={stage}
            className="py-5 first:pt-0"
          >
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="text-[15px] font-semibold">{STAGE_LABEL[stage]}</h3>
              <span className="text-sm text-muted-foreground tabular">{items.length}</span>
              {todo > 0 ? <StatusBadge tone="brand">{`${todo} to action`}</StatusBadge> : null}
              {newCount > 0 ? <StatusBadge tone="success">{`${newCount} new`}</StatusBadge> : null}
              {!items.length ? (
                <span className="ml-auto text-sm text-muted-foreground">No candidates</span>
              ) : null}
            </header>
            {items.length ? (
              <div className="-mx-1 mt-3 flex gap-3 overflow-x-auto px-1 pb-1.5">
                {items.map((c) => (
                  <CandidateCard key={c.id} c={c} onOpen={() => onOpen(c)} />
                ))}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
