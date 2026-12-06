import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarClock, ClipboardCheck, Gauge, Target, Trophy } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApi } from "@/lib/use-api";
import { fmtDate, num } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import { employeeById } from "@/mocks/data/employees";
import { departmentById } from "@/mocks/data/company";
import { bandByKey, getOverview, REVIEWER_LABEL, type BandKey } from "@/lib/api/performance";
import {
  EmptyState,
  LoadingBlock,
  Metric,
  PageHeader,
  Panel,
  Segmented,
} from "@/components/app/page";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import {
  BandBadge,
  CycleStatusBadge,
  InfoTip,
  Meter,
  REVIEWER_COLOR,
  ScoreValue,
  usePerfScope,
} from "@/components/performance/common";
import { IdpDialog } from "@/components/performance/idp-dialog";
import { DistributionChart, DistributionTable } from "@/components/performance/distribution-chart";

export const Route = createFileRoute("/_app/performance/")({
  component: OverviewPage,
});

function OverviewPage() {
  const { scope, key } = usePerfScope();
  const q = useApi(() => getOverview(scope), [key]);
  const [kpiBy, setKpiBy] = useState<"department" | "company">("department");
  const [pip, setPip] = useState<string | null>(null);
  const o = q.data;

  return (
    <>
      <PageHeader
        title="Performance overview"
        description="360 KPI performance across SBP Group: review progress, KPI health, rating distribution and the people who need attention."
        breadcrumb={[{ label: "Performance" }]}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/performance/goals">Goals & KPI</Link>
            </Button>
            {o?.activeCycle ? (
              <Button asChild>
                <Link to="/performance/reviews/$cycleId" params={{ cycleId: o.activeCycle.id }}>
                  Open {o.activeCycle.name}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      {!o ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Metric
              label="Review completion"
              value={o.activeCycle ? `${o.activeCycle.completion.toFixed(0)}%` : "-"}
              tone="brand"
              icon={ClipboardCheck}
              foot={
                o.activeCycle
                  ? `${num(o.activeCycle.reviewsSubmitted)} of ${num(o.activeCycle.reviewsTotal)} reviews`
                  : "No open cycle"
              }
            />
            <Metric
              label="KPIs on track"
              value={`${o.goals.total ? Math.round((o.goals.onTrack / Math.max(1, o.goals.onTrack + o.goals.atRisk + o.goals.offTrack)) * 100) : 0}%`}
              tone="success"
              icon={Target}
              foot={`${num(o.goals.atRisk)} at risk, ${num(o.goals.offTrack)} off track`}
            />
            <Metric
              label="Average KPI achievement"
              value={`${o.goals.avgAchievement.toFixed(1)}%`}
              icon={Gauge}
              foot="Against target pace"
            />
            <Metric
              label="Average final score"
              value={o.published ? o.published.avgScore.toFixed(2) : "-"}
              foot={o.published ? o.published.cycleName : "No published cycle"}
            />
            <Metric
              label="Goal approvals waiting"
              value={num(o.goals.pendingApproval)}
              tone={o.goals.pendingApproval ? "warning" : "default"}
              foot={`${num(o.goals.checkInsLast30)} check-ins in 30 days`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
            <Panel
              title={o.activeCycle ? o.activeCycle.name : "Active review"}
              description={
                o.activeCycle ? `Reviews close ${fmtDate(o.activeCycle.reviewEnd)}` : undefined
              }
              actions={o.activeCycle ? <CycleStatusBadge status={o.activeCycle.status} /> : null}
            >
              {o.activeCycle ? (
                <div className="space-y-4">
                  {o.byType.map((t) => {
                    const p = t.total ? (t.submitted / t.total) * 100 : 0;
                    return (
                      <div key={t.type}>
                        <div className="mb-1.5 flex items-center justify-between text-sm">
                          <span className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ background: REVIEWER_COLOR[t.type] }}
                            />
                            {REVIEWER_LABEL[t.type]}
                          </span>
                          <span className="tabular text-muted-foreground">
                            <span className="font-semibold text-foreground">{p.toFixed(0)}%</span>{" "}
                            of {num(t.total)}
                          </span>
                        </div>
                        <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                          <div className="bg-success" style={{ width: `${p}%` }} />
                          <div
                            className="bg-warning/60"
                            style={{ width: `${t.total ? (t.draft / t.total) * 100 : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-4 border-t pt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-success" /> Submitted
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-warning/60" /> Draft
                    </span>
                    <Link
                      to="/performance/reviews/$cycleId"
                      params={{ cycleId: o.activeCycle.id }}
                      className="ml-auto inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      Send reminders <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 pt-2">
                    {[
                      { l: "Employees in review", v: num(o.activeCycle.participants) },
                      {
                        l: "Reviews still open",
                        v: num(o.activeCycle.reviewsTotal - o.activeCycle.reviewsSubmitted),
                      },
                      { l: "Reviews close", v: fmtDate(o.activeCycle.reviewEnd) },
                      {
                        l: "Next milestone",
                        v: o.activeCycle.nextMilestone ? o.activeCycle.nextMilestone.label : "None",
                      },
                    ].map((x) => (
                      <div key={x.l} className="rounded-lg bg-muted/60 px-3 py-2.5">
                        <dt className="text-xs text-muted-foreground">{x.l}</dt>
                        <dd className="mt-0.5 truncate text-sm font-semibold" title={x.v}>
                          {x.v}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <EmptyState icon={ClipboardCheck} title="No review cycle is open" />
              )}
            </Panel>
            <Panel
              title="Completion by department"
              description="Share of reviews submitted for each department's employees."
            >
              <div style={{ height: Math.max(200, o.byDepartment.length * 26) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={o.byDepartment.map((d) => ({
                      name: d.name,
                      pct: d.total ? Math.round((d.submitted / d.total) * 100) : 0,
                    }))}
                    layout="vertical"
                    margin={{ top: 0, right: 16, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid stroke={CHART.grid} horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} unit="%" {...axisProps} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      {...axisProps}
                      tick={{ fill: CHART.axis, fontSize: 11 }}
                    />
                    <RTooltip formatter={(v) => [`${v}%`, "Submitted"]} />
                    <Bar dataKey="pct" fill={CHART.plum} radius={[0, 3, 3, 0]} barSize={12} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel
              title="Rating distribution"
              description={
                o.published
                  ? `${o.published.cycleName}, ${num(o.published.participants)} employees after calibration, against the target curve.`
                  : undefined
              }
            >
              {o.published ? (
                <div className="space-y-4">
                  <DistributionChart distribution={o.published.distribution} height={250} />
                  <DistributionTable distribution={o.published.distribution} />
                </div>
              ) : (
                <EmptyState title="No published results yet" />
              )}
            </Panel>
            <Panel
              title="KPI achievement"
              description="Average achievement against target pace for active individual KPIs. 100% means on target."
              actions={
                <Segmented
                  value={kpiBy}
                  onChange={setKpiBy}
                  options={[
                    { value: "department", label: "Department" },
                    { value: "company", label: "Company" },
                  ]}
                />
              }
            >
              <div
                style={{
                  height: Math.max(
                    240,
                    (kpiBy === "department" ? o.kpiByDepartment.length : o.kpiByCompany.length) *
                      24,
                  ),
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={(kpiBy === "department" ? o.kpiByDepartment : o.kpiByCompany).map(
                      (x) => ({ name: x.name, avg: x.avg, on: x.onTrackPct, goals: x.goals }),
                    )}
                    layout="vertical"
                    margin={{ top: 0, right: 16, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid stroke={CHART.grid} horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[60, 120]}
                      unit="%"
                      {...axisProps}
                      allowDataOverflow
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={kpiBy === "department" ? 150 : 170}
                      {...axisProps}
                      tick={{ fill: CHART.axis, fontSize: 11 }}
                    />
                    <ReferenceLine x={100} stroke={CHART.green} strokeDasharray="4 4" />
                    <RTooltip
                      formatter={(v, n, p) =>
                        n === "avg"
                          ? [
                              `${Number(v).toFixed(1)}% (${(p.payload as { on: number }).on.toFixed(0)}% on track, ${(p.payload as { goals: number }).goals} KPIs)`,
                              "Achievement",
                            ]
                          : [String(v), String(n)]
                      }
                    />
                    <Bar dataKey="avg" radius={[0, 3, 3, 0]} barSize={12}>
                      {(kpiBy === "department" ? o.kpiByDepartment : o.kpiByCompany).map((x, i) => (
                        <Cell
                          key={i}
                          fill={x.avg >= 95 ? CHART.green : x.avg >= 80 ? CHART.amber : "#C4320A"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel
              title="Top performers"
              description={o.published?.cycleName}
              actions={<Trophy className="h-4 w-4 text-amber" />}
            >
              {o.topPerformers.length ? (
                <ul className="divide-y">
                  {o.topPerformers.map((p, i) => (
                    <li key={p.employeeId} className="flex items-center gap-3 py-2">
                      <span className="w-4 text-xs font-semibold text-muted-foreground tabular">
                        {i + 1}
                      </span>
                      <Link
                        to="/performance/reviews/$cycleId"
                        params={{ cycleId: o.published!.cycleId }}
                        search={{ employee: p.employeeId }}
                        className="min-w-0 flex-1"
                      >
                        <EmployeeCell
                          employeeId={p.employeeId}
                          size={28}
                          link={false}
                          sub={departmentById(employeeById(p.employeeId)?.departmentId ?? "")?.name}
                        />
                      </Link>
                      <ScoreValue score={p.score} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No results yet" />
              )}
            </Panel>
            <Panel
              title={
                <span className="inline-flex items-center gap-1.5">
                  Needs a performance improvement plan
                  <InfoTip>
                    Employees rated Needs improvement or Unsatisfactory in the latest published
                    cycle, after calibration.
                  </InfoTip>
                </span>
              }
              description={`${num(o.needsPip.length)} employees, ${num(o.needsPip.filter((p) => p.hasPip).length)} with a plan`}
            >
              {o.needsPip.length ? (
                <ul className="max-h-[22rem] divide-y overflow-y-auto">
                  {[...o.needsPip]
                    .sort((a, b) => Number(a.hasPip) - Number(b.hasPip) || a.score - b.score)
                    .map((p) => (
                      <li key={p.employeeId} className="flex items-center gap-3 py-2">
                        <div className="min-w-0 flex-1">
                          <EmployeeCell employeeId={p.employeeId} size={28} />
                          <div className="mt-1 flex items-center gap-2 pl-[38px]">
                            <ScoreValue score={p.score} className="text-xs" />
                            <BandBadge band={p.band} short />
                          </div>
                        </div>
                        {p.hasPip ? (
                          <Button size="sm" variant="ghost" asChild>
                            <Link to="/performance/talent" search={{ tab: "idp" }}>
                              View plan
                            </Link>
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => setPip(p.employeeId)}>
                            Start PIP
                          </Button>
                        )}
                      </li>
                    ))}
                </ul>
              ) : (
                <EmptyState title="No one below expectations" />
              )}
            </Panel>
            <Panel
              title="Coming up"
              actions={<CalendarClock className="h-4 w-4 text-muted-foreground" />}
            >
              {o.milestones.length ? (
                <ul className="space-y-3">
                  {o.milestones.map((m, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <div className="w-12 shrink-0 rounded-md bg-secondary py-1 text-center">
                        <div className="text-[10px] text-plum">{fmtDate(m.date).split(" ")[1]}</div>
                        <div className="text-sm font-bold leading-none text-plum">
                          {fmtDate(m.date).split(" ")[0]}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{m.label}</p>
                        <Link
                          to="/performance/reviews/$cycleId"
                          params={{ cycleId: m.cycleId }}
                          className="text-xs text-muted-foreground hover:text-primary"
                        >
                          {m.cycleName}
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="Nothing scheduled" />
              )}
              {o.activeCycle ? (
                <div className="mt-4 border-t pt-3">
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>{o.activeCycle.name}</span>
                    <span className="tabular">{o.activeCycle.completion.toFixed(0)}%</span>
                  </div>
                  <Meter value={o.activeCycle.completion} />
                </div>
              ) : null}
            </Panel>
          </div>
        </div>
      )}
      <IdpDialog
        open={!!pip}
        onOpenChange={(v) => !v && setPip(null)}
        employeeId={pip}
        kind="Performance improvement plan"
      />
    </>
  );
}
