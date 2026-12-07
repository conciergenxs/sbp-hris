import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  FileSignature,
  Inbox,
  ListChecks,
  Loader2,
  MessagesSquare,
  UserCheck,
  Video,
  type LucideIcon,
} from "lucide-react";
import { StatusBadge } from "@/components/app/status-badge";
import { cn } from "@/lib/utils";
import { fmtDate, idr } from "@/lib/format";
import { STAGE_LABEL, STAGES, SOURCE_LABEL, type Candidate } from "@/lib/api/recruitment";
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

type StageKey = (typeof STAGES)[number];

const STAGE_ICON: Record<StageKey, LucideIcon> = {
  sourced: Inbox,
  shortlisted: ListChecks,
  assessment: Video,
  "assessment-review": ClipboardCheck,
  "interview-scheduled": CalendarClock,
  interviewed: MessagesSquare,
  offer: FileSignature,
  onboarding: UserCheck,
};

const isNew = (c: Candidate) => !c.firstOpenedAt;

function scoreWord(score: number) {
  return score >= 70 ? "Strong match" : score >= 50 ? "Partial match" : "Weak match";
}

function MatchScore({ c }: { c: Candidate }) {
  if (c.analyzing) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> AI is reading the CV
      </div>
    );
  }
  const score = currentScore(c);
  if (score === null) {
    return <div className="text-xs text-muted-foreground">No AI match score yet</div>;
  }
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground">AI match</span>
        <span className="text-xs text-muted-foreground">
          <span className="text-base font-semibold text-foreground tabular">{score}</span>
          /100
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", scoreBar(score))}
          style={{ width: `${score}%` }}
        />
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground">{scoreWord(score)}</div>
    </div>
  );
}

function CandidateCard({ c, onOpen }: { c: Candidate; onOpen: () => void }) {
  const status = cardStatus(c);
  const fresh = isNew(c);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${c.name}`}
      className={cn(
        "flex w-[16.5rem] shrink-0 cursor-pointer flex-col rounded-xl border bg-card text-left shadow-[0_1px_2px_rgba(58,18,54,0.04)] transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        c.excluded && "opacity-55",
      )}
    >
      {/* Who */}
      <div className="flex items-center gap-3 px-4 pt-4">
        <span className="relative shrink-0">
          <CandidatePhoto c={c} round className="h-10 w-10 text-xs" />
          {fresh ? (
            <span
              className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-card bg-success"
              title="New, not opened yet"
            />
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{c.name}</p>
          <p
            className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
            title={sourceDetail(c)}
          >
            <SourceIcon source={c.source} className="h-3 w-3 shrink-0" />
            <span className="truncate">{SOURCE_LABEL[c.source]}</span>
          </p>
        </div>
      </div>

      {/* Fit */}
      <div className="px-4 pt-3.5">
        <MatchScore c={c} />
      </div>

      {/* Terms */}
      <dl className="mx-4 mt-3.5 grid grid-cols-2 gap-3 border-t pt-3 text-xs">
        <div className="min-w-0">
          <dt className="text-muted-foreground">Expected salary</dt>
          <dd className="mt-0.5 truncate font-medium tabular">
            {c.expectedSalary ? idr(c.expectedSalary) : "-"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">Can join</dt>
          <dd className="mt-0.5 truncate font-medium tabular">
            {c.expectedJoin ? fmtDate(c.expectedJoin) : "-"}
          </dd>
        </div>
      </dl>

      {/* Next step */}
      <div
        className={cn(
          "mt-3.5 flex min-h-10 items-center gap-2 rounded-b-xl border-t px-4 py-2.5 text-xs",
          status?.hr && !c.excluded && "bg-magenta-soft/50",
        )}
      >
        {c.excluded ? (
          <StatusBadge tone="danger">Rejected</StatusBadge>
        ) : status ? (
          <>
            {status.hr ? null : status.spinning ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
            ) : null}
            <span
              className={cn(
                "truncate",
                status.hr ? "font-semibold text-primary" : "text-muted-foreground",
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

/**
 * A horizontal row of cards that fades at whichever edge has more to
 * scroll, so a card cut by the edge reads as "there's more" rather than
 * as a broken layout.
 */
function ScrollRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft < max - 4 });
  }, []);
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update]);
  const fade = 56;
  const mask = `linear-gradient(to right, ${edges.left ? "transparent" : "#000"} 0, #000 ${
    edges.left ? fade : 0
  }px, #000 calc(100% - ${edges.right ? fade : 0}px), ${edges.right ? "transparent" : "#000"} 100%)`;
  return (
    <div
      ref={ref}
      onScroll={update}
      className="flex gap-3 overflow-x-auto px-3 pb-1 scrollbar-thin sm:px-4"
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    >
      {children}
    </div>
  );
}

function StageGroup({
  stage,
  items,
  onOpen,
}: {
  stage: StageKey;
  items: Candidate[];
  onOpen: (c: Candidate) => void;
}) {
  const [open, setOpen] = useState(items.length > 0);
  const Icon = STAGE_ICON[stage];
  const newCount = items.filter(isNew).length;
  const todo = items.filter((c) => needsHr(c) && !c.excluded).length;

  return (
    <section
      aria-label={STAGE_LABEL[stage]}
      data-stage={stage}
      className="overflow-hidden rounded-2xl border bg-card"
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        disabled={!items.length}
        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left hover:bg-muted/30 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            !open && "-rotate-90",
            !items.length && "opacity-30",
          )}
        />
        <Icon className="h-4 w-4 shrink-0 text-plum" />
        <span className="text-[15px] font-semibold">{STAGE_LABEL[stage]}</span>
        <span className="text-sm text-muted-foreground tabular">{items.length}</span>
        {todo > 0 ? <StatusBadge tone="brand">{`${todo} to action`}</StatusBadge> : null}
        {newCount > 0 ? <StatusBadge tone="success">{`${newCount} new`}</StatusBadge> : null}
        {!items.length ? (
          <span className="ml-auto text-sm text-muted-foreground">No candidates</span>
        ) : null}
      </button>
      {open && items.length ? (
        <div className="border-t bg-muted/35 py-3 sm:py-4">
          <ScrollRow>
            {items.map((c) => (
              <CandidateCard key={c.id} c={c} onOpen={() => onOpen(c)} />
            ))}
          </ScrollRow>
        </div>
      ) : null}
    </section>
  );
}

/** One collapsible group per stage, each holding a horizontally scrolling row of candidate cards. */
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
              Number(needsHr(b)) - Number(needsHr(a)) ||
              (byScore
                ? (currentScore(b) ?? -1) - (currentScore(a) ?? -1)
                : b.stageAt.localeCompare(a.stageAt)),
          );
        return (
          <StageGroup
            key={`${stage}-${items.length > 0}`}
            stage={stage}
            items={items}
            onOpen={onOpen}
          />
        );
      })}
    </div>
  );
}
