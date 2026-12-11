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
  syncEcommurz,
  syncLinkedIn,
  syncThreads,
} from "@/lib/api/recruitment";
import { ProgressBoard } from "@/components/recruitment/progress-board";
import {
  CandidateFilters,
  EMPTY_FILTERS,
  filterCandidates,
  type CandidateFilterValue,
} from "@/components/recruitment/filters";
import { SourcingSheet, type PostPlatform } from "@/components/recruitment/sourcing-sheet";
import { CandidateDialog } from "@/components/recruitment/candidate-dialog";
import { mppLine } from "@/lib/api/recruitment-status";
import {
  AdStatusBadge,
  PostStatusBadge,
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
  const [postTab, setPostTab] = useState<PostPlatform | undefined>();
  const [closeOpen, setCloseOpen] = useState(false);
  const sync = useMutation(syncApplicants);
  const syncLi = useMutation(syncLinkedIn);
  const syncTh = useMutation(syncThreads);
  const syncEc = useMutation(syncEcommurz);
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
  const posts = jobstreet || !!r.linkedin || !!r.threads;
  const database = r.platforms.includes("database");
  const ecommurz = r.platforms.includes("ecommurz");
  const openPosts = (p?: PostPlatform) => {
    setPostTab(p);
    setSourcingOpen(true);
  };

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
  /** Pulls new applicants from every job post that's live. */
  const runSyncPosts = async () => {
    const live = {
      jobstreet: jobstreet && r.ad.status === "live",
      linkedin: r.linkedin?.status === "live",
      threads: r.threads?.status === "live",
    };
    if (!live.jobstreet && !live.linkedin && !live.threads) {
      toast.error("No job post is live yet", {
        description: "Applicants arrive once a job post is live.",
      });
      return;
    }
    try {
      const [js, li, th] = await Promise.all([
        live.jobstreet ? sync.run(r.id) : null,
        live.linkedin ? syncLi.run(r.id) : null,
        live.threads ? syncTh.run(r.id) : null,
      ]);
      const parts = [
        js ? `${js.added} from JobStreet` : null,
        li ? `${li.added} from LinkedIn` : null,
        th ? `${th.added} from Threads` : null,
      ].filter(Boolean);
      const added = (js?.added ?? 0) + (li?.added ?? 0) + (th?.added ?? 0);
      toast.success(added ? `Added ${plural(added, "applicant")}` : "Already up to date", {
        description: added
          ? `${parts.join(", ")}. Analyzing CVs in the background. Anyone scoring 70 or above is shortlisted.`
          : "No new applicants for this role.",
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const runSyncEcommurz = async () => {
    try {
      const res = await syncEc.run(r.id);
      toast.success(
        res.added ? `Added ${plural(res.added, "profile")} from Ecommurz` : "Already up to date",
        {
          description: res.added
            ? "Name and LinkedIn profile only. Review them, then shortlist to get a first-contact message."
            : "No new Ecommurz profiles for this role.",
        },
      );
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const syncing = sync.pending || syncLi.pending || syncTh.pending;
  const todo = all.filter(needsHr).length;

  return (
    <div className="space-y-7">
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
              {posts ? (
                <Button variant="outline" disabled={syncing} onClick={runSyncPosts}>
                  {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Sync applicants
                </Button>
              ) : database ? (
                <Button variant="outline" disabled={syncDb.pending} onClick={runSyncDb}>
                  {syncDb.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Sync SBP Database
                </Button>
              ) : ecommurz ? (
                <Button variant="outline" disabled={syncEc.pending} onClick={runSyncEcommurz}>
                  {syncEc.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Sync Ecommurz
                </Button>
              ) : null}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="More actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {posts && database ? (
                    <DropdownMenuItem disabled={syncDb.pending} onSelect={() => void runSyncDb()}>
                      <RefreshCw /> Sync SBP Database
                    </DropdownMenuItem>
                  ) : null}
                  {ecommurz && (posts || database) ? (
                    <DropdownMenuItem
                      disabled={syncEc.pending}
                      onSelect={() => void runSyncEcommurz()}
                    >
                      <RefreshCw /> Sync Ecommurz
                    </DropdownMenuItem>
                  ) : null}
                  {posts ? (
                    <DropdownMenuItem onSelect={() => openPosts()}>
                      <Megaphone /> Job posts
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
          onClick={() => posts && openPosts()}
          className={cn(
            "flex w-full flex-col gap-4 rounded-xl border bg-card p-5 text-left sm:flex-row sm:items-center sm:justify-between",
            posts ? "cursor-pointer transition-colors hover:border-primary/40" : "cursor-default",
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
              {ecommurz && r.lastEcommurzSyncAt ? (
                <span className="text-xs text-muted-foreground">
                  Ecommurz synced {lowerFirst(fmtRelative(r.lastEcommurzSyncAt))}
                </span>
              ) : null}
            </p>
          </div>
          {posts ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
              {jobstreet ? <AdStatusBadge ad={r.ad} /> : null}
              {r.linkedin ? <PostStatusBadge post={r.linkedin} platform="linkedin" /> : null}
              {r.threads ? <PostStatusBadge post={r.threads} platform="threads" /> : null}
              <span className="inline-flex items-center gap-0.5 text-sm font-medium text-primary">
                {r.ad.status === "draft" ||
                r.linkedin?.status === "awaiting-approval" ||
                r.threads?.status === "awaiting-approval"
                  ? "Review job posts"
                  : "Job posts and stats"}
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

      {posts ? (
        <SourcingSheet
          rec={r}
          open={sourcingOpen}
          onOpenChange={setSourcingOpen}
          platform={postTab}
          applied={{
            linkedin: all.filter((c) => c.source === "linkedin").length,
            threads: all.filter((c) => c.source === "threads").length,
          }}
        />
      ) : null}
      <CandidateDialog c={selected} rec={r} onClose={() => setCandidate(undefined)} />

      <AlertDialog open={closeOpen} onOpenChange={setCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close the {r.role} recruitment?</AlertDialogTitle>
            <AlertDialogDescription>
              This stops sourcing new candidates
              {posts ? " and takes the job posts down" : " from the SBP Database"}. Candidates
              already in the pipeline keep moving. It can't be undone, so open a new recruitment if
              you need to hire for this role again.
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
