import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Sparkles, UserCheck, Users, UserPlus, XCircle } from "lucide-react";
import { Metric, PageHeader, Segmented } from "@/components/app/page";
import { DataTable, type Column, type Filter } from "@/components/app/data-table";
import { PersonAvatar } from "@/components/app/person";
import { Button } from "@/components/ui/button";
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
import { fmtRelative, num } from "@/lib/format";
import {
  listCandidates,
  listJobs,
  moveCandidates,
  STAGE_LABEL,
  ACTIVE_STAGES,
  type CandidateRow,
  type Stage,
} from "@/lib/api/recruitment";
import {
  SOURCE_LABEL,
  ScoreBadge,
  SourceBadge,
  StageBadge,
  companyCode,
  scopeKey,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";
import { statusLine } from "@/components/recruitment/pipeline-board";
import { CandidateSheet } from "@/components/recruitment/candidate-sheet";
import { RejectDialog } from "@/components/recruitment/candidate-dialogs";

type View = "active" | "new" | "hired" | "closed" | "all";
const ORDER: Stage[] = [
  "applied",
  "screening",
  "assessment",
  "interview-hr",
  "interview-user",
  "offer",
  "hired",
  "rejected",
  "withdrawn",
];
const MOVE_TARGETS: Stage[] = [
  "screening",
  "assessment",
  "interview-hr",
  "interview-user",
  "offer",
];

export const Route = createFileRoute("/_app/recruitment/candidates")({
  validateSearch: (s: Record<string, unknown>): { candidate?: string } =>
    typeof s.candidate === "string" ? { candidate: s.candidate } : {},
  component: Page,
});

function Page() {
  useRecruitmentLive();
  const scope = useRecruitScope();
  const session = useSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data: rows, loading } = useApi(() => listCandidates(scope), [scopeKey(scope)]);
  const { data: jobs } = useApi(() => listJobs(scope), [scopeKey(scope)]);
  const [view, setView] = useState<View>("active");
  const [rejecting, setRejecting] = useState<CandidateRow[] | null>(null);
  const move = useMutation(moveCandidates);
  const canManage = session.role.key !== "manager";

  const all = rows ?? [];
  const isActive = (c: CandidateRow) => (ACTIVE_STAGES as readonly Stage[]).includes(c.stage);
  const weekAgo = Date.now() - 7 * 86_400_000;
  const filtered = useMemo(
    () =>
      all.filter((c) => {
        if (view === "active") return isActive(c);
        if (view === "new") return !c.opened && isActive(c);
        if (view === "hired") return c.stage === "hired";
        if (view === "closed") return c.stage === "rejected" || c.stage === "withdrawn";
        return true;
      }),
    [all, view], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const active = all.filter(isActive);
  const shortlisted = active.filter((c) => c.ai.status === "done" && c.ai.score >= 75).length;
  const fromJs = all.filter((c) => c.source === "jobstreet").length;

  const columns: Column<CandidateRow>[] = [
    {
      key: "name",
      header: "Candidate",
      sort: (r) => r.name,
      csv: (r) => r.name,
      cell: (r) => (
        <div className="flex min-w-[12rem] items-center gap-2.5">
          <PersonAvatar name={r.name} hue={r.hue} size={30} />
          <div className="min-w-0 leading-tight">
            <p className="flex items-center gap-1.5 truncate font-medium">
              {r.name}
              {!r.opened && isActive(r) ? (
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-label="New" />
              ) : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {r.history[0]
                ? `${r.history[0].role}, ${r.history[0].company}`
                : `Fresh graduate, ${r.education.level}`}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "job",
      header: "Applied for",
      sort: (r) => r.jobTitle,
      csv: (r) => r.jobTitle,
      cell: (r) => (
        <div className="min-w-[10rem] leading-tight">
          <Link
            to="/recruitment/jobs/$jobId"
            params={{ jobId: r.jobId }}
            search={{}}
            className="text-sm font-medium hover:text-primary"
            onClick={(e) => e.stopPropagation()}
          >
            {r.jobTitle}
          </Link>
          <p className="text-xs text-muted-foreground">
            {companyCode(r.entityId)}, {r.jobCode}
          </p>
        </div>
      ),
    },
    {
      key: "score",
      header: "AI match",
      sort: (r) => r.ai.score,
      csv: (r) => r.ai.score,
      cell: (r) => <ScoreBadge score={r.ai.score} pending={r.ai.status === "pending"} />,
    },
    {
      key: "stage",
      header: "Stage",
      sort: (r) => ORDER.indexOf(r.stage),
      csv: (r) => STAGE_LABEL[r.stage],
      cell: (r) => <StageBadge stage={r.stage} />,
    },
    {
      key: "source",
      header: "Source",
      hideOnMobile: true,
      sort: (r) => SOURCE_LABEL[r.source],
      csv: (r) => SOURCE_LABEL[r.source],
      cell: (r) => <SourceBadge source={r.source} />,
    },
    {
      key: "status",
      header: "Next step",
      hideOnMobile: true,
      cell: (r) => {
        const s =
          r.stage === "applied" && r.ai.status === "done"
            ? {
                text: r.opened ? "Reviewed, decide next step" : "Waiting for review",
                tone: r.opened ? undefined : "text-info",
              }
            : statusLine(r);
        return s ? (
          <span className={cn("block max-w-[14rem] text-xs", s.tone ?? "text-muted-foreground")}>
            {s.text}
          </span>
        ) : null;
      },
    },
    {
      key: "applied",
      header: "Applied",
      align: "right",
      sort: (r) => r.appliedAt,
      csv: (r) => r.appliedAt.slice(0, 10),
      cell: (r) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {fmtRelative(r.appliedAt)}
        </span>
      ),
    },
  ];

  const filters: Filter<CandidateRow>[] = [
    {
      key: "job",
      label: "Jobs",
      options: (jobs ?? [])
        .filter((j) => j.applicants > 0)
        .map((j) => ({ value: j.id, label: `${j.title} (${companyCode(j.entityId)})` })),
      match: (r, v) => r.jobId === v,
    },
    {
      key: "stage",
      label: "Stages",
      options: ORDER.map((s) => ({ value: s, label: STAGE_LABEL[s] })),
      match: (r, v) => r.stage === v,
    },
    {
      key: "source",
      label: "Sources",
      options: Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label })),
      match: (r, v) => r.source === v,
    },
    {
      key: "score",
      label: "Scores",
      options: [
        { value: "80", label: "Score 80+" },
        { value: "65", label: "Score 65+" },
        { value: "50", label: "Below 50" },
      ],
      match: (r, v) => (v === "50" ? r.ai.score < 50 : r.ai.score >= Number(v)),
    },
  ];

  const doMove = async (ids: string[], stage: Stage) => {
    try {
      const n = await move.run(ids, stage, session.employee.id);
      toast.success(`${n} candidate${n === 1 ? "" : "s"} moved to ${STAGE_LABEL[stage]}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        breadcrumb={[{ label: "Recruitment", to: "/recruitment" }, { label: "Candidates" }]}
        title="Candidates"
        description="Everyone who applied to an SBP Group job, across JobStreet, the career page, referrals and walk-ins. The AI scores each applicant against the job's requirements."
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="In pipeline"
          value={num(active.length)}
          icon={Users}
          foot={`${all.filter((c) => !c.opened && isActive(c)).length} not reviewed yet`}
        />
        <Metric
          label="New this week"
          value={num(all.filter((c) => new Date(c.appliedAt).getTime() >= weekAgo).length)}
          icon={UserPlus}
          tone="brand"
          foot={`${all.length ? Math.round((fromJs / all.length) * 100) : 0}% of all applicants came from JobStreet`}
        />
        <Metric
          label="Shortlisted by AI"
          value={num(shortlisted)}
          icon={Sparkles}
          foot="Score 75 or higher, still in pipeline"
        />
        <Metric
          label="Hired"
          value={num(all.filter((c) => c.stage === "hired").length)}
          icon={UserCheck}
          tone="success"
          foot={`${all.filter((c) => c.stage === "offer").length} at offer stage`}
        />
      </div>
      <Segmented
        className="mb-3"
        value={view}
        onChange={setView}
        options={[
          { value: "active", label: "In pipeline", count: active.length },
          {
            value: "new",
            label: "Not reviewed",
            count: all.filter((c) => !c.opened && isActive(c)).length,
          },
          { value: "hired", label: "Hired", count: all.filter((c) => c.stage === "hired").length },
          {
            value: "closed",
            label: "Rejected or withdrawn",
            count: all.filter((c) => c.stage === "rejected" || c.stage === "withdrawn").length,
          },
          { value: "all", label: "All", count: all.length },
        ]}
      />
      <div className="rounded-xl border bg-card">
        <DataTable
          rows={rows ? filtered : undefined}
          loading={loading && !rows}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search name, email, skill or area"
          searchText={(r) =>
            `${r.name} ${r.email} ${r.phone} ${r.area} ${r.skills.join(" ")} ${r.jobTitle}`
          }
          filters={filters}
          onRowClick={(r) => navigate({ search: { candidate: r.id }, replace: true })}
          selectable={canManage}
          exportName="candidates"
          initialSort={{ key: "applied", dir: "desc" }}
          emptyTitle={view === "new" ? "Every applicant has been reviewed" : "No candidates match"}
          emptyDescription={
            view === "new"
              ? "New JobStreet applicants appear here as soon as they're imported."
              : "Try a different filter or search."
          }
          bulkActions={(sel, clear) => (
            <>
              <Select
                value=""
                onValueChange={async (v) => {
                  await doMove(
                    sel.map((r) => r.id),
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
                onClick={() => {
                  setRejecting(sel.filter((r) => isActive(r)));
                  clear();
                }}
              >
                <XCircle /> Reject
              </Button>
            </>
          )}
        />
      </div>
      <CandidateSheet
        candidateId={search.candidate ?? null}
        onClose={() => navigate({ search: {}, replace: true })}
      />
      <RejectDialog
        open={!!rejecting?.length}
        onOpenChange={(v) => !v && setRejecting(null)}
        candidates={rejecting ?? []}
        job={null}
      />
    </div>
  );
}
