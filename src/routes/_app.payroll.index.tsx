import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Banknote,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Play,
  Wallet,
} from "lucide-react";
import { PageHeader, Panel, Metric, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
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
import { fmtDate, fmtDateDay, fmtMonth, idr, idrShort, num, plural } from "@/lib/format";
import {
  currentPayrollStatus,
  listRuns,
  nextPayday,
  runYears,
  type RunSummary,
} from "@/lib/api/payroll";
import { PayrollStatus, RUN_STAGES, entityCode } from "@/components/payroll/common";
import { RunPayrollDialog } from "@/components/payroll/run-payroll-dialog";
import { entities } from "@/mocks/data/company";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/payroll/")({
  component: Page,
});

function Page() {
  const scope = useScope();
  const navigate = useNavigate();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [runOpen, setRunOpen] = useState(false);
  const years = useApi(() => runYears(), []);
  const runs = useApi(() => listRuns(Number(year)), [year]);
  const current = useApi(() => currentPayrollStatus(scope.entityIds), [scope.entityIds.join()]);
  const payday = useApi(() => nextPayday(), []);

  const rows = useMemo(
    () => runs.data?.filter((r) => scope.entityIds.includes(r.entityId)),
    [runs.data, scope.entityIds],
  );
  const ytd = useMemo(
    () =>
      (rows ?? [])
        .filter((r) => r.status === "Paid")
        .reduce((s, r) => s + (r.totals?.employerCost ?? 0), 0),
    [rows],
  );
  const waiting = (rows ?? []).filter((r) => r.status === "Waiting approval").length;

  const columns: Column<RunSummary>[] = [
    {
      key: "period",
      header: "Period",
      cell: (r) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-foreground">{fmtMonth(r.month)}</p>
          <p className="text-xs text-muted-foreground">
            {r.status === "Paid" ? "Paid" : "Payday"} {fmtDate(r.paymentDate)}
          </p>
        </div>
      ),
      sort: (r) => r.month,
      csv: (r) => r.month,
    },
    {
      key: "company",
      header: "Company",
      cell: (r) => (
        <div className="whitespace-nowrap">
          <p className="text-foreground">{entities.find((e) => e.id === r.entityId)?.shortName}</p>
          <p className="text-xs text-muted-foreground">{entityCode(r.entityId)}</p>
        </div>
      ),
      sort: (r) => entityCode(r.entityId),
      csv: (r) => entities.find((e) => e.id === r.entityId)?.legalName,
    },
    {
      key: "headcount",
      header: "Employees",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => num(r.totals?.headcount ?? 0),
      sort: (r) => r.totals?.headcount ?? 0,
    },
    {
      key: "gross",
      header: "Gross earnings",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.totals?.earnings),
      sort: (r) => r.totals?.earnings ?? 0,
      hideOnMobile: true,
    },
    {
      key: "pph",
      header: "PPh 21",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.totals?.pph21),
      sort: (r) => r.totals?.pph21 ?? 0,
      hideOnMobile: true,
    },
    {
      key: "net",
      header: "Net pay",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => <span className="font-medium text-foreground">{idr(r.totals?.net)}</span>,
      sort: (r) => r.totals?.net ?? 0,
    },
    {
      key: "cost",
      header: "Employer cost",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.totals?.employerCost),
      sort: (r) => r.totals?.employerCost ?? 0,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <PayrollStatus status={r.status} />,
      sort: (r) => r.status,
    },
  ];

  return (
    <>
      <PageHeader
        title="Payroll runs"
        description="Monthly payroll per company: calculate, approve, lock, publish payslips and pay."
        actions={
          <>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="h-9 w-[7rem]" aria-label="Year">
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
            <Button onClick={() => setRunOpen(true)}>
              <Play /> Run payroll
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Next payday"
          icon={CalendarDays}
          value={payday.data ? fmtDate(payday.data.date).replace(/ \d{4}$/, "") : "-"}
          foot={
            payday.data
              ? payday.data.daysUntil === 0
                ? "Today"
                : `In ${plural(payday.data.daysUntil, "day")}, ${fmtDateDay(payday.data.date).split(",")[0]}`
              : null
          }
        />
        <Metric
          label={`Net pay, ${current.data?.label ?? ""}`}
          icon={Wallet}
          value={current.data ? idrShort(current.data.totals.net) : "-"}
          foot={current.data ? `${num(current.data.totals.headcount)} employees` : null}
        />
        <Metric
          label="Waiting approval"
          icon={ClipboardCheck}
          tone={waiting ? "warning" : "default"}
          value={num(waiting)}
          foot="Runs this year"
        />
        <Metric
          label={`Employer cost paid in ${year}`}
          icon={Banknote}
          value={idrShort(ytd)}
          foot="Earnings plus company BPJS"
        />
      </div>

      <Panel
        title={current.data ? `${current.data.label} payroll` : "This month"}
        description={
          current.data
            ? `Payday ${fmtDateDay(current.data.paymentDate)}. Cut-off for attendance and overtime is the 20th.`
            : undefined
        }
        className="mb-4"
      >
        {!current.data ? (
          <LoadingBlock />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {current.data.companies.map((c) => {
              const idx =
                c.status === "Not started"
                  ? -1
                  : RUN_STAGES.indexOf(c.status as (typeof RUN_STAGES)[number]);
              return (
                <div key={c.entityId} className="flex flex-col rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Building2 className="h-3.5 w-3.5" /> {entityCode(c.entityId)}
                      </p>
                      <p
                        className="mt-0.5 truncate text-sm font-semibold text-foreground"
                        title={c.name}
                      >
                        {c.name.replace(/^PT /, "")}
                      </p>
                    </div>
                    <PayrollStatus status={c.status} />
                  </div>
                  <div className="mt-3 flex gap-1" aria-hidden>
                    {RUN_STAGES.map((s, i) => (
                      <span
                        key={s}
                        className={cn(
                          "h-1.5 flex-1 rounded-full",
                          i <= idx
                            ? c.status === "Rejected"
                              ? "bg-danger"
                              : "bg-primary"
                            : "bg-muted",
                        )}
                      />
                    ))}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">Employees</p>
                      <p className="font-semibold tabular">{num(c.headcount)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Net pay</p>
                      <p className="font-semibold tabular">
                        {c.net === null ? "-" : idrShort(c.net)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex-1" />
                  {c.runId ? (
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/payroll/run/$runId" params={{ runId: c.runId }}>
                        Open run <ArrowRight />
                      </Link>
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => setRunOpen(true)}>
                      <Play /> Run payroll
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel title="Payroll history" description={`All runs in ${year}`} flush>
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
                .map((e) => ({ value: e.id, label: e.legalName })),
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
              ].map((s) => ({ value: s, label: s })),
              match: (r, v) => r.status === v,
            },
          ]}
          exportName={`payroll-runs-${year}`}
          emptyTitle="No payroll runs in this year"
          emptyDescription="Run payroll to calculate the first period."
          pageSize={24}
        />
      </Panel>

      {runOpen ? (
        <RunPayrollDialog open={runOpen} onOpenChange={setRunOpen} runs={runs.data} />
      ) : null}
    </>
  );
}
