import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  AlertTriangle,
  Briefcase,
  CalendarClock,
  Copy,
  Eye,
  FileText,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Sparkles,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { PageHeader, Panel, Metric, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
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
import { num } from "@/lib/format";
import { departmentById, entities, branches } from "@/mocks/data/company";
import {
  duplicateJob,
  getJobStreetAccount,
  listCandidates,
  listInterviews,
  listJobs,
  publishDraft,
  setJobStatus,
  type JobRow,
  type JobStatus,
} from "@/lib/api/recruitment";
import {
  ChannelChips,
  JobStatusBadge,
  JobStreetMark,
  JobStreetStatus,
  companyCode,
  daysLeft,
  scopeKey,
  siteLabel,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";
import { CreateJobDialog } from "@/components/recruitment/job-wizard";
import { JobStreetSheet } from "@/components/recruitment/jobstreet-sheet";

export const Route = createFileRoute("/_app/recruitment/")({
  component: Page,
});

type Tab = "all" | JobStatus;

function Page() {
  useRecruitmentLive();
  const session = useSession();
  const scope = useRecruitScope();
  const navigate = useNavigate();
  const { data: jobs, loading } = useApi(() => listJobs(scope), [scopeKey(scope)]);
  const { data: interviews } = useApi(() => listInterviews(scope), [scopeKey(scope)]);
  const { data: cands } = useApi(() => listCandidates(scope), [scopeKey(scope)]);
  const { data: js } = useApi(() => getJobStreetAccount(), []);
  const [tab, setTab] = useState<Tab>("open");
  const [createOpen, setCreateOpen] = useState(false);
  const [jsOpen, setJsOpen] = useState(false);
  const [closing, setClosing] = useState<JobRow | null>(null);
  const status = useMutation(setJobStatus);
  const dup = useMutation(duplicateJob);
  const publish = useMutation(publishDraft);
  const canManage = session.role.key !== "manager";

  const rows = useMemo(
    () => (jobs ?? []).filter((j) => tab === "all" || j.status === tab),
    [jobs, tab],
  );
  const count = (s: JobStatus) => (jobs ?? []).filter((j) => j.status === s).length;

  const open = (jobs ?? []).filter((j) => j.status === "open");
  const weekAgo = Date.now() - 7 * 86_400_000;
  const weekAhead = Date.now() + 7 * 86_400_000;
  const newWeek = (cands ?? []).filter((c) => new Date(c.appliedAt).getTime() >= weekAgo);
  const ivWeek = (interviews ?? []).filter(
    (i) =>
      i.status === "scheduled" &&
      i.startsAt &&
      new Date(i.startsAt).getTime() >= Date.now() - 3_600_000 &&
      new Date(i.startsAt).getTime() <= weekAhead,
  );
  const hired = open.reduce((a, j) => a + j.hired, 0);
  const needed = open.reduce((a, j) => a + j.headcount, 0);

  const attention = useMemo(() => {
    const out: {
      icon: typeof AlertTriangle;
      text: string;
      to: string;
      params?: Record<string, string>;
      tone: string;
    }[] = [];
    for (const j of jobs ?? []) {
      const left = daysLeft(j.jobstreet?.expiresAt ?? null);
      if (j.status === "open" && j.jobstreet?.status === "live" && left !== null && left <= 5)
        out.push({
          icon: CalendarClock,
          text: `${j.title}: JobStreet ad expires in ${left} day${left === 1 ? "" : "s"}`,
          to: "/recruitment/jobs/$jobId",
          params: { jobId: j.id },
          tone: "text-warning",
        });
      if (j.status === "draft" && j.aiDraft)
        out.push({
          icon: Sparkles,
          text: `${j.title}: AI description ready for review`,
          to: "/recruitment/jobs/$jobId",
          params: { jobId: j.id },
          tone: "text-plum",
        });
    }
    const unreviewed = (jobs ?? []).reduce(
      (a, j) => a + (j.status === "open" ? j.unreviewed : 0),
      0,
    );
    if (unreviewed)
      out.push({
        icon: Users,
        text: `${unreviewed} new applicant${unreviewed === 1 ? "" : "s"} not yet reviewed`,
        to: "/recruitment/candidates",
        tone: "text-info",
      });
    const signed = (cands ?? []).filter((c) => c.stage === "offer" && c.offer?.status === "signed");
    for (const c of signed)
      out.push({
        icon: UserCheck,
        text: `${c.name} signed the offer: mark as hired`,
        to: "/recruitment/jobs/$jobId",
        params: { jobId: c.jobId },
        tone: "text-success",
      });
    const approvals = (cands ?? []).filter((c) => c.offer?.status === "pending-approval").length;
    if (approvals)
      out.push({
        icon: FileText,
        text: `${approvals} offer${approvals === 1 ? "" : "s"} waiting for approval`,
        to: "/inbox",
        tone: "text-primary",
      });
    return out.slice(0, 6);
  }, [jobs, cands]);

  const columns: Column<JobRow>[] = [
    {
      key: "title",
      header: "Job",
      sort: (r) => r.title,
      csv: (r) => r.title,
      cell: (r) => (
        <div className="min-w-[13rem]">
          <Link
            to="/recruitment/jobs/$jobId"
            params={{ jobId: r.id }}
            className="font-medium text-foreground hover:text-primary"
            onClick={(e) => e.stopPropagation()}
          >
            {r.title}
          </Link>
          <p className="text-xs text-muted-foreground">
            {r.code}, {companyCode(r.entityId)} {siteLabel(r.branchId)}
          </p>
        </div>
      ),
    },
    {
      key: "dept",
      header: "Department",
      hideOnMobile: true,
      sort: (r) => departmentById(r.departmentId)?.name,
      cell: (r) => <span className="text-sm">{departmentById(r.departmentId)?.name}</span>,
    },
    {
      key: "status",
      header: "Status",
      sort: (r) => r.status,
      cell: (r) => <JobStatusBadge status={r.status} />,
    },
    {
      key: "filled",
      header: "Filled",
      sort: (r) => r.hired / r.headcount,
      csv: (r) => `${r.hired}/${r.headcount}`,
      cell: (r) => (
        <div className="w-24">
          <p className="text-sm tabular">
            <span className="font-semibold">{r.hired}</span>
            <span className="text-muted-foreground"> of {r.headcount}</span>
          </p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-success"
              style={{ width: `${Math.min(100, (r.hired / r.headcount) * 100)}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: "applicants",
      header: "Applicants",
      align: "right",
      sort: (r) => r.applicants,
      cell: (r) => (
        <div>
          <span className="font-semibold tabular">{num(r.applicants)}</span>
          {r.newThisWeek ? (
            <span className="block text-xs text-success">+{r.newThisWeek} this week</span>
          ) : null}
        </div>
      ),
    },
    {
      key: "days",
      header: "Days open",
      align: "right",
      hideOnMobile: true,
      sort: (r) => r.daysOpen,
      cell: (r) =>
        r.openedAt ? (
          <span className="tabular">{r.daysOpen}</span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
    },
    {
      key: "channels",
      header: "Channels",
      hideOnMobile: true,
      csv: (r) => r.channels.join(" "),
      cell: (r) => (
        <div className="flex max-w-[16rem] flex-wrap items-center gap-1.5">
          {r.channels.includes("jobstreet") && r.status !== "draft" ? (
            <JobStreetStatus posting={r.jobstreet} />
          ) : null}
          <ChannelChips
            channels={
              r.status === "draft" ? r.channels : r.channels.filter((c) => c !== "jobstreet")
            }
          />
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "w-10",
      cell: (r) => (
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Actions for ${r.title}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() =>
                  navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: r.id } })
                }
              >
                <Eye /> View pipeline
              </DropdownMenuItem>
              {canManage ? (
                <>
                  {r.status === "draft" ? (
                    <DropdownMenuItem
                      onClick={async () => {
                        try {
                          await publish.run(r.id, "Classic");
                          toast.success(`${r.title} published`, {
                            description: r.channels.includes("jobstreet")
                              ? "Submitted to JobStreet for review."
                              : undefined,
                          });
                        } catch (e) {
                          toast.error((e as Error).message);
                        }
                      }}
                    >
                      <Play /> Publish
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem
                    onClick={async () => {
                      const j = await dup.run(r.id, session.employee.id);
                      toast.success("Job duplicated as a draft");
                      navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: j.id } });
                    }}
                  >
                    <Copy /> Duplicate
                  </DropdownMenuItem>
                  {r.status === "open" ? (
                    <DropdownMenuItem
                      onClick={async () => {
                        await status.run(r.id, "on-hold");
                        toast.success(`${r.title} put on hold`, {
                          description: r.jobstreet ? "The JobStreet ad was taken down." : undefined,
                        });
                      }}
                    >
                      <Pause /> Put on hold
                    </DropdownMenuItem>
                  ) : null}
                  {r.status === "on-hold" || r.status === "closed" ? (
                    <DropdownMenuItem
                      onClick={async () => {
                        try {
                          await status.run(r.id, "open");
                          toast.success(`${r.title} reopened`, {
                            description: r.jobstreet
                              ? "The JobStreet ad was resubmitted."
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
                  {r.status !== "closed" && r.status !== "draft" ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-danger focus:text-danger"
                        onClick={() => setClosing(r)}
                      >
                        <XCircle /> Close job
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const visibleEntities = entities.filter((e) => session.entityIdsInView.includes(e.id));

  return (
    <>
      <PageHeader
        title="Job openings"
        description="Openings across SBP Group, published to JobStreet, the SBP career page and employee referral. Applicants are screened by AI as they arrive."
        actions={
          <>
            <Button variant="outline" onClick={() => setJsOpen(true)}>
              <JobStreetMark />
              {js
                ? js.connected
                  ? `JobStreet: ${js.credits.Classic} credits`
                  : "Connect JobStreet"
                : "JobStreet"}
            </Button>
            {canManage ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus /> Create job
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Metric
          label="Open jobs"
          value={num(open.length)}
          icon={Briefcase}
          foot={`${count("draft")} draft, ${count("on-hold")} on hold`}
        />
        <Metric
          label="New applicants"
          value={num(newWeek.length)}
          icon={Users}
          foot={`Last 7 days, ${newWeek.filter((c) => c.source === "jobstreet").length} from JobStreet`}
          tone="brand"
        />
        <Metric
          label="In pipeline"
          value={num(open.reduce((a, j) => a + j.inPipeline, 0))}
          foot="Active candidates in open jobs"
        />
        <Metric
          label="Interviews"
          value={num(ivWeek.length)}
          icon={CalendarClock}
          foot="Scheduled in the next 7 days"
        />
        <Metric
          label="Positions filled"
          value={`${hired} of ${needed}`}
          icon={UserCheck}
          foot="Across open jobs"
          tone="success"
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {attention.length ? (
        <Panel className="mb-4" bodyClassName="p-0">
          <div className="flex flex-wrap items-center gap-x-1 gap-y-1 px-4 py-3">
            <span className="mr-2 inline-flex items-center gap-1.5 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-plum" /> Needs attention
            </span>
            {attention.map((a, i) => (
              <Link
                key={i}
                to={a.to as "/recruitment/jobs/$jobId"}
                params={a.params as { jobId: string }}
                className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium hover:border-primary/40"
              >
                <a.icon className={`h-3.5 w-3.5 ${a.tone}`} />
                {a.text}
              </Link>
            ))}
          </div>
        </Panel>
      ) : null}

      <div className="mb-3">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "open", label: "Open", count: count("open") },
            { value: "draft", label: "Draft", count: count("draft") },
            { value: "on-hold", label: "On hold", count: count("on-hold") },
            { value: "closed", label: "Closed", count: count("closed") },
            { value: "all", label: "All", count: jobs?.length ?? 0 },
          ]}
        />
      </div>

      <Panel flush>
        <DataTable
          rows={jobs ? rows : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => `${r.title} ${r.code} ${siteLabel(r.branchId)}`}
          searchPlaceholder="Search jobs"
          onRowClick={(r) => navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: r.id } })}
          filters={[
            ...(visibleEntities.length > 1
              ? [
                  {
                    key: "company",
                    label: "Companies",
                    options: visibleEntities.map((e) => ({ value: e.id, label: e.shortName })),
                    match: (r: JobRow, v: string) => r.entityId === v,
                  },
                ]
              : []),
            {
              key: "site",
              label: "Sites",
              options: branches
                .filter((b) => session.entityIdsInView.includes(b.entityId))
                .map((b) => ({ value: b.id, label: b.name })),
              match: (r: JobRow, v: string) => r.branchId === v,
            },
          ]}
          exportName="job-openings"
          emptyTitle={tab === "open" ? "No open jobs" : "No jobs in this view"}
          emptyDescription={
            canManage
              ? "Create a job to start receiving applicants from JobStreet and the career page."
              : "Jobs you hire for or interview on appear here."
          }
        />
      </Panel>

      <CreateJobDialog open={createOpen} onOpenChange={setCreateOpen} />
      <JobStreetSheet open={jsOpen} onOpenChange={setJsOpen} />

      <AlertDialog open={!!closing} onOpenChange={(v) => !v && setClosing(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close {closing?.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              {closing?.jobstreet?.status === "live"
                ? "The JobStreet ad will be removed and the career page listing taken down. "
                : ""}
              Candidates still in the pipeline stay visible, but no new applications are accepted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!closing) return;
                await status.run(closing.id, "closed");
                toast.success(`${closing.title} closed`, {
                  description:
                    closing.jobstreet?.status === "live" ? "JobStreet ad removed." : undefined,
                });
                setClosing(null);
              }}
            >
              Close job
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
