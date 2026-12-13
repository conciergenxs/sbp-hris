/**
 * The drawer behind each KPI card on the employee list (opened by clicking
 * the card): one strip with the totals, then how they split by company, then
 * (except for the headcount) the people behind the number.
 */
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { DirectoryRow } from "@/lib/api/employees";
import { CHART } from "@/lib/chart-colors";
import { fmtDate, num, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EMPLOYMENT_STATUSES, type Entity } from "@/mocks/data/company";
import { positionName } from "@/mocks/employees/labels";

export type MetricKind = "headcount" | "joiners" | "leaving" | "ending";

export interface MetricSheetData {
  kind: MetricKind;
  title: string;
  description: string;
  /** The people the card counts. */
  rows: DirectoryRow[];
}

type PeopleKind = Exclude<MetricKind, "headcount">;

const dateOf: Record<PeopleKind, (r: DirectoryRow) => string> = {
  joiners: (r) => r.joinDate,
  leaving: (r) => r.resignDate ?? "",
  ending: (r) => r.endDate ?? "",
};

const dateLabel: Record<PeopleKind, string> = {
  joiners: "Joined",
  leaving: "Last day",
  ending: "Ends",
};

/** Same colours as Home's Employment status card. */
const STATUS_COLOR: Record<string, string> = {
  Permanent: CHART.magenta,
  Contract: CHART.plum,
  Probation: "#F3B719",
  Apprentice: "#B48ACB",
};

export function MetricSheet({
  data,
  companies,
  onClose,
}: {
  data: MetricSheetData | null;
  companies: Entity[];
  onClose: () => void;
}) {
  return (
    <Sheet open={!!data} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        {data ? <Body data={data} companies={companies} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function Body({ data, companies }: { data: MetricSheetData; companies: Entity[] }) {
  const total = data.rows.length;
  // Headcount and endings split by employment status; joiners and leavers by company.
  const statuses =
    data.kind === "headcount" || data.kind === "ending"
      ? EMPLOYMENT_STATUSES.filter(
          (s) =>
            (data.kind === "headcount" || s !== "Permanent") &&
            data.rows.some((r) => r.status === s),
        )
      : [];
  const byCompany = companies
    .map((c) => ({ company: c, rows: data.rows.filter((r) => r.entityId === c.id) }))
    .sort((a, b) => b.rows.length - a.rows.length);

  const strip: { label: string; value: number; color?: string; title?: string }[] = [
    { label: "Total", value: total },
    ...(statuses.length
      ? statuses.map((s) => ({
          label: s,
          value: data.rows.filter((r) => r.status === s).length,
          color: STATUS_COLOR[s],
        }))
      : // Joiners and leavers: the companies they are at, by their ID prefix (BHJ, MAI...).
        byCompany
          .filter((c) => c.rows.length > 0)
          .map((c) => ({
            label: c.company.employeeIdPrefix,
            title: c.company.legalName,
            value: c.rows.length,
          }))),
  ];

  return (
    <>
      <SheetHeader className="space-y-1 px-6 pb-5 pt-6 text-left">
        <SheetTitle>{data.title}</SheetTitle>
        <SheetDescription>{data.description}</SheetDescription>
      </SheetHeader>

      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 pb-8">
        {/* One strip with the numbers; status dots double as the legend below. */}
        <dl
          className="grid overflow-hidden rounded-xl border"
          style={{ gridTemplateColumns: `repeat(${strip.length}, minmax(0, 1fr))` }}
        >
          {strip.map((x, i) => (
            <div
              key={x.label}
              title={x.title}
              className={cn("min-w-0 px-4 py-3.5", i > 0 && "border-l")}
            >
              <dt className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                {x.color ? (
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: x.color }} />
                ) : null}
                <span className="truncate">{x.label}</span>
              </dt>
              <dd
                className={cn(
                  "mt-1 tabular",
                  i === 0 ? "text-2xl font-semibold tracking-[-0.02em]" : "text-xl font-medium",
                )}
              >
                {num(x.value)}
              </dd>
            </div>
          ))}
        </dl>

        {statuses.length ? (
          <section>
            <h3 className="mb-3 text-sm font-semibold">By company</h3>
            <ul className="space-y-5">
              {byCompany.map(({ company, rows }) => (
                <li key={company.id}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium" title={company.legalName}>
                      {company.legalName}
                    </span>
                    <span className="shrink-0 tabular">
                      <span className="font-semibold">{num(rows.length)}</span>
                      <span className="ml-2 text-muted-foreground">
                        {total ? Math.round((rows.length / total) * 100) : 0}%
                      </span>
                    </span>
                  </div>
                  {/* The company's people by status, as one bar. */}
                  <div className="mt-2 flex h-2 w-full gap-[2px] overflow-hidden rounded-full bg-muted">
                    {statuses.map((s) => {
                      const n = rows.filter((r) => r.status === s).length;
                      return n ? (
                        <div
                          key={s}
                          title={`${s}: ${n}`}
                          className="h-full"
                          style={{
                            width: `${(n / Math.max(1, rows.length)) * 100}%`,
                            background: STATUS_COLOR[s],
                          }}
                        />
                      ) : null;
                    })}
                  </div>
                  <p className="mt-1.5 text-[12.5px] text-muted-foreground tabular">
                    {statuses
                      .map((s) => [s, rows.filter((r) => r.status === s).length] as const)
                      .filter(([, n]) => n > 0)
                      .map(([s, n]) => `${num(n)} ${s.toLowerCase()}`)
                      .join(", ") || "Nobody"}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {data.kind !== "headcount" ? <People rows={data.rows} kind={data.kind} /> : null}
      </div>
    </>
  );
}

/** The people behind the number, soonest (or most recent joiner) first. */
function People({ rows, kind }: { rows: DirectoryRow[]; kind: PeopleKind }) {
  const date = dateOf[kind];
  const sorted = [...rows].sort((a, b) =>
    kind === "joiners" ? date(b).localeCompare(date(a)) : date(a).localeCompare(date(b)),
  );
  return (
    <section>
      <h3 className="mb-1 flex items-baseline justify-between text-sm font-semibold">
        Employees
        <span className="text-[12.5px] font-normal text-muted-foreground">
          {plural(sorted.length, "person", "people")}
        </span>
      </h3>
      {sorted.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nobody right now.</p>
      ) : (
        <ul className="divide-y">
          {sorted.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-3">
              <EmployeeCell
                employee={r}
                sub={positionName(r.positionId)}
                size={32}
                className="flex-1"
              />
              {kind === "ending" ? <StatusBadge>{r.status}</StatusBadge> : null}
              <div className="w-24 shrink-0 text-right">
                <div className="text-[12px] text-muted-foreground">{dateLabel[kind]}</div>
                <div className="text-sm tabular">{fmtDate(date(r))}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
