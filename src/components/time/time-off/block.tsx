/**
 * Block leave (Talenta: Balance history › Block leave): who has taken annual
 * leave as one stretch of at least five working days this year, who still
 * needs to, and who isn't eligible yet. Rows open the request.
 */
import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Metric, Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { fmtDate, num } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import {
  BLOCK_LEAVE_MIN_DAYS,
  getBlockLeave,
  type BlockLeaveDue,
  type BlockLeaveTaken,
} from "@/lib/api/time-roster";
import { departments } from "@/mocks/data/company";
import { employeeCompanyFilter } from "@/components/app/company";
import { employeeById } from "@/mocks/data/employees";

type View = "taken" | "due";

export function BlockLeaveView() {
  const scope = useScope();
  const navigate = useNavigate();
  const { data } = useApi(getBlockLeave, []);
  const [view, setView] = useState<View>("taken");

  const taken = useMemo(() => scope.byEmployee(data?.taken ?? []), [data, scope]);
  const due = useMemo(() => scope.byEmployee(data?.due ?? []), [data, scope]);
  const nonEligible = useMemo(
    () => (data?.nonEligible ?? []).filter((id) => scope.byEmployee([{ employeeId: id }]).length),
    [data, scope],
  );
  const tookCount = new Set(taken.map((t) => t.employeeId)).size;
  const eligible = tookCount + due.length;
  const pct = eligible ? Math.round((tookCount / eligible) * 100) : 0;

  const filters = [
    ...employeeCompanyFilter<{ employeeId: string }>(scope.entityIds),
    {
      key: "dept",
      label: "Departments",
      options: departments.map((d) => ({ value: d.id, label: d.name })),
      match: (r: { employeeId: string }, v: string) =>
        employeeById(r.employeeId)?.departmentId === v,
    },
  ];
  const searchText = (r: { employeeId: string }) => {
    const e = employeeById(r.employeeId);
    return `${e?.fullName} ${e?.employeeId}`;
  };

  const takenCols: Column<BlockLeaveTaken>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "dates",
      header: "Block leave",
      cell: (r) => (
        <span className="whitespace-nowrap">
          {fmtDate(r.startDate)} to {fmtDate(r.endDate)}
        </span>
      ),
      sort: (r) => r.startDate,
      csv: (r) => `${r.startDate} to ${r.endDate}`,
    },
    {
      key: "days",
      header: "Working days",
      align: "right",
      cell: (r) => num(r.days, 1),
      sort: (r) => r.days,
      csv: (r) => r.days,
    },
    {
      key: "approved",
      header: "Approved on",
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {fmtDate(r.approvedAt.slice(0, 10))}
        </span>
      ),
      sort: (r) => r.approvedAt,
      csv: (r) => r.approvedAt.slice(0, 10),
    },
  ];

  const dueCols: Column<BlockLeaveDue>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[13rem]",
    },
    {
      key: "dept",
      header: "Department",
      cell: (r) => {
        const d = departments.find((x) => x.id === employeeById(r.employeeId)?.departmentId);
        return <span className="whitespace-nowrap">{d?.name ?? "-"}</span>;
      },
      csv: (r) => departments.find((x) => x.id === employeeById(r.employeeId)?.departmentId)?.name,
    },
    {
      key: "remaining",
      header: "Annual leave left",
      align: "right",
      cell: (r) =>
        r.remaining >= BLOCK_LEAVE_MIN_DAYS ? (
          `${num(r.remaining, 1)} days`
        ) : (
          <span className="text-warning">{num(r.remaining, 1)} days, not enough</span>
        ),
      sort: (r) => r.remaining,
      csv: (r) => r.remaining,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric
          label="Have taken"
          value={num(tookCount)}
          foot={`${BLOCK_LEAVE_MIN_DAYS}+ working days in a row`}
          active={view === "taken"}
          onClick={() => setView("taken")}
        />
        <Metric
          label="Still need to take"
          value={num(due.length)}
          foot="Eligible, no block leave yet"
          tone={due.length ? "warning" : "default"}
          active={view === "due"}
          onClick={() => setView("due")}
        />
        <Metric label="Taken so far" value={`${pct}%`} foot="Of eligible employees" />
        <Metric label="Not eligible" value={num(nonEligible.length)} foot="Under 12 months" />
      </div>
      <Panel flush>
        {view === "taken" ? (
          <DataTable
            key="taken"
            rows={data ? taken : undefined}
            loading={!data}
            columns={takenCols}
            rowKey={(r) => r.requestId}
            searchText={searchText}
            searchPlaceholder="Search employees"
            filters={filters}
            onRowClick={(r) => navigate({ to: "/time/time-off", search: { id: r.requestId } })}
            emptyTitle="No block leave taken yet"
            exportName={`block-leave-${data?.year ?? ""}`}
            initialSort={{ key: "dates", dir: "desc" }}
          />
        ) : (
          <DataTable
            key="due"
            rows={data ? due : undefined}
            loading={!data}
            columns={dueCols}
            rowKey={(r) => r.employeeId}
            searchText={searchText}
            searchPlaceholder="Search employees"
            filters={filters}
            emptyTitle="Everyone eligible has taken block leave"
            exportName={`block-leave-due-${data?.year ?? ""}`}
            initialSort={{ key: "remaining", dir: "desc" }}
          />
        )}
      </Panel>
    </div>
  );
}
