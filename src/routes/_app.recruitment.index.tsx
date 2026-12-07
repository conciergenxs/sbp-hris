import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Briefcase,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  FileText,
  Globe,
  Loader2,
  Rocket,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { EmptyState, LoadingBlock, Metric, PageHeader, Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { fmtDate, fmtRelative, num } from "@/lib/format";
import { departmentById } from "@/mocks/data/company";
import {
  ACTIVE_STAGES,
  getJobStreetAccount,
  listActivity,
  listCandidates,
  listInterviews,
  listJobs,
  STAGE_LABEL,
  type CandidateRow,
  type CandidateSource,
  type JobRow,
} from "@/lib/api/recruitment";
import {
  JobStatusBadge,
  JobStreetMark,
  SOURCE_LABEL,
  STAGE_TONE,
  companyLabel,
  daysLeft,
  jobStreetLabel,
  scopeKey,
  siteLabel,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";
import { CreateJobDialog } from "@/components/recruitment/job-wizard";
import { JobStreetSheet } from "@/components/recruitment/jobstreet-sheet";

export const Route = createFileRoute("/_app/recruitment/")({
  validateSearch: (s: Record<string, unknown>): { job?: string } =>
    typeof s.job === "string" ? { job: s.job } : {},
  component: Page,
});

const TONE_CHIP: Record<string, string> = {
  neutral: "border-border bg-muted text-muted-foreground",
  plum: "border-plum/15 bg-secondary text-plum",
  info: "border-info/15 bg-info-soft text-info",
  warning: "border-warning/15 bg-warning-soft text-warning",
  brand: "border-primary/15 bg-magenta-soft text-primary",
  success: "border-success/15 bg-success-soft text-success",
  danger: "border-danger/15 bg-danger-soft text-danger",
};

function Page() {
  useRecruitmentLive();
  const session = useSession();
  const scope = useRecruitScope();
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();
  const { data: jobs, loading } = useApi(() => listJobs(scope), [scopeKey(scope)]);
  const { data: interviews } = useApi(() => listInterviews(scope), [scopeKey(scope)]);
  const { data: cands } = useApi(() => listCandidates(scope), [scopeKey(scope)]);
  const { data: js } = useApi(() => getJobStreetAccount(), []);
  const [createOpen, setCreateOpen] = useState(false);
  const [jsOpen, setJsOpen] = useState(false);
  const canManage = session.role.key !== "manager";

  const all = jobs ?? [];
  const open = all.filter((j) => j.status === "open");
  const parked = all.filter((j) => j.status !== "open");
  const selected = all.find((j) => j.id === search.job) ?? open[0] ?? all[0] ?? null;
  const select = (id: string) => navigate({ search: { job: id }, replace: true });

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
  const offersPending = (cands ?? []).filter((c) => c.offer?.status === "pending-approval").length;

  const attention = useMemo(() => {
    const out: {
      icon: typeof AlertTriangle;
      text: string;
      jobId?: string;
      to?: string;
      tone: string;
    }[] = [];
    for (const j of jobs ?? []) {
      const left = daysLeft(j.jobstreet?.expiresAt ?? null);
      if (j.status === "open" && j.jobstreet?.status === "live" && left !== null && left <= 5)
        out.push({
          icon: CalendarClock,
          text: `${j.title}: JobStreet ad expires in ${left} day${left === 1 ? "" : "s"}`,
          jobId: j.id,
          tone: "text-warning",
        });
      if (j.status === "draft" && j.aiDraft)
        out.push({
          icon: Sparkles,
          text: `${j.title}: AI description ready for review`,
          jobId: j.id,
          tone: "text-plum",
        });
    }
    for (const c of (cands ?? []).filter(
      (c) => c.stage === "offer" && c.offer?.status === "signed",
    ))
      out.push({
        icon: UserCheck,
        text: `${c.name} signed the offer: mark as hired`,
        jobId: c.jobId,
        tone: "text-success",
      });
    for (const c of (cands ?? []).filter((c) => c.stage === "assessment-review").slice(0, 2))
      out.push({
        icon: FileText,
        text: `${c.name}: assessment ready for review`,
        jobId: c.jobId,
        tone: "text-plum",
      });
    if (offersPending)
      out.push({
        icon: FileText,
        text: `${offersPending} offer${offersPending === 1 ? "" : "s"} waiting for approval`,
        to: "/inbox",
        tone: "text-primary",
      });
    return out.slice(0, 6);
  }, [jobs, cands, offersPending]);

  return (
    <>
      <PageHeader
        title="Hiring end to end"
        description="One flow from a role going live to a signed hire starting work: JobStreet and referral sourcing, AI CV matching, assessments, interviews, the offer and onboarding."
        actions={
          <Button variant="outline" onClick={() => setJsOpen(true)}>
            <JobStreetMark />
            {js
              ? js.connected
                ? `JobStreet: ${js.credits.Classic} credits`
                : "Connect JobStreet"
              : "JobStreet"}
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="Open jobs"
          value={num(open.length)}
          icon={Briefcase}
          foot={`${all.filter((j) => j.status === "draft").length} draft, ${all.filter((j) => j.status === "on-hold").length} on hold`}
        />
        <Metric
          label="New applicants"
          value={num(newWeek.length)}
          icon={Users}
          tone="brand"
          foot={`This week, ${newWeek.filter((c) => c.source === "jobstreet").length} from JobStreet`}
        />
        <Metric
          label="Interviews"
          value={num(ivWeek.length)}
          icon={CalendarClock}
          foot="Booked for the next 7 days"
        />
        <Metric
          label="Offers pending"
          value={num(offersPending)}
          icon={FileText}
          tone={offersPending ? "warning" : "default"}
          foot="Waiting for approval in Inbox"
        />
      </div>

      {attention.length ? (
        <div className="mb-5 flex items-center gap-2 overflow-x-auto rounded-xl border bg-card px-3 py-2 scrollbar-thin">
          <span className="inline-flex shrink-0 items-center gap-1.5 pr-1 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-plum" /> Needs attention
          </span>
          {attention.map((a, i) =>
            a.jobId ? (
              <Link
                key={i}
                to="/recruitment/jobs/$jobId"
                params={{ jobId: a.jobId }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium hover:border-primary/40"
              >
                <a.icon className={`h-3.5 w-3.5 ${a.tone}`} />
                {a.text}
              </Link>
            ) : (
              <Link
                key={i}
                to="/inbox"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium hover:border-primary/40"
              >
                <a.icon className={`h-3.5 w-3.5 ${a.tone}`} />
                {a.text}
              </Link>
            ),
          )}
        </div>
      ) : null}

      <div className="mb-5 flex flex-col-reverse gap-3 md:flex-row md:items-end">
        <RoleTabs open={open} parked={parked} selectedId={selected?.id ?? null} onSelect={select} />
        {canManage ? (
          <Button className="shrink-0 self-start md:self-auto" onClick={() => setCreateOpen(true)}>
            <Rocket /> Open recruitment
          </Button>
        ) : null}
      </div>

      {loading && !jobs ? (
        <LoadingBlock label="Loading job openings" />
      ) : selected ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
          <RoleCard
            job={selected}
            cands={(cands ?? []).filter((c) => c.jobId === selected.id)}
            credits={js?.credits ?? null}
          />
          <RecentActivity jobId={selected.id} />
        </div>
      ) : (
        <Panel>
          <EmptyState
            icon={Briefcase}
            title="No job openings yet"
            description={
              canManage
                ? "Open a recruitment to publish it to JobStreet, the career page and employee referral."
                : "Jobs you hire for or interview on appear here."
            }
            action={
              canManage ? (
                <Button onClick={() => setCreateOpen(true)}>
                  <Rocket /> Open recruitment
                </Button>
              ) : undefined
            }
          />
        </Panel>
      )}

      <CreateJobDialog open={createOpen} onOpenChange={setCreateOpen} />
      <JobStreetSheet open={jsOpen} onOpenChange={setJsOpen} />
    </>
  );
}

/** One tab per open role, scrolling sideways; drafts, on hold and closed roles sit in a menu at the end. */
function RoleTabs({
  open,
  parked,
  selectedId,
  onSelect,
}: {
  open: JobRow[];
  parked: JobRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>("[data-active=true]");
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectedId]);
  const dupTitle = (j: JobRow) => open.filter((x) => x.title === j.title).length > 1;
  const parkedSelected = parked.find((j) => j.id === selectedId);
  const groups: { label: string; rows: JobRow[] }[] = [
    { label: "Drafts", rows: parked.filter((j) => j.status === "draft") },
    { label: "On hold", rows: parked.filter((j) => j.status === "on-hold") },
    { label: "Closed", rows: parked.filter((j) => j.status === "closed") },
  ].filter((g) => g.rows.length);
  return (
    <div className="flex min-w-0 flex-1 items-end border-b">
      <div
        ref={ref}
        role="tablist"
        aria-label="Open roles"
        className="scrollbar-thin -mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto"
      >
        {open.map((j) => {
          const active = j.id === selectedId;
          return (
            <button
              key={j.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active}
              onClick={() => onSelect(j.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 border-b-2 px-3 pb-2.5 pt-1 text-sm transition-colors",
                active
                  ? "border-primary font-semibold text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="whitespace-nowrap">
                {j.title}
                {dupTitle(j) ? `, ${siteLabel(j.branchId)}` : ""}
              </span>
              <span
                className={cn(
                  "rounded-full px-1.5 text-[11px] font-semibold tabular",
                  active ? "bg-magenta-soft text-primary" : "bg-muted text-muted-foreground",
                )}
              >
                {j.inPipeline}
              </span>
            </button>
          );
        })}
        {parkedSelected ? (
          <button
            type="button"
            role="tab"
            aria-selected
            data-active
            className="inline-flex shrink-0 items-center gap-2 border-b-2 border-primary px-3 pb-2.5 pt-1 text-sm font-semibold"
          >
            <span className="whitespace-nowrap">{parkedSelected.title}</span>
            <JobStatusBadge status={parkedSelected.status} />
          </button>
        ) : null}
      </div>
      {groups.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="mb-1.5 ml-1 inline-flex shrink-0 items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              {parked.length} more <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            {groups.map((g, gi) => (
              <div key={g.label}>
                {gi > 0 ? <DropdownMenuSeparator /> : null}
                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                  {g.label}
                </DropdownMenuLabel>
                {g.rows.map((j) => (
                  <DropdownMenuItem key={j.id} onClick={() => onSelect(j.id)}>
                    <span className="min-w-0 flex-1 truncate">{j.title}</span>
                    <span className="text-xs text-muted-foreground">{siteLabel(j.branchId)}</span>
                  </DropdownMenuItem>
                ))}
              </div>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

function sourceList(sources: CandidateSource[]) {
  const names = sources.map((s) => SOURCE_LABEL[s]);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function RoleCard({
  job,
  cands,
  credits,
}: {
  job: JobRow;
  cands: CandidateRow[];
  credits: Record<"Classic" | "StandOut" | "Premium", number> | null;
}) {
  const navigate = useNavigate();
  const sources = (Object.keys(SOURCE_LABEL) as CandidateSource[]).filter((s) =>
    cands.some((c) => c.source === s),
  );
  const closedCount = job.stageCounts.rejected + job.stageCounts.withdrawn;
  const js = job.jobstreet;
  const jsChip = js ? jobStreetLabel(js) : null;
  const live = job.status === "open";
  const pct = Math.min(100, (job.hired / job.headcount) * 100);
  return (
    <article
      role="link"
      tabIndex={0}
      onClick={() => navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: job.id } })}
      onKeyDown={(e) => {
        if (e.key === "Enter")
          navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: job.id } });
      }}
      className="group cursor-pointer rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgba(58,18,54,0.04)] transition hover:border-primary/40 hover:shadow-[0_6px_20px_rgba(58,18,54,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{job.openedAt ? "Opened" : "Created"}</p>
          <p className="text-lg font-bold tracking-[-0.01em]">
            {fmtDate(job.openedAt ?? job.createdAt)}
          </p>
        </div>
        <JobStatusBadge status={job.status} />
      </div>

      <p className="mt-1 text-sm text-muted-foreground">
        {companyLabel(job.entityId)}, {siteLabel(job.branchId)}.{" "}
        {departmentById(job.departmentId)?.name}
      </p>

      <div className="mt-4 flex items-baseline gap-2">
        <span className="text-3xl font-bold tabular">{num(job.applicants)}</span>
        <span className="text-sm text-muted-foreground">
          {job.applicants
            ? `candidate${job.applicants === 1 ? "" : "s"} via ${sourceList(sources)}`
            : job.status === "draft"
              ? "candidates. Publish the job to start sourcing."
              : "candidates so far"}
        </span>
      </div>

      {job.applicants ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {ACTIVE_STAGES.filter((s) => job.stageCounts[s]).map((s) => (
            <span
              key={s}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                TONE_CHIP[STAGE_TONE[s]],
              )}
            >
              {job.stageCounts[s]} {STAGE_LABEL[s].toLowerCase()}
            </span>
          ))}
          {closedCount ? (
            <span className="rounded-full border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground">
              {closedCount} rejected or withdrawn
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-1.5 border-t pt-4">
        {job.channels.includes("jobstreet") ? (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
              jsChip ? TONE_CHIP[jsChip.tone] : TONE_CHIP.neutral,
            )}
          >
            <JobStreetMark className="h-3.5 w-3.5 text-[8px]" />
            {jsChip ? `JobStreet ad ${jsChip.label.toLowerCase()}` : "JobStreet, posts on publish"}
            {js && (js.status === "submitting" || js.status === "pending-review") ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : null}
          </span>
        ) : null}
        {job.channels.includes("career-page") ? (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
              live ? TONE_CHIP.success : TONE_CHIP.neutral,
            )}
          >
            <Globe className="h-3.5 w-3.5" /> Career page {live ? "live" : "off"}
          </span>
        ) : null}
        {job.channels.includes("referral") ? (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
              live ? TONE_CHIP.plum : TONE_CHIP.neutral,
            )}
          >
            <Users className="h-3.5 w-3.5" /> Referral {live ? "open" : "paused"}
            {job.referralBonus ? `, Rp ${num(job.referralBonus / 1000)}K bonus` : ""}
          </span>
        ) : null}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Headcount filled</dt>
          <dd className="mt-0.5 tabular">
            <span className="font-semibold">{job.hired}</span>
            <span className="text-muted-foreground"> of {job.headcount}</span>
          </dd>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Ad credits</dt>
          <dd className="mt-0.5">
            {js ? (
              <>
                {js.adType} ad
                {credits ? (
                  <span className="text-muted-foreground">
                    , {credits[js.adType]} {js.adType} left
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-muted-foreground">No JobStreet ad</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex items-center justify-between border-t pt-3 text-sm">
        <span className="text-muted-foreground">
          {job.status === "open" && job.daysOpen
            ? `Open ${job.daysOpen} day${job.daysOpen === 1 ? "" : "s"}`
            : job.closingDate
              ? `Closes ${fmtDate(job.closingDate)}`
              : job.code}
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-primary">
          View progress
          <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </article>
  );
}

function RecentActivity({ jobId }: { jobId: string }) {
  const { data } = useApi(() => listActivity(undefined, jobId), [jobId]);
  const items = (data ?? []).slice(0, 7);
  return (
    <Panel title="Latest on this role" className="self-start">
      {items.length ? (
        <ol className="space-y-3">
          {items.map((a) => (
            <li key={a.id} className="flex gap-3 text-sm">
              <span
                className={cn(
                  "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                  a.kind === "ai"
                    ? "bg-plum"
                    : a.kind === "jobstreet"
                      ? "bg-[#0d3880]"
                      : a.kind === "offer"
                        ? "bg-primary"
                        : a.kind === "interview"
                          ? "bg-info"
                          : "bg-muted-foreground/50",
                )}
              />
              <div className="min-w-0">
                <p className="leading-snug">{a.text}</p>
                <p className="text-xs text-muted-foreground">{fmtRelative(a.at)}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nothing yet. Updates appear here as candidates move through the pipeline.
        </p>
      )}
    </Panel>
  );
}
