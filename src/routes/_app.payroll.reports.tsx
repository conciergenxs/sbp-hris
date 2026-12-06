import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BookOpen, Landmark, TrendingDown, TrendingUp, Users, Wallet } from "lucide-react";
import {
  PageHeader,
  Panel,
  Metric,
  LoadingBlock,
  EmptyState,
  Segmented,
} from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { Button } from "@/components/ui/button";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtMonth, idr, idrShort, num, pct } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import {
  glJournal,
  payrollMonths,
  payrollReport,
  type BreakdownRow,
  type CostPoint,
} from "@/lib/api/payroll";
import {
  MonthSelect,
  PayrollStatus,
  downloadText,
  entityCode,
  withToast,
} from "@/components/payroll/common";
import { monthKey } from "@/mocks/dates";

export const Route = createFileRoute("/_app/payroll/reports")({
  component: Page,
});

const TOOLTIP = { borderRadius: 8, border: "1px solid #EFE6EC", fontSize: 12 } as const;

/** Stacked series of employer cost, in fixed categorical order. */
const COST_SERIES = [
  { key: "basic", label: "Basic salary", color: CHART.plum },
  { key: "other", label: "Allowances and other pay", color: CHART.magenta },
  { key: "overtime", label: "Overtime", color: CHART.amber },
  { key: "bpjsCompany", label: "BPJS company share", color: CHART.blue },
] as const;

type View = "department" | "company" | "level";

function Page() {
  const scope = useScope();
  const months = useApi(() => payrollMonths(), []);
  const [month, setMonth] = useState(monthKey(-1));
  const report = useApi(
    () => payrollReport(month, scope.entityIds),
    [month, scope.entityIds.join()],
  );
  const gl = useMutation(glJournal);
  const [view, setView] = useState<View>("department");
  const [trendView, setTrendView] = useState<"chart" | "table">("chart");

  const r = report.data;
  const trend = useMemo(
    () =>
      (r?.trend ?? [])
        .filter((p) => p.month <= month)
        .map((p) => ({
          ...p,
          other: p.employerCost - p.basic - p.overtime - p.bpjsCompany,
          perHead: p.headcount ? Math.round(p.employerCost / p.headcount) : 0,
        })),
    [r],
  );
  const cur = trend.find((p) => p.month === month);
  const prevIdx = trend.findIndex((p) => p.month === month) - 1;
  const prev = prevIdx >= 0 ? trend[prevIdx] : undefined;
  const change =
    cur && prev && prev.employerCost
      ? ((cur.employerCost - prev.employerCost) / prev.employerCost) * 100
      : null;

  const downloadGl = async () => {
    const res = await withToast(
      gl.run(month, scope.entityIds),
      (f) => `GL journal ready: ${num(f.lines)} lines`,
    );
    if (res.ok && res.value) downloadText(res.value.filename, res.value.content);
  };

  return (
    <>
      <PageHeader
        title="Payroll reports"
        description="Payroll cost by month, department, company and grade, with the bank transfer recap and the journal for accounting."
        actions={
          <>
            <MonthSelect
              value={month}
              onChange={setMonth}
              months={months.data ?? [month]}
              className="w-44"
            />
            <Button variant="outline" onClick={downloadGl} disabled={gl.pending || !r?.runs.length}>
              <BookOpen /> GL journal
            </Button>
          </>
        }
      />
      {!r ? (
        <LoadingBlock />
      ) : !r.runs.length ? (
        <Panel>
          <EmptyState
            icon={Wallet}
            title={`No payroll calculated for ${fmtMonth(month)}`}
            description="Reports cover months with a calculated payroll run for the companies in view."
          />
        </Panel>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Metric
              label="Employer cost"
              icon={Wallet}
              tone="brand"
              value={idrShort(cur?.employerCost ?? 0)}
              foot={
                change === null ? (
                  fmtMonth(month)
                ) : (
                  <span className="inline-flex items-center gap-1">
                    {change >= 0 ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5" />
                    )}
                    {change >= 0 ? "+" : ""}
                    {pct(change)} vs {fmtMonth(prev!.month)}
                  </span>
                )
              }
            />
            <Metric
              label="Net pay transferred"
              icon={Landmark}
              value={idrShort(cur?.net ?? 0)}
              foot={`${num(r.byBank.reduce((s, b) => s + b.count, 0))} transfers`}
            />
            <Metric
              label="Employees paid"
              icon={Users}
              value={num(cur?.headcount ?? 0)}
              foot={
                prev
                  ? `${cur!.headcount - prev.headcount >= 0 ? "+" : ""}${num(cur!.headcount - prev.headcount)} vs last month`
                  : undefined
              }
            />
            <Metric
              label="Cost per employee"
              value={idrShort(cur?.perHead ?? 0)}
              foot="Employer cost ÷ employees paid"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>Runs included:</span>
            {r.runs.map((x) => (
              <Link
                key={x.id}
                to="/payroll/run/$runId"
                params={{ runId: x.id }}
                className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-xs text-foreground hover:bg-muted"
              >
                {entityCode(x.entityId)} <PayrollStatus status={x.status} />
              </Link>
            ))}
          </div>

          <Panel
            title="Employer cost by month"
            description={
              r.runs.length < scope.entityIds.length
                ? `12 months to ${fmtMonth(month)}. ${fmtMonth(month)} covers ${r.runs.length} of ${scope.entityIds.length} companies so far.`
                : `12 months to ${fmtMonth(month)}, every company in view`
            }
            actions={
              <Segmented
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
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trend} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis
                      dataKey="label"
                      {...axisProps}
                      interval="preserveStartEnd"
                      minTickGap={8}
                    />
                    <YAxis
                      {...axisProps}
                      width={56}
                      tickFormatter={(v: number) => idrShort(v).replace("Rp", "").trim()}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(101,39,97,0.06)" }}
                      contentStyle={TOOLTIP}
                      formatter={(v, name) => [idr(Number(v)), String(name)]}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      height={32}
                      content={() => <SeriesLegend />}
                    />
                    {COST_SERIES.map((s, i) => (
                      <Bar
                        key={s.key}
                        dataKey={s.key}
                        name={s.label}
                        stackId="cost"
                        fill={s.color}
                        stroke="#fff"
                        strokeWidth={1}
                        maxBarSize={36}
                        radius={i === COST_SERIES.length - 1 ? [4, 4, 0, 0] : 0}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <TrendTable rows={trend} month={month} />
            )}
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Employees paid" description="Headcount on each month's payroll">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis
                      dataKey="label"
                      {...axisProps}
                      interval="preserveStartEnd"
                      minTickGap={8}
                    />
                    <YAxis
                      {...axisProps}
                      allowDecimals={false}
                      domain={["dataMin - 10", "dataMax + 10"]}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP}
                      formatter={(v) => [num(Number(v)), "Employees"]}
                    />
                    <Line
                      dataKey="headcount"
                      stroke={CHART.plum}
                      strokeWidth={2}
                      dot={{ r: 3, fill: CHART.plum }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Cost per employee" description="Employer cost divided by employees paid">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis
                      dataKey="label"
                      {...axisProps}
                      interval="preserveStartEnd"
                      minTickGap={8}
                    />
                    <YAxis
                      {...axisProps}
                      width={56}
                      domain={["auto", "auto"]}
                      tickFormatter={(v: number) => `${(v / 1e6).toFixed(2)}M`}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP}
                      formatter={(v) => [idr(Number(v)), "Cost per employee"]}
                    />
                    <Line
                      dataKey="perHead"
                      stroke={CHART.magenta}
                      strokeWidth={2}
                      dot={{ r: 3, fill: CHART.magenta }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <Panel
            title={`Breakdown for ${fmtMonth(month)}`}
            actions={
              <Segmented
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
            description={`Net pay for ${fmtMonth(month)} by receiving bank. Transfers to other banks go through BI-FAST.`}
            flush
          >
            <DataTable
              rows={r.byBank}
              columns={[
                {
                  key: "bank",
                  header: "Bank",
                  cell: (b) => <span className="font-medium text-foreground">{b.bank}</span>,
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
                  cell: (b) =>
                    pct(
                      (b.amount /
                        Math.max(
                          1,
                          r.byBank.reduce((s, x) => s + x.amount, 0),
                        )) *
                        100,
                    ),
                  sort: (b) => b.amount,
                  hideOnMobile: true,
                },
              ]}
              rowKey={(b) => b.bank}
              exportName={`bank-recap-${month}`}
            />
          </Panel>
        </div>
      )}
    </>
  );
}

function SeriesLegend() {
  return (
    <ul className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {COST_SERIES.map((x) => (
        <li key={x.key} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} />
          {x.label}
        </li>
      ))}
    </ul>
  );
}

function TrendTable({ rows, month }: { rows: (CostPoint & { perHead: number })[]; month: string }) {
  const columns: Column<CostPoint & { perHead: number }>[] = [
    {
      key: "m",
      header: "Month",
      cell: (p) => (
        <span className="whitespace-nowrap font-medium text-foreground">{fmtMonth(p.month)}</span>
      ),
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
    {
      key: "basic",
      header: "Basic salary",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(p.basic),
      sort: (p) => p.basic,
      hideOnMobile: true,
    },
    {
      key: "ot",
      header: "Overtime",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(p.overtime),
      sort: (p) => p.overtime,
      hideOnMobile: true,
    },
    {
      key: "bpjs",
      header: "BPJS company",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(p.bpjsCompany),
      sort: (p) => p.bpjsCompany,
      hideOnMobile: true,
    },
    {
      key: "pph",
      header: "PPh 21",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(p.pph21),
      sort: (p) => p.pph21,
      hideOnMobile: true,
    },
    {
      key: "net",
      header: "Net pay",
      align: "right",
      className: "whitespace-nowrap",
      cell: (p) => idr(p.net),
      sort: (p) => p.net,
      hideOnMobile: true,
    },
    {
      key: "cost",
      header: "Employer cost",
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

function Breakdown({ view, rows, month }: { view: View; rows: BreakdownRow[]; month: string }) {
  const total = rows.reduce((s, x) => s + x.employerCost, 0);
  const max = Math.max(1, ...rows.map((x) => x.employerCost));
  const columns: Column<BreakdownRow>[] = [
    {
      key: "label",
      header: view === "department" ? "Department" : view === "company" ? "Company" : "Grade",
      cell: (x) => (
        <div className="min-w-[10rem]">
          <p className="font-medium text-foreground">{x.label}</p>
          {x.sub ? (
            <p className="text-xs text-muted-foreground">
              {view === "department" ? `Cost center ${x.sub}` : x.sub}
            </p>
          ) : null}
        </div>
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
      header: "Employer cost",
      align: "right",
      className: "whitespace-nowrap",
      cell: (x) => <span className="font-medium text-foreground">{idr(x.employerCost)}</span>,
      sort: (x) => x.employerCost,
    },
    {
      key: "share",
      header: "Share",
      cell: (x) => (
        <div
          className="flex min-w-[8rem] items-center gap-2"
          title={`${pct((x.employerCost / Math.max(1, total)) * 100)} of employer cost`}
        >
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-plum"
              style={{ width: `${(x.employerCost / max) * 100}%` }}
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
      searchPlaceholder="Search department or cost center"
      exportName={`payroll-by-${view}-${month}`}
      pageSize={10}
    />
  );
}
