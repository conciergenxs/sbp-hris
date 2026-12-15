/**
 * Payroll reports: employer cost trend, cost by company / department / grade,
 * BPJS and PPh 21, the bank transfer recap and the GL journal export.
 * (Formerly the Payroll › Reports page.)
 */
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BookOpen, Wallet } from "lucide-react";
import { EmptyState, LoadingBlock, Metric, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { Button } from "@/components/ui/button";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtMonth, idr, idrShort, num, pct, plural } from "@/lib/format";
import { CHART } from "@/lib/chart-colors";
import {
  glJournal,
  payrollMonths,
  payrollReport,
  type BreakdownRow,
  type CostPoint,
} from "@/lib/api/payroll";
import { periodMonths, statutorySummary, type Period, type StatutoryRow } from "@/lib/api/reports";
import { downloadText, withToast } from "@/components/payroll/common";
import { wholeMonthsNote } from "@/components/reports/date-filter";
import {
  ChartLegend,
  RankedBars,
  Refetching,
  ReportToolbar,
  type ReportFilter,
  TooltipCard,
  stackSegment,
} from "@/components/reports/chart-kit";
import {
  BAR_CURSOR,
  BAR_MAX,
  GRID,
  TICK,
  compact,
  niceTicks,
  foldTail,
} from "@/components/reports/chart-theme";
import { titleNode } from "@/lib/title-case";
import { SalariesTab } from "@/components/payroll/salary-setup";

/** Stacked series of employer cost, in fixed categorical order. */
const COST_SERIES = [
  { key: "basic", label: "Basic salary", color: CHART.plum },
  { key: "other", label: "Allowances and other pay", color: CHART.magenta },
  { key: "overtime", label: "Overtime", color: CHART.amber },
  { key: "bpjsCompany", label: "BPJS company share", color: CHART.blue },
] as const;

type View = "department" | "company" | "level";
type TrendRow = CostPoint & { other: number; perHead: number; short: string };

const VIEW_LABEL: Record<View, string> = {
  department: "Department",
  company: "Company",
  level: "Grade",
};

/** Totals over the months of a period that have a calculated payroll. */
function costTotals(points: CostPoint[], period: Period | null) {
  if (!period) return null;
  const keys = new Set(periodMonths(period));
  const ps = points.filter((p) => keys.has(p.month) && p.headcount);
  const cost = ps.reduce((s, p) => s + p.employerCost, 0);
  const heads = ps.reduce((s, p) => s + p.headcount, 0);
  return {
    months: ps.length,
    cost,
    net: ps.reduce((s, p) => s + p.net, 0),
    headcount: ps[ps.length - 1]?.headcount ?? 0,
    perHead: heads ? Math.round(cost / heads) : 0,
  };
}

export function PayrollTab(f: ReportFilter) {
  const { period } = f;
  const scope = useScope();
  const months = useApi(() => payrollMonths(), []);
  // Breakdowns, BPJS and the GL journal are for the latest calculated month in the period.
  const inPeriod = new Set(periodMonths(period));
  const month = (months.data ?? []).find((m) => inPeriod.has(m)) ?? periodMonths(period).at(-1)!;
  const report = useApi(
    () => payrollReport(month, scope.entityIds),
    [month, scope.entityIds.join()],
  );
  const statutory = useApi(
    () => statutorySummary(month, scope.entityIds),
    [month, scope.entityIds.join()],
  );
  const gl = useMutation(glJournal);
  const [chartView, setChartView] = useState<View>("department");
  const [view, setView] = useState<View>("department");
  const [trendView, setTrendView] = useState<"chart" | "table">("chart");

  const r = report.data;
  const trend = useMemo<TrendRow[]>(
    () =>
      (r?.trend ?? [])
        .filter((p) => inPeriod.has(p.month) && p.headcount)
        .map((p) => ({
          ...p,
          short: p.label.slice(0, 3),
          other: p.employerCost - p.basic - p.overtime - p.bpjsCompany,
          perHead: p.headcount ? Math.round(p.employerCost / p.headcount) : 0,
        })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [r, period.from, period.to],
  );
  const tot = costTotals(r?.trend ?? [], period);

  const downloadGl = async () => {
    const res = await withToast(
      gl.run(month, scope.entityIds),
      (f) => `GL journal ready: ${num(f.lines)} lines`,
    );
    if (res.ok && res.value) downloadText(res.value.filename, res.value.content);
  };

  const chartRows = r
    ? chartView === "department"
      ? r.byDepartment
      : chartView === "company"
        ? r.byCompany
        : r.byLevel
    : [];
  const chartTotal = chartRows.reduce((s, x) => s + x.employerCost, 0);
  const st = statutory.data;

  return (
    <div className="space-y-6">
      <ReportToolbar note={wholeMonthsNote(f.period, "Payroll")}>
        <Button variant="outline" onClick={downloadGl} disabled={gl.pending || !r?.runs.length}>
          <BookOpen /> GL journal
        </Button>
      </ReportToolbar>
      {!r ? (
        <LoadingBlock label="Loading payroll report" />
      ) : !r.runs.length || !tot?.months ? (
        <Panel>
          <EmptyState
            icon={Wallet}
            title="No payroll calculated in this period"
            description="Reports cover months with a calculated payroll run for the companies in view. Pick a period that includes one."
          />
        </Panel>
      ) : (
        <Refetching busy={report.loading}>
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
              <Metric
                label="Total payroll cost"
                value={idrShort(tot.cost)}
                foot={`${plural(tot.months, "month")} of payroll`}
              />
              <Metric
                label="Take-home pay sent"
                value={idrShort(tot.net)}
                foot="Net pay transferred to employees"
              />
              <Metric
                label="Employees paid"
                value={num(tot.headcount)}
                foot={`In ${fmtMonth(month)}`}
              />
              <Metric
                label="Cost per employee"
                value={idrShort(tot.perHead)}
                foot="Average per person per month"
              />
            </div>

            <Panel
              title="Payroll cost by month"
              description={
                r.runs.length < scope.entityIds.length
                  ? `${fmtMonth(month)} covers ${r.runs.length} of ${scope.entityIds.length} companies so far`
                  : `${plural(trend.length, "month")} in the period, every company in view`
              }
              actions={
                <Segmented
                  variant="pill"
                  value={trendView}
                  onChange={setTrendView}
                  options={[
                    { value: "chart", label: "Chart" },
                    { value: "table", label: "Table" },
                  ]}
                />
              }
              flush={trendView === "table"}
            >
              {trendView === "chart" ? (
                <>
                  <ChartLegend
                    items={COST_SERIES.map((s) => ({ label: s.label, color: s.color }))}
                  />
                  <CostChart rows={trend} />
                </>
              ) : (
                <TrendTable rows={trend} month={month} />
              )}
            </Panel>

            {/* The BPJS table has three money columns, so it gets the wider side. */}
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <Panel
                title="Payroll cost by"
                description={fmtMonth(month)}
                actions={
                  <Segmented
                    variant="pill"
                    value={chartView}
                    onChange={setChartView}
                    options={[
                      { value: "department", label: "Department" },
                      { value: "company", label: "Company" },
                      { value: "level", label: "Grade" },
                    ]}
                  />
                }
              >
                <div className="-mx-2">
                  <RankedBars
                    labelWidth="13rem"
                    rows={foldTail(chartRows, 7, (rest) => ({
                      ...rest[0]!,
                      key: "other",
                      label: `${rest.length} other ${chartView === "level" ? "grades" : "departments"}`,
                      headcount: rest.reduce((s, x) => s + x.headcount, 0),
                      employerCost: rest.reduce((s, x) => s + x.employerCost, 0),
                    })).map((x) => ({
                      key: x.key,
                      label: x.label,
                      value: x.employerCost,
                      display: idrShort(x.employerCost),
                      tip: [
                        { key: "c", label: "payroll cost", value: idr(x.employerCost) },
                        { key: "h", label: "employees paid", value: num(x.headcount) },
                        {
                          key: "s",
                          label: "of payroll cost",
                          value: pct((x.employerCost / Math.max(1, chartTotal)) * 100),
                        },
                      ],
                    }))}
                  />
                </div>
              </Panel>
              <Panel
                title="BPJS and PPh 21"
                description={
                  st
                    ? `${fmtMonth(month)}: ${idrShort(st.bpjsCompany + st.bpjsEmployee)} BPJS, ${idrShort(st.pph21)} PPh 21 withheld`
                    : fmtMonth(month)
                }
                flush
              >
                {st ? (
                  <StatutoryTable rows={st.rows} pph21={st.pph21} month={month} />
                ) : (
                  <LoadingBlock />
                )}
              </Panel>
            </div>

            <Panel
              title={`Breakdown for ${fmtMonth(month)}`}
              actions={
                <Segmented
                  variant="pill"
                  value={view}
                  onChange={setView}
                  options={[
                    { value: "department", label: "Department" },
                    { value: "company", label: "Company" },
                    { value: "level", label: "Grade" },
                  ]}
                />
              }
              flush
            >
              <Breakdown
                key={view}
                view={view}
                rows={
                  view === "department"
                    ? r.byDepartment
                    : view === "company"
                      ? r.byCompany
                      : r.byLevel
                }
                month={month}
              />
            </Panel>

            <Panel
              title="Bank transfer recap"
              description={`Net pay for ${fmtMonth(month)} by receiving bank`}
              flush
            >
              <BankTable rows={r.byBank} month={month} />
            </Panel>
          </div>
        </Refetching>
      )}
      <SalariesTab />
    </div>
  );
}

function CostChart({ rows }: { rows: TrendRow[] }) {
  const ticks = niceTicks(0, Math.max(1, ...rows.map((r) => r.employerCost)), 4);
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="short" tick={TICK} axisLine={false} tickLine={false} minTickGap={8} />
          <YAxis
            tick={TICK}
            axisLine={false}
            tickLine={false}
            width={44}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]!]}
            tickFormatter={(v: number) => compact(v)}
          />
          <Tooltip
            cursor={BAR_CURSOR}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as TrendRow | undefined;
              if (!active || !p) return null;
              return (
                <TooltipCard
                  title={fmtMonth(p.month)}
                  rows={[
                    { key: "t", label: "payroll cost", value: idrShort(p.employerCost) },
                    ...[...COST_SERIES].reverse().map((s) => ({
                      key: s.key,
                      label: s.label.toLowerCase(),
                      value: idrShort(p[s.key]),
                      color: s.color,
                    })),
                  ]}
                />
              );
            }}
          />
          {COST_SERIES.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stackId="cost"
              fill={s.color}
              stroke="#fff"
              strokeWidth={2}
              maxBarSize={BAR_MAX}
              shape={stackSegment(
                COST_SERIES.slice(0, i).map((x) => x.key),
                COST_SERIES.slice(i + 1).map((x) => x.key),
              )}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function TrendTable({ rows, month }: { rows: TrendRow[]; month: string }) {
  const money = (key: keyof TrendRow, header: string, hide = true): Column<TrendRow> => ({
    key,
    header,
    align: "right",
    className: "whitespace-nowrap",
    cell: (p) => idr(p[key] as number),
    sort: (p) => p[key] as number,
    hideOnMobile: hide,
  });
  const columns: Column<TrendRow>[] = [
    {
      key: "m",
      header: "Month",
      cell: (p) => <span className="whitespace-nowrap text-foreground">{fmtMonth(p.month)}</span>,
      sort: (p) => p.month,
      csv: (p) => p.month,
    },
    {
      key: "hc",
      header: "Employees",
      align: "right",
      cell: (p) => num(p.headcount),
      sort: (p) => p.headcount,
    },
    money("basic", "Basic salary"),
    money("overtime", "Overtime"),
    money("bpjsCompany", "BPJS company"),
    money("pph21", "PPh 21"),
    money("net", "Net pay"),
    money("perHead", "Per employee"),
    {
      key: "cost",
      header: "Payroll cost",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => <span className="font-medium text-foreground">{idr(p.employerCost)}</span>,
      sort: (p) => p.employerCost,
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(p) => p.month}
      exportName={`payroll-cost-trend-${month}`}
      initialSort={{ key: "m", dir: "desc" }}
      pageSize={12}
    />
  );
}

function StatutoryTable({
  rows,
  pph21,
  month,
}: {
  rows: StatutoryRow[];
  pph21: number;
  month: string;
}) {
  type Row = StatutoryRow & { total: number };
  const all: Row[] = [
    ...rows.map((x) => ({ ...x, total: x.company + x.employee })),
    { key: "pph21", label: "PPh 21 withheld", company: 0, employee: pph21, total: pph21 },
  ];
  const columns: Column<Row>[] = [
    {
      key: "label",
      header: "Program",
      cell: (x) => <span className="whitespace-nowrap text-foreground">{titleNode(x.label)}</span>,
      sort: (x) => x.label,
    },
    {
      key: "co",
      header: "Company",
      align: "right",
      className: "whitespace-nowrap",
      cell: (x) => (x.company ? idr(x.company) : "-"),
      sort: (x) => x.company,
      hideOnMobile: true,
    },
    {
      key: "ee",
      header: "Employee",
      align: "right",
      className: "whitespace-nowrap",
      cell: (x) => (x.employee ? idr(x.employee) : "-"),
      sort: (x) => x.employee,
      hideOnMobile: true,
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      className: "whitespace-nowrap",
      cell: (x) => idr(x.total),
      sort: (x) => x.total,
    },
  ];
  return (
    <DataTable
      rows={all}
      columns={columns}
      rowKey={(x) => x.key}
      exportName={`bpjs-pph21-${month}`}
      pageSize={10}
    />
  );
}

function BankTable({
  rows,
  month,
}: {
  rows: { bank: string; count: number; amount: number }[];
  month: string;
}) {
  const total = Math.max(
    1,
    rows.reduce((s, x) => s + x.amount, 0),
  );
  return (
    <DataTable
      rows={rows}
      columns={[
        {
          key: "bank",
          header: "Bank",
          cell: (b) => <span className="text-foreground">{b.bank}</span>,
          sort: (b) => b.bank,
        },
        {
          key: "count",
          header: "Transfers",
          align: "right",
          cell: (b) => num(b.count),
          sort: (b) => b.count,
        },
        {
          key: "amount",
          header: "Amount",
          align: "right",
          className: "whitespace-nowrap",
          cell: (b) => idr(b.amount),
          sort: (b) => b.amount,
        },
        {
          key: "share",
          header: "Share",
          align: "right",
          cell: (b) => pct((b.amount / total) * 100),
          sort: (b) => b.amount,
          csv: (b) => ((b.amount / total) * 100).toFixed(1),
          hideOnMobile: true,
        },
      ]}
      rowKey={(b) => b.bank}
      exportName={`bank-recap-${month}`}
    />
  );
}

function Breakdown({ view, rows, month }: { view: View; rows: BreakdownRow[]; month: string }) {
  const total = rows.reduce((s, x) => s + x.employerCost, 0);
  const max = Math.max(1, ...rows.map((x) => x.employerCost));
  const columns: Column<BreakdownRow>[] = [
    {
      key: "label",
      header: VIEW_LABEL[view],
      cell: (x) => (
        <span className="whitespace-nowrap text-foreground">
          {titleNode(x.label)}{" "}
          {x.sub ? <span className="text-muted-foreground">{x.sub}</span> : null}
        </span>
      ),
      sort: (x) => x.label,
      csv: (x) => (x.sub ? `${x.label} (${x.sub})` : x.label),
    },
    {
      key: "hc",
      header: "Employees",
      align: "right",
      cell: (x) => num(x.headcount),
      sort: (x) => x.headcount,
    },
    {
      key: "earn",
      header: "Gross pay",
      align: "right",
      className: "whitespace-nowrap",
      cell: (x) => idr(x.earnings),
      sort: (x) => x.earnings,
      hideOnMobile: true,
    },
    {
      key: "ot",
      header: "Overtime",
      align: "right",
      className: "whitespace-nowrap",
      cell: (x) => idr(x.overtime),
      sort: (x) => x.overtime,
      hideOnMobile: true,
    },
    {
      key: "bpjs",
      header: "BPJS company",
      align: "right",
      className: "whitespace-nowrap",
      cell: (x) => idr(x.bpjsCompany),
      sort: (x) => x.bpjsCompany,
      hideOnMobile: true,
    },
    {
      key: "cost",
      header: "Payroll cost",
      align: "right",
      className: "whitespace-nowrap",
      cell: (x) => idr(x.employerCost),
      sort: (x) => x.employerCost,
    },
    {
      key: "share",
      header: "Share",
      cell: (x) => (
        <div className="flex min-w-[5.5rem] items-center gap-2">
          <div className="h-2 flex-1">
            <div
              className="h-full rounded-full"
              style={{
                width: `${(x.employerCost / max) * 100}%`,
                background: CHART.plum,
              }}
            />
          </div>
          <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">
            {pct((x.employerCost / Math.max(1, total)) * 100)}
          </span>
        </div>
      ),
      sort: (x) => x.employerCost,
      csv: (x) => ((x.employerCost / Math.max(1, total)) * 100).toFixed(1),
      hideOnMobile: true,
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(x) => x.key}
      searchText={view === "department" ? (x) => `${x.label} ${x.sub ?? ""}` : undefined}
      searchPlaceholder="Search departments"
      exportName={`payroll-by-${view}-${month}`}
      pageSize={10}
    />
  );
}
