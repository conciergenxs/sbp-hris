import { useMemo, useState } from "react";
import { useSession } from "@/lib/session";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { PageHeader, Panel, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StageTable } from "@/components/payroll/stage-table";
import { companyColumn } from "@/components/app/company";
import { Button } from "@/components/ui/button";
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
import { RunStatusText, runActorOf, runNextStep, runProgress } from "@/components/payroll/common";
import { RunPayrollDialog } from "@/components/payroll/run-payroll-dialog";
import { entities } from "@/mocks/data/company";

export const Route = createFileRoute("/_app/payroll/")({
  // THR has its own page again; old ?view=thr links land there.
  beforeLoad: ({ search }) => {
    if ((search as { view?: string }).view === "thr")
      throw redirect({ to: "/payroll/thr", replace: true });
  },
  component: MonthlyView,
});

function MonthlyView() {
  const scope = useScope();
  // Finance only signs off runs; HR starts them.
  const prepares = useSession().role.key !== "finance";
  const navigate = useNavigate();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [runFor, setRunFor] = useState<{ open: boolean; entityId?: string }>({ open: false });
  const years = useApi(() => runYears(), []);
  const runs = useApi(() => listRuns(Number(year)), [year]);
  const allRuns = useApi(() => listRuns(), []);
  const current = useApi(() => currentPayrollStatus(scope.entityIds), [scope.entityIds.join()]);

  const currentMonth = current.data?.month;
  // The open month already has its own panel above; history starts from last month.
  const rows = useMemo(
    () =>
      runs.data?.filter((r) => scope.entityIds.includes(r.entityId) && r.month !== currentMonth),
    [runs.data, scope.entityIds, currentMonth],
  );

  const columns: Column<RunSummary>[] = [
    {
      key: "period",
      header: "Period",
      cell: (r) => <span className="font-medium text-foreground">{fmtMonth(r.month)}</span>,
      sort: (r) => r.month,
      csv: (r) => r.month,
    },
    companyColumn((r) => r.entityId),
    {
      key: "payday",
      header: "Payday",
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
      header: "Net Pay",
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
        title="Payroll Runs"
        className="mb-4"
        actions={
          prepares ? (
            <Button onClick={() => setRunFor({ open: true })}>
              <Play /> Run Payroll
            </Button>
          ) : null
        }
      />

      <Panel
        title={c ? `${c.label} Payroll` : "This Month"}
        description={
          c
            ? `Payday ${fmtDateDay(c.paymentDate)}${c.daysToPayday > 0 ? `, in ${plural(c.daysToPayday, "day")}` : ""}`
            : undefined
        }
        actions={
          c ? (
            <span className="text-sm text-muted-foreground tabular">
              {num(c.totals.headcount)} employees
              {/* Net pay appears once a company's run is calculated. */}
              {c.totals.net > 0 ? (
                <>
                  , net <span className="font-medium text-foreground">{idr(c.totals.net)}</span>
                </>
              ) : null}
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

      <section>
        <DataTable
          layout="detached"
          // The heading shares the toolbar row, so the filters sit beside it.
          toolbarStart={<h2 className="text-[1.0625rem] font-semibold">History</h2>}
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
                "Draft",
                "Calculated",
                "Waiting approval",
                "Approved",
                "Paid",
                "Rejected",
              ].map((s) => ({
                value: s,
                label: s === "Waiting approval" ? "Waiting for Approval" : s,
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
          emptyTitle="No earlier payroll runs in this year"
        />
      </section>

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

/** One line per company: where its run is in Calculate → Approve → Pay, and the next thing to do. */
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
  const actor = runActorOf(useSession().role.key);
  return (
    <StageTable
      amountLabel="Net Pay"
      rows={companies.map((c) => {
        const run = runs?.find((r) => r.id === c.runId) ?? null;
        const p = runProgress(run ?? (c.runId ? { status: c.status } : null));
        const runId = c.runId;
        const next = runNextStep(p.action, actor);
        // Not started: HR opens Run Payroll for it; Finance has nothing to open yet.
        const open = runId
          ? () => navigate({ to: "/payroll/run/$runId", params: { runId } })
          : actor === "approves"
            ? undefined
            : () => onRun(c.entityId);
        return {
          key: c.entityId,
          entityId: c.entityId,
          status: c.status,
          states: p.states,
          headcount: c.headcount,
          amount: c.net,
          action: next.label,
          waiting: next.waiting,
          onOpen: open,
        };
      })}
    />
  );
}
