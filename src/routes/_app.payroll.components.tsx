import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, TrendingUp } from "lucide-react";
import { PageHeader, Panel, DetailList, LoadingBlock, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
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
import { RowMenu, withToast } from "@/components/payroll/common";
import { entities, jobLevels, levelById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { POSITION_ALLOWANCE } from "@/mocks/payroll/config";
import { titleNode } from "@/lib/title-case";

export const Route = createFileRoute("/_app/payroll/components")({
  component: Page,
});

type Tab = "components" | "structure" | "salaries" | "settings";

function Page() {
  const [tab, setTab] = useState<Tab>("components");
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader
        title="Salary and components"
        actions={
          tab === "components" ? (
            <Button onClick={() => setAdding(true)}>
              <Plus /> Add component
            </Button>
          ) : null
        }
      />
      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-6"
        options={[
          { value: "components", label: "Components" },
          { value: "structure", label: "Salary structure" },
          { value: "salaries", label: "Employee salaries" },
          { value: "settings", label: "Payroll settings" },
        ]}
      />
      {tab === "components" ? <ComponentsTab /> : null}
      {tab === "structure" ? <StructureTab /> : null}
      {tab === "salaries" ? <SalariesTab /> : null}
      {tab === "settings" ? <SettingsTab /> : null}
      <NewComponentDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}

const yesNo = (on: boolean) => (on ? "Yes" : <span className="text-muted-foreground">No</span>);

function ComponentsTab() {
  const list = useApi(() => listComponents(), []);
  const [editing, setEditing] = useState<PayrollComponent | null>(null);
  const [removing, setRemoving] = useState<PayrollComponent | null>(null);
  const del = useMutation(deleteComponent);

  const columns: Column<PayrollComponent>[] = [
    {
      key: "name",
      header: "Component",
      cell: (c) => (
        <span className="font-medium text-foreground" title={c.rule}>
          {c.name}
        </span>
      ),
      sort: (c) => c.name,
      csv: (c) => c.name,
    },
    { key: "type", header: "Type", cell: (c) => c.type, sort: (c) => c.type },
    { key: "basis", header: "Basis", cell: (c) => c.basis, sort: (c) => c.basis },
    {
      key: "amount",
      header: "Amount",
      align: "right",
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
      cell: (c) => yesNo(c.taxable),
      hideOnMobile: true,
      csv: (c) => (c.taxable ? "Yes" : "No"),
    },
    {
      key: "bpjs",
      header: "BPJS base",
      cell: (c) => yesNo(c.bpjsBase),
      hideOnMobile: true,
      csv: (c) => (c.bpjsBase ? "Yes" : "No"),
    },
    {
      key: "gl",
      header: "GL account",
      cell: (c) => <span className="text-muted-foreground tabular">{c.glAccount}</span>,
      hideOnMobile: true,
      csv: (c) => c.glAccount,
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (c) => (
        <div className="flex items-center justify-end gap-2">
          {!c.active ? <StatusBadge>Inactive</StatusBadge> : null}
          <RowMenu
            items={[
              { label: "Edit component", onSelect: () => setEditing(c) },
              !c.builtIn && {
                label: "Delete component",
                destructive: true,
                onSelect: () => setRemoving(c),
              },
            ]}
          />
        </div>
      ),
      sort: (c) => (c.active ? 1 : 0),
      csv: (c) => (c.active ? "Active" : "Inactive"),
    },
  ];

  return (
    <Panel flush>
      <DataTable
        rows={list.data}
        loading={list.loading}
        columns={columns}
        rowKey={(c) => c.id}
        onRowClick={setEditing}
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
      <EditComponentDialog component={editing} onOpenChange={(v) => !v && setEditing(null)} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title={`Delete ${removing?.name}?`}
        description="It's left out from the next calculation. Locked payslips keep it."
        confirmLabel="Delete component"
        destructive
        onConfirm={async () =>
          (await withToast(del.run(removing!.id), `${removing!.name} deleted`)).ok
        }
      />
    </Panel>
  );
}

function SettingsTab() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Payroll settings" flush>
        <dl className="divide-y text-sm">
          {[
            ["Payday", `${PAYROLL_SETTINGS.payday}th, earlier on weekends and holidays`],
            [
              "Attendance cut-off",
              `${PAYROLL_SETTINGS.attendanceCutoff.startDay}th of last month to the ${PAYROLL_SETTINGS.attendanceCutoff.endDay}th`,
            ],
            ["Payroll cut-off", PAYROLL_SETTINGS.payrollCutoff],
            ["Prorate basis", PAYROLL_SETTINGS.prorate],
            ["Tax method", PAYROLL_SETTINGS.taxMethod],
            ["Approval", "Payroll supervisor, HC manager, finance manager"],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6 px-6 py-2.5">
              <dt className="shrink-0 text-muted-foreground">{titleNode(label)}</dt>
              <dd className="text-right text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title="Position allowance by level" flush>
        <dl className="divide-y text-sm">
          {jobLevels.map((l) => (
            <div key={l.id} className="flex justify-between gap-6 px-6 py-2.5">
              <dt className="text-muted-foreground">
                {l.grade} {l.name}
              </dt>
              <dd className="text-foreground tabular">
                {POSITION_ALLOWANCE[l.id] ? idr(POSITION_ALLOWANCE[l.id]) : "-"}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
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
        <span className="font-medium text-foreground">
          {b.name} <span className="font-normal text-muted-foreground">{b.grade}</span>
        </span>
      ),
      sort: (b) => b.grade,
      csv: (b) => `${b.grade} ${b.name}`,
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
          className="relative h-5 w-40"
          title={`Actual ${idr(b.lowest)} to ${idr(b.highest)}, average ${idr(b.average)}, midpoint ${idr(b.mid)}`}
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
          <StatusBadge tone="warning">{`${b.belowBand} below, ${b.aboveBand} above`}</StatusBadge>
        ) : (
          <span className="text-muted-foreground">None</span>
        ),
      csv: (b) => `${b.belowBand} below, ${b.aboveBand} above`,
      sort: (b) => b.belowBand + b.aboveBand,
    },
  ];
  return (
    <Panel title="Basic salary bands by grade" flush>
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
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    {
      key: "lvl",
      header: "Level",
      cell: (r) => levelById(r.levelId)?.name,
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
      cell: (r) => idr(r.basic),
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
          <StatusBadge tone="info">
            {`${idrShort(r.pendingChange.amount)} from ${fmtMonth(r.pendingChange.effectiveMonth)}`}
          </StatusBadge>
        ) : r.lastChange ? (
          <span className="text-muted-foreground">
            {r.lastChange.reason}, {fmtMonth(r.lastChange.effectiveMonth)}
          </span>
        ) : null,
      sort: (r) => r.lastChange?.effectiveMonth,
      hideOnMobile: true,
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) => (
        <RowMenu
          items={[
            { label: "Update salary", onSelect: () => setUpdating(r) },
            { label: "Salary history", onSelect: () => setViewing(r) },
          ]}
        />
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
        searchPlaceholder="Search employees"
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
