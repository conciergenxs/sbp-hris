import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarClock, ClipboardCheck, Plus, RefreshCw, Send, Users } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { fmtDate, num } from "@/lib/format";
import { listCycles, REVIEWER_LABEL, type CycleSummary } from "@/lib/api/performance";
import {
  EmptyState,
  LoadingBlock,
  Metric,
  PageHeader,
  Panel,
  Segmented,
} from "@/components/app/page";
import { Button } from "@/components/ui/button";
import {
  CycleStatusBadge,
  Meter,
  REVIEWER_COLOR,
  usePerfScope,
} from "@/components/performance/common";
import { CreateCycleDialog } from "@/components/performance/cycle-wizard";
import { ScoringModel } from "@/components/performance/scoring-model";

export const Route = createFileRoute("/_app/performance/reviews/")({
  component: ReviewsPage,
});

type Filter = "all" | "active" | "upcoming" | "completed";

function ReviewsPage() {
  const { scope, key } = usePerfScope();
  const q = useApi(() => listCycles(scope), [key]);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const cycles = q.data;
  const match = (c: CycleSummary) =>
    filter === "all" ||
    (filter === "active" && (c.status === "In progress" || c.status === "Calibration")) ||
    (filter === "upcoming" && (c.status === "Scheduled" || c.status === "Draft")) ||
    (filter === "completed" && c.status === "Published");
  const list = cycles?.filter(match) ?? [];
  const active = cycles?.filter((c) => c.status === "In progress" && !c.rolling) ?? [];
  const main = active[0];

  return (
    <>
      <PageHeader
        title="Review cycles"
        description="360 performance reviews that combine KPI results with competency feedback from self, manager, peers and direct reports."
        breadcrumb={[{ label: "Performance", to: "/performance" }, { label: "Review cycles" }]}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus /> New review cycle
          </Button>
        }
      />

      {!cycles ? (
        <LoadingBlock />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Metric
              label="Open cycles"
              value={num(cycles.filter((c) => c.status === "In progress").length)}
              icon={RefreshCw}
              foot={`${num(cycles.filter((c) => c.status === "Scheduled").length)} scheduled`}
            />
            <Metric
              label="Reviews submitted"
              value={main ? `${num(main.reviewsSubmitted)} of ${num(main.reviewsTotal)}` : "-"}
              icon={ClipboardCheck}
              foot={main ? main.name : "No open cycle"}
            />
            <Metric
              label="Completion"
              value={main ? `${main.completion.toFixed(0)}%` : "-"}
              tone="brand"
              foot={main ? `Reviews close ${fmtDate(main.reviewEnd)}` : undefined}
            />
            <Metric
              label="Employees in review"
              value={num(active.reduce((s, c) => s + c.participants, 0))}
              icon={Users}
              foot="Across open cycles"
            />
          </div>

          <div className="mb-4">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All", count: cycles.length },
                {
                  value: "active",
                  label: "Active",
                  count: cycles.filter(
                    (c) => c.status === "In progress" || c.status === "Calibration",
                  ).length,
                },
                {
                  value: "upcoming",
                  label: "Upcoming",
                  count: cycles.filter((c) => c.status === "Scheduled" || c.status === "Draft")
                    .length,
                },
                {
                  value: "completed",
                  label: "Completed",
                  count: cycles.filter((c) => c.status === "Published").length,
                },
              ]}
            />
          </div>

          {list.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {list.map((c) => (
                <CycleCard key={c.id} c={c} />
              ))}
            </div>
          ) : (
            <Panel>
              <EmptyState
                icon={CalendarClock}
                title="No cycles in this view"
                description="Create a review cycle to start collecting KPI results and 360 feedback."
                action={<Button onClick={() => setOpen(true)}>New review cycle</Button>}
              />
            </Panel>
          )}

          {main ? (
            <Panel
              className="mt-6"
              title="How the final score is calculated"
              description={`Default model used by ${main.name}. Each cycle can set its own weights.`}
            >
              <ScoringModel
                weights={main.weights}
                reviewerWeights={{ self: 10, manager: 50, peer: 20, report: 20 }}
                reviewerTypes={main.reviewerTypes}
                anonymous={{ peer: true, report: true }}
                minAnonymous={2}
              />
            </Panel>
          ) : null}
        </>
      )}
      <CreateCycleDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function CycleCard({ c }: { c: CycleSummary }) {
  return (
    <Link
      to="/performance/reviews/$cycleId"
      params={{ cycleId: c.id }}
      className="group block rounded-xl border bg-card p-5 transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-foreground group-hover:text-primary">
            {c.name}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {c.purpose}
            {c.rolling ? ", rolling" : ""}, {c.templateName}
          </p>
        </div>
        <CycleStatusBadge status={c.status} />
      </div>
      <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>
      <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
        <div>
          <div className="text-muted-foreground">Period</div>
          <div className="mt-0.5 font-medium">
            {c.rolling ? "Per employee" : `${fmtDate(c.periodStart)} to ${fmtDate(c.periodEnd)}`}
          </div>
        </div>
        <div>
          <div className="text-muted-foreground">Employees</div>
          <div className="mt-0.5 font-medium tabular">{num(c.participants)}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Weights</div>
          <div className="mt-0.5 font-medium">
            KPI {c.weights.kpi}%, 360 {c.weights.competency}%
          </div>
        </div>
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">
            {c.status === "Scheduled"
              ? `${num(c.reviewsTotal)} reviews assigned`
              : `${num(c.reviewsSubmitted)} of ${num(c.reviewsTotal)} reviews submitted`}
          </span>
          <span className="font-semibold tabular">{c.completion.toFixed(0)}%</span>
        </div>
        <Meter
          value={c.completion}
          color={c.status === "Published" ? "bg-success" : "bg-primary"}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {c.reviewerTypes.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 text-muted-foreground">
              <span className="h-2 w-2 rounded-full" style={{ background: REVIEWER_COLOR[t] }} />
              {REVIEWER_LABEL[t]}
            </span>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          {c.status === "Published" ? (
            <>
              <Send className="h-3.5 w-3.5" /> Published {fmtDate(c.publishedAt)},{" "}
              {num(c.acknowledged)} acknowledged
            </>
          ) : c.nextMilestone ? (
            <>
              <CalendarClock className="h-3.5 w-3.5" /> {c.nextMilestone.label}{" "}
              {fmtDate(c.nextMilestone.date)}
            </>
          ) : null}
        </span>
      </div>
    </Link>
  );
}
