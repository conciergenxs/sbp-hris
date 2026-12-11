import { useMemo, useState } from "react";
import { BadgeCheck, CalendarClock, MoreHorizontal, UserX } from "lucide-react";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/status-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ContractActionDialog } from "@/components/employees/action-dialogs";
import { ResignDialog } from "@/components/employees/resign-dialog";
import { EmploymentStatus, FilterChip, RowActions } from "@/components/employees/ui";
import { contractEvents, type ContractEvent } from "@/lib/api/employees";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
import { branchName, positionName } from "@/mocks/employees/labels";
import { fmtDate } from "@/lib/format";

export function ContractEventsTable({
  defaultWindow = "30",
  kind,
  onClearKind,
}: {
  defaultWindow?: "14" | "30" | "60" | "90";
  /** Pre-filter to one type, set from outside (a metric). */
  kind?: "Contract" | "Probation" | null;
  onClearKind?: () => void;
}) {
  const scope = useScope();
  const session = useSession();
  const canAct = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const [win, setWin] = useState<"14" | "30" | "60" | "90">(defaultWindow);
  const { data, loading } = useApi(
    () => contractEvents(Number(win), scope.entityIds),
    [win, scope.entityIds.join()],
  );
  const rows = useMemo(
    () => (data ? scope.byEmployee(data).filter((r) => !kind || r.kind === kind) : undefined),
    [data, scope, kind],
  );
  const [dialog, setDialog] = useState<{
    kind: "renew" | "permanent" | "end";
    ev: ContractEvent;
  } | null>(null);

  /** The obvious next step per row; the rest lives in the menu. */
  const primary = (r: ContractEvent): "renew" | "permanent" =>
    r.kind === "Probation" || r.pkwtMonths > 60 ? "permanent" : "renew";

  const columns: Column<ContractEvent>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[200px]",
    },
    {
      key: "kind",
      header: "Type",
      cell: (r) => <EmploymentStatus status={r.kind} />,
      sort: (r) => r.kind,
    },
    {
      key: "position",
      header: "Position",
      cell: (r) => (
        <span className="block max-w-[200px] truncate">
          {positionName(employeeById(r.employeeId)?.positionId)}
        </span>
      ),
      sort: (r) => positionName(employeeById(r.employeeId)?.positionId),
      hideOnMobile: true,
    },
    {
      key: "service",
      header: "On PKWT",
      align: "right",
      cell: (r) =>
        r.kind !== "Contract" ? (
          <span className="text-muted-foreground">-</span>
        ) : r.pkwtMonths > 60 ? (
          <span className="whitespace-nowrap font-medium text-danger">Over 5 years</span>
        ) : (
          <span className="whitespace-nowrap">
            {Math.floor(r.pkwtMonths / 12)}y {r.pkwtMonths % 12}m
          </span>
        ),
      sort: (r) => r.pkwtMonths,
      hideOnMobile: true,
    },
    {
      key: "end",
      header: "Ends",
      align: "right",
      cell: (r) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          {r.daysLeft <= 7 ? (
            <span className="font-medium text-danger">
              {r.daysLeft === 0 ? "Today" : `${r.daysLeft} day${r.daysLeft === 1 ? "" : "s"}`}
            </span>
          ) : (
            <span className="text-muted-foreground">{r.daysLeft} days</span>
          )}
          <span>{fmtDate(r.endDate)}</span>
        </span>
      ),
      sort: (r) => r.endDate,
      csv: (r) => r.endDate,
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (r) =>
        r.actionTaken ? (
          <StatusBadge tone="success">{r.actionTaken}</StatusBadge>
        ) : canAct ? (
          <RowActions>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDialog({ kind: primary(r), ev: r })}
            >
              {primary(r) === "permanent"
                ? "Make permanent"
                : r.kind === "Apprentice"
                  ? "Extend"
                  : "Renew"}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {primary(r) === "renew" ? (
                  <DropdownMenuItem onClick={() => setDialog({ kind: "permanent", ev: r })}>
                    <BadgeCheck /> Make permanent
                  </DropdownMenuItem>
                ) : r.kind === "Probation" ? (
                  <DropdownMenuItem onClick={() => setDialog({ kind: "renew", ev: r })}>
                    <CalendarClock /> Continue on contract (PKWT)
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-danger"
                  onClick={() => setDialog({ kind: "end", ev: r })}
                >
                  <UserX /> {r.kind === "Probation" ? "End employment" : "End contract"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </RowActions>
        ) : (
          <span className="whitespace-nowrap text-muted-foreground">Awaiting HR</span>
        ),
    },
  ];

  return (
    <>
      <DataTable
        rows={rows}
        loading={loading}
        columns={columns}
        rowKey={(r) => r.employeeId}
        searchText={(r) => {
          const e = employeeById(r.employeeId);
          return `${e?.fullName} ${e?.employeeId} ${positionName(e?.positionId)} ${branchName(e?.branchId)}`;
        }}
        searchPlaceholder="Search employees"
        filters={
          kind
            ? []
            : [
                {
                  key: "kind",
                  label: "Types",
                  options: ["Contract", "Probation", "Apprentice"].map((v) => ({
                    value: v,
                    label: v,
                  })),
                  match: (r, v) => r.kind === v,
                },
              ]
        }
        toolbar={
          <>
            {kind ? (
              <FilterChip onClear={() => onClearKind?.()}>
                {kind === "Contract" ? "Contracts" : "Probation"}
              </FilterChip>
            ) : null}
            <Segmented
              variant="pill"
              value={win}
              onChange={setWin}
              options={[
                { value: "14", label: "14 days" },
                { value: "30", label: "30 days" },
                { value: "60", label: "60 days" },
                { value: "90", label: "90 days" },
              ]}
            />
          </>
        }
        exportName="contracts-ending"
        emptyTitle="No contracts or probations ending"
        emptyDescription="Nothing ends in this window. Try a longer window."
        initialSort={{ key: "end", dir: "asc" }}
      />
      <ContractActionDialog
        open={dialog?.kind === "renew" || dialog?.kind === "permanent"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={dialog?.ev.employeeId ?? null}
        action={dialog?.kind === "permanent" ? "permanent" : "renew"}
      />
      <ResignDialog
        open={dialog?.kind === "end"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={dialog?.ev.employeeId}
        defaultReason={dialog?.ev.kind === "Probation" ? "probation-fail" : "pkwt-end"}
        defaultLastDay={dialog?.ev.endDate}
      />
    </>
  );
}
