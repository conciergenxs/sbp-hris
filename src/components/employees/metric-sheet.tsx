/**
 * The drawer behind each KPI card on the employee list: the card's number
 * split by company, and (except for the headcount) the people behind it.
 */
import { SheetActions } from "@/components/app/sheet-actions";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { DetailBody, Section } from "@/components/time/detail-sheet";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { DirectoryRow } from "@/lib/api/employees";
import { fmtDate, num, pct, plural } from "@/lib/format";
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

const dateOf: Record<Exclude<MetricKind, "headcount">, (r: DirectoryRow) => string> = {
  joiners: (r) => r.joinDate,
  leaving: (r) => r.resignDate ?? "",
  ending: (r) => r.endDate ?? "",
};

const dateLabel: Record<Exclude<MetricKind, "headcount">, string> = {
  joiners: "Joined",
  leaving: "Last day",
  ending: "Ends",
};

export function MetricSheet({
  data,
  companies,
  onClose,
  onShowInList,
}: {
  data: MetricSheetData | null;
  companies: Entity[];
  onClose: () => void;
  onShowInList: (kind: MetricKind) => void;
}) {
  return (
    <Sheet open={!!data} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        {data ? (
          <>
            <SheetHeader className="border-b px-6 pb-4 pt-5 text-left">
              <SheetTitle>{data.title}</SheetTitle>
              <SheetDescription>{data.description}</SheetDescription>
            </SheetHeader>
            <DetailBody>
              <div className="text-[2rem] font-semibold leading-tight tracking-[-0.02em] tabular">
                {num(data.rows.length)}
              </div>
              <ByCompany data={data} companies={companies} />
              {data.kind !== "headcount" ? <People data={data} kind={data.kind} /> : null}
            </DetailBody>
            <SheetActions>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button
                onClick={() => {
                  onShowInList(data.kind);
                  onClose();
                }}
              >
                Show in list
              </Button>
            </SheetActions>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/** One row per company: the count, its share and (for headcount) the status split. */
function ByCompany({ data, companies }: { data: MetricSheetData; companies: Entity[] }) {
  const total = data.rows.length;
  const split =
    data.kind === "headcount"
      ? EMPLOYMENT_STATUSES.filter((s) => data.rows.some((r) => r.status === s))
      : data.kind === "ending"
        ? EMPLOYMENT_STATUSES.filter(
            (s) => s !== "Permanent" && data.rows.some((r) => r.status === s),
          )
        : [];
  const lines = companies
    .map((c) => {
      const rows = data.rows.filter((r) => r.entityId === c.id);
      return {
        company: c,
        count: rows.length,
        by: split.map((s) => rows.filter((r) => r.status === s).length),
      };
    })
    .sort((a, b) => b.count - a.count);

  return (
    <Section title="By company">
      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-[12.5px] text-muted-foreground">
            <tr>
              <th className="px-3.5 py-2 text-left font-medium">Company</th>
              {split.map((s) => (
                <th key={s} className="px-2 py-2 text-right font-medium">
                  {s}
                </th>
              ))}
              <th className="px-3.5 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.company.id} className="border-t">
                <td className="px-3.5 py-2.5">
                  <div className="truncate font-medium" title={l.company.legalName}>
                    {l.company.legalName}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${total ? (l.count / total) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-[12px] text-muted-foreground tabular">
                      {total ? pct((l.count / total) * 100, 0) : "0%"}
                    </span>
                  </div>
                </td>
                {l.by.map((n, i) => (
                  <td
                    key={split[i]}
                    className={cn(
                      "px-2 py-2.5 text-right tabular",
                      n === 0 && "text-muted-foreground",
                    )}
                  >
                    {num(n)}
                  </td>
                ))}
                <td className="px-3.5 py-2.5 text-right font-semibold tabular">{num(l.count)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t bg-muted/30 font-semibold">
              <td className="px-3.5 py-2.5">Total</td>
              {split.map((s) => (
                <td key={s} className="px-2 py-2.5 text-right tabular">
                  {num(data.rows.filter((r) => r.status === s).length)}
                </td>
              ))}
              <td className="px-3.5 py-2.5 text-right tabular">{num(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Section>
  );
}

/** The people behind the number, soonest (or most recent joiner) first. */
function People({ data, kind }: { data: MetricSheetData; kind: Exclude<MetricKind, "headcount"> }) {
  const date = dateOf[kind];
  const rows = [...data.rows].sort((a, b) =>
    kind === "joiners" ? date(b).localeCompare(date(a)) : date(a).localeCompare(date(b)),
  );
  return (
    <Section title="Employees" aside={plural(rows.length, "person", "people")}>
      {rows.length === 0 ? (
        <p className="rounded-lg border px-4 py-6 text-center text-sm text-muted-foreground">
          Nobody right now.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-3.5 py-2.5">
              <EmployeeCell
                employee={r}
                sub={`${positionName(r.positionId)}, ${r.employeeId}`}
                size={32}
                className="flex-1"
              />
              {kind === "ending" ? <StatusBadge>{r.status}</StatusBadge> : null}
              <div className="w-28 shrink-0 text-right">
                <div className="text-[12px] text-muted-foreground">{dateLabel[kind]}</div>
                <div className="text-sm tabular">{fmtDate(date(r))}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
