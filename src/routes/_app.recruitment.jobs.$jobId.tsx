import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowLeft, ChevronRight, Loader2, Lock, RefreshCw } from "lucide-react";
import { EmptyState, LoadingBlock } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useApi, useMutation } from "@/lib/use-api";
import { fmtDate, fmtDateTime } from "@/lib/format";
import {
  closeRecruitment,
  getRecruitment,
  listCandidates,
  SOURCE_LABEL,
  syncApplicants,
  syncDatabase,
} from "@/lib/api/recruitment";
import { ProgressBoard } from "@/components/recruitment/progress-board";
import {
  CandidateFilters,
  EMPTY_FILTERS,
  filterCandidates,
  type CandidateFilterValue,
} from "@/components/recruitment/filters";
import { SourcingSheet } from "@/components/recruitment/sourcing-sheet";
import { CandidateDialog } from "@/components/recruitment/candidate-dialog";
import { AdStatusBadge, SourceIcon, useRecruitmentLive } from "@/components/recruitment/shared";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const Route = createFileRoute("/_app/recruitment/jobs/$jobId")({
  validateSearch: (s: Record<string, unknown>): { candidate?: string } => ({
    candidate: typeof s.candidate === "string" ? s.candidate : undefined,
  }),
  component: Page,
});

function Page() {
  const { jobId } = Route.useParams();
  const { candidate } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  useRecruitmentLive();
  const rec = useApi(() => getRecruitment(jobId), [jobId]);
  const cands = useApi(() => listCandidates(jobId), [jobId]);
  const [filters, setFilters] = useState<CandidateFilterValue>(EMPTY_FILTERS);
  const [sourcingOpen, setSourcingOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const sync = useMutation(syncApplicants);
  const syncDb = useMutation(syncDatabase);
  const close = useMutation(closeRecruitment);

  const all = useMemo(() => cands.data ?? [], [cands.data]);
  const visible = useMemo(() => filterCandidates(all, filters), [all, filters]);
  const selected = candidate ? (all.find((c) => c.id === candidate) ?? null) : null;

  if (rec.error)
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          title="Recruitment not found"
          description="It may have been removed, or the link is outdated."
          action={
            <Button asChild variant="outline">
              <Link to="/recruitment">Back to open recruitment</Link>
            </Button>
          }
        />
      </div>
    );
  if (!rec.data) return <LoadingBlock label="Loading recruitment" />;
  const r = rec.data;
  const sources = r.sources;
  const jobstreet = r.platforms.includes("jobstreet");
  const database = r.platforms.includes("database");

  const setCandidate = (id: string | undefined) =>
    navigate({ search: (prev) => ({ ...prev, candidate: id }), replace: true });

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-2 text-muted-foreground hover:text-foreground"
          >
            <Link to="/recruitment" search={{ role: r.positionId }}>
              <ArrowLeft /> Back to open recruitment
            </Link>
          </Button>
          {!r.closed ? (
            <div className="flex flex-wrap items-center gap-2">
              {database ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={syncDb.pending}
                  onClick={async () => {
                    try {
                      const res = await syncDb.run(r.id);
                      toast.success(
                        res.added
                          ? `Added ${plural(res.added, "candidate")} from SBP Database`
                          : "Already up to date",
                        {
                          description: res.added
                            ? res.analyzing
                              ? `Analyzing ${plural(res.analyzing, "CV")} in the background…`
                              : "No CVs on file yet. A first-contact email went out to each of them."
                            : "No new SBP Database matches for this role.",
                        },
                      );
                    } catch (e) {
                      toast.error("Couldn't sync SBP Database", {
                        description: (e as Error).message,
                      });
                    }
                  }}
                >
                  {syncDb.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Sync SBP Database
                </Button>
              ) : null}
              {jobstreet ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={sync.pending}
                  onClick={async () => {
                    try {
                      const res = await sync.run(r.id);
                      toast.success(
                        res.added
                          ? `Added ${plural(res.added, "candidate")} from JobStreet`
                          : "Already up to date",
                        {
                          description: res.added
                            ? `Analyzing ${plural(res.added, "CV")} in the background. Scores appear as each one finishes, and anyone at 70 or above is shortlisted.`
                            : "No new JobStreet applicants for this role.",
                        },
                      );
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  {sync.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Sync JobStreet applicants
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                className="text-muted-foreground hover:border-danger/40 hover:text-danger"
                onClick={() => setCloseOpen(true)}
              >
                <Lock /> Close recruitment
              </Button>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => jobstreet && setSourcingOpen(true)}
          className={
            jobstreet
              ? "w-full space-y-2 rounded-xl border bg-card p-5 text-left shadow-[0_1px_2px_rgba(58,18,54,0.04)] transition hover:border-primary/40 hover:shadow-[0_6px_18px_rgba(58,18,54,0.08)]"
              : "w-full cursor-default space-y-2 rounded-xl border bg-card p-5 text-left shadow-[0_1px_2px_rgba(58,18,54,0.04)]"
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-lg font-semibold">{r.role}</div>
            <span className="text-xs text-muted-foreground">
              Opened {fmtDate(r.createdAt)}
              {r.closed ? `, closed ${fmtDate(r.closedAt ?? r.createdAt)}` : ""}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {r.entityName}, {r.branchName}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sources.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-0.5 text-xs"
              >
                <SourceIcon source={s} />
                {SOURCE_LABEL[s]}
              </span>
            ))}
            {r.closed ? <StatusBadge tone="neutral">Closed</StatusBadge> : null}
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {jobstreet ? <AdStatusBadge ad={r.ad} /> : null}
              {database ? (
                <span className="text-xs text-muted-foreground">
                  {r.lastDatabaseSyncAt
                    ? `SBP Database last synced ${fmtDateTime(r.lastDatabaseSyncAt)}`
                    : "SBP Database not synced yet"}
                </span>
              ) : null}
            </div>
            {jobstreet ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                Sourcing <ChevronRight className="h-4 w-4" />
              </span>
            ) : null}
          </div>
        </button>
      </div>

      <div>
        <div className="mb-2 text-sm font-medium text-muted-foreground">Progress</div>
        <div className="mb-3">
          <CandidateFilters
            value={filters}
            onChange={setFilters}
            sources={sources}
            resultCount={visible.length}
            totalCount={all.length}
          />
        </div>
        {cands.loading && !cands.data ? (
          <LoadingBlock label="Loading candidates" />
        ) : (
          <ProgressBoard candidates={visible} onOpen={(c) => setCandidate(c.id)} />
        )}
      </div>

      {jobstreet ? (
        <SourcingSheet rec={r} open={sourcingOpen} onOpenChange={setSourcingOpen} />
      ) : null}
      <CandidateDialog c={selected} rec={r} onClose={() => setCandidate(undefined)} />

      <AlertDialog open={closeOpen} onOpenChange={setCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close the {r.role} recruitment?</AlertDialogTitle>
            <AlertDialogDescription>
              This stops sourcing new candidates
              {jobstreet ? " and takes the JobStreet ad down" : " from the SBP Database"}.
              Candidates already in the pipeline keep moving. It can't be undone, so open a new
              recruitment if you need to hire for this role again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              onClick={async () => {
                try {
                  await close.run(r.id);
                  toast.success("Recruitment closed", {
                    description: "No longer sourcing new candidates.",
                  });
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Close recruitment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
