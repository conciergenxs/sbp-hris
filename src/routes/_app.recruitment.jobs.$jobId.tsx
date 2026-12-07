import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  History,
  Loader2,
  Lock,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  Settings2,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { EmptyState, LoadingBlock, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { fmtDate, num } from "@/lib/format";
import { departmentById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  duplicateJob,
  getJob,
  jobAdPath,
  listCandidates,
  listJobs,
  publishDraft,
  renewJobStreetAd,
  setJobStatus,
  syncJobStreet,
  type AdType,
  type JobRow,
} from "@/lib/api/recruitment";
import {
  ChannelChips,
  JobStatusBadge,
  JobStreetMark,
  companyLabel,
  daysLeft,
  jobStreetLabel,
  scopeKey,
  siteLabel,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";
import { ProgressBoard } from "@/components/recruitment/progress-board";
import { CandidateSheet } from "@/components/recruitment/candidate-sheet";
import { AddCandidateDialog } from "@/components/recruitment/candidate-dialogs";
import { JobActivityTab, JobAdTab, JobSettingsTab } from "@/components/recruitment/job-tabs";
import { FindMatchesDialog } from "@/components/recruitment/talent";

type Panel = "ad" | "settings" | "activity";
const PANELS: Panel[] = ["ad", "settings", "activity"];

export const Route = createFileRoute("/_app/recruitment/jobs/$jobId")({
  validateSearch: (s: Record<string, unknown>): { candidate?: string; tab?: Panel } => ({
    candidate: typeof s.candidate === "string" ? s.candidate : undefined,
    tab: PANELS.includes(s.tab as Panel) ? (s.tab as Panel) : undefined,
  }),
  component: Page,
});

function Page() {
  useRecruitmentLive();
  const { jobId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const session = useSession();
  const scope = useRecruitScope();
  const canManage = session.role.key !== "manager";
  const { data: job, loading, error } = useApi(() => getJob(jobId), [jobId]);
  const { data: cands } = useApi(() => listCandidates(undefined, jobId), [jobId]);
  const { data: jobs } = useApi(() => listJobs(scope), [scopeKey(scope)]);
  const [addOpen, setAddOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [adType, setAdType] = useState<AdType>("Classic");
  const sync = useMutation(syncJobStreet);
  const status = useMutation(setJobStatus);
  const dup = useMutation(duplicateJob);
  const publish = useMutation(publishDraft);
  const renew = useMutation(renewJobStreetAd);

  const setSearch = (patch: { candidate?: string; tab?: Panel }) =>
    navigate({ search: (s) => ({ ...s, ...patch }), replace: true });

  if (error) {
    return (
      <EmptyState
        title="Job opening not found"
        description="It may have been removed, or it belongs to a company outside your view."
        action={
          <Button variant="outline" onClick={() => navigate({ to: "/recruitment" })}>
            Back to hiring
          </Button>
        }
      />
    );
  }
  if (loading && !job) return <LoadingBlock label="Loading job opening" />;
  if (!job) return null;

  const js = job.jobstreet;
  const live = job.status === "open" && js?.status === "live";
  const left = daysLeft(js?.expiresAt ?? null);

  const runSync = async () => {
    try {
      const r = await sync.run(job.id);
      toast.success(
        r.imported
          ? `${r.imported} new applicant${r.imported === 1 ? "" : "s"} imported from JobStreet`
          : "No new applicants on JobStreet",
        {
          description: r.imported
            ? `AI screening started.${r.duplicates ? ` ${r.duplicates} duplicate application skipped.` : ""}`
            : undefined,
        },
      );
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const runRenew = async () => {
    try {
      await renew.run(job.id);
      toast.success("JobStreet ad renewed for 30 days", { description: "One ad credit used." });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/recruitment"
          search={{ job: job.id }}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to hiring
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {job.status === "draft" && canManage ? (
            <Button onClick={() => setPublishOpen(true)}>
              <Play /> Publish
            </Button>
          ) : null}
          {live ? (
            <Button variant="outline" onClick={runSync} disabled={sync.pending}>
              {sync.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sync JobStreet
              applicants
            </Button>
          ) : null}
          {canManage && job.status !== "closed" && job.status !== "draft" ? (
            <Button variant="outline" onClick={() => setCloseOpen(true)}>
              <Lock /> Close recruitment
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="More actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {canManage && (job.status === "open" || job.status === "on-hold") ? (
                <DropdownMenuItem onClick={() => setAddOpen(true)}>
                  <UserPlus /> Add candidate
                </DropdownMenuItem>
              ) : null}
              {canManage && job.status === "open" ? (
                <DropdownMenuItem onClick={() => setMatchOpen(true)}>
                  <Sparkles /> Find matches in the talent pool
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={() => setSearch({ tab: "ad" })}>
                <Eye /> Job ad and JobStreet stats
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSearch({ tab: "settings" })}>
                <Settings2 /> Settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSearch({ tab: "activity" })}>
                <History /> Activity
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={jobAdPath(job.id)}>
                  <Download /> Download job ad (PDF)
                </a>
              </DropdownMenuItem>
              {canManage ? (
                <>
                  <DropdownMenuSeparator />
                  {live ? (
                    <DropdownMenuItem onClick={runRenew} disabled={renew.pending}>
                      <RefreshCw /> Renew JobStreet ad
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem
                    onClick={async () => {
                      const j = await dup.run(job.id, session.employee.id);
                      toast.success("Job duplicated as a draft");
                      navigate({
                        to: "/recruitment/jobs/$jobId",
                        params: { jobId: j.id },
                        search: {},
                      });
                    }}
                  >
                    <Copy /> Duplicate
                  </DropdownMenuItem>
                  {job.status === "open" ? (
                    <DropdownMenuItem
                      onClick={async () => {
                        await status.run(job.id, "on-hold");
                        toast.success("Job put on hold", {
                          description: js
                            ? "The JobStreet ad was taken down. Candidates stay in the pipeline."
                            : undefined,
                        });
                      }}
                    >
                      <Pause /> Put on hold
                    </DropdownMenuItem>
                  ) : null}
                  {job.status === "on-hold" || job.status === "closed" ? (
                    <DropdownMenuItem
                      onClick={async () => {
                        try {
                          await status.run(job.id, "open");
                          toast.success("Job reopened", {
                            description: job.channels.includes("jobstreet")
                              ? "Resubmitted to JobStreet for review."
                              : undefined,
                          });
                        } catch (e) {
                          toast.error((e as Error).message);
                        }
                      }}
                    >
                      <Play /> Reopen
                    </DropdownMenuItem>
                  ) : null}
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <HeaderCard job={job} onOpen={() => setSearch({ tab: "ad" })} />

      {job.status === "draft" ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-plum/20 bg-secondary/60 px-4 py-3">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-plum" />
            <div className="text-sm">
              <p className="font-semibold text-plum">This job is a draft</p>
              <p className="text-muted-foreground">
                {job.aiDraft
                  ? "The AI wrote the description from the position profile. Review it in Settings, then publish."
                  : "Publish it to start receiving applicants."}
              </p>
            </div>
          </div>
          {canManage ? (
            <Button variant="outline" onClick={() => setSearch({ tab: "settings" })}>
              Review description
            </Button>
          ) : null}
        </div>
      ) : null}
      {live && left !== null && left <= 5 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm">
          <span>
            The JobStreet ad expires in {left} day{left === 1 ? "" : "s"} ({fmtDate(js!.expiresAt!)}
            ).{" "}
            {job.hired < job.headcount
              ? `${job.headcount - job.hired} position${job.headcount - job.hired === 1 ? " is" : "s are"} still open.`
              : ""}
          </span>
          {canManage ? (
            <Button size="sm" variant="outline" onClick={runRenew} disabled={renew.pending}>
              {renew.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Renew ad
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mb-2 mt-5 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-muted-foreground">Progress</h2>
        <p className="text-xs text-muted-foreground tabular">
          {num(job.inPipeline)} in progress, {job.hired} of {job.headcount} hired
        </p>
      </div>
      {cands ? (
        <ProgressBoard job={job} candidates={cands} onOpen={(id) => setSearch({ candidate: id })} />
      ) : (
        <LoadingBlock label="Loading candidates" />
      )}

      <JobPanelSheet
        job={job}
        tab={search.tab ?? null}
        onTab={(t) => setSearch({ tab: t })}
        onClose={() => setSearch({ tab: undefined })}
        readOnly={!canManage || job.status === "closed"}
      />
      <CandidateSheet
        candidateId={search.candidate ?? null}
        onClose={() => setSearch({ candidate: undefined })}
      />
      <AddCandidateDialog open={addOpen} onOpenChange={setAddOpen} job={job} />
      <FindMatchesDialog
        open={matchOpen}
        onOpenChange={setMatchOpen}
        jobs={(jobs ?? []).filter((j) => j.status === "open")}
        initialJobId={job.id}
      />

      <AlertDialog open={publishOpen} onOpenChange={setPublishOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish {job.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              {job.channels.includes("jobstreet")
                ? "The ad is submitted to JobStreet for review, usually live within minutes. It also goes live on the career page and in the referral programme if those channels are on."
                : "The job goes live on the selected channels right away."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {job.channels.includes("jobstreet") ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">JobStreet ad type</p>
              <Select value={adType} onValueChange={(v) => setAdType(v as AdType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Classic">Classic, 30 days</SelectItem>
                  <SelectItem value="StandOut">StandOut, with logo and selling points</SelectItem>
                  <SelectItem value="Premium">Premium, top of search results</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                try {
                  await publish.run(job.id, adType);
                  toast.success(`${job.title} published`, {
                    description: job.channels.includes("jobstreet")
                      ? "Submitted to JobStreet for review."
                      : undefined,
                  });
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Publish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={closeOpen} onOpenChange={setCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close recruitment for {job.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              {job.inPipeline
                ? `${job.inPipeline} candidate${job.inPipeline === 1 ? " is" : "s are"} still in progress. They keep their stage and you can still move them.`
                : "No candidates are left in progress."}{" "}
              {js?.status === "live"
                ? "The JobStreet ad is taken down and the career page listing is removed."
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              onClick={async () => {
                await status.run(
                  job.id,
                  "closed",
                  job.hired >= job.headcount ? "Filled" : "Closed by recruiter",
                );
                toast.success("Recruitment closed", {
                  description: js?.status === "live" ? "JobStreet ad removed." : undefined,
                });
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

function HeaderCard({ job, onOpen }: { job: JobRow; onOpen: () => void }) {
  const js = job.jobstreet;
  const chip = js ? jobStreetLabel(js) : null;
  const live = job.status === "open";
  const chipCls = {
    success: "border-success/15 bg-success-soft text-success",
    warning: "border-warning/15 bg-warning-soft text-warning",
    info: "border-info/15 bg-info-soft text-info",
    neutral: "border-border bg-muted text-muted-foreground",
  } as Record<string, string>;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      aria-label={`${job.title}: open the job ad and settings`}
      className="group mb-4 w-full cursor-pointer rounded-xl border bg-card px-5 py-4 text-left shadow-[0_1px_2px_rgba(58,18,54,0.04)] transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold leading-tight tracking-[-0.02em]">
            {job.title}
            {job.status !== "open" ? <JobStatusBadge status={job.status} /> : null}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {companyLabel(job.entityId)}, {siteLabel(job.branchId)}.{" "}
            {departmentById(job.departmentId)?.name}. Hiring manager{" "}
            {employeeById(job.hiringManagerId)?.fullName}
          </p>
        </div>
        <p className="text-xs text-muted-foreground tabular">
          {job.code},{" "}
          {job.openedAt ? `opened ${fmtDate(job.openedAt)}` : `created ${fmtDate(job.createdAt)}`}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <ChannelChips channels={job.channels} />
          {js && chip ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
                chipCls[chip.tone] ?? chipCls.neutral,
              )}
            >
              <JobStreetMark className="h-3 w-3 text-[7px]" />
              JobStreet ad {chip.label.toLowerCase()}
              {js.status === "submitting" || js.status === "pending-review" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : null}
            </span>
          ) : null}
          {job.channels.includes("career-page") ? (
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs font-medium",
                live ? chipCls.success : chipCls.neutral,
              )}
            >
              Career page {live ? "live" : "off"}
            </span>
          ) : null}
          {job.channels.includes("referral") ? (
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs font-medium",
                live ? "border-plum/15 bg-secondary text-plum" : chipCls.neutral,
              )}
            >
              Referral {live ? "open" : "paused"}
            </span>
          ) : null}
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground group-hover:text-primary">
          Job ad and settings
          <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </div>
  );
}

function JobPanelSheet({
  job,
  tab,
  onTab,
  onClose,
  readOnly,
}: {
  job: JobRow;
  tab: Panel | null;
  onTab: (t: Panel) => void;
  onClose: () => void;
  readOnly: boolean;
}) {
  return (
    <Sheet open={!!tab} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-4xl">
        <SheetHeader className="border-b pb-4">
          <SheetTitle>{job.title}</SheetTitle>
          <SheetDescription>
            {job.code}, {siteLabel(job.branchId)}
          </SheetDescription>
          <Segmented
            className="mt-2 self-start"
            value={tab ?? "ad"}
            onChange={onTab}
            options={[
              { value: "ad", label: "Job ad" },
              { value: "settings", label: "Settings" },
              { value: "activity", label: "Activity" },
            ]}
          />
        </SheetHeader>
        <div className="p-4 sm:p-6">
          {tab === "ad" ? <JobAdTab job={job} /> : null}
          {tab === "settings" ? <JobSettingsTab job={job} readOnly={readOnly} /> : null}
          {tab === "activity" ? <JobActivityTab jobId={job.id} /> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
