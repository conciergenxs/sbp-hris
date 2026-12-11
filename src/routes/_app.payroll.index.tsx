import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, Play, X } from "lucide-react";
import { PageHeader, Panel, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtDate, fmtDateDay, fmtMonth, idr, num, plural } from "@/lib/format";
import { currentPayrollStatus, listRuns, runYears, type RunSummary } from "@/lib/api/payroll";
import {
  PayrollStatus,
  RUN_ACTION_LABEL,
  RUN_STEPS,
  RunStatusText,
  entityCode,
  runProgress,
  type StepState,
} from "@/components/payroll/common";
import { RunPayrollDialog } from "@/components/payroll/run-payroll-dialog";
import { entities } from "@/mocks/data/company";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/payroll/")({
  component: Page,
});

const shortName = (id: string) => entities.find((e) => e.id === id)?.shortName ?? id;

function Page() {
  const scope = useScope();
  const navigate = useNavigate();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [runFor, setRunFor] = useState<{ open: boolean; entityId?: string }>({ open: false });
  const years = useApi(() => runYears(), []);
  const runs = useApi(() => listRuns(Number(year)), [year]);
  const allRuns = useApi(() => listRuns(), []);
  const current = useApi(() => currentPayrollStatus(scope.entityIds), [scope.entityIds.join()]);

  const rows = useMemo(
    () => runs.data?.filter((r) => scope.entityIds.includes(r.entityId)),
    [runs.data, scope.entityIds],
  );

  const columns: Column<RunSummary>[] = [
    {
      key: "period",
      header: "Period",
      cell: (r) => <span className="font-medium text-foreground">{fmtMonth(r.month)}</span>,
      sort: (r) => r.month,
      csv: (r) => r.month,
    },
    {
      key: "company",
      header: "Company",
      cell: (r) => (
        <span className="text-foreground">
          {shortName(r.entityId)}{" "}
          <span className="text-muted-foreground">{entityCode(r.entityId)}</span>
        </span>
      ),
      sort: (r) => shortName(r.entityId),
      csv: (r) => entities.find((e) => e.id === r.entityId)?.legalName,
    },
    {
      key: "payday",
      header: "Payday",
      align: "right",
      cell: (r) => fmtDate(r.paymentDate),
      sort: (r) => r.paymentDate,
      hideOnMobile: true,
    },
    {
      key: "headcount",
      header: "Employees",
      align: "right",
      cell: (r) => num(r.totals?.headcount ?? 0),
      sort: (r) => r.totals?.headcount ?? 0,
      hideOnMobile: true,
    },
    {
      key: "net",
      header: "Net pay",
      align: "right",
      cell: (r) => idr(r.totals?.net),
      sort: (r) => r.totals?.net ?? 0,
    },
    {
      key: "cost",
      header: "Employer cost",
      align: "right",
      cell: (r) => idr(r.totals?.employerCost),
      sort: (r) => r.totals?.employerCost ?? 0,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <RunStatusText status={r.status} />,
      sort: (r) => r.status,
    },
  ];

  const c = current.data;

  return (
    <>
      <PageHeader
        title="Payroll runs"
        actions={
          <Button onClick={() => setRunFor({ open: true })}>
            <Play /> Run payroll
          </Button>
        }
      />

      <Panel
        title={c ? `${c.label} payroll` : "This month"}
        description={
          c
            ? `Payday ${fmtDateDay(c.paymentDate)}${c.daysToPayday > 0 ? `, in ${plural(c.daysToPayday, "day")}` : ""}`
            : undefined
        }
        actions={
          c ? (
            <span className="text-sm text-muted-foreground tabular">
              {num(c.totals.headcount)} employees, net{" "}
              <span className="font-medium text-foreground">{idr(c.totals.net)}</span>
            </span>
          ) : null
        }
        className="mb-6"
        flush
      >
        {!c ? (
          <LoadingBlock />
        ) : (
          <CurrentRuns
            companies={c.companies}
            runs={allRuns.data?.filter((r) => r.month === c.month)}
            onRun={(entityId) => setRunFor({ open: true, entityId })}
          />
        )}
      </Panel>

      <Panel title="History" flush>
        <DataTable
          rows={rows}
          loading={runs.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate({ to: "/payroll/run/$runId", params: { runId: r.id } })}
          filters={[
            {
              key: "company",
              label: "Companies",
              options: entities
                .filter((e) => scope.entityIds.includes(e.id))
                .map((e) => ({ value: e.id, label: e.shortName })),
              match: (r, v) => r.entityId === v,
            },
            {
              key: "status",
              label: "Statuses",
              options: [
                "Calculated",
                "Waiting approval",
                "Approved",
                "Locked",
                "Paid",
                "Rejected",
              ].map((s) => ({
                value: s,
                label: s === "Waiting approval" ? "Waiting for approval" : s,
              })),
              match: (r, v) => r.status === v,
            },
          ]}
          toolbar={
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="h-9 w-[6.5rem]" aria-label="Year">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(years.data ?? [Number(year)]).map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
          exportName={`payroll-runs-${year}`}
          emptyTitle="No payroll runs in this year"
          emptyDescription="Run payroll to calculate the first period."
          pageSize={24}
        />
      </Panel>

      {runFor.open ? (
        <RunPayrollDialog
          open={runFor.open}
          onOpenChange={(v) => setRunFor({ open: v })}
          runs={allRuns.data}
          initialEntityId={runFor.entityId}
        />
      ) : null}
    </>
  );
}

type CompanyRow = {
  entityId: string;
  name: string;
  runId: string | null;
  status: string;
  headcount: number;
  net: number | null;
};

/** One line per company: where its run is in the five steps, and the next thing to do. */
function CurrentRuns({
  companies,
  runs,
  onRun,
}: {
  companies: CompanyRow[];
  runs: RunSummary[] | undefined;
  onRun: (entityId: string) => void;
}) {
  const navigate = useNavigate();
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Company</TableHead>
          {RUN_STEPS.map((s) => (
            <TableHead key={s} className="hidden w-20 text-center md:table-cell">
              {s}
            </TableHead>
          ))}
          <TableHead className="md:hidden">Status</TableHead>
          <TableHead className="hidden text-right lg:table-cell">Employees</TableHead>
          <TableHead className="hidden text-right sm:table-cell">Net pay</TableHead>
          <TableHead className="w-44 pr-5 text-right">
            <span className="sr-only">Next step</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {companies.map((c) => {
          const run = runs?.find((r) => r.id === c.runId) ?? null;
          const p = runProgress(run ?? (c.runId ? { status: c.status } : null));
          const open = () =>
            c.runId
              ? navigate({ to: "/payroll/run/$runId", params: { runId: c.runId } })
              : onRun(c.entityId);
          return (
            <TableRow key={c.entityId} className="cursor-pointer" onClick={open}>
              <TableCell className="pl-5">
                <span className="font-medium text-foreground">
                  {shortName(c.entityId)}{" "}
                  <span className="font-normal text-muted-foreground">
                    {entityCode(c.entityId)}
                  </span>
                </span>
              </TableCell>
              {p.states.map((st, i) => (
                <TableCell key={i} className="hidden text-center md:table-cell">
                  <StageMark state={st} label={`${RUN_STEPS[i]}: ${st}`} />
                </TableCell>
              ))}
              <TableCell className="md:hidden">
                <PayrollStatus status={c.status} />
              </TableCell>
              <TableCell className="hidden text-right tabular lg:table-cell">
                {num(c.headcount)}
              </TableCell>
              <TableCell className="hidden text-right tabular sm:table-cell">
                {c.net === null ? <span className="text-muted-foreground">-</span> : idr(c.net)}
              </TableCell>
              <TableCell className="pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                {p.action === "run" ? (
                  <Button size="sm" variant="outline" onClick={() => onRun(c.entityId)}>
                    Run payroll
                  </Button>
                ) : p.action && c.runId ? (
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/payroll/run/$runId" params={{ runId: c.runId }}>
                      {RUN_ACTION_LABEL[p.action]}
                    </Link>
                  </Button>
                ) : c.runId ? (
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/payroll/run/$runId" params={{ runId: c.runId }}>
                      Details
                    </Link>
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function StageMark({ state, label }: { state: StepState; label: string }) {
  return (
    <span
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex h-5 w-5 items-center justify-center rounded-full",
        state === "done" && "bg-primary text-primary-foreground",
        state === "current" && "border-2 border-primary",
        state === "rejected" && "bg-danger-soft text-danger",
        state === "todo" && "border border-border",
      )}
    >
      {state === "done" ? (
        <Check className="h-3 w-3" strokeWidth={3} />
      ) : state === "rejected" ? (
        <X className="h-3 w-3" strokeWidth={3} />
      ) : state === "current" ? (
        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
      ) : null}
    </span>
  );
}
