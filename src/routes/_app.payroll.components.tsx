import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { History, Pencil, Plus, Trash2, TrendingUp } from "lucide-react";
import { PageHeader, Panel, DetailList, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtDate, fmtMonth, idr, idrShort, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  deleteComponent,
  listComponents,
  listSalaries,
  salaryStructure,
  PAYROLL_SETTINGS,
  type LevelBand,
  type PayrollComponent,
  type SalaryRow,
} from "@/lib/api/payroll";
import {
  EditComponentDialog,
  NewComponentDialog,
  SalaryHistoryList,
  UpdateSalaryDialog,
} from "@/components/payroll/component-dialogs";
import { ConfirmDialog } from "@/components/payroll/decision-dialog";
import { withToast } from "@/components/payroll/common";
import { entities, jobLevels, levelById, positionById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { POSITION_ALLOWANCE } from "@/mocks/payroll/config";

export const Route = createFileRoute("/_app/payroll/components")({
  component: Page,
});

function Page() {
  const [tab, setTab] = useState("components");
  return (
    <>
      <PageHeader
        title="Salary and components"
        description="Pay components, salary bands by job level, and each employee's basic salary with its history."
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="components">Components</TabsTrigger>
          <TabsTrigger value="structure">Salary structure</TabsTrigger>
          <TabsTrigger value="salaries">Employee salaries</TabsTrigger>
        </TabsList>
        <TabsContent value="components">
          <ComponentsTab />
        </TabsContent>
        <TabsContent value="structure">
          <StructureTab />
        </TabsContent>
        <TabsContent value="salaries">
          <SalariesTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Flag({ on }: { on: boolean }) {
  return (
    <span className={cn("text-xs font-medium", on ? "text-foreground" : "text-muted-foreground")}>
      {on ? "Yes" : "No"}
    </span>
  );
}

function ComponentsTab() {
  const list = useApi(() => listComponents(), []);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<PayrollComponent | null>(null);
  const [removing, setRemoving] = useState<PayrollComponent | null>(null);
  const del = useMutation(deleteComponent);

  const columns: Column<PayrollComponent>[] = [
    {
      key: "name",
      header: "Component",
      cell: (c) => (
        <div className="min-w-[13rem]">
          <p className="font-medium text-foreground">{c.name}</p>
          <p className="text-xs text-muted-foreground">{c.rule}</p>
        </div>
      ),
      sort: (c) => c.name,
    },
    {
      key: "type",
      header: "Type",
      cell: (c) => (
        <StatusBadge
          tone={c.type === "Allowance" ? "info" : c.type === "Deduction" ? "warning" : "plum"}
          dot={false}
        >
          {c.type}
        </StatusBadge>
      ),
      sort: (c) => c.type,
    },
    { key: "basis", header: "Basis", cell: (c) => c.basis, sort: (c) => c.basis },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      className: "whitespace-nowrap",
      cell: (c) =>
        c.amount === null ? (
          <span className="text-muted-foreground">Formula</span>
        ) : (
          `${idr(c.amount)}${c.basis === "Daily" ? " / day" : ""}`
        ),
      sort: (c) => c.amount ?? -1,
    },
    {
      key: "tax",
      header: "Taxable",
      cell: (c) => <Flag on={c.taxable} />,
      hideOnMobile: true,
      csv: (c) => (c.taxable ? "Yes" : "No"),
    },
    {
      key: "bpjs",
      header: "BPJS base",
      cell: (c) => <Flag on={c.bpjsBase} />,
      hideOnMobile: true,
      csv: (c) => (c.bpjsBase ? "Yes" : "No"),
    },
    {
      key: "prorate",
      header: "Prorate",
      cell: (c) => <Flag on={c.prorate} />,
      hideOnMobile: true,
      csv: (c) => (c.prorate ? "Yes" : "No"),
    },
    {
      key: "gl",
      header: "GL account",
      cell: (c) => <span className="tabular text-muted-foreground">{c.glAccount}</span>,
      hideOnMobile: true,
      csv: (c) => c.glAccount,
    },
    {
      key: "status",
      header: "Status",
      cell: (c) => <StatusBadge>{c.active ? "Active" : "Inactive"}</StatusBadge>,
      sort: (c) => (c.active ? 1 : 0),
    },
    {
      key: "act",
      header: "",
      cell: (c) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={`Edit ${c.name}`}
            onClick={() => setEditing(c)}
          >
            <Pencil />
          </Button>
          {!c.builtIn ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-danger"
              aria-label={`Delete ${c.name}`}
              onClick={() => setRemoving(c)}
            >
              <Trash2 />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <Panel
        title="Payroll components"
        description="Allowances, deductions and company benefits the payroll engine calculates."
        actions={
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus /> Add component
          </Button>
        }
        flush
      >
        <DataTable
          rows={list.data}
          loading={list.loading}
          columns={columns}
          rowKey={(c) => c.id}
          searchText={(c) => `${c.name} ${c.code}`}
          searchPlaceholder="Search components"
          filters={[
            {
              key: "type",
              label: "Types",
              options: ["Allowance", "Deduction", "Benefit"].map((v) => ({ value: v, label: v })),
              match: (c, v) => c.type === v,
            },
            {
              key: "basis",
              label: "Bases",
              options: ["Fixed", "Daily", "Variable", "Formula", "One-time"].map((v) => ({
                value: v,
                label: v,
              })),
              match: (c, v) => c.basis === v,
            },
          ]}
          exportName="payroll-components"
          pageSize={30}
        />
      </Panel>
      <div className="space-y-4">
        <Panel title="Payroll settings">
          <DetailList
            columns={1}
            items={[
              {
                label: "Payday",
                value: `${PAYROLL_SETTINGS.payday}th, earlier on weekends and holidays`,
              },
              {
                label: "Attendance cut-off",
                value: `${PAYROLL_SETTINGS.attendanceCutoff.startDay}th of last month to the ${PAYROLL_SETTINGS.attendanceCutoff.endDay}th`,
              },
              { label: "Payroll cut-off", value: PAYROLL_SETTINGS.payrollCutoff },
              { label: "Prorate basis", value: PAYROLL_SETTINGS.prorate },
              { label: "Tax method", value: PAYROLL_SETTINGS.taxMethod },
              { label: "Approval", value: "Payroll supervisor, HC manager, finance manager" },
            ]}
          />
        </Panel>
        <Panel title="Position allowance by level">
          <ul className="space-y-1.5 text-sm">
            {jobLevels.map((l) => (
              <PositionRow key={l.id} levelId={l.id} />
            ))}
          </ul>
        </Panel>
      </div>
      <NewComponentDialog open={adding} onOpenChange={setAdding} />
      <EditComponentDialog component={editing} onOpenChange={(v) => !v && setEditing(null)} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title={`Delete ${removing?.name}?`}
        description="It stops appearing in payroll from the next calculation. Payslips already locked keep it."
        confirmLabel="Delete component"
        destructive
        onConfirm={async () => (await withToast(del.run(removing!.id), "Component deleted")).ok}
      />
    </div>
  );
}

function PositionRow({ levelId }: { levelId: string }) {
  const l = levelById(levelId)!;
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">
        {l.grade} {l.name}
      </span>
      <span className="tabular">
        {POSITION_ALLOWANCE[levelId] ? idr(POSITION_ALLOWANCE[levelId]) : "-"}
      </span>
    </li>
  );
}

function StructureTab() {
  const scope = useScope();
  const data = useApi(() => salaryStructure(scope.entityIds), [scope.entityIds.join()]);
  if (!data.data) return <LoadingBlock />;
  const max = Math.max(...data.data.map((b) => Math.max(b.max, b.highest)));
  const pos = (v: number) => `${(v / max) * 100}%`;
  const columns: Column<LevelBand>[] = [
    {
      key: "level",
      header: "Job level",
      cell: (b) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-foreground">{b.name}</p>
          <p className="text-xs text-muted-foreground">Grade {b.grade}</p>
        </div>
      ),
      sort: (b) => b.grade,
    },
    {
      key: "min",
      header: "Band minimum",
      align: "right",
      className: "whitespace-nowrap",
      cell: (b) => idr(b.min),
      sort: (b) => b.min,
    },
    {
      key: "mid",
      header: "Midpoint",
      align: "right",
      className: "whitespace-nowrap",
      cell: (b) => idr(b.mid),
      sort: (b) => b.mid,
      hideOnMobile: true,
    },
    {
      key: "max",
      header: "Band maximum",
      align: "right",
      className: "whitespace-nowrap",
      cell: (b) => idr(b.max),
      sort: (b) => b.max,
    },
    {
      key: "hc",
      header: "Employees",
      align: "right",
      cell: (b) => num(b.headcount),
      sort: (b) => b.headcount,
    },
    {
      key: "avg",
      header: "Average basic",
      align: "right",
      className: "whitespace-nowrap",
      cell: (b) => idr(b.average),
      sort: (b) => b.average,
    },
    {
      key: "cr",
      header: "Compa-ratio",
      align: "right",
      cell: (b) => (b.mid ? `${((b.average / b.mid) * 100).toFixed(0)}%` : "-"),
      sort: (b) => b.average / b.mid,
    },
    {
      key: "range",
      header: "Range",
      cell: (b) => (
        <div
          className="relative h-5 w-48 min-w-[10rem]"
          title={`Actual ${idr(b.lowest)} to ${idr(b.highest)}`}
        >
          <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-muted" />
          <div
            className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-[4px] bg-secondary ring-1 ring-plum/30"
            style={{ left: pos(b.min), width: `calc(${pos(b.max)} - ${pos(b.min)})` }}
          />
          <div
            className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-plum/60"
            style={{ left: pos(b.lowest), width: `calc(${pos(b.highest)} - ${pos(b.lowest)})` }}
          />
          <div
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary"
            style={{ left: pos(b.average) }}
          />
        </div>
      ),
      hideOnMobile: true,
    },
    {
      key: "out",
      header: "Outside band",
      align: "right",
      cell: (b) =>
        b.belowBand + b.aboveBand ? (
          <span className="text-warning">
            {b.belowBand} below, {b.aboveBand} above
          </span>
        ) : (
          <span className="text-muted-foreground">None</span>
        ),
      sort: (b) => b.belowBand + b.aboveBand,
    },
  ];
  return (
    <Panel
      title="Salary structure"
      description="Basic salary bands by grade (Permenaker 1/2017). The bar shows the band, the actual range and the average."
      flush
    >
      <DataTable
        rows={data.data}
        columns={columns}
        rowKey={(b) => b.levelId}
        exportName="salary-structure"
      />
      <div className="flex flex-wrap items-center gap-4 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-[3px] bg-secondary ring-1 ring-plum/30" /> Band
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1 w-4 rounded-full bg-plum/60" /> Actual range
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Average
        </span>
      </div>
    </Panel>
  );
}

function SalariesTab() {
  const scope = useScope();
  const data = useApi(() => listSalaries(), []);
  const rows = useMemo(
    () =>
      data.data?.filter(
        (r) =>
          scope.entityIds.includes(r.entityId) &&
          scope.visibleEmployee({ id: r.employeeId, entityId: r.entityId }),
      ),
    [data.data, scope],
  );
  const [updating, setUpdating] = useState<SalaryRow | null>(null);
  const [viewing, setViewing] = useState<SalaryRow | null>(null);
  const columns: Column<SalaryRow>[] = [
    {
      key: "emp",
      header: "Employee",
      cell: (r) => (
        <EmployeeCell
          employeeId={r.employeeId}
          sub={`${employeeById(r.employeeId)?.employeeId}, ${positionById(employeeById(r.employeeId)?.positionId ?? "")?.name}`}
        />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[15rem]",
    },
    {
      key: "lvl",
      header: "Level",
      cell: (r) => (
        <span className="whitespace-nowrap">
          {levelById(r.levelId)?.grade} {levelById(r.levelId)?.name}
        </span>
      ),
      sort: (r) => levelById(r.levelId)?.rank,
      hideOnMobile: true,
    },
    {
      key: "co",
      header: "Company",
      cell: (r) => entities.find((e) => e.id === r.entityId)?.code,
      sort: (r) => r.entityId,
      hideOnMobile: true,
    },
    {
      key: "basic",
      header: "Basic salary",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => <span className="font-medium text-foreground">{idr(r.basic)}</span>,
      sort: (r) => r.basic,
    },
    {
      key: "cr",
      header: "Compa-ratio",
      align: "right",
      cell: (r) => (
        <span
          className={cn(
            r.basic < r.bandMin || r.basic > r.bandMax ? "text-warning" : "text-foreground",
          )}
        >
          {(r.compaRatio * 100).toFixed(0)}%
        </span>
      ),
      sort: (r) => r.compaRatio,
      csv: (r) => (r.compaRatio * 100).toFixed(1),
    },
    {
      key: "last",
      header: "Last change",
      cell: (r) =>
        r.pendingChange ? (
          <span className="whitespace-nowrap text-xs text-info">
            {idrShort(r.pendingChange.amount)} from {fmtMonth(r.pendingChange.effectiveMonth)}
          </span>
        ) : r.lastChange ? (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {r.lastChange.reason}, {fmtMonth(r.lastChange.effectiveMonth)}
          </span>
        ) : null,
      sort: (r) => r.lastChange?.effectiveMonth,
      hideOnMobile: true,
    },
    {
      key: "act",
      header: "",
      cell: (r) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label="Salary history"
            onClick={() => setViewing(r)}
          >
            <History />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setUpdating(r)}>
            <TrendingUp /> Update salary
          </Button>
        </div>
      ),
    },
  ];
  const ve = viewing ? employeeById(viewing.employeeId) : null;
  return (
    <Panel flush>
      <DataTable
        rows={rows}
        loading={data.loading}
        columns={columns}
        rowKey={(r) => r.employeeId}
        searchText={(r) =>
          `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId}`
        }
        searchPlaceholder="Search employee"
        onRowClick={setViewing}
        filters={[
          {
            key: "lvl",
            label: "Levels",
            options: jobLevels.map((l) => ({ value: l.id, label: `${l.grade} ${l.name}` })),
            match: (r, v) => r.levelId === v,
          },
          {
            key: "band",
            label: "Band position",
            options: [
              { value: "below", label: "Below band" },
              { value: "in", label: "Within band" },
              { value: "above", label: "Above band" },
            ],
            match: (r, v) =>
              v === "below"
                ? r.basic < r.bandMin
                : v === "above"
                  ? r.basic > r.bandMax
                  : r.basic >= r.bandMin && r.basic <= r.bandMax,
          },
        ]}
        exportName="employee-salaries"
      />
      <UpdateSalaryDialog
        employeeId={updating?.employeeId ?? null}
        currentBasic={updating?.basic ?? 0}
        onOpenChange={(v) => !v && setUpdating(null)}
      />
      <Sheet open={!!viewing} onOpenChange={(v) => !v && setViewing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {viewing && ve ? (
            <div className="space-y-5">
              <SheetHeader>
                <SheetTitle>Salary history</SheetTitle>
                <SheetDescription>
                  {ve.fullName}, joined {fmtDate(ve.joinDate)}
                </SheetDescription>
              </SheetHeader>
              <DetailList
                items={[
                  { label: "Basic salary", value: idr(viewing.basic) },
                  {
                    label: "Position allowance",
                    value: viewing.positionAllowance ? idr(viewing.positionAllowance) : "-",
                  },
                  {
                    label: "Band",
                    value: `${idrShort(viewing.bandMin)} to ${idrShort(viewing.bandMax)}`,
                  },
                  { label: "Compa-ratio", value: `${(viewing.compaRatio * 100).toFixed(0)}%` },
                ]}
              />
              <Button
                className="w-full"
                onClick={() => {
                  setUpdating(viewing);
                  setViewing(null);
                }}
              >
                <TrendingUp /> Update salary
              </Button>
              <SalaryHistoryList employeeId={viewing.employeeId} />
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </Panel>
  );
}
