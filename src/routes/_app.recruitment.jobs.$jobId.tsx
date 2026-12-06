import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Copy,
  Download,
  Eye,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { EmptyState, LoadingBlock, Metric, PageHeader, Segmented } from "@/components/app/page";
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
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, num } from "@/lib/format";
import { departmentById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  duplicateJob,
  renewJobStreetAd,
  getJob,
  jobAdPath,
  listCandidates,
  publishDraft,
  setJobStatus,
  syncJobStreet,
  type AdType,
} from "@/lib/api/recruitment";
import {
  ChannelChips,
  JobStatusBadge,
  JobStreetMark,
  JobStreetStatus,
  companyCode,
  daysLeft,
  siteLabel,
  useRecruitmentLive,
} from "@/components/recruitment/shared";
import { PipelineBoard } from "@/components/recruitment/pipeline-board";
import { CandidateSheet } from "@/components/recruitment/candidate-sheet";
import { AddCandidateDialog } from "@/components/recruitment/candidate-dialogs";
import { JobActivityTab, JobAdTab, JobSettingsTab } from "@/components/recruitment/job-tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Tab = "pipeline" | "ad" | "settings" | "activity";

export const Route = createFileRoute("/_app/recruitment/jobs/$jobId")({
  validateSearch: (s: Record<string, unknown>): { candidate?: string; tab?: Tab } => ({
    candidate: typeof s.candidate === "string" ? s.candidate : undefined,
    tab: ["pipeline", "ad", "settings", "activity"].includes(String(s.tab))
      ? (s.tab as Tab)
      : undefined,
  }),
  component: Page,
});

function Page() {
  useRecruitmentLive();
  const { jobId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const session = useSession();
  const canManage = session.role.key !== "manager";
  const { data: job, loading, error } = useApi(() => getJob(jobId), [jobId]);
  const { data: cands } = useApi(() => listCandidates(undefined, jobId), [jobId]);
  const tab: Tab = search.tab ?? "pipeline";
  const [addOpen, setAddOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [adType, setAdType] = useState<AdType>("Classic");
  const sync = useMutation(syncJobStreet);
  const status = useMutation(setJobStatus);
  const dup = useMutation(duplicateJob);
  const publish = useMutation(publishDraft);
  const renew = useMutation(renewJobStreetAd);

  const setSearch = (patch: { candidate?: string; tab?: Tab }) =>
    navigate({ search: (s) => ({ ...s, ...patch }), replace: true });

  if (error) {
    return (
      <EmptyState
        title="Job opening not found"
        description="It may have been removed, or it belongs to a company outside your view."
        action={
          <Button variant="outline" onClick={() => navigate({ to: "/recruitment" })}>
            Back to job openings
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
  const fromJs = (cands ?? []).filter((c) => c.source === "jobstreet").length;
  const interviewing = job.stageCounts["interview-hr"] + job.stageCounts["interview-user"];

  const runSync = async () => {
    try {
      const r = await sync.run(job.id);
      toast.success(
        r.imported
          ? `${r.imported} new applicant${r.imported === 1 ? "" : "s"} imported from JobStreet`
          : "No new applicants on JobStreet",
        {
          description: r.imported
            ? `AI screening started. ${r.duplicates ? `${r.duplicates} duplicate application skipped.` : ""}`
            : undefined,
        },
      );
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        breadcrumb={[{ label: "Recruitment", to: "/recruitment" }, { label: job.code }]}
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            {job.title} <JobStatusBadge status={job.status} />
          </span>
        }
        description={
          <span>
            {companyCode(job.entityId)} {siteLabel(job.branchId)},{" "}
            {departmentById(job.departmentId)?.name}. Hiring manager{" "}
            {employeeById(job.hiringManagerId)?.fullName}.
            {job.openedAt
              ? job.daysOpen
                ? ` Open ${job.daysOpen} day${job.daysOpen === 1 ? "" : "s"}.`
                : " Opened today."
              : ""}
          </span>
        }
        actions={
          <>
            {live ? (
              <Button variant="outline" onClick={runSync} disabled={sync.pending}>
                {sync.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sync
                applicants from JobStreet
              </Button>
            ) : null}
            {canManage && (job.status === "open" || job.status === "on-hold") ? (
              <Button onClick={() => setAddOpen(true)}>
                <UserPlus /> Add candidate
              </Button>
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setSearch({ tab: "ad" })}>
                  <Eye /> Preview job ad
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={jobAdPath(job.id)}>
                    <Download /> Download job ad (PDF)
                  </a>
                </DropdownMenuItem>
                {canManage ? (
                  <>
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
                    <DropdownMenuSeparator />
                    {job.status === "open" ? (
                      <DropdownMenuItem
                        onClick={async () => {
                          await status.run(job.id, "on-hold");
                          toast.success("Job put on hold", {
                            description: js
                              ? "The JobStreet ad was taken down. Applicants stay in the pipeline."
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
                          await status.run(job.id, "open");
                          toast.success("Job reopened", {
                            description: job.channels.includes("jobstreet")
                              ? "Resubmitted to JobStreet for review."
                              : undefined,
                          });
                        }}
                      >
                        <Play /> Reopen
                      </DropdownMenuItem>
                    ) : null}
                    {job.status !== "closed" && job.status !== "draft" ? (
                      <DropdownMenuItem
                        className="text-danger focus:text-danger"
                        onClick={() => setCloseOpen(true)}
                      >
                        <XCircle /> Close job
                      </DropdownMenuItem>
                    ) : null}
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {job.status === "draft" ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-plum/20 bg-secondary/60 px-4 py-3">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-plum" />
            <div className="text-sm">
              <p className="font-semibold text-plum">This job is a draft</p>
              <p className="text-muted-foreground">
                {job.aiDraft
                  ? "The AI wrote the description from the position profile. Review it in Settings, then publish."
                  : "Publish it to start receiving applicants."}{" "}
                It goes live on{" "}
                {job.channels
                  .map((c) =>
                    c === "jobstreet"
                      ? "JobStreet"
                      : c === "career-page"
                        ? "the career page"
                        : "employee referral",
                  )
                  .join(", ")}
                .
              </p>
            </div>
          </div>
          {canManage ? (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setSearch({ tab: "settings" })}>
                Review description
              </Button>
              <Button onClick={() => setPublishOpen(true)}>
                <Play /> Publish
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {job.status === "open" && live && left !== null && left <= 5 ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
          <span>
            The JobStreet ad expires in {left} day{left === 1 ? "" : "s"} ({fmtDate(js!.expiresAt!)}
            ).{" "}
            {job.hired < job.headcount
              ? `${job.headcount - job.hired} positions are still open.`
              : ""}
          </span>
          {canManage ? (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  await renew.run(job.id);
                  toast.success("JobStreet ad renewed for 30 days", {
                    description: "One ad credit used.",
                  });
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
              disabled={renew.pending}
            >
              {renew.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Renew ad
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric
          label="Applicants"
          value={num(job.applicants)}
          foot={
            job.newThisWeek ? (
              <span className="text-success">+{job.newThisWeek} this week</span>
            ) : (
              "None this week"
            )
          }
        />
        <Metric
          label="In pipeline"
          value={num(job.inPipeline)}
          foot={job.unreviewed ? `${job.unreviewed} not reviewed` : "All reviewed"}
        />
        <Metric
          label="Interviewing"
          value={num(interviewing)}
          foot={`${job.stageCounts.offer} at offer stage`}
        />
        <Metric
          label="Hired"
          value={`${job.hired} of ${job.headcount}`}
          tone={job.hired >= job.headcount ? "success" : "default"}
          foot={job.closingDate ? `Closes ${fmtDate(job.closingDate)}` : "No closing date"}
        />
        <div className="col-span-2 rounded-xl border bg-card px-4 py-3.5 lg:col-span-1">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
            <span>JobStreet</span>
            <JobStreetMark />
          </div>
          {js ? (
            <>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-[-0.02em] tabular">
                  {num(js.views)}
                </span>
                <span className="text-xs text-muted-foreground">views</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <JobStreetStatus posting={js} withMark={false} />
                <span>{fromJs} applied</span>
              </div>
            </>
          ) : (
            <>
              <div className="mt-1.5 text-2xl font-bold text-muted-foreground">-</div>
              <div className="mt-1">
                <ChannelChips channels={job.channels} />
              </div>
            </>
          )}
        </div>
      </div>

      <Segmented
        className="mb-4"
        value={tab}
        onChange={(t) => setSearch({ tab: t === "pipeline" ? undefined : t })}
        options={[
          { value: "pipeline", label: "Pipeline", count: job.inPipeline },
          { value: "ad", label: "Job ad" },
          { value: "settings", label: "Settings" },
          { value: "activity", label: "Activity" },
        ]}
      />

      {tab === "pipeline" ? (
        cands ? (
          cands.length ? (
            <PipelineBoard
              job={job}
              candidates={cands}
              onOpen={(id) => setSearch({ candidate: id })}
            />
          ) : (
            <EmptyState
              icon={Users}
              title={job.status === "draft" ? "No applicants yet" : "Waiting for applicants"}
              description={
                job.status === "draft"
                  ? "Publish the job to start receiving applicants from JobStreet, the career page and referrals."
                  : live
                    ? "New JobStreet applications are imported automatically and screened by AI."
                    : "Add a candidate manually or share the career page link."
              }
              action={
                canManage && (job.status === "open" || job.status === "on-hold") ? (
                  <Button variant="outline" onClick={() => setAddOpen(true)}>
                    <UserPlus /> Add candidate
                  </Button>
                ) : undefined
              }
            />
          )
        ) : (
          <LoadingBlock label="Loading pipeline" />
        )
      ) : null}
      {tab === "ad" ? <JobAdTab job={job} /> : null}
      {tab === "settings" ? (
        <JobSettingsTab job={job} readOnly={!canManage || job.status === "closed"} />
      ) : null}
      {tab === "activity" ? <JobActivityTab jobId={job.id} /> : null}

      <CandidateSheet
        candidateId={search.candidate ?? null}
        onClose={() => setSearch({ candidate: undefined })}
      />
      <AddCandidateDialog open={addOpen} onOpenChange={setAddOpen} job={job} />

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
            <AlertDialogTitle>Close {job.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              {job.inPipeline
                ? `${job.inPipeline} candidate${job.inPipeline === 1 ? " is" : "s are"} still in the pipeline. They keep their stage and you can still move them.`
                : "No candidates are left in the pipeline."}{" "}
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
                toast.success("Job closed");
              }}
            >
              Close job
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
