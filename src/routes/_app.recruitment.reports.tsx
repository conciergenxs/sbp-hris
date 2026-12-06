import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Banknote, Clock, FileSignature, UserCheck, Users } from "lucide-react";
import { LoadingBlock, Metric, PageHeader, Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { useApi } from "@/lib/use-api";
import { idr, idrShort, num } from "@/lib/format";
import { CATEGORICAL, CHART, STATUS_COLORS, axisProps } from "@/lib/chart-colors";
import { recruitmentReport, type RecruitmentReport } from "@/lib/api/recruitment";
import {
  JobStatusBadge,
  SOURCE_LABEL,
  scopeKey,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";

export const Route = createFileRoute("/_app/recruitment/reports")({
  component: Page,
});

const TOOLTIP = { borderRadius: 8, border: `1px solid ${CHART.grid}`, fontSize: 12 } as const;
type TthRow = RecruitmentReport["timeToHire"][number];

function Page() {
  useRecruitmentLive();
  const scope = useRecruitScope();
  const { data: r, loading } = useApi(() => recruitmentReport(scope), [scopeKey(scope)]);

  if (loading && !r) return <LoadingBlock label="Loading recruitment report" />;
  if (!r) return null;

  const funnel = r.funnel.map((f, i) => ({
    ...f,
    conv:
      i === 0
        ? 100
        : r.funnel[i - 1]!.count
          ? Math.round((f.count / r.funnel[i - 1]!.count) * 100)
          : 0,
  }));
  const overall = r.funnel[0]!.count
    ? ((r.funnel[r.funnel.length - 1]!.count / r.funnel[0]!.count) * 100).toFixed(1)
    : "0";
  const sources = r.bySource.filter((s) => s.applicants > 0);
  const offerData = [
    { name: "Signed", value: r.offers.accepted, color: STATUS_COLORS.good },
    { name: "Declined", value: r.offers.declined, color: STATUS_COLORS.bad },
    { name: "Waiting for signature", value: r.offers.pending, color: STATUS_COLORS.neutral },
  ].filter((d) => d.value > 0);
  const costData = r.costPerHire.breakdown.filter((b) => b.amount > 0);
  const bestSource = [...sources]
    .filter((s) => s.applicants >= 5)
    .sort((a, b) => b.hired / b.applicants - a.hired / a.applicants)[0];

  const columns: Column<TthRow>[] = [
    {
      key: "title",
      header: "Job",
      sort: (x) => x.title,
      csv: (x) => x.title,
      cell: (x) => (
        <div className="min-w-[12rem] leading-tight">
          <Link
            to="/recruitment/jobs/$jobId"
            params={{ jobId: x.jobId }}
            search={{}}
            className="font-medium hover:text-primary"
          >
            {x.title}
          </Link>
          <p className="text-xs text-muted-foreground">
            {x.code}, {x.branch}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sort: (x) => x.status,
      cell: (x) => <JobStatusBadge status={x.status} />,
    },
    {
      key: "hires",
      header: "Hired",
      align: "right",
      sort: (x) => x.hires,
      csv: (x) => `${x.hires}/${x.headcount}`,
      cell: (x) => (
        <span className="tabular">
          {x.hires} of {x.headcount}
        </span>
      ),
    },
    {
      key: "tth",
      header: "Avg time to hire",
      align: "right",
      sort: (x) => x.avgTimeToHire ?? 999,
      csv: (x) => x.avgTimeToHire,
      cell: (x) => <Days v={x.avgTimeToHire} />,
    },
    {
      key: "ttf",
      header: "Time to fill",
      align: "right",
      hideOnMobile: true,
      sort: (x) => x.timeToFill ?? 999,
      csv: (x) => x.timeToFill,
      cell: (x) => <Days v={x.timeToFill} />,
    },
    {
      key: "acc",
      header: "Offer acceptance",
      align: "right",
      hideOnMobile: true,
      sort: (x) => x.acceptanceRate ?? -1,
      csv: (x) => x.acceptanceRate,
      cell: (x) =>
        x.acceptanceRate === null ? (
          <span className="text-muted-foreground">-</span>
        ) : (
          <span className="tabular">{x.acceptanceRate}%</span>
        ),
    },
    {
      key: "cost",
      header: "Cost",
      align: "right",
      sort: (x) => x.cost,
      csv: (x) => x.cost,
      cell: (x) => <span className="tabular">{idr(x.cost)}</span>,
    },
    {
      key: "cph",
      header: "Cost per hire",
      align: "right",
      hideOnMobile: true,
      sort: (x) => (x.hires ? x.cost / x.hires : 0),
      csv: (x) => (x.hires ? Math.round(x.cost / x.hires) : ""),
      cell: (x) =>
        x.hires ? (
          <span className="tabular">{idr(Math.round(x.cost / x.hires))}</span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        breadcrumb={[{ label: "Recruitment", to: "/recruitment" }, { label: "Reports" }]}
        title="Recruitment reports"
        description="Hiring funnel, source effectiveness, time to hire, cost per hire and offer acceptance for every published job in the selected companies."
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric
          label="Applicants"
          value={num(r.totals.applicants)}
          icon={Users}
          foot={`${r.totals.openJobs} open jobs`}
        />
        <Metric
          label="Hired"
          value={num(r.totals.hires)}
          icon={UserCheck}
          tone="success"
          foot={`${overall}% of applicants`}
        />
        <Metric
          label="Avg time to hire"
          value={`${r.totals.avgTimeToHire} days`}
          icon={Clock}
          foot="From application to hired"
        />
        <Metric
          label="Cost per hire"
          value={idrShort(r.costPerHire.perHire)}
          icon={Banknote}
          foot={`${idrShort(r.costPerHire.total)} spent in total`}
        />
        <Metric
          label="Offer acceptance"
          value={`${r.offers.rate}%`}
          icon={FileSignature}
          tone={r.offers.rate >= 80 ? "success" : "warning"}
          foot={`${r.offers.accepted} signed, ${r.offers.declined} declined`}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel
          title="Hiring funnel"
          description="Candidates who reached each stage, with conversion from the stage before"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={funnel}
                layout="vertical"
                margin={{ top: 0, right: 56, left: 8, bottom: 0 }}
              >
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="stage" width={104} {...axisProps} />
                <Tooltip
                  cursor={{ fill: "rgba(101,39,97,0.06)" }}
                  contentStyle={TOOLTIP}
                  formatter={(v, _n, p) => [
                    `${num(Number(v))} candidates (${(p.payload as { conv: number }).conv}% of previous stage)`,
                    "",
                  ]}
                />
                <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={22}>
                  {funnel.map((_, i) => (
                    <Cell
                      key={i}
                      fill={i === funnel.length - 1 ? CHART.green : CHART.plum}
                      fillOpacity={1 - i * 0.08}
                    />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="right"
                    style={{ fontSize: 12, fill: CHART.axis }}
                    formatter={(v: unknown) => num(Number(v))}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
            {funnel.slice(1).map((f) => (
              <span key={f.stage}>
                {f.stage} <span className="font-semibold text-foreground tabular">{f.conv}%</span>
              </span>
            ))}
          </div>
        </Panel>

        <Panel
          title="Applicants per week"
          description="Last 8 weeks, JobStreet against all other channels"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={r.weekly.map((w) => ({
                  week: w.week,
                  JobStreet: w.jobstreet,
                  Other: w.applicants - w.jobstreet,
                }))}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke={CHART.grid} />
                <XAxis dataKey="week" {...axisProps} />
                <YAxis allowDecimals={false} {...axisProps} />
                <Tooltip cursor={{ fill: "rgba(101,39,97,0.06)" }} contentStyle={TOOLTIP} />
                <Legend
                  iconType="circle"
                  wrapperStyle={{ fontSize: 12 }}
                  verticalAlign="top"
                  align="right"
                  height={28}
                />
                <Bar dataKey="JobStreet" stackId="a" fill={CHART.plum} />
                <Bar
                  dataKey="Other"
                  name="Career page, referral and walk-in"
                  stackId="a"
                  fill={CHART.rose}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Source effectiveness"
          className="lg:col-span-2"
          description={
            bestSource
              ? `${SOURCE_LABEL[bestSource.source]} converts best: ${Math.round((bestSource.hired / bestSource.applicants) * 100)}% of its applicants were hired.`
              : undefined
          }
          bodyClassName="p-0"
        >
          <div className="grid lg:grid-cols-[1fr_1.3fr]">
            <div className="h-64 p-5">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sources.map((s) => ({
                    name: SOURCE_LABEL[s.source],
                    Applicants: s.applicants,
                    Interviewed: s.interviewed,
                    Hired: s.hired,
                  }))}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke={CHART.grid} />
                  <XAxis
                    dataKey="name"
                    {...axisProps}
                    interval={0}
                    tick={{ ...axisProps.tick, fontSize: 11 }}
                  />
                  <YAxis allowDecimals={false} {...axisProps} />
                  <Tooltip cursor={{ fill: "rgba(101,39,97,0.06)" }} contentStyle={TOOLTIP} />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: 12 }}
                    verticalAlign="top"
                    align="right"
                    height={28}
                  />
                  <Bar dataKey="Applicants" fill={CATEGORICAL[0]} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Interviewed" fill={CATEGORICAL[2]} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Hired" fill={CHART.green} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto border-t lg:border-l lg:border-t-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Source</th>
                    <th className="px-3 py-2.5 text-right font-medium">Applicants</th>
                    <th className="px-3 py-2.5 text-right font-medium">Avg AI score</th>
                    <th className="px-3 py-2.5 text-right font-medium">To interview</th>
                    <th className="px-3 py-2.5 text-right font-medium">Hired</th>
                    <th className="px-4 py-2.5 text-right font-medium">Hire rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sources.map((s) => (
                    <tr key={s.source}>
                      <td className="px-4 py-2.5 font-medium">{SOURCE_LABEL[s.source]}</td>
                      <td className="px-3 py-2.5 text-right tabular">{num(s.applicants)}</td>
                      <td className="px-3 py-2.5 text-right tabular">{s.avgScore}</td>
                      <td className="px-3 py-2.5 text-right tabular">
                        {s.applicants ? Math.round((s.interviewed / s.applicants) * 100) : 0}%
                      </td>
                      <td className="px-3 py-2.5 text-right tabular">{s.hired}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span className="inline-flex items-center gap-2">
                          <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:block">
                            <span
                              className="block h-full rounded-full bg-success"
                              style={{
                                width: `${Math.min(100, (s.hired / Math.max(1, s.applicants)) * 400)}%`,
                              }}
                            />
                          </span>
                          <span className="font-semibold tabular">
                            {s.applicants ? ((s.hired / s.applicants) * 100).toFixed(1) : "0.0"}%
                          </span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>

        <Panel
          title="Cost per hire"
          description={`${idr(r.costPerHire.total)} across ${r.costPerHire.hires} hires`}
        >
          <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
            <div className="relative h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={costData}
                    dataKey="amount"
                    nameKey="label"
                    innerRadius={56}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {costData.map((_, i) => (
                      <Cell key={i} fill={CATEGORICAL[i]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP} formatter={(v) => idr(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold tabular">{idrShort(r.costPerHire.perHire)}</span>
                <span className="text-[11px] text-muted-foreground">per hire</span>
              </div>
            </div>
            <ul className="space-y-2 text-sm">
              {costData.map((b, i) => (
                <li key={b.label} className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: CATEGORICAL[i] }}
                    />
                    {b.label}
                  </span>
                  <span className="tabular">
                    {idr(b.amount)}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({Math.round((b.amount / r.costPerHire.total) * 100)}%)
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <Panel title="Offer acceptance" description={`${r.offers.sent} offers sent to candidates`}>
          <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
            <div className="relative h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={offerData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {offerData.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold tabular">{r.offers.rate}%</span>
                <span className="text-[11px] text-muted-foreground">accepted</span>
              </div>
            </div>
            <div className="space-y-2 text-sm">
              {offerData.map((d) => (
                <div key={d.name} className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                    {d.name}
                  </span>
                  <span className="font-semibold tabular">{d.value}</span>
                </div>
              ))}
              <p className="border-t pt-2 text-xs text-muted-foreground">
                Acceptance counts signed offers against signed plus declined. Offers still waiting
                for a signature are left out.
              </p>
            </div>
          </div>
        </Panel>

        <Panel title="Time to hire by job" className="lg:col-span-2" flush>
          <DataTable
            rows={r.timeToHire}
            columns={columns}
            rowKey={(x) => x.jobId}
            exportName="time-to-hire"
            initialSort={{ key: "hires", dir: "desc" }}
            emptyTitle="No published jobs yet"
          />
        </Panel>
      </div>
    </div>
  );
}

function Days({ v }: { v: number | null }) {
  if (v === null) return <span className="text-muted-foreground">-</span>;
  return <span className="tabular">{v} days</span>;
}
