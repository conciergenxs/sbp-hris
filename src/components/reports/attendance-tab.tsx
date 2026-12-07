import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CalendarClock } from "lucide-react";
import { EmptyState, LoadingBlock, Metric, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { idr, idrShort, num, pct } from "@/lib/format";
import { CHART } from "@/lib/chart-colors";
import {
  attendanceReport,
  type AttendanceMonth,
  type OvertimeMonth,
  type Period,
  type SiteRow,
} from "@/lib/api/reports";
import { RankedBars, Refetching, ReportToolbar, TooltipCard } from "@/components/reports/chart-kit";
import {
  BAR_CURSOR,
  BAR_MAX,
  GRID,
  MUTED,
  TEXT,
  TICK,
  compact,
  niceTicks,
  foldTail,
} from "@/components/reports/chart-theme";

type AttMetric = "rate" | "late" | "absent";
type OtMetric = "hours" | "cost";

const ATT_LABEL: Record<AttMetric, string> = {
  rate: "attendance rate",
  late: "late arrivals",
  absent: "absent days",
};

const fmtHours = (h: number) => `${num(Math.round(h))} h`;
const span = (rows: { fullLabel: string }[]) =>
  rows.length > 1
    ? `${rows[0]!.fullLabel.split(" ")[0]} to ${rows[rows.length - 1]!.fullLabel}`
    : (rows[0]?.fullLabel ?? "");

export function AttendanceTab({
  period,
  onPeriod,
}: {
  period: Period;
  onPeriod: (p: Period) => void;
}) {
  const scope = useScope();
  const { data: r, loading } = useApi(
    () => attendanceReport(period, scope.entityIds),
    [period, scope.entityIds.join()],
  );
  const [att, setAtt] = useState<AttMetric>("rate");
  const [ot, setOt] = useState<OtMetric>("cost");
  const [otBy, setOtBy] = useState<"site" | "department">("department");

  const busy = loading && !!r;
  const months = r?.attendanceMonths ?? [];
  const latest = months[months.length - 1];
  const prior = months[months.length - 2];
  const otTotal = (r?.overtimeMonths ?? []).reduce(
    (s, m) => ({ hours: s.hours + m.hours, cost: s.cost + m.cost }),
    { hours: 0, cost: 0 },
  );
  const otRows = r ? (otBy === "site" ? r.overtimeBySite : r.overtimeByDepartment) : [];

  return (
    <div className="space-y-6">
      <ReportToolbar
        period={period}
        onPeriod={onPeriod}
        note={months.length ? `Attendance covers closed months, ${span(months)}` : undefined}
      />
      {!r ? (
        <LoadingBlock label="Loading attendance report" />
      ) : !latest ? (
        <EmptyState
          icon={CalendarClock}
          title="No closed attendance months yet"
          description="Attendance figures appear once a month is closed."
        />
      ) : (
        <Refetching busy={busy}>
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Metric
                label={`Attendance rate, ${latest.label}`}
                value={pct(latest.rate)}
                foot={
                  prior
                    ? `${pct(prior.rate)} in ${prior.label}`
                    : `${num(latest.employees)} employees`
                }
              />
              <Metric
                label={`Late arrivals, ${latest.label}`}
                value={num(latest.lateCount)}
                foot={prior ? `${num(prior.lateCount)} in ${prior.label}` : undefined}
              />
              <Metric
                label={`Absent days, ${latest.label}`}
                value={num(latest.absentDays)}
                foot={prior ? `${num(prior.absentDays)} in ${prior.label}` : undefined}
              />
              <Metric
                label="Overtime cost"
                value={idrShort(otTotal.cost)}
                foot={`${fmtHours(otTotal.hours)}, last ${period} months`}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Attendance by month"
                description="Present ÷ scheduled days, less approved time off"
                actions={
                  <Segmented
                    variant="pill"
                    value={att}
                    onChange={setAtt}
                    options={[
                      { value: "rate", label: "Rate" },
                      { value: "late", label: "Late" },
                      { value: "absent", label: "Absent" },
                    ]}
                  />
                }
              >
                <AttendanceChart rows={months} metric={att} />
              </Panel>
              <Panel
                title="Overtime cost by"
                description={`Last ${period} months`}
                actions={
                  <Segmented
                    variant="pill"
                    value={otBy}
                    onChange={setOtBy}
                    options={[
                      { value: "site", label: "Site" },
                      { value: "department", label: "Department" },
                    ]}
                  />
                }
              >
                <div className="-mx-2">
                  <RankedBars
                    labelWidth="13rem"
                    rows={foldTail(otRows, 7, (rest) => ({
                      key: "other",
                      label: `${rest.length} other ${otBy === "site" ? "sites" : "departments"}`,
                      hours: rest.reduce((s, x) => s + x.hours, 0),
                      cost: rest.reduce((s, x) => s + x.cost, 0),
                    })).map((x) => ({
                      key: x.key,
                      label: x.label,
                      value: x.cost,
                      display: idrShort(x.cost),
                      tip: [
                        { key: "c", label: "overtime pay", value: idr(x.cost) },
                        { key: "h", label: "hours", value: fmtHours(x.hours) },
                        {
                          key: "s",
                          label: "of overtime cost",
                          value: pct((x.cost / Math.max(1, otTotal.cost)) * 100),
                        },
                      ],
                    }))}
                  />
                </div>
              </Panel>
            </div>

            <Panel
              title="Overtime by month"
              description="Approved overtime, paid at PP 35/2021 rates"
              actions={
                <Segmented
                  variant="pill"
                  value={ot}
                  onChange={setOt}
                  options={[
                    { value: "cost", label: "Cost" },
                    { value: "hours", label: "Hours" },
                  ]}
                />
              }
            >
              <OvertimeChart rows={r.overtimeMonths} metric={ot} />
            </Panel>

            <Panel
              title="By site"
              description={`Attendance for ${span(months)}; overtime for the last ${period} months`}
              flush
            >
              <SiteTable rows={r.sites} period={period} />
            </Panel>
          </div>
        </Refetching>
      )}
    </div>
  );
}

function AttendanceChart({ rows, metric }: { rows: AttendanceMonth[]; metric: AttMetric }) {
  const last = rows.length - 1;
  const tooltip = (
    <Tooltip
      cursor={metric === "rate" ? { stroke: MUTED, strokeWidth: 1 } : BAR_CURSOR}
      content={({ active, payload }) => {
        const p = payload?.[0]?.payload as AttendanceMonth | undefined;
        if (!active || !p) return null;
        return (
          <TooltipCard
            title={p.fullLabel}
            rows={[
              { key: "r", label: "attendance rate", value: pct(p.rate) },
              { key: "l", label: "late arrivals", value: num(p.lateCount) },
              { key: "a", label: "absent days", value: num(p.absentDays) },
              { key: "e", label: "employees", value: num(p.employees) },
            ]}
          />
        );
      }}
    />
  );
  const endLabel = (fmt: (v: number) => string) => (
    <LabelList
      content={(p) =>
        p.index === last ? (
          <text
            x={Number(p.x) + Number(p.width ?? 0) / 2}
            y={Number(p.y) - 8}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            fill={TEXT}
          >
            {fmt(Number(p.value))}
          </text>
        ) : null
      }
    />
  );

  if (metric === "rate") {
    const ticks = niceTicks(Math.min(...rows.map((r) => r.rate)) - 0.5, 100, 3);
    return (
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 20, right: 24, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="label"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              padding={{ left: 24, right: 24 }}
            />
            <YAxis
              tick={TICK}
              axisLine={false}
              tickLine={false}
              width={44}
              domain={[ticks[0]!, 100]}
              ticks={ticks}
              tickFormatter={(v: number) => `${v}%`}
            />
            {tooltip}
            <Line
              dataKey="rate"
              stroke={CHART.plum}
              strokeWidth={2}
              dot={{ r: 4, fill: CHART.plum, stroke: "#fff", strokeWidth: 2 }}
              activeDot={{ r: 5, fill: CHART.plum, stroke: "#fff", strokeWidth: 2 }}
              isAnimationActive={false}
            >
              {endLabel((v) => pct(v))}
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }
  const key = metric === "late" ? "lateCount" : "absentDays";
  return (
    <div className="h-60">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} />
          <YAxis tick={TICK} axisLine={false} tickLine={false} width={44} allowDecimals={false} />
          {tooltip}
          <Bar
            dataKey={key}
            name={ATT_LABEL[metric]}
            fill={CHART.plum}
            maxBarSize={BAR_MAX}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          >
            {endLabel((v) => num(v))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function OvertimeChart({ rows, metric }: { rows: OvertimeMonth[]; metric: OtMetric }) {
  const last = rows.length - 1;
  const fmt = (v: number) => (metric === "cost" ? idrShort(v) : fmtHours(v));
  const ticks = niceTicks(0, Math.max(1, ...rows.map((r) => r[metric])), 4);
  return (
    <div className="h-60">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} minTickGap={8} />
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
              const p = payload?.[0]?.payload as OvertimeMonth | undefined;
              if (!active || !p) return null;
              return (
                <TooltipCard
                  title={p.fullLabel}
                  rows={[
                    { key: "c", label: "overtime pay", value: idrShort(p.cost) },
                    { key: "h", label: "hours", value: fmtHours(p.hours) },
                    { key: "e", label: "employees", value: num(p.employees) },
                  ]}
                />
              );
            }}
          />
          <Bar
            dataKey={metric}
            fill={CHART.plum}
            maxBarSize={BAR_MAX}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          >
            <LabelList
              content={(p) =>
                p.index === last ? (
                  <text
                    x={Number(p.x) + Number(p.width ?? 0) / 2}
                    y={Number(p.y) - 8}
                    textAnchor="end"
                    dx={Number(p.width ?? 0) / 2}
                    fontSize={12}
                    fontWeight={600}
                    fill={TEXT}
                  >
                    {fmt(Number(p.value))}
                  </text>
                ) : null
              }
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function SiteTable({ rows, period }: { rows: SiteRow[]; period: Period }) {
  const columns: Column<SiteRow>[] = [
    {
      key: "name",
      header: "Site",
      cell: (s) => (
        <span className="whitespace-nowrap text-foreground">
          {s.name} <span className="text-muted-foreground">{s.company}</span>
        </span>
      ),
      sort: (s) => s.name,
      csv: (s) => `${s.name} (${s.company})`,
    },
    {
      key: "rate",
      header: "Attendance",
      align: "right",
      cell: (s) => pct(s.rate),
      sort: (s) => s.rate,
      csv: (s) => s.rate.toFixed(1),
    },
    {
      key: "late",
      header: "Late",
      align: "right",
      cell: (s) => num(s.lateCount),
      sort: (s) => s.lateCount,
    },
    {
      key: "absent",
      header: "Absent days",
      align: "right",
      cell: (s) => num(s.absentDays),
      sort: (s) => s.absentDays,
    },
    {
      key: "flagged",
      header: "Flagged clock-ins",
      align: "right",
      cell: (s) => num(s.flaggedClockIns),
      sort: (s) => s.flaggedClockIns,
      hideOnMobile: true,
    },
    {
      key: "rejected",
      header: "Rejected clock-ins",
      cell: () => null,
      csv: (s) => s.rejectedClockIns,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "oth",
      header: "Overtime hours",
      align: "right",
      cell: (s) => num(Math.round(s.overtimeHours)),
      sort: (s) => s.overtimeHours,
      hideOnMobile: true,
    },
    {
      key: "otc",
      header: "Overtime cost",
      align: "right",
      className: "whitespace-nowrap",
      cell: (s) => idr(s.overtimeCost),
      sort: (s) => s.overtimeCost,
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(s) => s.id}
      exportName={`attendance-overtime-by-site-${period}m`}
      initialSort={{ key: "otc", dir: "desc" }}
    />
  );
}
