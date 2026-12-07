import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChevronRight,
  Loader2,
  Lock,
  Megaphone,
  MoreHorizontal,
  RefreshCw,
} from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useApi, useMutation } from "@/lib/use-api";
import { fmtDate, fmtRelative } from "@/lib/format";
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
import { mppLine } from "@/lib/api/recruitment-status";
import {
  AdStatusBadge,
  SourceIcon,
  needsHr,
  useRecruitmentLive,
} from "@/components/recruitment/shared";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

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
              <Link to="/recruitment">All recruitments</Link>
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

  const runSyncDb = async () => {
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
      toast.error("Couldn't sync SBP Database", { description: (e as Error).message });
    }
  };
  const runSyncJobStreet = async () => {
    try {
      const res = await sync.run(r.id);
      toast.success(
        res.added ? `Added ${plural(res.added, "candidate")} from JobStreet` : "Already up to date",
        {
          description: res.added
            ? `Analyzing ${plural(res.added, "CV")} in the background. Anyone scoring 70 or above is shortlisted.`
            : "No new JobStreet applicants for this role.",
        },
      );
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const todo = all.filter(needsHr).length;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-2 text-muted-foreground hover:text-foreground"
          >
            <Link to="/recruitment" search={{ role: r.positionId }}>
              <ArrowLeft /> All recruitments
            </Link>
          </Button>
          {!r.closed ? (
            <div className="flex items-center gap-2">
              {jobstreet ? (
                <Button variant="outline" disabled={sync.pending} onClick={runSyncJobStreet}>
                  {sync.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Sync JobStreet applicants
                </Button>
              ) : database ? (
                <Button variant="outline" disabled={syncDb.pending} onClick={runSyncDb}>
                  {syncDb.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Sync SBP Database
                </Button>
              ) : null}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="More actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {jobstreet && database ? (
                    <DropdownMenuItem disabled={syncDb.pending} onSelect={() => void runSyncDb()}>
                      <RefreshCw /> Sync SBP Database
                    </DropdownMenuItem>
                  ) : null}
                  {jobstreet ? (
                    <DropdownMenuItem onSelect={() => setSourcingOpen(true)}>
                      <Megaphone /> View JobStreet ad
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-danger focus:text-danger"
                    onSelect={() => setCloseOpen(true)}
                  >
                    <Lock /> Close recruitment
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => jobstreet && setSourcingOpen(true)}
          className={cn(
            "flex w-full flex-col gap-4 rounded-xl border bg-card p-5 text-left sm:flex-row sm:items-center sm:justify-between",
            jobstreet
              ? "cursor-pointer transition-colors hover:border-primary/40"
              : "cursor-default",
          )}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold leading-tight tracking-[-0.02em]">{r.role}</h1>
              {r.closed ? <StatusBadge tone="neutral">Closed</StatusBadge> : null}
            </div>
            <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
              <span>
                {r.entityName}, {r.branchName}
              </span>
              <span>
                Opened {fmtDate(r.createdAt)}
                {r.closed ? `, closed ${fmtDate(r.closedAt ?? r.createdAt)}` : ""}
              </span>
              {mppLine(r) ? <span>{mppLine(r)}</span> : null}
            </p>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm">
              {sources.map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <SourceIcon source={s} />
                  {SOURCE_LABEL[s]}
                </span>
              ))}
              {database ? (
                <span className="text-xs text-muted-foreground">
                  {r.lastDatabaseSyncAt
                    ? `SBP Database synced ${lowerFirst(fmtRelative(r.lastDatabaseSyncAt))}`
                    : "SBP Database not synced yet"}
                </span>
              ) : null}
            </p>
          </div>
          {jobstreet ? (
            <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-2">
              <AdStatusBadge ad={r.ad} />
              <span className="inline-flex items-center gap-0.5 text-sm font-medium text-primary">
                {r.ad.status === "awaiting-approval" ? "Review the ad" : "Ad and stats"}
                <ChevronRight className="h-4 w-4" />
              </span>
            </div>
          ) : null}
        </button>
      </div>

      <section className="space-y-4">
        <CandidateFilters
          value={filters}
          onChange={setFilters}
          sources={sources}
          todoCount={todo}
          resultCount={visible.length}
          totalCount={all.length}
        />
        {cands.loading && !cands.data ? (
          <LoadingBlock label="Loading candidates" />
        ) : (
          <ProgressBoard candidates={visible} onOpen={(c) => setCandidate(c.id)} />
        )}
      </section>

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
