import { useMemo, useState } from "react";
import { BadgeCheck, CalendarClock, MoreHorizontal, RefreshCw, UserX } from "lucide-react";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ContractActionDialog } from "@/components/employees/action-dialogs";
import { ResignDialog } from "@/components/employees/resign-dialog";
import { contractEvents, type ContractEvent } from "@/lib/api/employees";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
import { branchName, positionName } from "@/mocks/employees/labels";
import { fmtDate } from "@/lib/format";

export function ContractEventsTable({
  defaultWindow = "30",
}: {
  defaultWindow?: "14" | "30" | "60" | "90";
}) {
  const scope = useScope();
  const session = useSession();
  const canAct = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const [win, setWin] = useState<"14" | "30" | "60" | "90">(defaultWindow);
  const { data, loading } = useApi(
    () => contractEvents(Number(win), scope.entityIds),
    [win, scope.entityIds.join()],
  );
  const rows = useMemo(() => (data ? scope.byEmployee(data) : undefined), [data, scope]);
  const [dialog, setDialog] = useState<{
    kind: "renew" | "permanent" | "end";
    ev: ContractEvent;
  } | null>(null);

  const columns: Column<ContractEvent>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => (
        <EmployeeCell
          employeeId={r.employeeId}
          sub={(() => {
            const e = employeeById(r.employeeId);
            return e ? `${e.employeeId}, ${positionName(e.positionId)}` : "";
          })()}
        />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    {
      key: "site",
      header: "Site",
      cell: (r) => (
        <span className="text-sm">{branchName(employeeById(r.employeeId)?.branchId)}</span>
      ),
      sort: (r) => branchName(employeeById(r.employeeId)?.branchId),
      hideOnMobile: true,
    },
    {
      key: "kind",
      header: "Type",
      cell: (r) => <StatusBadge>{r.kind}</StatusBadge>,
      sort: (r) => r.kind,
    },
    { key: "end", header: "End date", cell: (r) => fmtDate(r.endDate), sort: (r) => r.endDate },
    {
      key: "left",
      header: "Days left",
      align: "right",
      cell: (r) => (
        <StatusBadge
          tone={r.daysLeft <= 7 ? "danger" : r.daysLeft <= 14 ? "warning" : "neutral"}
          dot={false}
        >
          {r.daysLeft === 0 ? "Today" : `${r.daysLeft} days`}
        </StatusBadge>
      ),
      sort: (r) => r.daysLeft,
    },
    {
      key: "service",
      header: "PKWT service",
      cell: (r) =>
        r.kind === "Contract" ? (
          <span
            className={
              r.pkwtMonths > 60
                ? "font-medium text-danger"
                : r.pkwtMonths > 48
                  ? "text-warning"
                  : ""
            }
          >
            {Math.floor(r.pkwtMonths / 12)}y {r.pkwtMonths % 12}m
            {r.pkwtMonths > 60 ? ", over 5-year limit" : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.pkwtMonths,
      hideOnMobile: true,
    },
    {
      key: "action",
      header: "Next step",
      cell: (r) =>
        r.actionTaken ? (
          <StatusBadge tone="info">{r.actionTaken}</StatusBadge>
        ) : canAct ? (
          <div
            className="flex items-center justify-end gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {r.kind !== "Probation" ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDialog({ kind: "renew", ev: r })}
              >
                <RefreshCw /> {r.kind === "Internship" ? "Extend" : "Renew"}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDialog({ kind: "permanent", ev: r })}
            >
              <BadgeCheck /> Make permanent
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {r.kind === "Probation" ? (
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
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Awaiting HR</span>
        ),
      align: "right",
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
          return `${e?.fullName} ${e?.employeeId} ${positionName(e?.positionId)}`;
        }}
        searchPlaceholder="Search employee"
        filters={[
          {
            key: "kind",
            label: "Types",
            options: ["Contract", "Probation", "Internship"].map((v) => ({ value: v, label: v })),
            match: (r, v) => r.kind === v,
          },
        ]}
        toolbar={
          <Segmented
            value={win}
            onChange={setWin}
            options={[
              { value: "14", label: "14 days" },
              { value: "30", label: "30 days" },
              { value: "60", label: "60 days" },
              { value: "90", label: "90 days" },
            ]}
          />
        }
        exportName="contracts-ending"
        emptyTitle="No contracts or probations ending"
        emptyDescription="Nothing ends in this window. Try a longer window."
        initialSort={{ key: "left", dir: "asc" }}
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
