import { useMemo, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { ChevronDown, Loader2, Search, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/app/status-badge";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { age, fmtDate, fmtDayMonth, idr, initials } from "@/lib/format";
import {
  ACTIVE_STAGES,
  moveCandidates,
  ROUND_LABEL,
  STAGE_LABEL,
  type CandidateRow,
  type CandidateSource,
  type Job,
  type Stage,
} from "@/lib/api/recruitment";
import { ScoreBadge, SOURCE_LABEL, SourceBadge, fmtSlot, relLower } from "./shared";
import { RejectDialog } from "./candidate-dialogs";

// ── Live status line ──────────────────────────────────────────────────────
export interface StatusLine {
  text: string;
  /** Something is in progress outside SBP People (candidate, approver, AI). */
  waiting?: boolean;
  tone?: string;
}

/** What is happening with a candidate right now, in one line. */
export function statusLine(c: CandidateRow): StatusLine | null {
  if (c.ai.status === "pending")
    return { text: "AI is reading the CV and scoring the match…", waiting: true };
  switch (c.stage) {
    case "sourced":
      return c.opened
        ? { text: `Applied ${relLower(c.appliedAt)}, ready to shortlist` }
        : { text: "New applicant, not reviewed yet", tone: "text-primary" };
    case "shortlisted":
      return { text: "Shortlisted, assessment not sent yet", tone: "text-plum" };
    case "assessment": {
      const a = c.assessment;
      if (!a) return { text: "Assessment not sent yet", tone: "text-warning" };
      if (a.status === "invited")
        return { text: `Assessment sent, due ${fmtDayMonth(a.dueAt)}`, waiting: true };
      if (a.status === "in-progress") return { text: "Taking the assessment now…", waiting: true };
      if (a.status === "completed")
        return { text: `Scored ${a.score}/100, ready for review`, tone: "text-success" };
      return { text: "Assessment expired without an answer", tone: "text-danger" };
    }
    case "assessment-review": {
      const s = c.assessment?.score ?? 0;
      return {
        text: `Scored ${s}/100, waiting for your review`,
        tone: s >= 65 ? "text-success" : "text-danger",
      };
    }
    case "interview-scheduled": {
      const iv = c.nextInterview;
      if (!iv) return { text: "Interview cancelled, offer new times", tone: "text-warning" };
      if (iv.status === "awaiting-booking")
        return { text: "Waiting for the candidate to book a slot…", waiting: true };
      if (iv.startsAt && new Date(iv.startsAt).getTime() + iv.durationMin * 60_000 < Date.now())
        return { text: `${ROUND_LABEL[iv.round]} held, scorecard due`, tone: "text-warning" };
      return { text: `${ROUND_LABEL[iv.round]}, ${fmtSlot(iv.startsAt!)}`, tone: "text-info" };
    }
    case "interviewed": {
      const iv = c.lastInterview;
      if (c.nextInterview?.status === "awaiting-booking")
        return { text: "Waiting for the candidate to book a slot…", waiting: true };
      if (iv?.round === "user")
        return { text: "User interview done, ready for an offer", tone: "text-success" };
      return { text: "HR interview done, schedule the user interview", tone: "text-plum" };
    }
    case "offer": {
      const o = c.offer;
      if (!o) return { text: "Offer not created yet", tone: "text-warning" };
      const m: Record<string, StatusLine> = {
        drafting: { text: "AI is drafting the offer letter…", waiting: true },
        draft: { text: "Offer draft ready, request approval", tone: "text-warning" },
        "pending-approval": { text: "Offer waiting for approval in Inbox…", waiting: true },
        approved: { text: "Offer approved, ready to send", tone: "text-success" },
        sent: { text: "Offer sent, waiting for signature…", waiting: true },
        viewed: { text: "Offer opened, waiting for signature…", waiting: true },
        signed: { text: "Offer signed, mark as hired", tone: "text-success" },
        rejected: { text: "Offer returned for revision", tone: "text-danger" },
        declined: { text: "Offer declined", tone: "text-danger" },
      };
      return m[o.status] ?? null;
    }
    case "onboarding":
      return {
        text: c.hired ? `Hired, joins ${fmtDayMonth(c.hired.joinDate)}` : "Hired",
        tone: "text-success",
      };
    case "rejected":
      return {
        text: c.rejection?.byAi
          ? `Auto-rejected, match score ${c.ai.score}`
          : (c.rejection?.reason ?? "Rejected"),
        tone: "text-danger",
      };
    case "withdrawn":
      return { text: c.withdrawnReason ?? "Withdrawn" };
  }
}

// ── Filters ───────────────────────────────────────────────────────────────
interface Option {
  id: string;
  label: string;
}

export const SALARY_RANGES: (Option & { min: number; max: number })[] = [
  { id: "lt6", label: "Below Rp 6M", min: 0, max: 6_000_000 },
  { id: "6-8", label: "Rp 6M to 8M", min: 6_000_000, max: 8_000_000 },
  { id: "8-10", label: "Rp 8M to 10M", min: 8_000_000, max: 10_000_000 },
  { id: "gt10", label: "Rp 10M and above", min: 10_000_000, max: Infinity },
];
export const AGE_RANGES: (Option & { min: number; max: number })[] = [
  { id: "lt25", label: "Under 25", min: 0, max: 25 },
  { id: "25-29", label: "25 to 29", min: 25, max: 30 },
  { id: "30-34", label: "30 to 34", min: 30, max: 35 },
  { id: "gt35", label: "35 and over", min: 35, max: 200 },
];
export const SCORE_RANGES: (Option & { min: number; max: number })[] = [
  { id: "80", label: "80 to 100", min: 80, max: 101 },
  { id: "65", label: "65 to 79", min: 65, max: 80 },
  { id: "50", label: "50 to 64", min: 50, max: 65 },
  { id: "0", label: "Below 50", min: 0, max: 50 },
];

export interface CandidateFilterValue {
  q: string;
  sources: string[];
  gender: "all" | "Male" | "Female";
  salary: string[];
  ages: string[];
  scores: string[];
}
export const EMPTY_FILTERS: CandidateFilterValue = {
  q: "",
  sources: [],
  gender: "all",
  salary: [],
  ages: [],
  scores: [],
};

const inRanges = (v: number, ids: string[], ranges: { id: string; min: number; max: number }[]) =>
  !ids.length || ranges.some((r) => ids.includes(r.id) && v >= r.min && v < r.max);

export function filterCandidates(rows: CandidateRow[], f: CandidateFilterValue) {
  const needle = f.q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, "");
  return rows.filter(
    (c) =>
      (!needle ||
        `${c.name} ${c.email}`.toLowerCase().includes(needle) ||
        (digits.length >= 3 && c.phone.replace(/\D/g, "").includes(digits))) &&
      (!f.sources.length || f.sources.includes(c.source)) &&
      (f.gender === "all" || c.gender === f.gender) &&
      inRanges(c.expectedSalary, f.salary, SALARY_RANGES) &&
      inRanges(age(c.birthDate), f.ages, AGE_RANGES) &&
      (c.ai.status === "pending" ? !f.scores.length : inRanges(c.ai.score, f.scores, SCORE_RANGES)),
  );
}

const TRIGGER =
  "h-10 rounded-lg border-0 bg-transparent px-3 text-sm shadow-none hover:bg-muted/60 focus-visible:ring-0";

function Divider() {
  return <div className="hidden h-6 w-px shrink-0 bg-border lg:block" aria-hidden />;
}

function MultiFilter({
  label,
  hint,
  options,
  selected,
  onChange,
  className,
}: {
  label: string;
  hint?: string;
  options: Option[];
  selected: string[];
  onChange: (next: string[]) => void;
  className?: string;
}) {
  const picked = options.filter((o) => selected.includes(o.id));
  const summary = picked.length
    ? picked.length === 1
      ? picked[0]!.label
      : `${picked[0]!.label} +${picked.length - 1}`
    : null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            TRIGGER,
            "group flex items-center justify-between gap-2 whitespace-nowrap focus-visible:outline-none",
            className,
          )}
        >
          <span className={cn("truncate", !summary && "text-muted-foreground")}>
            {summary ?? label}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50 transition-transform group-data-[state=open]:rotate-180" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuLabel className="flex items-baseline justify-between gap-3 font-normal">
          <span className="text-sm font-medium">{label}</span>
          {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map((o) => (
          <DropdownMenuCheckboxItem
            key={o.id}
            checked={selected.includes(o.id)}
            onCheckedChange={(on) =>
              onChange(on ? [...selected, o.id] : selected.filter((s) => s !== o.id))
            }
            onSelect={(e) => e.preventDefault()}
          >
            {o.label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <button
          type="button"
          disabled={!selected.length}
          onClick={() => onChange([])}
          className="w-full rounded-sm px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
        >
          Clear selection
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One-bar filter: search, then narrow by source, gender, expected salary, age and AI score. */
export function CandidateFilterBar({
  value,
  onChange,
  sources,
}: {
  value: CandidateFilterValue;
  onChange: (v: CandidateFilterValue) => void;
  sources: CandidateSource[];
}) {
  const patch = (p: Partial<CandidateFilterValue>) => onChange({ ...value, ...p });
  const active =
    !!value.q ||
    value.sources.length + value.salary.length + value.ages.length + value.scores.length > 0 ||
    value.gender !== "all";
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-card p-1.5 shadow-[0_1px_2px_rgba(58,18,54,0.04)] lg:flex-row lg:items-center">
      <label className="relative flex min-w-0 flex-1 items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
        <input
          value={value.q}
          onChange={(e) => patch({ q: e.target.value })}
          placeholder="Search name, email or phone"
          aria-label="Search candidates"
          className="h-10 w-full rounded-lg bg-transparent pl-9 pr-3 text-sm placeholder:text-muted-foreground focus-visible:bg-muted/40 focus-visible:outline-none"
        />
      </label>
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:flex lg:items-center">
        <Divider />
        <MultiFilter
          label="Source"
          options={sources.map((s) => ({ id: s, label: SOURCE_LABEL[s] }))}
          selected={value.sources}
          onChange={(sources) => patch({ sources })}
          className="lg:w-[150px]"
        />
        <Divider />
        <Select
          value={value.gender}
          onValueChange={(v) => patch({ gender: v as CandidateFilterValue["gender"] })}
        >
          <SelectTrigger className={cn(TRIGGER, "lg:w-[130px]")} aria-label="Gender">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All genders</SelectItem>
            <SelectItem value="Female">Female</SelectItem>
            <SelectItem value="Male">Male</SelectItem>
          </SelectContent>
        </Select>
        <Divider />
        <MultiFilter
          label="Expected salary"
          hint="Per month"
          options={SALARY_RANGES}
          selected={value.salary}
          onChange={(salary) => patch({ salary })}
          className="lg:w-[160px]"
        />
        <Divider />
        <MultiFilter
          label="Age"
          hint="Years"
          options={AGE_RANGES}
          selected={value.ages}
          onChange={(ages) => patch({ ages })}
          className="lg:w-[120px]"
        />
        <Divider />
        <MultiFilter
          label="AI score"
          hint="Out of 100"
          options={SCORE_RANGES}
          selected={value.scores}
          onChange={(scores) => patch({ scores })}
          className="lg:w-[120px]"
        />
        {active ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-10 text-muted-foreground"
            onClick={() => onChange(EMPTY_FILTERS)}
          >
            <X /> Clear
          </Button>
        ) : null}
      </div>
    </div>
  );
}

// ── Candidate card ────────────────────────────────────────────────────────
const BANDS = [
  { band: "bg-secondary", text: "text-plum" },
  { band: "bg-magenta-soft", text: "text-primary" },
  { band: "bg-amber-soft", text: "text-plum-700" },
];

export function CandidateCard({
  c,
  onOpen,
  selected,
  selecting,
  onSelect,
  dragging,
  onDragStart,
  onDragEnd,
}: {
  c: CandidateRow;
  onOpen: () => void;
  selected?: boolean;
  selecting?: boolean;
  onSelect?: (on: boolean) => void;
  dragging?: boolean;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}) {
  const tint = BANDS[c.hue % BANDS.length]!;
  const s = statusLine(c);
  const closed = c.stage === "rejected" || c.stage === "withdrawn";
  return (
    <article
      draggable={!!onDragStart}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", c.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStart?.();
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
      }}
      tabIndex={0}
      aria-label={`Open ${c.name}`}
      className={cn(
        "group flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgba(58,18,54,0.05)] transition hover:border-primary/40 hover:shadow-[0_4px_14px_rgba(58,18,54,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected && "border-primary ring-1 ring-primary/40",
        dragging && "opacity-50",
        closed && "opacity-80",
      )}
    >
      <div className={cn("relative flex h-[76px] items-center justify-center", tint.band)}>
        <span
          className={cn(
            "flex h-14 w-14 items-center justify-center rounded-full border-2 border-white bg-white/70 text-lg font-bold",
            tint.text,
          )}
          aria-hidden
        >
          {initials(c.name)}
        </span>
        {onSelect ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "absolute left-2.5 top-2.5",
              !selected && !selecting && "opacity-0 group-hover:opacity-100",
            )}
          >
            <Checkbox
              checked={!!selected}
              onCheckedChange={(v) => onSelect(!!v)}
              aria-label={`Select ${c.name}`}
              className="bg-card"
            />
          </div>
        ) : null}
        {!c.opened && !closed ? (
          <span className="absolute left-2.5 bottom-2.5 rounded-full bg-primary px-1.5 py-px text-[10px] font-semibold text-primary-foreground">
            New
          </span>
        ) : null}
        <ScoreBadge
          score={c.ai.score}
          pending={c.ai.status === "pending"}
          className="absolute right-2.5 top-2.5 bg-card shadow-sm"
        />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-3.5 pb-3 pt-2.5 text-[13px]">
        <p className="truncate text-sm font-semibold leading-tight">{c.name}</p>
        <p className="flex min-w-0 items-center text-xs text-muted-foreground">
          <SourceBadge source={c.source} />
          <span className="truncate">, {c.area}</span>
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
          <dt className="text-muted-foreground">Current</dt>
          <dd className="text-right tabular">{c.currentSalary ? idr(c.currentSalary) : "-"}</dd>
          <dt className="text-muted-foreground">Expected</dt>
          <dd className="text-right font-medium tabular">{idr(c.expectedSalary)}</dd>
        </dl>
        <div>
          {c.employment === "employed" ? (
            <StatusBadge tone="neutral" dot={false}>
              Employed
            </StatusBadge>
          ) : (
            <StatusBadge tone="plum" dot={false}>
              Open to work
            </StatusBadge>
          )}
        </div>
        <p className="text-xs">
          <span className="text-muted-foreground">Expected join </span>
          {fmtDate(c.expectedJoin)}
        </p>
        <p className="text-xs text-muted-foreground">Applied {fmtDate(c.appliedAt)}</p>
        {s ? (
          <p
            className={cn(
              "mt-auto flex items-start gap-1.5 border-t pt-2 text-xs leading-snug",
              s.tone ?? "text-muted-foreground",
            )}
          >
            {s.waiting ? <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin" /> : null}
            <span>{s.text}</span>
          </p>
        ) : null}
      </div>
    </article>
  );
}

// ── Progress: stacked stage sections ──────────────────────────────────────
const MOVE_TARGETS: Stage[] = ACTIVE_STAGES.filter((s) => s !== "onboarding");

export function ProgressBoard({
  job,
  candidates,
  onOpen,
}: {
  job: Job;
  candidates: CandidateRow[];
  onOpen: (id: string) => void;
}) {
  const session = useSession();
  const canManage = session.role.key !== "manager";
  const [filters, setFilters] = useState<CandidateFilterValue>(EMPTY_FILTERS);
  const [showClosed, setShowClosed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [rejecting, setRejecting] = useState<CandidateRow[] | null>(null);
  const move = useMutation(moveCandidates);

  const sources = useMemo(
    () =>
      (Object.keys(SOURCE_LABEL) as CandidateSource[]).filter((s) =>
        candidates.some((c) => c.source === s),
      ),
    [candidates],
  );
  const filtered = useMemo(() => filterCandidates(candidates, filters), [candidates, filters]);
  const inStage = (s: Stage) =>
    filtered
      .filter((c) => c.stage === s)
      .sort((a, b) =>
        s === "sourced" || s === "shortlisted"
          ? Number(b.ai.status === "pending") - Number(a.ai.status === "pending") ||
            b.ai.score - a.ai.score
          : b.stageChangedAt.localeCompare(a.stageChangedAt),
      );
  const closed = filtered
    .filter((c) => c.stage === "rejected" || c.stage === "withdrawn")
    .sort((a, b) => b.stageChangedAt.localeCompare(a.stageChangedAt));

  const selectedRows = candidates.filter((c) => selected.has(c.id));
  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const doMove = async (ids: string[], stage: Stage) => {
    try {
      const n = await move.run(ids, stage, session.employee.id);
      toast.success(
        n > 1
          ? `${n} candidates moved to ${STAGE_LABEL[stage]}`
          : `${candidates.find((c) => c.id === ids[0])?.name ?? "Candidate"} moved to ${STAGE_LABEL[stage]}`,
      );
      setSelected(new Set());
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const onDrop = (stage: Stage) => {
    const id = dragId;
    setDragId(null);
    setOver(null);
    if (!id) return;
    const c = candidates.find((x) => x.id === id);
    if (!c || c.stage === stage) return;
    if (stage === "rejected") return setRejecting([c]);
    void doMove([id], stage);
  };

  const card = (c: CandidateRow) => (
    <CandidateCard
      key={c.id}
      c={c}
      onOpen={() => onOpen(c.id)}
      selected={selected.has(c.id)}
      selecting={selected.size > 0}
      onSelect={canManage && c.stage !== "onboarding" ? (on) => toggle(c.id, on) : undefined}
      dragging={dragId === c.id}
      onDragStart={canManage && c.stage !== "onboarding" ? () => setDragId(c.id) : undefined}
      onDragEnd={() => {
        setDragId(null);
        setOver(null);
      }}
    />
  );

  const dropProps = (stage: Stage) =>
    canManage
      ? {
          onDragOver: (e: DragEvent) => {
            if (!dragId) return;
            e.preventDefault();
            setOver(stage);
          },
          onDragLeave: () => setOver((s) => (s === stage ? null : s)),
          onDrop: () => onDrop(stage),
        }
      : {};

  return (
    <div className="space-y-3">
      <CandidateFilterBar value={filters} onChange={setFilters} sources={sources} />
      {filtered.length !== candidates.length ? (
        <p className="px-1 text-xs text-muted-foreground">
          Showing {filtered.length} of {candidates.length} candidates
        </p>
      ) : null}

      {selectedRows.length ? (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-magenta-soft px-3 py-2 text-sm shadow-sm">
          <span className="font-medium text-primary">{selectedRows.length} selected</span>
          <Select value="" onValueChange={(v) => void doMove([...selected], v as Stage)}>
            <SelectTrigger className="h-8 w-48 bg-card">
              <SelectValue placeholder="Move to stage" />
            </SelectTrigger>
            <SelectContent>
              {MOVE_TARGETS.map((s) => (
                <SelectItem key={s} value={s}>
                  {STAGE_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            className="bg-card text-danger hover:text-danger"
            onClick={() => setRejecting(selectedRows)}
          >
            <XCircle /> Reject
          </Button>
          {move.pending ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : null}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => setSelected(new Set())}
          >
            <X /> Clear
          </Button>
        </div>
      ) : null}

      {ACTIVE_STAGES.map((stage) => {
        const items = inStage(stage);
        return (
          <section
            key={stage}
            {...dropProps(stage)}
            className={cn(
              "rounded-xl border bg-card p-3 shadow-[0_1px_2px_rgba(58,18,54,0.04)] transition-colors sm:p-4",
              over === stage && dragId && "border-primary/50 bg-magenta-soft/40",
            )}
          >
            <header className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold">{STAGE_LABEL[stage]}</h3>
                {stage === "assessment" || stage === "assessment-review" ? (
                  <p className="truncate text-xs text-muted-foreground">{job.assessment.name}</p>
                ) : null}
              </div>
              <span className="min-w-7 rounded-full border bg-muted/60 px-2 py-0.5 text-center text-xs font-semibold tabular">
                {items.length}
              </span>
            </header>
            {items.length ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(208px,1fr))] gap-3">
                {items.map(card)}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed bg-muted/30 py-5 text-center text-xs text-muted-foreground">
                {dragId ? "Drop here to move" : "No candidates"}
              </div>
            )}
          </section>
        );
      })}

      <section
        {...dropProps("rejected")}
        className={cn(
          "rounded-xl border border-dashed bg-muted/30 p-3 transition-colors sm:p-4",
          over === "rejected" && dragId && "border-danger/50 bg-danger-soft/50",
        )}
      >
        <button
          type="button"
          onClick={() => setShowClosed((v) => !v)}
          aria-expanded={showClosed}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <ChevronDown
              className={cn("h-4 w-4 transition-transform", !showClosed && "-rotate-90")}
            />
            Rejected and withdrawn
          </span>
          <span className="min-w-7 rounded-full border bg-card px-2 py-0.5 text-center text-xs font-semibold tabular">
            {closed.length}
          </span>
        </button>
        {showClosed ? (
          closed.length ? (
            <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(208px,1fr))] gap-3">
              {closed.map(card)}
            </div>
          ) : (
            <p className="mt-3 text-center text-xs text-muted-foreground">No candidates</p>
          )
        ) : null}
      </section>

      <RejectDialog
        open={!!rejecting}
        onOpenChange={(v) => !v && setRejecting(null)}
        candidates={rejecting ?? []}
        job={job}
        onDone={() => setSelected(new Set())}
      />
    </div>
  );
}
