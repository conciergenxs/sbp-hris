import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, Download } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { departmentById, entityById, positionById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  bandByKey,
  fmtGoalValue,
  getReport,
  listCycles,
  listGoals,
  type GoalRow,
  type ReportData,
} from "@/lib/api/performance";
import {
  EmptyState,
  LoadingBlock,
  Metric,
  PageHeader,
  Panel,
  Segmented,
} from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AchievementBar,
  BandBadge,
  CycleStatusBadge,
  HealthBadge,
  InfoTip,
  ScoreValue,
  usePerfScope,
} from "@/components/performance/common";
import { DistributionChart } from "@/components/performance/distribution-chart";

export const Route = createFileRoute("/_app/performance/reports")({
  component: ReportsPage,
});

type Tab = "results" | "heatmap" | "distribution" | "goals";
type Row = ReportData["rows"][number];

function ReportsPage() {
  const { scope, key } = usePerfScope();
  const cyclesQ = useApi(() => listCycles(scope), [key]);
  const reportable = useMemo(
    () => (cyclesQ.data ?? []).filter((c) => c.status !== "Scheduled" && c.status !== "Draft"),
    [cyclesQ.data],
  );
  const [cycleId, setCycleId] = useState<string | null>(null);
  useEffect(() => {
    if (!cycleId && reportable.length)
      setCycleId((reportable.find((c) => c.status === "Published") ?? reportable[0])!.id);
  }, [reportable, cycleId]);
  const repQ = useApi(
    () => (cycleId ? getReport(cycleId, scope) : Promise.resolve(null)),
    [cycleId, key],
  );
  const goalsQ = useApi(() => listGoals(scope), [key]);
  const [tab, setTab] = useState<Tab>("results");
  const r = repQ.data;
  const scored = r ? r.rows.filter((x) => x.finalScore !== null) : [];
  const avg = scored.length ? scored.reduce((s, x) => s + x.finalScore!, 0) / scored.length : null;
  const avgKpi = (() => {
    const k = r ? r.rows.filter((x) => x.kpiScore !== null) : [];
    return k.length ? k.reduce((s, x) => s + x.kpiScore!, 0) / k.length : null;
  })();
  const avg360 = (() => {
    const k = r ? r.rows.filter((x) => x.competencyScore !== null) : [];
    return k.length ? k.reduce((s, x) => s + x.competencyScore!, 0) / k.length : null;
  })();
  const calibrated = r ? r.rows.filter((x) => x.calibration).length : 0;

  return (
    <>
      <PageHeader
        title="Performance reports"
        description="Review results, competency strengths by department, rating distribution and KPI results. Every table exports to CSV."
        breadcrumb={[{ label: "Performance", to: "/performance" }, { label: "Reports" }]}
        actions={
          <Select value={cycleId ?? ""} onValueChange={setCycleId}>
            <SelectTrigger className="h-9 w-72" aria-label="Review cycle">
              <SelectValue placeholder="Select a review cycle" />
            </SelectTrigger>
            <SelectContent>
              {reportable.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                  <span className="ml-1 text-muted-foreground">({c.status.toLowerCase()})</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {!r && tab !== "goals" ? (
        repQ.loading || cyclesQ.loading || !cycleId ? (
          <LoadingBlock />
        ) : (
          <EmptyState icon={BarChart3} title="No review results to report yet" />
        )
      ) : (
        <div className="space-y-6">
          {r ? (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <Metric
                label="Cycle"
                value={<span className="text-base">{r.cycle.name}</span>}
                foot={
                  <span className="inline-flex items-center gap-2">
                    <CycleStatusBadge status={r.cycle.status} />
                    {r.cycle.publishedAt
                      ? `Published ${fmtDate(r.cycle.publishedAt)}`
                      : `Reviews close ${fmtDate(r.cycle.reviewEnd)}`}
                  </span>
                }
              />
              <Metric
                label="Employees scored"
                value={`${num(scored.length)} of ${num(r.rows.length)}`}
                tone="brand"
              />
              <Metric
                label="Average final score"
                value={avg !== null ? avg.toFixed(2) : "-"}
                foot={avg !== null ? bandByKey(bandOfKey(avg)).label : undefined}
              />
              <Metric
                label="Average KPI and 360 scores"
                value={`${avgKpi?.toFixed(2) ?? "-"} and ${avg360?.toFixed(2) ?? "-"}`}
                foot={`Weighted ${r.cycle.weights.kpi}% KPI, ${r.cycle.weights.competency}% 360`}
              />
              <Metric
                label="Calibrated"
                value={num(calibrated)}
                foot={`${r.rows.length ? ((calibrated / r.rows.length) * 100).toFixed(1) : 0}% of employees`}
              />
            </div>
          ) : null}
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "results", label: "Review results" },
              { value: "heatmap", label: "Competency heatmap" },
              { value: "distribution", label: "Distribution" },
              { value: "goals", label: "KPI results" },
            ]}
          />
          {tab === "results" && r ? <ResultsTable report={r} /> : null}
          {tab === "heatmap" && r ? <Heatmap report={r} /> : null}
          {tab === "distribution" && r ? <Distribution report={r} /> : null}
          {tab === "goals" ? <GoalResults goals={goalsQ.data} loading={goalsQ.loading} /> : null}
        </div>
      )}
    </>
  );
}

const bandOfKey = (s: number) =>
  (s >= 4.2 ? 5 : s >= 3.4 ? 4 : s >= 2.6 ? 3 : s >= 1.8 ? 2 : 1) as 1 | 2 | 3 | 4 | 5;

// ── Results table ───────────────────────────────────────────────────────────

function ResultsTable({ report }: { report: ReportData }) {
  const comps = report.template.competencies;
  const columns: Column<Row>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (x) => <EmployeeCell employeeId={x.employeeId} link={false} />,
      sort: (x) => employeeById(x.employeeId)?.fullName,
      csv: (x) => employeeById(x.employeeId)?.fullName,
    },
    {
      key: "nik",
      header: "Employee ID",
      cell: (x) => (
        <span className="text-xs text-muted-foreground tabular">
          {employeeById(x.employeeId)?.employeeId}
        </span>
      ),
      csv: (x) => employeeById(x.employeeId)?.employeeId,
      hideOnMobile: true,
    },
    {
      key: "position",
      header: "Position",
      cell: () => null,
      csv: (x) => positionById(employeeById(x.employeeId)?.positionId ?? "")?.name,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "dept",
      header: "Department",
      cell: (x) => (
        <span className="whitespace-nowrap text-sm">
          {departmentById(x.departmentId)?.name}
          <span className="ml-1 text-xs text-muted-foreground">{entityById(x.entityId)?.code}</span>
        </span>
      ),
      sort: (x) => departmentById(x.departmentId)?.name,
      csv: (x) => departmentById(x.departmentId)?.name,
      hideOnMobile: true,
    },
    {
      key: "company",
      header: "Company",
      cell: () => null,
      csv: (x) => entityById(x.entityId)?.legalName,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "kpi",
      header: "KPI",
      cell: (x) => <ScoreValue score={x.kpiScore} muted />,
      sort: (x) => x.kpiScore,
      csv: (x) => x.kpiScore?.toFixed(2),
      align: "right",
    },
    {
      key: "360",
      header: "360",
      cell: (x) => <ScoreValue score={x.competencyScore} muted />,
      sort: (x) => x.competencyScore,
      csv: (x) => x.competencyScore?.toFixed(2),
      align: "right",
    },
    {
      key: "final",
      header: "Final",
      cell: (x) => <ScoreValue score={x.finalScore} />,
      sort: (x) => x.finalScore,
      csv: (x) => x.finalScore?.toFixed(2),
      align: "right",
    },
    ...comps.map<Column<Row>>((c) => ({
      key: `c-${c.id}`,
      header: c.name,
      cell: () => null,
      csv: (x) => x.competency[c.id]?.toFixed(2),
      className: "hidden",
      headClassName: "hidden",
    })),
    {
      key: "band",
      header: "Rating",
      cell: (x) => (
        <span className="inline-flex items-center gap-1">
          <BandBadge band={x.finalBand} />
          {x.calibration ? (
            <InfoTip>
              Calibrated from {bandByKey(x.calibration.fromBand).label}: {x.calibration.reason}
            </InfoTip>
          ) : null}
        </span>
      ),
      sort: (x) => x.finalBand,
      csv: (x) => (x.finalBand ? bandByKey(x.finalBand).label : ""),
    },
    {
      key: "cal",
      header: "Calibration reason",
      cell: () => null,
      csv: (x) => x.calibration?.reason ?? "",
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "ack",
      header: "Acknowledged",
      cell: (x) =>
        x.acknowledgement ? (
          <StatusBadge tone={x.acknowledgement.status === "Acknowledged" ? "success" : "neutral"}>
            {x.acknowledgement.status}
          </StatusBadge>
        ) : (
          <span className="text-xs text-muted-foreground">-</span>
        ),
      sort: (x) => x.acknowledgement?.status,
      csv: (x) => x.acknowledgement?.status ?? "",
      hideOnMobile: true,
    },
  ];
  return (
    <Panel
      title="Review results"
      description={
        <>
          The export adds position, company, each competency score and the calibration reason.{" "}
          <Link
            to="/performance/reviews/$cycleId"
            params={{ cycleId: report.cycle.id }}
            className="text-primary hover:underline"
          >
            Open the cycle
          </Link>{" "}
          for the full score breakdown per employee.
        </>
      }
      flush
    >
      <DataTable
        rows={report.rows}
        columns={columns}
        rowKey={(x) => x.employeeId}
        searchText={(x) =>
          `${employeeById(x.employeeId)?.fullName ?? ""} ${employeeById(x.employeeId)?.employeeId ?? ""}`
        }
        searchPlaceholder="Search employee"
        filters={[
          {
            key: "band",
            label: "Ratings",
            options: [5, 4, 3, 2, 1].map((b) => ({
              value: String(b),
              label: bandByKey(b as 1).label,
            })),
            match: (x, v) => String(x.finalBand) === v,
          },
          {
            key: "company",
            label: "Companies",
            options: [...new Set(report.rows.map((x) => x.entityId))].map((id) => ({
              value: id,
              label: entityById(id)?.shortName ?? id,
            })),
            match: (x, v) => x.entityId === v,
          },
          {
            key: "dept",
            label: "Departments",
            options: [...new Set(report.rows.map((x) => x.departmentId))]
              .map((id) => ({ value: id, label: departmentById(id)?.name ?? id }))
              .sort((a, b) => a.label.localeCompare(b.label)),
            match: (x, v) => x.departmentId === v,
          },
        ]}
        initialSort={{ key: "final", dir: "desc" }}
        exportName={`review-results-${report.cycle.id}`}
        emptyTitle="No employees in this cycle"
      />
    </Panel>
  );
}

// ── Heatmap ─────────────────────────────────────────────────────────────────

function heat(v: number | undefined) {
  if (v === undefined) return { background: "transparent", color: "inherit" };
  // 2.4 → amber, 3.0 → neutral, 3.8+ → green
  if (v >= 3.6) return { background: "#D9F2E6", color: "#0B6B4B" };
  if (v >= 3.3) return { background: "#EAF6EF", color: "#12805C" };
  if (v >= 3.0) return { background: "#F4F1F4", color: "#4A2047" };
  if (v >= 2.7) return { background: "#FFF5DB", color: "#8A6200" };
  return { background: "#FDE7DF", color: "#A3290A" };
}

function Heatmap({ report }: { report: ReportData }) {
  const comps = report.template.competencies;
  const [sortBy, setSortBy] = useState<string>("n");
  const rows = useMemo(
    () =>
      [...report.heatmap].sort((a, b) =>
        sortBy === "n" ? b.n - a.n : (b.values[sortBy] ?? 0) - (a.values[sortBy] ?? 0),
      ),
    [report.heatmap, sortBy],
  );
  const groupAvg = Object.fromEntries(
    comps.map((c) => {
      const xs = report.rows
        .map((r) => r.competency[c.id])
        .filter((v): v is number => v !== undefined);
      return [c.id, xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : undefined];
    }),
  );
  const exportCsv = () => {
    const head = ["Department", "Employees", ...comps.map((c) => c.name)];
    const lines = [
      head,
      ...rows.map((r) => [
        r.name,
        String(r.n),
        ...comps.map((c) => r.values[c.id]?.toFixed(2) ?? ""),
      ]),
    ];
    const csv = lines.map((l) => l.map((x) => `"${x.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `competency-heatmap-${report.cycle.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  if (!rows.length)
    return (
      <EmptyState
        title="No 360 feedback to report"
        description="The heatmap fills in as reviews are submitted."
      />
    );
  return (
    <Panel
      title="Competency heatmap"
      description="Average 360 rating per competency, blended across reviewer groups with the cycle's weights. Select a column header to sort."
      actions={
        <Button size="sm" variant="outline" onClick={exportCsv}>
          <Download /> Export CSV
        </Button>
      }
      flush
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-2.5 font-medium">
                <button
                  type="button"
                  className={cn("hover:text-foreground", sortBy === "n" && "text-foreground")}
                  onClick={() => setSortBy("n")}
                >
                  Department
                </button>
              </th>
              {comps.map((c) => (
                <th key={c.id} className="px-2 py-2.5 text-center font-medium">
                  <button
                    type="button"
                    className={cn("hover:text-foreground", sortBy === c.id && "text-foreground")}
                    onClick={() => setSortBy(c.id)}
                    title={c.description}
                  >
                    {c.name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.departmentId} className="border-b last:border-0">
                <td className="whitespace-nowrap px-4 py-1.5">
                  <span className="font-medium">{r.name}</span>
                  <span className="ml-1.5 text-xs text-muted-foreground">{r.n}</span>
                </td>
                {comps.map((c) => {
                  const v = r.values[c.id];
                  return (
                    <td key={c.id} className="px-1 py-1">
                      <div
                        className="rounded px-2 py-1.5 text-center text-xs font-semibold tabular"
                        style={heat(v)}
                      >
                        {v?.toFixed(2) ?? "-"}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="bg-muted/50">
              <td className="px-4 py-2 text-xs font-semibold">All employees</td>
              {comps.map((c) => (
                <td key={c.id} className="px-1 py-1 text-center text-xs font-semibold tabular">
                  {groupAvg[c.id]?.toFixed(2) ?? "-"}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
        <span>Scale 1 to 5:</span>
        {[
          { l: "Below 2.70", v: 2.5 },
          { l: "2.70 to 2.99", v: 2.8 },
          { l: "3.00 to 3.29", v: 3.1 },
          { l: "3.30 to 3.59", v: 3.4 },
          { l: "3.60 and above", v: 3.8 },
        ].map((x) => (
          <span key={x.l} className="inline-flex items-center gap-1.5">
            <span className="h-3 w-5 rounded" style={{ background: heat(x.v).background }} />
            {x.l}
          </span>
        ))}
      </div>
    </Panel>
  );
}

// ── Distribution ────────────────────────────────────────────────────────────

function Distribution({ report }: { report: ReportData }) {
  const byCompany = useMemo(() => {
    const m = new Map<string, Record<number, number>>();
    for (const r of report.rows) {
      if (!r.finalBand) continue;
      const x = m.get(r.entityId) ?? {};
      x[r.finalBand] = (x[r.finalBand] ?? 0) + 1;
      m.set(r.entityId, x);
    }
    return [...m.entries()].map(([id, x]) => {
      const total = Object.values(x).reduce((s, v) => s + v, 0);
      return {
        name: entityById(id)?.shortName ?? id,
        total,
        ...Object.fromEntries(
          [1, 2, 3, 4, 5].map((b) => [
            `b${b}`,
            total ? +(((x[b] ?? 0) / total) * 100).toFixed(1) : 0,
          ]),
        ),
      };
    });
  }, [report.rows]);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="Rating distribution against target"
        description="Calculated bands before calibration, final bands after calibration, and the target curve."
      >
        <DistributionChart distribution={report.distribution} showCalculated height={280} />
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 font-medium">Rating</th>
              <th className="py-2 text-right font-medium">Calculated</th>
              <th className="py-2 text-right font-medium">Final</th>
              <th className="py-2 text-right font-medium">Target</th>
              <th className="py-2 text-right font-medium">Gap</th>
            </tr>
          </thead>
          <tbody>
            {report.distribution.map((d) => {
              const gap = d.calibratedPct - d.targetPct;
              return (
                <tr key={d.band} className="border-b last:border-0">
                  <td className="py-1.5">
                    <BandBadge band={d.band} />
                  </td>
                  <td className="py-1.5 text-right tabular text-muted-foreground">{d.count}</td>
                  <td className="py-1.5 text-right font-medium tabular">
                    {d.calibrated}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({d.calibratedPct.toFixed(1)}%)
                    </span>
                  </td>
                  <td className="py-1.5 text-right tabular text-muted-foreground">
                    {d.targetPct}%
                  </td>
                  <td
                    className={cn(
                      "py-1.5 text-right tabular",
                      Math.abs(gap) > 5 ? "font-medium text-warning" : "text-muted-foreground",
                    )}
                  >
                    {gap > 0 ? "+" : ""}
                    {gap.toFixed(1)} pts
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
      <Panel
        title="Distribution by company"
        description="Share of each company's scored employees in each final rating."
      >
        {byCompany.length ? (
          <div style={{ height: Math.max(220, byCompany.length * 52) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={byCompany}
                layout="vertical"
                margin={{ top: 0, right: 16, bottom: 0, left: 0 }}
                stackOffset="expand"
              >
                <CartesianGrid stroke={CHART.grid} horizontal={false} />
                <XAxis
                  type="number"
                  {...axisProps}
                  tickFormatter={(v) => `${Math.round(Number(v) * 100)}%`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  {...axisProps}
                  tick={{ fill: CHART.axis, fontSize: 11 }}
                />
                <RTooltip
                  formatter={(v, n) => [
                    `${Number(v).toFixed(1)}%`,
                    bandByKey(Number(String(n).slice(1)) as 1).label,
                  ]}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(v) => bandByKey(Number(String(v).slice(1)) as 1).short}
                />
                {[1, 2, 3, 4, 5].map((b) => (
                  <Bar
                    key={b}
                    dataKey={`b${b}`}
                    stackId="a"
                    fill={bandByKey(b as 1).color}
                    barSize={22}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState title="No final ratings yet" />
        )}
      </Panel>
    </div>
  );
}

// ── KPI results ─────────────────────────────────────────────────────────────

function GoalResults({ goals, loading }: { goals: GoalRow[] | undefined; loading: boolean }) {
  const [by, setBy] = useState<"company" | "department">("company");
  const indiv = useMemo(
    () => (goals ?? []).filter((g) => g.level === "individual" && g.approval === "approved"),
    [goals],
  );
  const chart = useMemo(() => {
    const m = new Map<string, { name: string; sum: number; n: number; on: number }>();
    for (const g of indiv) {
      if (g.state !== "active") continue;
      const k = by === "company" ? g.entityId : (g.departmentId ?? "");
      const name =
        by === "company"
          ? (entityById(g.entityId)?.shortName ?? k)
          : (departmentById(k)?.name ?? k);
      const x = m.get(k) ?? { name, sum: 0, n: 0, on: 0 };
      x.sum += Math.min(g.paceAchievement, 150);
      x.n += 1;
      if (g.health === "On track") x.on += 1;
      m.set(k, x);
    }
    return [...m.values()]
      .map((x) => ({
        name: x.name,
        avg: +(x.sum / x.n).toFixed(1),
        on: +((x.on / x.n) * 100).toFixed(0),
        n: x.n,
      }))
      .sort((a, b) => b.avg - a.avg);
  }, [indiv, by]);
  const columns: Column<GoalRow>[] = [
    {
      key: "owner",
      header: "Owner",
      cell: (g) => <EmployeeCell employeeId={g.ownerId} link={false} />,
      sort: (g) => employeeById(g.ownerId)?.fullName,
      csv: (g) => employeeById(g.ownerId)?.fullName,
    },
    {
      key: "goal",
      header: "KPI",
      cell: (g) => (
        <Link
          to="/performance/goals"
          search={{ goal: g.id }}
          className="block max-w-[20rem] truncate font-medium hover:text-primary"
          onClick={(e) => e.stopPropagation()}
        >
          {g.name}
        </Link>
      ),
      sort: (g) => g.name,
      csv: (g) => g.name,
    },
    {
      key: "dept",
      header: "Department",
      cell: (g) => (
        <span className="whitespace-nowrap text-sm">
          {departmentById(g.departmentId ?? "")?.name}
        </span>
      ),
      sort: (g) => departmentById(g.departmentId ?? "")?.name,
      csv: (g) => departmentById(g.departmentId ?? "")?.name,
      hideOnMobile: true,
    },
    {
      key: "company",
      header: "Company",
      cell: (g) => (
        <span className="text-xs text-muted-foreground">{entityById(g.entityId)?.code}</span>
      ),
      sort: (g) => entityById(g.entityId)?.code,
      csv: (g) => entityById(g.entityId)?.legalName,
      hideOnMobile: true,
    },
    {
      key: "weight",
      header: "Weight",
      cell: (g) => <span className="tabular">{g.weight ?? 0}%</span>,
      sort: (g) => g.weight,
      align: "right",
      hideOnMobile: true,
    },
    {
      key: "target",
      header: "Target",
      cell: (g) => (
        <span className="whitespace-nowrap tabular">
          {fmtGoalValue(g.unit, g.unitLabel, g.target)}
        </span>
      ),
      sort: (g) => g.target,
      csv: (g) => g.target,
      align: "right",
    },
    {
      key: "actual",
      header: "Actual",
      cell: (g) => (
        <span className="whitespace-nowrap tabular">
          {fmtGoalValue(g.unit, g.unitLabel, g.actual)}
        </span>
      ),
      sort: (g) => g.actual,
      csv: (g) => g.actual,
      align: "right",
    },
    {
      key: "ach",
      header: "Against pace",
      cell: (g) => <AchievementBar value={g.paceAchievement} health={g.health} />,
      sort: (g) => g.paceAchievement,
      csv: (g) => g.paceAchievement.toFixed(1),
    },
    {
      key: "health",
      header: "Health",
      cell: (g) =>
        g.health ? <HealthBadge health={g.health} /> : <StatusBadge>{"Closed"}</StatusBadge>,
      sort: (g) => g.health ?? g.state,
      csv: (g) => g.health ?? g.state,
    },
  ];
  return (
    <div className="space-y-6">
      <Panel
        title="KPI achievement"
        description="Average achievement against target pace for approved individual KPIs, capped at 150% per KPI."
        actions={
          <Segmented
            value={by}
            onChange={setBy}
            options={[
              { value: "company", label: "Company" },
              { value: "department", label: "Department" },
            ]}
          />
        }
      >
        {loading && !goals ? (
          <LoadingBlock />
        ) : (
          <div style={{ height: Math.max(200, chart.length * 30) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chart}
                layout="vertical"
                margin={{ top: 0, right: 24, bottom: 0, left: 0 }}
              >
                <CartesianGrid stroke={CHART.grid} horizontal={false} />
                <XAxis type="number" domain={[0, 130]} unit="%" {...axisProps} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={by === "company" ? 130 : 160}
                  {...axisProps}
                  tick={{ fill: CHART.axis, fontSize: 11 }}
                />
                <ReferenceLine x={100} stroke={CHART.green} strokeDasharray="4 4" />
                <RTooltip
                  formatter={(v, _n, p) => [
                    `${Number(v).toFixed(1)}% (${(p.payload as { on: number }).on}% on track, ${(p.payload as { n: number }).n} KPIs)`,
                    "Achievement",
                  ]}
                />
                <Bar dataKey="avg" radius={[0, 3, 3, 0]} barSize={14}>
                  {chart.map((x, i) => (
                    <Cell
                      key={i}
                      fill={x.avg >= 95 ? CHART.green : x.avg >= 80 ? CHART.amber : "#C4320A"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
      <Panel
        title="KPI results"
        description="Every approved individual KPI with target, latest actual and health."
        flush
      >
        <DataTable
          rows={goals ? indiv : undefined}
          loading={loading}
          columns={columns}
          rowKey={(g) => g.id}
          searchText={(g) => `${g.name} ${employeeById(g.ownerId)?.fullName ?? ""}`}
          searchPlaceholder="Search KPI or owner"
          filters={[
            {
              key: "health",
              label: "Health",
              options: ["On track", "At risk", "Off track"].map((h) => ({ value: h, label: h })),
              match: (g, v) => g.health === v,
            },
            {
              key: "company",
              label: "Companies",
              options: [...new Set(indiv.map((g) => g.entityId))].map((id) => ({
                value: id,
                label: entityById(id)?.shortName ?? id,
              })),
              match: (g, v) => g.entityId === v,
            },
          ]}
          initialSort={{ key: "ach", dir: "asc" }}
          exportName="kpi-results"
          emptyTitle="No approved KPIs"
        />
      </Panel>
    </div>
  );
}
