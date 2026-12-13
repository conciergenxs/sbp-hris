import { useMemo, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LoadingBlock, Metric, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtDate, num, pct } from "@/lib/format";
import { CHART } from "@/lib/chart-colors";
import {
  workforceReport,
  type CountRow,
  type DepartmentRow,
  type Period,
  type WorkforceMonth,
} from "@/lib/api/reports";
import {
  ChartLegend,
  RankedBars,
  Refetching,
  ReportToolbar,
  TooltipCard,
  stackSegment,
} from "@/components/reports/chart-kit";
import {
  BAR_CURSOR,
  BAR_MAX,
  GRID,
  MUTED,
  TICK,
  niceTicks,
  foldTail,
} from "@/components/reports/chart-theme";

const JOINERS = CHART.plum;
const VOLUNTARY = CHART.magenta;
const INVOLUNTARY = CHART.amber;

type By = "company" | "department" | "status" | "tenure";

export function WorkforceTab({
  period,
  onPeriod,
}: {
  period: Period;
  onPeriod: (p: Period) => void;
}) {
  const scope = useScope();
  const { data: r, loading } = useApi(
    () => workforceReport(period, scope.entityIds),
    [period, scope.entityIds.join()],
  );
  const [by, setBy] = useState<By>("department");

  const months = r?.months ?? [];
  const busy = loading && !!r;
  const growth = r ? r.headcount - r.headcountStart : 0;
  const share = (n: number) => (r?.headcount ? (n / r.headcount) * 100 : 0);

  const byRows: CountRow[] = !r
    ? []
    : by === "company"
      ? r.byCompany
      : by === "department"
        ? r.byDepartment
        : by === "status"
          ? r.byStatus
          : r.byTenure;

  return (
    <div className="space-y-6">
      <ReportToolbar
        period={period}
        onPeriod={onPeriod}
        note={r ? `Headcount as of ${fmtDate(r.asOf)}` : undefined}
      />
      {!r ? (
        <LoadingBlock label="Loading workforce report" />
      ) : (
        <Refetching busy={busy}>
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
              <Metric
                label="Headcount"
                value={num(r.headcount)}
                foot={`${growth >= 0 ? "+" : ""}${num(growth)} since ${fmtDate(r.periodStart)}`}
              />
              <Metric label="Joiners" value={num(r.joiners)} foot={`Last ${period} months`} />
              <Metric
                label="Leavers"
                value={num(r.leavers)}
                foot={`${num(r.voluntary)} voluntary`}
              />
              <Metric
                label="Turnover, annualized"
                value={pct(r.annualizedTurnover)}
                foot={`Last ${period} months`}
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <Panel
                title="Headcount"
                description="Employees at each month end, today for this month"
              >
                <HeadcountChart rows={months} />
              </Panel>
              <Panel
                title="Joiners and leavers"
                description="People who started or left each month"
              >
                <ChartLegend
                  items={[
                    { label: "Joiners", color: JOINERS },
                    { label: "Leavers", color: VOLUNTARY },
                  ]}
                />
                <MovesChart rows={months} />
              </Panel>
              <Panel
                title="Turnover rate"
                description={`Monthly leavers ÷ average headcount. Annualized ${pct(r.annualizedTurnover)}.`}
              >
                <ChartLegend
                  items={[
                    { label: "Voluntary", color: VOLUNTARY },
                    { label: "Involuntary", color: INVOLUNTARY },
                  ]}
                />
                <TurnoverChart rows={months} />
              </Panel>
              <Panel
                title="Headcount by"
                actions={
                  <Segmented
                    variant="pill"
                    value={by}
                    onChange={setBy}
                    options={[
                      { value: "company", label: "Company" },
                      { value: "department", label: "Department" },
                      { value: "status", label: "Status" },
                      { value: "tenure", label: "Tenure" },
                    ]}
                  />
                }
              >
                <div className="-mx-2">
                  <RankedBars
                    rows={foldTail(byRows, by === "department" ? 7 : 99, (rest) => ({
                      key: "other",
                      label: `${rest.length} other departments`,
                      count: rest.reduce((s, x) => s + x.count, 0),
                    })).map((x) => ({
                      key: x.key,
                      label: x.label,
                      value: x.count,
                      display: num(x.count),
                      tip: [
                        { key: "hc", label: "employees", value: num(x.count) },
                        { key: "share", label: "of headcount", value: pct(share(x.count)) },
                      ],
                    }))}
                  />
                </div>
              </Panel>
            </div>

            <Panel
              title="By department"
              description={`Headcount today; joiners, leavers and annualized turnover over the last ${period} months`}
              flush
            >
              <DepartmentTable rows={r.departments} period={period} />
            </Panel>
          </div>
        </Refetching>
      )}
    </div>
  );
}

function HeadcountChart({ rows }: { rows: WorkforceMonth[] }) {
  const values = rows.map((r) => r.headcount);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const ticks = niceTicks(Math.max(0, lo - 6), hi + 4, 4);
  const last = rows.length - 1;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 20, right: 28, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} minTickGap={8} />
          <YAxis
            tick={TICK}
            axisLine={false}
            tickLine={false}
            width={40}
            allowDecimals={false}
            domain={[ticks[0]!, ticks[ticks.length - 1]!]}
            ticks={ticks}
          />
          <Tooltip
            cursor={{ stroke: MUTED, strokeWidth: 1 }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as WorkforceMonth | undefined;
              if (!active || !p) return null;
              return (
                <TooltipCard
                  title={p.fullLabel}
                  rows={[
                    { key: "hc", label: "employees", value: num(p.headcount), color: CHART.plum },
                    { key: "j", label: "joined", value: num(p.joiners) },
                    { key: "l", label: "left", value: num(p.leavers) },
                  ]}
                />
              );
            }}
          />
          <Area
            dataKey="headcount"
            stroke="none"
            fill={CHART.plum}
            fillOpacity={0.1}
            isAnimationActive={false}
          />
          <Line
            dataKey="headcount"
            stroke={CHART.plum}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={(p: { cx?: number; cy?: number; index?: number }) =>
              p.index === last ? (
                <circle
                  key="end"
                  cx={p.cx}
                  cy={p.cy}
                  r={4}
                  fill={CHART.plum}
                  stroke="#fff"
                  strokeWidth={2}
                />
              ) : (
                <g key={p.index} />
              )
            }
            activeDot={{ r: 4, fill: CHART.plum, stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="headcount"
              content={(p) =>
                p.index === last ? (
                  <text
                    x={Number(p.x)}
                    y={Number(p.y) - 10}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={600}
                    fill="#241a22"
                  >
                    {num(Number(p.value))}
                  </text>
                ) : null
              }
            />
          </Line>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function MovesChart({ rows }: { rows: WorkforceMonth[] }) {
  return (
    <div className="h-[13.5rem]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} minTickGap={8} />
          <YAxis tick={TICK} axisLine={false} tickLine={false} width={40} allowDecimals={false} />
          <Tooltip
            cursor={BAR_CURSOR}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as WorkforceMonth | undefined;
              if (!active || !p) return null;
              return (
                <TooltipCard
                  title={p.fullLabel}
                  rows={[
                    { key: "j", label: "joiners", value: num(p.joiners), color: JOINERS },
                    { key: "l", label: "leavers", value: num(p.leavers), color: VOLUNTARY },
                  ]}
                />
              );
            }}
          />
          <Bar
            dataKey="joiners"
            name="Joiners"
            fill={JOINERS}
            maxBarSize={12}
            radius={4}
            isAnimationActive={false}
          />
          <Bar
            dataKey="leavers"
            name="Leavers"
            fill={VOLUNTARY}
            maxBarSize={12}
            radius={4}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function TurnoverChart({ rows }: { rows: WorkforceMonth[] }) {
  const data = rows;
  const ticks = niceTicks(0, Math.max(0.5, ...rows.map((r) => r.turnover)), 3);
  return (
    <div className="h-[13.5rem]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} minTickGap={8} />
          <YAxis
            tick={TICK}
            axisLine={false}
            tickLine={false}
            width={40}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]!]}
            tickFormatter={(v: number) => `${v}%`}
          />
          <Tooltip
            cursor={BAR_CURSOR}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
              if (!active || !p) return null;
              return (
                <TooltipCard
                  title={p.fullLabel}
                  rows={[
                    { key: "t", label: "turnover", value: pct(p.turnover) },
                    {
                      key: "v",
                      label: "voluntary",
                      value: num(p.voluntary),
                      color: VOLUNTARY,
                    },
                    {
                      key: "i",
                      label: "involuntary",
                      value: num(p.involuntary),
                      color: INVOLUNTARY,
                    },
                  ]}
                />
              );
            }}
          />
          <Bar
            dataKey="voluntaryRate"
            stackId="t"
            fill={VOLUNTARY}
            maxBarSize={BAR_MAX}
            stroke="#fff"
            strokeWidth={2}
            shape={stackSegment([], ["involuntaryRate"])}
            isAnimationActive={false}
          />
          <Bar
            dataKey="involuntaryRate"
            stackId="t"
            fill={INVOLUNTARY}
            maxBarSize={BAR_MAX}
            stroke="#fff"
            strokeWidth={2}
            shape={stackSegment(["voluntaryRate"], [])}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function DepartmentTable({ rows, period }: { rows: DepartmentRow[]; period: Period }) {
  const columns: Column<DepartmentRow>[] = [
    {
      key: "name",
      header: "Department",
      cell: (d) => (
        <span className="whitespace-nowrap text-foreground">
          {d.name} <span className="text-muted-foreground">{d.costCenter}</span>
        </span>
      ),
      sort: (d) => d.name,
      csv: (d) => `${d.name} (${d.costCenter})`,
    },
    {
      key: "hc",
      header: "Headcount",
      align: "right",
      cell: (d) => num(d.headcount),
      sort: (d) => d.headcount,
    },
    {
      key: "join",
      header: "Joiners",
      align: "right",
      cell: (d) => num(d.joiners),
      sort: (d) => d.joiners,
    },
    {
      key: "leave",
      header: "Leavers",
      align: "right",
      cell: (d) => num(d.leavers),
      sort: (d) => d.leavers,
    },
    {
      key: "turnover",
      header: "Turnover",
      align: "right",
      cell: (d) => pct(d.turnover),
      sort: (d) => d.turnover,
      csv: (d) => d.turnover.toFixed(1),
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(d) => d.id}
      searchText={(d) => `${d.name} ${d.costCenter}`}
      searchPlaceholder="Search departments"
      exportName={`workforce-by-department-${period}m`}
      initialSort={{ key: "hc", dir: "desc" }}
      pageSize={20}
    />
  );
}
