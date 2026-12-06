import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Columns3, List, Loader2, Search, X, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmptyState, Segmented } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { fmtRelative } from "@/lib/format";
import {
  moveCandidates,
  STAGE_LABEL,
  type CandidateRow,
  type Job,
  type Stage,
} from "@/lib/api/recruitment";
import { ScoreBadge, SOURCE_LABEL, SourceBadge, StageBadge, fmtSlot, relLower } from "./shared";
import { RejectDialog } from "./candidate-dialogs";

const LANES: Stage[] = [
  "applied",
  "screening",
  "assessment",
  "interview-hr",
  "interview-user",
  "offer",
  "hired",
];
const MOVE_TARGETS: Stage[] = [
  "applied",
  "screening",
  "assessment",
  "interview-hr",
  "interview-user",
  "offer",
];

export function statusLine(
  c: CandidateRow,
): { text: string; spin?: boolean; tone?: string } | null {
  if (c.ai.status === "pending")
    return { text: "AI screening in progress", spin: true, tone: "text-plum" };
  switch (c.stage) {
    case "applied":
      return { text: `Applied ${relLower(c.appliedAt)}` };
    case "screening":
      return { text: c.ai.score >= 75 ? "Shortlisted by AI" : "Shortlisted", tone: "text-plum" };
    case "assessment": {
      const a = c.assessment;
      if (!a) return { text: "Assessment not sent", tone: "text-warning" };
      if (a.status === "invited")
        return {
          text: `Invited, due ${fmtRelative(a.dueAt) === "Just now" ? "now" : new Date(a.dueAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`,
        };
      if (a.status === "in-progress") return { text: "Taking the assessment", spin: true };
      if (a.status === "completed")
        return {
          text: `Scored ${a.score}/100, ready for review`,
          tone: (a.score ?? 0) >= 65 ? "text-success" : "text-danger",
        };
      return { text: "Assessment expired", tone: "text-danger" };
    }
    case "interview-hr":
    case "interview-user": {
      const iv = c.nextInterview;
      if (!iv) return { text: "Interview done, decide next step", tone: "text-success" };
      if (iv.status === "awaiting-booking")
        return { text: "Waiting for the candidate to pick a slot", spin: true };
      return { text: fmtSlot(iv.startsAt!), tone: "text-info" };
    }
    case "offer": {
      const o = c.offer;
      if (!o) return { text: "Offer not created", tone: "text-warning" };
      const m: Record<string, { text: string; spin?: boolean; tone?: string }> = {
        drafting: { text: "AI is drafting the offer", spin: true },
        draft: { text: "Offer draft ready", tone: "text-warning" },
        "pending-approval": { text: "Offer in approval", spin: true },
        approved: { text: "Approved, ready to send", tone: "text-success" },
        sent: { text: "Waiting for signature", spin: true },
        viewed: { text: "Offer opened, not signed yet", spin: true },
        signed: { text: "Signed, mark as hired", tone: "text-success" },
        rejected: { text: "Offer returned for revision", tone: "text-danger" },
        declined: { text: "Offer declined", tone: "text-danger" },
      };
      return m[o.status] ?? null;
    }
    case "hired":
      return {
        text: c.hired
          ? `Joins ${new Date(c.hired.joinDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
          : "Hired",
        tone: "text-success",
      };
    case "rejected":
      return {
        text: c.rejection?.byAi
          ? `Auto-rejected, score ${c.ai.score}`
          : (c.rejection?.reason ?? "Rejected"),
        tone: "text-danger",
      };
    case "withdrawn":
      return { text: c.withdrawnReason ?? "Withdrawn" };
  }
}

export function PipelineBoard({
  job,
  candidates,
  onOpen,
}: {
  job: Job;
  candidates: CandidateRow[];
  onOpen: (id: string) => void;
}) {
  const session = useSession();
  const [view, setView] = useState<"board" | "table">("board");
  const [q, setQ] = useState("");
  const [source, setSource] = useState("all");
  const [minScore, setMinScore] = useState("0");
  const [showClosed, setShowClosed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [overLane, setOverLane] = useState<Stage | null>(null);
  const [rejecting, setRejecting] = useState<CandidateRow[] | null>(null);
  const [bulkTarget, setBulkTarget] = useState<string>("");
  const move = useMutation(moveCandidates);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return candidates.filter(
      (c) =>
        (!needle ||
          `${c.name} ${c.email} ${c.area} ${c.history[0]?.company ?? ""}`
            .toLowerCase()
            .includes(needle)) &&
        (source === "all" || c.source === source) &&
        (c.ai.status === "pending" || c.ai.score >= Number(minScore)),
    );
  }, [candidates, q, source, minScore]);

  const lanes = showClosed ? ([...LANES, "rejected", "withdrawn"] as Stage[]) : LANES;
  const byLane = (s: Stage) =>
    filtered
      .filter((c) => c.stage === s)
      .sort((a, b) =>
        s === "applied" || s === "screening"
          ? Number(b.ai.status === "pending") - Number(a.ai.status === "pending") ||
            b.ai.score - a.ai.score
          : b.stageChangedAt.localeCompare(a.stageChangedAt),
      );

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
      setBulkTarget("");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const onDrop = (stage: Stage) => {
    const id = dragId;
    setDragId(null);
    setOverLane(null);
    if (!id) return;
    const c = candidates.find((x) => x.id === id);
    if (!c || c.stage === stage) return;
    if (stage === "rejected") return setRejecting([c]);
    if (stage === "withdrawn")
      return toast.error("Open the candidate to mark them as withdrawn with a reason.");
    void doMove([id], stage);
  };

  const columns: Column<CandidateRow>[] = [
    {
      key: "name",
      header: "Candidate",
      sort: (r) => r.name,
      cell: (r) => (
        <div className="flex min-w-[12rem] items-center gap-2.5">
          <PersonAvatar name={r.name} hue={r.hue} size={30} />
          <div className="min-w-0 leading-tight">
            <p className="flex items-center gap-1.5 truncate font-medium">
              {r.name}
              {!r.opened ? (
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-label="New" />
              ) : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {r.history[0] ? `${r.history[0].role}, ${r.history[0].company}` : "Fresh graduate"}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "score",
      header: "AI match",
      sort: (r) => r.ai.score,
      cell: (r) => <ScoreBadge score={r.ai.score} pending={r.ai.status === "pending"} />,
    },
    {
      key: "stage",
      header: "Stage",
      sort: (r) => LANES.indexOf(r.stage),
      csv: (r) => STAGE_LABEL[r.stage],
      cell: (r) => <StageBadge stage={r.stage} />,
    },
    {
      key: "source",
      header: "Source",
      hideOnMobile: true,
      sort: (r) => SOURCE_LABEL[r.source],
      cell: (r) => <SourceBadge source={r.source} />,
    },
    {
      key: "area",
      header: "Domicile",
      hideOnMobile: true,
      sort: (r) => r.commuteMin,
      cell: (r) => (
        <span className="text-sm">
          {r.area} <span className="text-xs text-muted-foreground">({r.commuteMin} min)</span>
        </span>
      ),
    },
    {
      key: "applied",
      header: "Applied",
      sort: (r) => r.appliedAt,
      cell: (r) => (
        <span className="text-sm text-muted-foreground">{fmtRelative(r.appliedAt)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      hideOnMobile: true,
      cell: (r) => {
        const s = statusLine(r);
        return s ? (
          <span className={cn("text-xs", s.tone ?? "text-muted-foreground")}>{s.text}</span>
        ) : null;
      },
    },
  ];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search candidates"
            className="h-9 pl-8"
          />
        </div>
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger className="h-9 w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sources</SelectItem>
            {Object.entries(SOURCE_LABEL).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={minScore} onValueChange={setMinScore}>
          <SelectTrigger className="h-9 w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">Any AI score</SelectItem>
            <SelectItem value="50">Score 50+</SelectItem>
            <SelectItem value="65">Score 65+</SelectItem>
            <SelectItem value="80">Score 80+</SelectItem>
          </SelectContent>
        </Select>
        {view === "board" ? (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={showClosed} onCheckedChange={setShowClosed} />
            Rejected and withdrawn
          </label>
        ) : null}
        <div className="ml-auto">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              {
                value: "board",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Columns3 className="h-4 w-4" />
                    Board
                  </span>
                ),
              },
              {
                value: "table",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <List className="h-4 w-4" />
                    Table
                  </span>
                ),
              },
            ]}
          />
        </div>
      </div>

      {view === "board" ? (
        <>
          {selectedRows.length ? (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-magenta-soft/50 px-3 py-2 text-sm">
              <span className="font-medium text-primary">{selectedRows.length} selected</span>
              <Select
                value={bulkTarget}
                onValueChange={(v) =>
                  void doMove(
                    selectedRows.map((c) => c.id),
                    v as Stage,
                  )
                }
              >
                <SelectTrigger className="h-8 w-44 bg-card">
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
          {candidates.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                icon={Search}
                title="No applicants yet"
                description={
                  job.status === "draft"
                    ? "Publish the job to start receiving applicants."
                    : "Applicants from JobStreet, the career page and referrals land here and are screened by AI."
                }
              />
            </div>
          ) : (
            <div className="scrollbar-thin -mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
              {lanes.map((stage) => {
                const items = byLane(stage);
                return (
                  <section
                    key={stage}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setOverLane(stage);
                    }}
                    onDragLeave={() => setOverLane((s) => (s === stage ? null : s))}
                    onDrop={() => onDrop(stage)}
                    className={cn(
                      "flex w-[264px] shrink-0 flex-col rounded-xl border bg-muted/50 transition-colors",
                      overLane === stage && dragId && "border-primary/50 bg-magenta-soft/40",
                      (stage === "rejected" || stage === "withdrawn") && "bg-muted/30",
                    )}
                  >
                    <header className="flex items-center justify-between px-3 pb-2 pt-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-sm font-semibold">
                          {STAGE_LABEL[stage]}
                          <span className="rounded-full bg-card px-1.5 text-xs font-medium text-muted-foreground tabular">
                            {items.length}
                          </span>
                        </p>
                        {stage === "assessment" ? (
                          <p className="truncate text-[11px] text-muted-foreground">
                            {job.assessment.name}
                          </p>
                        ) : null}
                      </div>
                      {items.length && stage !== "hired" ? (
                        <Checkbox
                          aria-label={`Select all in ${STAGE_LABEL[stage]}`}
                          checked={
                            items.every((c) => selected.has(c.id))
                              ? true
                              : items.some((c) => selected.has(c.id))
                                ? "indeterminate"
                                : false
                          }
                          onCheckedChange={(v) => items.forEach((c) => toggle(c.id, !!v))}
                        />
                      ) : null}
                    </header>
                    <div className="flex max-h-[calc(100vh-330px)] min-h-[120px] flex-col gap-2 overflow-y-auto px-2 pb-2">
                      {items.map((c) => {
                        const s = statusLine(c);
                        const sel = selected.has(c.id);
                        return (
                          <article
                            key={c.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData("text/plain", c.id);
                              e.dataTransfer.effectAllowed = "move";
                              setDragId(c.id);
                            }}
                            onDragEnd={() => {
                              setDragId(null);
                              setOverLane(null);
                            }}
                            onClick={() => onOpen(c.id)}
                            className={cn(
                              "group cursor-pointer rounded-lg border bg-card p-2.5 shadow-[0_1px_2px_rgba(58,18,54,0.05)] transition hover:border-primary/40",
                              sel && "border-primary ring-1 ring-primary/40",
                              dragId === c.id && "opacity-50",
                              (c.stage === "rejected" || c.stage === "withdrawn") && "opacity-75",
                            )}
                          >
                            <div className="flex items-start gap-2">
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={cn(
                                  "pt-0.5",
                                  !sel && !selected.size && "hidden group-hover:block",
                                )}
                              >
                                <Checkbox
                                  checked={sel}
                                  onCheckedChange={(v) => toggle(c.id, !!v)}
                                  aria-label={`Select ${c.name}`}
                                />
                              </div>
                              <PersonAvatar
                                name={c.name}
                                hue={c.hue}
                                size={28}
                                className={cn(!sel && !selected.size && "group-hover:hidden")}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="flex items-center gap-1.5 truncate text-sm font-semibold leading-tight">
                                  <span className="truncate">{c.name}</span>
                                  {!c.opened ? (
                                    <span
                                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                                      aria-label="New"
                                    />
                                  ) : null}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {c.history[0]
                                    ? `${c.yearsExperience} yr${c.yearsExperience === 1 ? "" : "s"}, ${c.history[0].role}`
                                    : "Fresh graduate"}
                                </p>
                              </div>
                              <ScoreBadge
                                score={c.ai.score}
                                pending={c.ai.status === "pending"}
                                className="shrink-0"
                              />
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <SourceBadge source={c.source} compact />
                              <span className="truncate text-[11px] text-muted-foreground">
                                {c.area}
                              </span>
                            </div>
                            {s ? (
                              <p
                                className={cn(
                                  "mt-1.5 flex items-center gap-1 truncate border-t pt-1.5 text-[11px]",
                                  s.tone ?? "text-muted-foreground",
                                )}
                              >
                                {s.spin ? (
                                  <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                                ) : null}
                                <span className="truncate">{s.text}</span>
                              </p>
                            ) : null}
                          </article>
                        );
                      })}
                      {!items.length ? (
                        <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                          {dragId ? "Drop here" : "No candidates"}
                        </p>
                      ) : null}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-xl border bg-card">
          <DataTable
            rows={filtered}
            columns={columns}
            rowKey={(r) => r.id}
            onRowClick={(r) => onOpen(r.id)}
            selectable
            exportName={`${job.code}-candidates`}
            initialSort={{ key: "score", dir: "desc" }}
            emptyTitle="No candidates match"
            bulkActions={(rows, clear) => (
              <>
                <Select
                  value=""
                  onValueChange={async (v) => {
                    await doMove(
                      rows.map((r) => r.id),
                      v as Stage,
                    );
                    clear();
                  }}
                >
                  <SelectTrigger className="h-8 w-44 bg-card">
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
                  onClick={() => setRejecting(rows)}
                >
                  <XCircle /> Reject
                </Button>
              </>
            )}
          />
        </div>
      )}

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
