import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RunThrDialog } from "@/components/payroll/run-thr-dialog";
import { useSession } from "@/lib/session";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { PageHeader, Panel, LoadingBlock, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { companyColumn } from "@/components/app/company";
import { StageTable } from "@/components/payroll/stage-table";
import { RunStatusText, runActorOf, runNextStep, runProgress } from "@/components/payroll/common";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtDate, fmtDateDay, idr, num, plural } from "@/lib/format";
import { listThrRuns, type ThrRunSummary } from "@/lib/api/payroll";
import { THR_HOLIDAYS, thrHoliday, type ThrKind } from "@/mocks/payroll/statutory";
import { entities } from "@/mocks/data/company";

const KINDS = THR_HOLIDAYS.map((h) => h.kind);

/**
 * THR, one tab per religious holiday. Each tab reads like Payroll Runs: the
 * next holiday's company runs on top, earlier ones below as history.
 */
export const Route = createFileRoute("/_app/payroll/thr/")({
  validateSearch: (s: Record<string, unknown>): { kind?: ThrKind; run?: string } => ({
    kind: KINDS.includes(s.kind as ThrKind) ? (s.kind as ThrKind) : undefined,
    run: typeof s.run === "string" ? s.run : undefined,
  }),
  // Old ?run= links open the run itself.
  beforeLoad: ({ search }) => {
    if (search.run)
      throw redirect({ to: "/payroll/thr/$runId", params: { runId: search.run }, replace: true });
  },
  component: ThrPage,
});

// A THR run exists from the start (Draft), so its first step reads "Run THR".
const THR_LABELS = { run: "Run THR" };

const daysTo = (d: string) =>
  Math.round(
    (new Date(d + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) /
      86_400_000,
  );

/** The next holiday of a kind that still has runs, if any. */
const nextHolidayOf = (runs: ThrRunSummary[]) =>
  runs
    .filter((r) => daysTo(r.holiday) >= 0)
    .map((r) => r.holiday)
    .sort()[0];

function ThrPage() {
  const scope = useScope();
  // Finance only signs off runs; HR starts them.
  const roleKey = useSession().role.key;
  const prepares = roleKey !== "finance";
  const actor = runActorOf(roleKey);
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [runFor, setRunFor] = useState<{ open: boolean; entityId?: string; kind?: ThrKind }>({
    open: false,
  });
  const list = useApi(() => listThrRuns(), []);
  const all = useMemo(
    () => list.data?.filter((r) => scope.entityIds.includes(r.entityId)) ?? [],
    [list.data, scope.entityIds],
  );

  // Tabs only for holidays someone in view celebrates. A holiday whose payment
  // is due within 30 days shows how many companies still have work to do.
  const tabs = THR_HOLIDAYS.filter((h) => all.some((r) => r.kind === h.kind)).map((h) => {
    const runs = all.filter((r) => r.kind === h.kind);
    const next = nextHolidayOf(runs);
    const upcoming = runs.filter((r) => r.holiday === next);
    const due = upcoming[0] && daysTo(upcoming[0].paymentDate) <= 30;
    const open = upcoming.filter((r) => r.status !== "Paid").length;
    return {
      kind: h.kind,
      label: h.label,
      count: due && open ? open : undefined,
      payBy: upcoming[0]?.paymentDate,
    };
  });
  // Without a choice, open the holiday that has to be paid soonest.
  const soonest = [...tabs]
    .filter((t) => t.payBy)
    .sort((a, b) => a.payBy!.localeCompare(b.payBy!))[0]?.kind;
  const kind = search.kind ?? soonest ?? tabs[0]?.kind ?? "idul-fitri";

  const runs = all.filter((r) => r.kind === kind);
  const next = nextHolidayOf(runs);
  // Same company order as Payroll Runs.
  const order = (id: string) => entities.findIndex((e) => e.id === id);
  const upcoming = runs
    .filter((r) => r.holiday === next)
    .sort((a, b) => order(a.entityId) - order(b.entityId));
  const history = runs.filter((r) => r.holiday !== next);
  const head = upcoming[0];
  const total = upcoming.reduce((s, r) => s + (r.status === "Draft" ? 0 : r.totals.total), 0);
  const open = (r: ThrRunSummary) =>
    navigate({ to: "/payroll/thr/$runId", params: { runId: r.id } });

  const columns: Column<ThrRunSummary>[] = [
    {
      key: "name",
      header: "THR Run",
      cell: (r) => <span className="font-medium text-foreground">{r.name}</span>,
      sort: (r) => r.holiday,
      csv: (r) => r.name,
    },
    companyColumn((r) => r.entityId),
    {
      key: "pay",
      header: "Payment date",
      cell: (r) => fmtDate(r.paymentDate),
      sort: (r) => r.paymentDate,
      hideOnMobile: true,
    },
    {
      key: "hc",
      header: "Employees",
      align: "right",
      cell: (r) => num(r.totals.headcount),
      sort: (r) => r.totals.headcount,
      hideOnMobile: true,
    },
    {
      key: "total",
      header: "Total THR",
      align: "right",
      cell: (r) => idr(r.totals.total),
      sort: (r) => r.totals.total,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <RunStatusText status={r.status} />,
      sort: (r) => r.status,
    },
  ];

  return (
    <>
      <PageHeader
        title="THR"
        className="mb-4"
        actions={
          prepares ? (
            <Button
              onClick={() =>
                setRunFor({
                  open: true,
                  kind,
                  // Start on a company that still has this holiday to run.
                  entityId: upcoming.find((r) => r.status === "Draft")?.entityId,
                })
              }
            >
              <Play /> Run THR
            </Button>
          ) : null
        }
      />
      {tabs.length ? (
        <Segmented
          value={kind}
          onChange={(k) => navigate({ to: "/payroll/thr", search: { kind: k }, replace: true })}
          className="mb-6"
          options={tabs.map((t) => ({ value: t.kind, label: t.label, count: t.count }))}
        />
      ) : null}

      {head ? (
        <Panel
          title={head.name}
          description={`${thrHoliday(kind).label} ${fmtDateDay(head.holiday)}, in ${plural(daysTo(head.holiday), "day")}. Pay by ${fmtDate(head.paymentDate)}`}
          actions={
            total ? (
              <span className="text-sm text-muted-foreground tabular">
                Total <span className="font-medium text-foreground">{idr(total)}</span>
              </span>
            ) : null
          }
          className="mb-6"
          flush
        >
          <StageTable
            amountLabel="Total THR"
            rows={upcoming.map((r) => {
              const p = runProgress(r);
              const draft = r.status === "Draft";
              // HR's first step on a Draft is Run THR; Finance waits for it to be calculated.
              const next = runNextStep(draft && prepares ? "run" : p.action, actor, THR_LABELS);
              return {
                key: r.id,
                entityId: r.entityId,
                status: r.status,
                states: p.states,
                headcount: draft ? null : r.totals.headcount,
                amount: draft ? null : r.totals.total,
                action: next.label,
                waiting: next.waiting,
                // Not started: the row opens Run THR for it, like Run Payroll does.
                // Finance opens the run itself, to see where it stands.
                onOpen: () =>
                  draft && prepares
                    ? setRunFor({ open: true, entityId: r.entityId, kind: r.kind })
                    : open(r),
              };
            })}
          />
        </Panel>
      ) : list.loading ? (
        <LoadingBlock />
      ) : null}

      <section>
        <DataTable
          key={kind}
          layout="detached"
          toolbarStart={<h2 className="text-[1.0625rem] font-semibold">History</h2>}
          rows={list.data ? history : undefined}
          loading={list.loading}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={open}
          filters={[
            {
              key: "company",
              label: "Companies",
              options: entities
                .filter((e) => scope.entityIds.includes(e.id))
                .map((e) => ({ value: e.id, label: e.shortName })),
              match: (r, v) => r.entityId === v,
            },
          ]}
          emptyTitle={`No earlier THR ${thrHoliday(kind).label} runs`}
        />
      </section>

      <RunThrDialog
        open={runFor.open}
        onOpenChange={(v) => setRunFor((x) => ({ ...x, open: v }))}
        initialEntityId={runFor.entityId}
        initialKind={runFor.kind}
      />
    </>
  );
}
