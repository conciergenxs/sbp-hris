/**
 * Payroll setup shared by Settings (components, salary structure) and Reports
 * (everyone's salary). Per-person salary changes start from the employee profile.
 */
import { ComponentSheet } from "@/components/payroll/component-sheet";
import { CALC_KINDS, amountEditable, describe } from "@/components/payroll/component-info";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { TrendingUp } from "lucide-react";
import { DetailList, LoadingBlock } from "@/components/app/page";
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
  type LevelBand,
  type PayrollComponent,
  type SalaryRow,
} from "@/lib/api/payroll";
import { EditComponentDialog, SalaryHistoryList } from "@/components/payroll/component-dialogs";
import { ConfirmDialog } from "@/components/payroll/decision-dialog";
import { withToast } from "@/components/payroll/common";
import { ActionMenu } from "@/components/payroll/action-menu";
import { companyColumn } from "@/components/app/company";
import { jobLevels, levelById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";

const yesNo = (on: boolean) => (on ? "Yes" : <span className="text-muted-foreground">No</span>);

export function ComponentsTab() {
  const list = useApi(() => listComponents(), []);
  const [editing, setEditing] = useState<PayrollComponent | null>(null);
  const [viewing, setViewing] = useState<PayrollComponent | null>(null);
  const [removing, setRemoving] = useState<PayrollComponent | null>(null);
  const del = useMutation(deleteComponent);

  const columns: Column<PayrollComponent>[] = [
    {
      key: "name",
      header: "Component",
      cell: (c) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="font-medium text-foreground">{c.name}</span>
          {!c.active ? <StatusBadge>Inactive</StatusBadge> : null}
        </span>
      ),
      sort: (c) => c.name,
      csv: (c) => c.name,
    },
    { key: "type", header: "Type", cell: (c) => c.type, sort: (c) => c.type },
    {
      key: "how",
      header: "How It's Paid",
      cell: (c) => <span className="whitespace-nowrap">{describe(c).how}</span>,
      sort: (c) => describe(c).kind,
      csv: (c) => describe(c).how,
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
      key: "act",
      header: "",
      align: "right",
      cell: (c) => (
        <ActionMenu
          items={[
            { label: "View details", onSelect: () => setViewing(c) },
            (amountEditable(c) || !c.statutory) && {
              label: "Edit component",
              onSelect: () => setEditing(c),
            },
            !c.builtIn && {
              label: "Delete component",
              destructive: true,
              onSelect: () => setRemoving(c),
            },
          ]}
        />
      ),
      csv: (c) => (c.active ? "Active" : "Inactive"),
    },
  ];

  return (
    <>
      <DataTable
        layout="detached"
        rows={list.data}
        loading={list.loading}
        columns={columns}
        rowKey={(c) => c.id}
        onRowClick={setViewing}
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
            key: "how",
            label: "Calculations",
            options: CALC_KINDS.map((v) => ({ value: v, label: v })),
            match: (c, v) => describe(c).kind === v,
          },
        ]}
      />
      <ComponentSheet
        component={viewing}
        onOpenChange={(v) => !v && setViewing(null)}
        onEdit={(c) => {
          setViewing(null);
          setEditing(c);
        }}
        onDelete={(c) => {
          setViewing(null);
          setRemoving(c);
        }}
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
    </>
  );
}

export function StructureTab() {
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
      key: "allowance",
      header: "Position allowance",
      align: "right",
      className: "whitespace-nowrap",
      cell: (b) => (b.positionAllowance ? idr(b.positionAllowance) : "-"),
      sort: (b) => b.positionAllowance,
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
            className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-plum-chart"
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
    <section>
      <h2 className="mb-3 text-[1.0625rem] font-semibold">Basic salary bands by grade</h2>
      <DataTable layout="detached" rows={data.data} columns={columns} rowKey={(b) => b.levelId} />
      <div className="flex flex-wrap items-center gap-4 px-1 pt-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-[3px] bg-secondary ring-1 ring-plum/30" /> Band
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1 w-4 rounded-full bg-plum-chart" /> Actual range
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Average
        </span>
      </div>
    </section>
  );
}

/** Everyone's salary against their band, read-only: changes start from the employee profile. */
export function SalariesTab() {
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
    companyColumn((r) => r.entityId, { hideOnMobile: true }),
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
      maxWidth: 170,
      hideOnMobile: true,
    },
  ];
  const ve = viewing ? employeeById(viewing.employeeId) : null;
  return (
    <>
      <DataTable
        toolbarStart={<h2 className="text-[1.0625rem] font-semibold">Employee Salaries</h2>}
        layout="detached"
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
              {/* Salary changes start from the person's profile, where the history lives too. */}
              <Button className="w-full" variant="outline" asChild>
                <Link to="/employees/$employeeId" params={{ employeeId: viewing.employeeId }}>
                  <TrendingUp /> Update in Profile
                </Link>
              </Button>
              <SalaryHistoryList employeeId={viewing.employeeId} />
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
