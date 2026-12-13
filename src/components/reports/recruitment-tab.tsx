import { useNavigate } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LoadingBlock, Metric, Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtDate, num, pct, plural } from "@/lib/format";
import { CHART } from "@/lib/chart-colors";
import {
  recruitmentReport,
  type Period,
  type RunReportRow,
  type ScoreBand,
  type SourceRow,
} from "@/lib/api/reports";
import { SHORTLIST_THRESHOLD } from "@/lib/api/recruitment";
import {
  ChartLegend,
  RankedBars,
  Refetching,
  ReportToolbar,
  SegmentedBar,
  TooltipCard,
} from "@/components/reports/chart-kit";
import { BAR_CURSOR, BAR_MAX, GRID, TICK } from "@/components/reports/chart-theme";
import { titleNode } from "@/lib/title-case";

const SOURCE_COLOR: Record<SourceRow["key"], { color: string; darkText?: boolean }> = {
  jobstreet: { color: CHART.plum },
  linkedin: { color: CHART.blue },
  threads: { color: CHART.slate },
  ecommurz: { color: CHART.teal },
  database: { color: CHART.magenta },
  import: { color: CHART.amber, darkText: true },
};
const BELOW = CHART.slate;

export function RecruitmentTab({
  period,
  onPeriod,
}: {
  period: Period;
  onPeriod: (p: Period) => void;
}) {
  const scope = useScope();
  const navigate = useNavigate();
  const { data: r, loading } = useApi(
    () => recruitmentReport(period, scope.entityIds),
    [period, scope.entityIds.join()],
  );
  const busy = loading && !!r;
  const decided = r ? r.offers.accepted + r.offers.declined : 0;

  return (
    <div className="space-y-6">
      <ReportToolbar
        period={period}
        onPeriod={onPeriod}
        note={
          r ? `${num(r.candidates)} candidates applied in the last ${period} months` : undefined
        }
      />
      {!r ? (
        <LoadingBlock label="Loading recruitment report" />
      ) : (
        <Refetching busy={busy}>
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
              <Metric
                label="Open roles"
                value={num(r.openRuns)}
                foot={`${num(r.inProgress)} in progress`}
              />
              <Metric
                label="Time to hire"
                value={
                  r.timeToHire.median === null ? "-" : `${Math.round(r.timeToHire.median)} days`
                }
                foot={`Median, ${plural(r.timeToHire.count, "hire")}`}
              />
              <Metric
                label="AI shortlist rate"
                value={r.analyzed ? pct((r.aiShortlisted / r.analyzed) * 100, 0) : "-"}
                foot={`${num(r.aiShortlisted)} of ${num(r.analyzed)} scored ${SHORTLIST_THRESHOLD}+`}
              />
              <Metric
                label="Offer acceptance"
                value={decided ? pct((r.offers.accepted / decided) * 100, 0) : "-"}
                foot={[
                  `${num(r.offers.accepted)} signed`,
                  r.offers.declined ? `${num(r.offers.declined)} declined` : "",
                  r.offers.pending ? `${num(r.offers.pending)} waiting` : "",
                ]
                  .filter(Boolean)
                  .join(", ")}
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title="Hiring funnel" description="Candidates who reached each stage">
                <div className="-mx-2">
                  <RankedBars
                    labelWidth="7rem"
                    rows={r.funnel.map((f, i) => {
                      const prev = i ? r.funnel[i - 1]!.count : f.count;
                      const conv = prev ? (f.count / prev) * 100 : 0;
                      return {
                        key: f.key,
                        label: f.label,
                        value: f.count,
                        display: num(f.count),
                        tip: [
                          { key: "n", label: "candidates", value: num(f.count) },
                          ...(i
                            ? [
                                {
                                  key: "c",
                                  label: `of ${r.funnel[i - 1]!.label.toLowerCase()}`,
                                  value: pct(conv, 0),
                                },
                              ]
                            : []),
                          {
                            key: "o",
                            label: "of all candidates",
                            value: pct((f.count / Math.max(1, r.funnel[0]!.count)) * 100, 0),
                          },
                        ],
                      };
                    })}
                  />
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {r.funnel[0]!.count
                    ? `${pct((r.funnel[r.funnel.length - 1]!.count / r.funnel[0]!.count) * 100)} of candidates reached onboarding`
                    : "No candidates in the period"}
                </p>
              </Panel>

              <Panel
                title="AI CV match scores"
                description={`Candidates scoring ${SHORTLIST_THRESHOLD} or above are shortlisted automatically`}
              >
                <ChartLegend
                  items={[
                    { label: `Shortlisted, ${SHORTLIST_THRESHOLD}+`, color: CHART.plum },
                    { label: "Reviewed by HR", color: BELOW },
                  ]}
                />
                <ScoreChart rows={r.scoreBands} />
              </Panel>
            </div>

            <Panel
              title="Source mix"
              description="Applicants from each job post and profiles from each search"
            >
              <ChartLegend
                items={r.sources.map((s) => ({ label: s.label, color: SOURCE_COLOR[s.key].color }))}
              />
              <div className="space-y-4">
                {(
                  [
                    ["candidates", "Candidates"],
                    ["shortlisted", "Shortlisted by AI"],
                    ["hired", "Hired"],
                  ] as const
                ).map(([k, label]) => {
                  const total = r.sources.reduce((s, x) => s + x[k], 0);
                  return (
                    <div
                      key={k}
                      className="grid items-center gap-x-4 gap-y-1.5 sm:grid-cols-[9rem_minmax(0,1fr)_3rem]"
                    >
                      <span className="text-[14px] text-foreground">{titleNode(label)}</span>
                      <SegmentedBar
                        name={label}
                        format={(v) => num(v)}
                        parts={r.sources.map((s) => ({
                          key: s.key,
                          label: s.label,
                          value: s[k],
                          ...SOURCE_COLOR[s.key],
                        }))}
                      />
                      <span className="hidden text-right text-[14px] font-medium tabular-nums sm:block">
                        {num(total)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Panel>

            <Panel
              title="By recruitment"
              description="Every role opened or still open in the period"
              flush
            >
              <DataTable
                rows={r.runs}
                columns={runColumns}
                rowKey={(x) => x.id}
                searchText={(x) => `${x.role} ${x.site} ${x.company}`}
                searchPlaceholder="Search roles"
                exportName={`recruitment-by-role-${period}m`}
                onRowClick={(x) =>
                  navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: x.id }, search: {} })
                }
                pageSize={10}
              />
            </Panel>
          </div>
        </Refetching>
      )}
    </div>
  );
}

const runColumns: Column<RunReportRow>[] = [
  {
    key: "role",
    header: "Role",
    cell: (x) => <span className="whitespace-nowrap font-medium text-foreground">{x.role}</span>,
    sort: (x) => x.role,
  },
  {
    key: "company",
    header: "Company",
    cell: (x) => (
      <span className="block min-w-[9rem] max-w-[12rem] whitespace-normal leading-snug">
        {x.company}
      </span>
    ),
    sort: (x) => x.company,
    csv: (x) => x.company,
    hideOnMobile: true,
  },
  {
    key: "opened",
    header: "Opened",
    align: "right",
    className: "whitespace-nowrap",
    cell: (x) => fmtDate(x.openedAt),
    sort: (x) => x.openedAt,
    csv: (x) => x.openedAt.slice(0, 10),
    hideOnMobile: true,
  },
  {
    key: "cand",
    header: "Candidates",
    align: "right",
    cell: (x) => num(x.candidates),
    sort: (x) => x.candidates,
  },
  {
    key: "short",
    header: "Shortlisted",
    align: "right",
    cell: (x) => num(x.shortlisted),
    sort: (x) => x.shortlisted,
    hideOnMobile: true,
  },
  {
    key: "hired",
    header: "Hired",
    align: "right",
    cell: (x) => num(x.hired),
    sort: (x) => x.hired,
  },
  {
    key: "tth",
    header: "Days to hire",
    align: "right",
    cell: (x) => (x.daysToHire === null ? "-" : num(Math.round(x.daysToHire))),
    sort: (x) => x.daysToHire ?? -1,
    csv: (x) => (x.daysToHire === null ? "" : Math.round(x.daysToHire)),
    hideOnMobile: true,
  },
  {
    key: "status",
    header: "Status",
    cell: (x) => x.status,
    sort: (x) => x.status,
  },
];

function ScoreChart({ rows }: { rows: ScoreBand[] }) {
  return (
    <div className="h-[12.5rem]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} interval={0} />
          <YAxis tick={TICK} axisLine={false} tickLine={false} width={36} allowDecimals={false} />
          <Tooltip
            cursor={BAR_CURSOR}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as ScoreBand | undefined;
              if (!active || !p) return null;
              return (
                <TooltipCard
                  title={`Score ${p.label}`}
                  rows={[
                    {
                      key: "n",
                      label: p.shortlisted ? "shortlisted automatically" : "reviewed by HR",
                      value: num(p.count),
                      color: p.shortlisted ? CHART.plum : BELOW,
                    },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="count" maxBarSize={BAR_MAX} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {rows.map((b) => (
              <Cell key={b.key} fill={b.shortlisted ? CHART.plum : BELOW} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
