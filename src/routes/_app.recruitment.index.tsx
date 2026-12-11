import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Briefcase, Plus } from "lucide-react";
import { EmptyState, LoadingBlock, PageHeader, Segmented } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtRelative, num } from "@/lib/format";
import { listRecruitments, STAGE_GROUP_LABEL, type RecruitmentRow } from "@/lib/api/recruitment";
import { OpenRecruitmentDialog } from "@/components/recruitment/open-recruitment-dialog";
import { mppLine } from "@/lib/api/recruitment-status";
import {
  AdStatusBadge,
  PostStatusBadge,
  SourceIcon,
  useRecruitmentLive,
} from "@/components/recruitment/shared";

export const Route = createFileRoute("/_app/recruitment/")({
  validateSearch: (s: Record<string, unknown>): { role?: string } => ({
    role: typeof s.role === "string" ? s.role : undefined,
  }),
  component: Page,
});

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function RunCard({ r, onOpen }: { r: RecruitmentRow; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex cursor-pointer flex-col rounded-xl border bg-card text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[16px] font-semibold">Opened {fmtDate(r.createdAt)}</div>
            <div
              className="mt-0.5 truncate text-[14px] text-muted-foreground"
              title={`${r.entityName}, ${r.branchName}`}
            >
              {r.branchName}
            </div>
            {mppLine(r) ? (
              <div className="mt-0.5 truncate text-xs text-muted-foreground">{mppLine(r)}</div>
            ) : null}
          </div>
          {r.closed ? (
            <StatusBadge tone="neutral">Closed</StatusBadge>
          ) : r.todo ? (
            <StatusBadge tone="brand">{`${num(r.todo)} to action`}</StatusBadge>
          ) : (
            <StatusBadge tone="info">Open</StatusBadge>
          )}
        </div>
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular">{num(r.candidateCount)}</span>
            <span className="text-sm text-muted-foreground">
              candidate{r.candidateCount === 1 ? "" : "s"}
            </span>
          </div>
          {r.groups.length || r.rejected ? (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
              {r.groups.map((g) => (
                <span key={g.group} className="whitespace-nowrap">
                  <span className="font-medium tabular">{num(g.count)}</span>{" "}
                  <span className="text-muted-foreground">
                    {STAGE_GROUP_LABEL[g.group].toLowerCase()}
                  </span>
                </span>
              ))}
              {r.rejected ? (
                <span className="whitespace-nowrap">
                  <span className="font-medium tabular">{num(r.rejected)}</span>{" "}
                  <span className="text-muted-foreground">rejected</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t px-6 py-3 text-xs text-muted-foreground">
        {r.platforms.includes("jobstreet") ? <AdStatusBadge ad={r.ad} /> : null}
        {r.linkedin ? <PostStatusBadge post={r.linkedin} platform="linkedin" /> : null}
        {r.threads ? <PostStatusBadge post={r.threads} platform="threads" /> : null}
        {r.platforms.includes("database") ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title="SBP Database">
            <SourceIcon source="database" className="h-3 w-3" />
            {r.lastDatabaseSyncAt
              ? `Database synced ${lowerFirst(fmtRelative(r.lastDatabaseSyncAt))}`
              : "SBP Database"}
          </span>
        ) : null}
        {r.platforms.includes("ecommurz") ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title="Ecommurz">
            <SourceIcon source="ecommurz" className="h-3 w-3" />
            {r.lastEcommurzSyncAt
              ? `Ecommurz synced ${lowerFirst(fmtRelative(r.lastEcommurzSyncAt))}`
              : "Ecommurz"}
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
    const out: { id: string; name: string; todo: number; candidates: number }[] = [];
    for (const r of runs.data ?? []) {
      let t = out.find((x) => x.id === r.positionId);
      if (!t) {
        t = { id: r.positionId, name: r.role, todo: 0, candidates: 0 };
        out.push(t);
      }
      t.todo += r.todo;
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
        description="Open a recruitment. AI sources and screens, you make the decisions."
        actions={
          <Button onClick={() => setNewOpen(true)}>
            <Plus /> Open recruitment
          </Button>
        }
      />
      {roles.length ? (
        <Segmented
          className="mb-6"
          value={active ?? ""}
          onChange={(id) => navigate({ search: { role: id }, replace: true })}
          options={roles.map((t) => ({
            value: t.id,
            label: t.name,
            count: t.todo || undefined,
          }))}
        />
      ) : null}

      {runs.loading && !runs.data ? (
        <LoadingBlock label="Loading recruitments" />
      ) : !roles.length ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={Briefcase}
            title="No recruitments yet"
            description="Open one to start sourcing on JobStreet and the SBP Database."
            action={
              <Button onClick={() => setNewOpen(true)}>
                <Plus /> Open recruitment
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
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
