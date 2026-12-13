/**
 * Home's workforce row (Talenta's Home charts): employment status, length
 * of service, job level and gender. Each card has its own Filter (company and
 * department), as on Talenta.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { ResponsiveContainer } from "recharts";
import { CardFilter, HomeCard, filterNote, type FilterField } from "@/components/home/card";
import { useApi } from "@/lib/use-api";
import { workforceBreakdown, type WorkforceBreakdown } from "@/lib/api/employees";
import { departments, entities } from "@/mocks/data/company";
import { CHART, axisProps } from "@/lib/chart-colors";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

/** SBP brand yellow; on white it only carries fills and dots, never text. */
const SBP_YELLOW = "#F3B719";
/** A light lilac that sits between the plum and the yellow without clashing. */
const LILAC = "#B48ACB";

const STATUS_COLOR: Record<string, string> = {
  Permanent: CHART.magenta,
  Contract: CHART.plum,
  Probation: SBP_YELLOW,
  Apprentice: LILAC,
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
  const fields = useMemo<FilterField[]>(
    () => [
      // Only worth a filter when more than one company is in view.
      ...(entityIds.length > 1
        ? [
            {
              key: "company",
              label: "Company",
              all: "All companies",
              options: entities
                .filter((c) => entityIds.includes(c.id))
                .map((c) => ({ value: c.id, label: c.legalName })),
            },
          ]
        : []),
      {
        key: "department",
        label: "Department",
        all: "All departments",
        options: departments
          .filter((d) => !d.parentId && d.entityIds.some((id) => entityIds.includes(id)))
          .sort((x, y) => x.name.localeCompare(y.name))
          .map((d) => ({ value: d.id, label: d.name })),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entKey],
  );
  const card = { entityIds, fields };

  return (
    <section>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <Card
          title="Employment status"
          info="Active employees by employment status: permanent, contract (PKWT), probation and apprenticeship."
          {...card}
        >
          {(data) => (
            <div className="flex h-[15.5rem] flex-col">
              <div
                className="flex h-3 w-full shrink-0 gap-[2px] overflow-hidden rounded-full"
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
              <Rows divided fill>
                <Row
                  label={<span className="font-semibold">Total</span>}
                  value={data.total}
                  strong
                />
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
            </div>
          )}
        </Card>

        <Card
          title="Length of service"
          info="Active employees grouped by years since they joined."
          {...card}
        >
          {(data) => (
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
                    radius={4}
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card
          title="Job level"
          info="Active employees at each job level, from Director down."
          {...card}
        >
          {(data) => (
            <ScrollFade>
              <Rows divided>
                {data.byLevel.map((l) => (
                  <Row
                    key={l.id}
                    label={l.label}
                    value={l.count}
                    share={pct(l.count, data.total)}
                  />
                ))}
              </Rows>
            </ScrollFade>
          )}
        </Card>

        <Card title="Gender diversity" info="Active employees by gender." {...card}>
          {(data) => (
            <div className="flex h-[15.5rem] flex-col justify-between">
              <div className="relative mx-auto h-40 w-40">
                <PieChart width={160} height={160}>
                  <Pie
                    data={data.byGender}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={53}
                    outerRadius={78}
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
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xl font-semibold tabular">
                  {num(data.total)}
                </span>
              </div>
              <Rows divided>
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
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}

/** A chart card with its own Filter, as on Talenta's Home. */
function Card({
  title,
  info,
  entityIds,
  fields,
  children,
}: {
  title: string;
  info: string;
  entityIds: string[];
  fields: FilterField[];
  children: (data: WorkforceBreakdown) => ReactNode;
}) {
  const [filter, setFilter] = useState<Record<string, string>>({});
  const pick = (k: string) => (filter[k] && filter[k] !== "all" ? filter[k] : undefined);
  const data = useApi(
    () =>
      workforceBreakdown(pick("company") ? [pick("company")!] : entityIds, {
        departmentId: pick("department"),
      }),
    [entityIds.join(","), filter.company, filter.department],
  ).data;
  return (
    <HomeCard
      title={title}
      info={info}
      note={filterNote(fields, filter)}
      actions={<CardFilter fields={fields} value={filter} onChange={setFilter} />}
    >
      <div className="min-h-[15.5rem] flex-1 px-6 pt-1 pb-6">
        {data ? (
          data.total ? (
            children(data)
          ) : (
            <p className="pt-16 text-center text-sm text-muted-foreground">
              No employees match this filter.
            </p>
          )
        ) : null}
      </div>
    </HomeCard>
  );
}

/** `divided`: inset rules between rows, for tables read across a wide gap. */
/** A list cut to the other cards' height; it scrolls, with a fade while there's more below. */
function ScrollFade({ children }: { children: ReactNode }) {
  const [more, setMore] = useState(true);
  return (
    <div className="relative">
      <div
        className="-mr-3 max-h-[15.5rem] overflow-y-auto pr-3"
        onScroll={(e) => {
          const el = e.currentTarget;
          setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
        }}
      >
        {children}
      </div>
      {more ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-card to-transparent" />
      ) : null}
    </div>
  );
}

/** `fill`: the rows share out the card's remaining height, so nothing is left empty below. */
function Rows({
  children,
  divided,
  fill,
}: {
  children: ReactNode;
  divided?: boolean;
  fill?: boolean;
}) {
  return (
    <ul
      className={cn(
        "mt-4 text-sm first:mt-0",
        fill && "mt-3 flex flex-1 flex-col [&>li]:h-auto! [&>li]:min-h-8 [&>li]:flex-1",
        divided
          ? "[&>li]:mb-0 [&>li]:h-9 [&>li]:border-b [&>li]:border-border/60 [&>li:last-child]:border-0"
          : "space-y-0.5",
      )}
    >
      {children}
    </ul>
  );
}

function Row({
  label,
  value,
  share,
  color,
  strong,
}: {
  label: ReactNode;
  value: number;
  share?: string;
  color?: string;
  strong?: boolean;
}) {
  return (
    <li className={cn("flex h-8 items-center gap-2 text-[14px]", strong && "mb-1")}>
      {color ? (
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      ) : null}
      <span
        className="min-w-0 flex-1 truncate"
        title={typeof label === "string" ? label : undefined}
      >
        {titleNode(label)}
      </span>
      <span className={cn("w-9 shrink-0 text-right tabular", strong && "font-semibold")}>
        {num(value)}
      </span>
      <span className="w-10 shrink-0 text-right text-muted-foreground tabular">{share ?? ""}</span>
    </li>
  );
}
