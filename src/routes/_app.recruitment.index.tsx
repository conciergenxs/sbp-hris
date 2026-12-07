import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Briefcase, Rocket } from "lucide-react";
import { EmptyState, LoadingBlock, PageHeader } from "@/components/app/page";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { fmtDate, fmtRelative, num } from "@/lib/format";
import {
  listRecruitments,
  STAGE_GROUP_LABEL,
  type RecruitmentRow,
  type StageGroup,
} from "@/lib/api/recruitment";
import { OpenRecruitmentDialog } from "@/components/recruitment/open-recruitment-dialog";
import {
  AdStatusBadge,
  SourceIcon,
  sourceList,
  useRecruitmentLive,
} from "@/components/recruitment/shared";

export const Route = createFileRoute("/_app/recruitment/")({
  validateSearch: (s: Record<string, unknown>): { role?: string } => ({
    role: typeof s.role === "string" ? s.role : undefined,
  }),
  component: Page,
});

const GROUP_TONE: Record<StageGroup, Tone> = {
  sourced: "neutral",
  screening: "plum",
  interview: "warning",
  offer: "brand",
  onboarding: "success",
};

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function RunCard({ r, onOpen }: { r: RecruitmentRow; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex flex-col gap-4 rounded-xl border bg-card p-5 text-left shadow-[0_1px_2px_rgba(58,18,54,0.04)] transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_6px_18px_rgba(58,18,54,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm text-muted-foreground">Opened</div>
          <div className="text-lg font-semibold">{fmtDate(r.createdAt)}</div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {r.entityName}, {r.branchName}
          </div>
        </div>
        <StatusBadge tone={r.closed ? "neutral" : "success"}>
          {r.closed ? "Closed" : "Open"}
        </StatusBadge>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-bold tabular">{num(r.candidateCount)}</span>
        <span className="text-sm text-muted-foreground">
          candidate{r.candidateCount === 1 ? "" : "s"} via {sourceList(r.sources)}
        </span>
      </div>
      {r.groups.length || r.rejected ? (
        <div className="flex flex-wrap gap-1.5">
          {r.groups.map((g) => (
            <StatusBadge key={g.group} tone={GROUP_TONE[g.group]} dot={false}>
              {`${num(g.count)} ${STAGE_GROUP_LABEL[g.group]}`}
            </StatusBadge>
          ))}
          {r.rejected ? (
            <StatusBadge tone="danger" dot={false}>
              {`${num(r.rejected)} Rejected`}
            </StatusBadge>
          ) : null}
        </div>
      ) : null}
      <div className="mt-auto flex flex-wrap gap-1.5 border-t pt-3">
        {r.platforms.includes("jobstreet") ? <AdStatusBadge ad={r.ad} /> : null}
        {r.platforms.includes("database") ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-card px-2 py-0.5 text-xs font-medium text-foreground/80">
            <SourceIcon source="database" className="h-3 w-3" />
            {r.lastDatabaseSyncAt
              ? `SBP Database synced ${lowerFirst(fmtRelative(r.lastDatabaseSyncAt))}`
              : "SBP Database"}
          </span>
        ) : null}
      </div>
    </button>
  );
}

function Page() {
  const s = useSession();
  const navigate = useNavigate({ from: Route.fullPath });
  const { role } = Route.useSearch();
  const [newOpen, setNewOpen] = useState(false);
  useRecruitmentLive();
  const runs = useApi(() => listRecruitments(s.entityIdsInView), [s.entityIdsInView.join(",")]);

  // One tab per role, most recently launched first.
  const roles = useMemo(() => {
    const out: { id: string; name: string; open: number; candidates: number }[] = [];
    for (const r of runs.data ?? []) {
      let t = out.find((x) => x.id === r.positionId);
      if (!t) {
        t = { id: r.positionId, name: r.role, open: 0, candidates: 0 };
        out.push(t);
      }
      if (!r.closed) t.open++;
      t.candidates += r.groups.reduce((a, g) => a + g.count, 0) + (r.rejected ?? 0);
    }
    return out;
  }, [runs.data]);
  // Open on the busiest role, so the first view shows a pipeline in motion.
  const active =
    roles.find((r) => r.id === role)?.id ??
    [...roles].sort((a, b) => b.candidates - a.candidates)[0]?.id;
  const roleRuns = (runs.data ?? []).filter((r) => r.positionId === active);

  return (
    <div>
      <PageHeader
        title="Hiring end to end"
        description="Open a recruitment, let AI run the JobStreet ad, the SBP Database search, screening, assessment and offer, and step in where a decision is yours."
      />
      <div className="mb-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="-mb-px min-w-0 flex-1 overflow-x-auto border-b">
          <div className="flex min-w-max gap-1" role="tablist" aria-label="Roles">
            {roles.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t.id === active}
                onClick={() => navigate({ search: { role: t.id }, replace: true })}
                className={cn(
                  "inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                  t.id === active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.name}
                {t.open ? (
                  <span className="rounded-full bg-magenta-soft px-1.5 text-[11px] font-semibold text-primary tabular">
                    {t.open}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
        <Button className="shrink-0 self-end" onClick={() => setNewOpen(true)}>
          <Rocket /> Open recruitment
        </Button>
      </div>

      {runs.loading && !runs.data ? (
        <LoadingBlock label="Loading recruitments" />
      ) : !roles.length ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={Briefcase}
            title="No recruitment yet"
            description="Open a recruitment to start sourcing candidates on JobStreet and the SBP Database."
            action={
              <Button onClick={() => setNewOpen(true)}>
                <Rocket /> Open recruitment
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {roleRuns.map((r) => (
            <RunCard
              key={r.id}
              r={r}
              onOpen={() => navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: r.id } })}
            />
          ))}
        </div>
      )}

      <OpenRecruitmentDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onLaunched={(r) => {
          setNewOpen(false);
          void navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: r.id } });
        }}
      />
    </div>
  );
}
