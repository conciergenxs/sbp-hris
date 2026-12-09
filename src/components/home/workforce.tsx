/**
 * Home's workforce row (Talenta's Home charts): employment status, length
 * of service, job level and gender, with one site filter for all four.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { ResponsiveContainer } from "recharts";
import { Panel } from "@/components/app/page";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi } from "@/lib/use-api";
import { workforceBreakdown } from "@/lib/api/employees";
import { branches } from "@/mocks/data/company";
import { CHART, axisProps } from "@/lib/chart-colors";
import { num } from "@/lib/format";

const STATUS_COLOR: Record<string, string> = {
  Permanent: CHART.plum,
  Contract: CHART.magenta,
  Probation: CHART.amber,
  Internship: CHART.blue,
};
const GENDER_COLOR: Record<string, string> = { Female: CHART.magenta, Male: CHART.plum };

const tooltipStyle = { borderRadius: 10, border: "1px solid #ebe2e8", fontSize: 13 };

function pct(n: number, total: number) {
  if (!total || !n) return "0%";
  const v = (n / total) * 100;
  return v < 1 ? "<1%" : `${Math.round(v)}%`;
}

export function WorkforceSection({ entityIds }: { entityIds: string[] }) {
  const entKey = entityIds.join(",");
  const [site, setSite] = useState("all");
  const sites = useMemo(
    () =>
      branches
        .filter((b) => entityIds.includes(b.entityId))
        .sort((a, b) => a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entKey],
  );
  const siteId = sites.some((b) => b.id === site) ? site : "all";
  const data = useApi(
    () => workforceBreakdown(entityIds, siteId === "all" ? undefined : siteId),
    [entKey, siteId],
  ).data;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[1.0625rem] font-semibold">Workforce</h2>
        <Select value={siteId} onValueChange={setSite}>
          <SelectTrigger className="h-8 w-56 bg-card" aria-label="Filter by site">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="all">All sites</SelectItem>
            {sites.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <Card title="Employment status">
          {data ? (
            <>
              <div
                className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full"
                role="img"
                aria-label="Employment status breakdown"
              >
                {data.byStatus
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <div
                      key={s.label}
                      title={`${s.label}: ${s.count}`}
                      className="h-full"
                      style={{
                        width: `${(s.count / Math.max(1, data.total)) * 100}%`,
                        background: STATUS_COLOR[s.label],
                      }}
                    />
                  ))}
              </div>
              <Rows>
                <Row label={<span className="font-medium">Total</span>} value={data.total} />
                {data.byStatus
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <Row
                      key={s.label}
                      color={STATUS_COLOR[s.label]}
                      label={s.label}
                      value={s.count}
                      share={pct(s.count, data.total)}
                    />
                  ))}
              </Rows>
            </>
          ) : null}
        </Card>

        <Card title="Length of service">
          {data ? (
            <div className="h-[15.5rem]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byTenure} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={CHART.grid} />
                  <XAxis
                    dataKey="label"
                    {...axisProps}
                    interval={0}
                    tickFormatter={(v: string) => v.replace(" yr", "")}
                  />
                  <YAxis {...axisProps} width={36} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: "rgb(123 51 117 / 0.06)" }}
                    contentStyle={tooltipStyle}
                    labelFormatter={(l) => `${String(l).replace("yr", "years")} of service`}
                    formatter={(v) => [num(Number(v)), "Employees"]}
                  />
                  <Bar
                    dataKey="count"
                    fill={CHART.plum}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </Card>

        <Card title="Job level">
          {data ? (
            <div className="-mr-2 max-h-[15.5rem] overflow-y-auto pr-2">
              <Rows>
                {data.byLevel.map((l) => (
                  <Row
                    key={l.id}
                    label={l.label}
                    value={l.count}
                    share={pct(l.count, data.total)}
                  />
                ))}
              </Rows>
            </div>
          ) : null}
        </Card>

        <Card title="Gender diversity">
          {data ? (
            <>
              <div className="relative mx-auto h-36 w-36">
                <PieChart width={144} height={144}>
                  <Pie
                    data={data.byGender}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={46}
                    outerRadius={70}
                    paddingAngle={2}
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                    isAnimationActive={false}
                  >
                    {data.byGender.map((g) => (
                      <Cell key={g.label} fill={GENDER_COLOR[g.label]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v, n) => [num(Number(v)), String(n)]}
                  />
                </PieChart>
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xl font-semibold tabular">
                  {num(data.total)}
                </span>
              </div>
              <Rows>
                {data.byGender.map((g) => (
                  <Row
                    key={g.label}
                    color={GENDER_COLOR[g.label]}
                    label={g.label}
                    value={g.count}
                    share={pct(g.count, data.total)}
                  />
                ))}
              </Rows>
            </>
          ) : null}
        </Card>
      </div>
    </section>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel title={title} className="flex h-full flex-col" bodyClassName="flex-1 px-5 pb-5 pt-5">
      <div className="min-h-[15.5rem]">{children}</div>
    </Panel>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <ul className="mt-3 divide-y text-sm first:mt-0">{children}</ul>;
}

function Row({
  label,
  value,
  share,
  color,
}: {
  label: ReactNode;
  value: number;
  share?: string;
  color?: string;
}) {
  return (
    <li className="flex h-9 items-center gap-1.5 text-[14px]">
      {color ? (
        <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: color }} />
      ) : null}
      <span
        className="min-w-0 flex-1 truncate"
        title={typeof label === "string" ? label : undefined}
      >
        {label}
      </span>
      <span className="w-8 shrink-0 text-right tabular">{num(value)}</span>
      <span className="w-10 shrink-0 text-right text-muted-foreground tabular">{share ?? ""}</span>
    </li>
  );
}
