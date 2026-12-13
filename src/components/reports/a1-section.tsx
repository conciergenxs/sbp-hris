/**
 * 1721-A1: the yearly PPh 21 slip the company owes every employee by
 * 31 January, for their own annual tax return. Built from paid payroll runs;
 * employees see the same slip in the app.
 */
import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { companyColumn } from "@/components/app/company";
import { ActionMenu } from "@/components/payroll/action-menu";
import { entityCode } from "@/components/payroll/common";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtMonth, idr } from "@/lib/format";
import { listA1, type A1Row } from "@/lib/api/payroll";
import { employeeById } from "@/mocks/data/employees";

const fmtMonthShort = (m: string) =>
  fmtMonth(m)
    .replace(/ \d{4}$/, "")
    .slice(0, 3);

export function A1Section() {
  const scope = useScope();
  const lastYear = new Date().getFullYear() - 1;
  const [year, setYear] = useState(String(lastYear));
  const d = useApi(() => listA1(Number(year), scope.entityIds), [year, scope.entityIds.join()]);
  const rows = useMemo(
    () => d.data?.filter((r) => scope.visibleEmployee({ id: r.employeeId, entityId: r.entityId })),
    [d.data, scope],
  );

  const columns: Column<A1Row>[] = [
    {
      key: "emp",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    companyColumn((r) => r.entityId, { hideOnMobile: true }),
    {
      key: "period",
      header: "Period",
      cell: (r) => `${fmtMonthShort(r.periodFrom)} to ${fmtMonthShort(r.periodTo)}`,
      sort: (r) => r.months,
      csv: (r) => `${r.periodFrom} ${r.periodTo}`,
      hideOnMobile: true,
    },
    {
      key: "gross",
      header: "Gross income",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => idr(r.gross),
      sort: (r) => r.gross,
    },
    { key: "ptkp", header: "PTKP", cell: (r) => r.ptkp, sort: (r) => r.ptkp, hideOnMobile: true },
    {
      key: "tax",
      header: "PPh 21 for the year",
      align: "right",
      className: "whitespace-nowrap",
      cell: (r) => <span className="font-medium text-foreground">{idr(r.annualTax)}</span>,
      sort: (r) => r.annualTax,
    },
    {
      key: "pdf",
      header: "",
      align: "right",
      cell: (r) => <ActionMenu items={[{ label: "Download 1721-A1 (PDF)", href: r.pdfPath }]} />,
    },
  ];

  return (
    <section>
      <DataTable
        layout="detached"
        toolbarStart={
          <div>
            <h2 className="text-[1.0625rem] font-semibold">1721-A1</h2>
            <p className="text-sm text-muted-foreground">
              Yearly tax slips, given to every employee by 31 January.
            </p>
          </div>
        }
        rows={rows}
        loading={d.loading}
        columns={columns}
        rowKey={(r) => `${r.entityId}-${r.employeeId}`}
        searchText={(r) =>
          `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId}`
        }
        searchPlaceholder="Search employee"
        filters={[
          {
            key: "co",
            label: "Companies",
            options: scope.entityIds.map((id) => ({ value: id, label: entityCode(id) })),
            match: (r, v) => r.entityId === v,
          },
        ]}
        toolbarEnd={
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="h-9 w-28" aria-label="Tax year">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={String(lastYear)}>{lastYear}</SelectItem>
            </SelectContent>
          </Select>
        }
        exportName={`1721-a1-${year}`}
        emptyTitle="No forms for this year"
      />
    </section>
  );
}
