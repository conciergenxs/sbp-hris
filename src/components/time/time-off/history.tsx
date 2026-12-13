/**
 * Balance history › Log balance: every movement of a balance, admin
 * adjustments included.
 */
import { useMemo } from "react";
import { employeeCompanyFilter } from "@/components/app/company";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { listBalanceLog, type BalanceLogRow } from "@/lib/api/time-off";
import { employeeById } from "@/mocks/data/employees";
import { fmtDate, num } from "@/lib/format";

const signed = (n: number) =>
  n > 0 ? `+${num(n, 1).replace(/\.0$/, "")}` : num(n, 1).replace(/\.0$/, "");

const SOURCE_TONE: Record<BalanceLogRow["source"], Tone> = {
  Entitlement: "success",
  "Carry forward": "info",
  "Time off request": "neutral",
  "Cuti bersama": "plum",
  Adjustment: "brand",
  Expired: "warning",
};

export function BalanceLogView() {
  const scope = useScope();
  const { data, loading } = useApi(listBalanceLog, []);
  const rows = useMemo(() => (data ? scope.byEmployee(data) : undefined), [data, scope]);

  const columns: Column<BalanceLogRow>[] = [
    {
      key: "date",
      header: "Date",
      cell: (r) => <span className="whitespace-nowrap tabular">{fmtDate(r.date)}</span>,
      sort: (r) => r.date,
    },
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "max-w-[220px]",
    },
    {
      key: "source",
      header: "Source",
      cell: (r) => <StatusBadge tone={SOURCE_TONE[r.source]}>{r.source}</StatusBadge>,
      sort: (r) => r.source,
      csv: (r) => r.source,
    },
    {
      key: "label",
      header: "Description",
      cell: (r) => <span className="text-muted-foreground">{r.label}</span>,
      maxWidth: 280,
      csv: (r) => r.label,
    },
    {
      key: "days",
      header: "Days",
      cell: (r) => (
        <span className={r.days < 0 ? "text-danger" : "text-success"}>{signed(r.days)}</span>
      ),
      sort: (r) => r.days,
    },
    {
      key: "balance",
      header: "Balance",
      cell: (r) => <span className="font-medium">{num(r.balance, 1).replace(/\.0$/, "")}</span>,
      sort: (r) => r.balance,
    },
  ];

  return (
    <DataTable
      layout="detached"
      rows={rows}
      loading={loading}
      columns={columns}
      rowKey={(r) => r.key}
      searchText={(r) => {
        const e = employeeById(r.employeeId);
        return `${e?.fullName} ${e?.employeeId} ${r.label}`;
      }}
      searchPlaceholder="Search employees"
      filters={[
        {
          key: "source",
          label: "Sources",
          options: (Object.keys(SOURCE_TONE) as BalanceLogRow["source"][]).map((s) => ({
            value: s,
            label: s,
          })),
          match: (r, v) => r.source === v,
        },
        ...employeeCompanyFilter(scope.entityIds),
      ]}
      exportName="time-off-balance-log"
      initialSort={{ key: "date", dir: "desc" }}
      emptyTitle="No balance movements"
    />
  );
}
