import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BadgeCheck,
  ArrowRightLeft,
  CalendarDays,
  Download,
  Eye,
  FileWarning,
  Mail,
  Plus,
  RotateCcw,
  ShieldAlert,
  UserMinus,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel, Metric, Segmented } from "@/components/app/page";
import { DataTable, type Column, type Filter } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ContractEventsTable } from "@/components/employees/contract-events";
import { TransferDialog } from "@/components/employees/transfer-dialog";
import { ResignDialog } from "@/components/employees/resign-dialog";
import { EmploymentStatus, FilterChip, RowActions, RowMenu } from "@/components/employees/ui";
import {
  AssignManagerDialog,
  ContractActionDialog,
  AssignScheduleDialog,
  RehireDialog,
  ReprimandDialog,
} from "@/components/employees/action-dialogs";
import { downloadCsv } from "@/components/employees/csv";
import { errorMessage } from "@/components/employees/fields";
import { listDirectory, sendEssInvitations, type DirectoryRow } from "@/lib/api/employees";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  branches,
  departments,
  entities,
  EMPLOYMENT_STATUSES,
  jobLevels,
} from "@/mocks/data/company";
import {
  branchName,
  departmentName,
  entityShort,
  levelName,
  personName,
  positionName,
  scheduleName,
} from "@/mocks/employees/labels";
import { fmtDate, num } from "@/lib/format";
import { day, today, ymd } from "@/mocks/dates";

type View = "active" | "ending" | "inactive";
type Focus = "contract" | "probation" | "pkwt" | "leaving" | null;

export const Route = createFileRoute("/_app/employees/")({
  validateSearch: (s: Record<string, unknown>): { view?: View } => ({
    view: s.view === "ending" || s.view === "inactive" ? s.view : undefined,
  }),
  component: Page,
});

const daysTo = (d: string) => Math.round((new Date(d).getTime() - today().getTime()) / 86_400_000);

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const view: View = search.view ?? "active";
  const setView = (v: View) =>
    navigate({ to: "/employees", search: v === "active" ? {} : { view: v }, replace: true });
  const session = useSession();
  const scope = useScope();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(listDirectory, []);
  const [focus, setFocus] = useState<Focus>(null);
  const [dialog, setDialog] = useState<{
    kind: "transfer" | "resign" | "reprimand" | "rehire" | "permanent";
    id: string;
  } | null>(null);
  const [bulk, setBulk] = useState<{
    kind: "schedule" | "manager";
    ids: string[];
    clear: () => void;
  } | null>(null);
  const invite = useMutation(sendEssInvitations);

  const visible = useMemo(
    () => (data ? data.filter((e) => scope.visibleEmployee(e)) : undefined),
    [data, scope],
  );
  const active = useMemo(() => visible?.filter((e) => e.active) ?? [], [visible]);
  const inactive = useMemo(
    () =>
      visible
        ?.filter((e) => !e.active)
        .sort((a, b) => (b.resignDate ?? "").localeCompare(a.resignDate ?? "")) ?? [],
    [visible],
  );
  const monthStart = ymd(new Date(today().getFullYear(), today().getMonth(), 1));
  const metrics = useMemo(() => {
    const endIn30 = (r: DirectoryRow, s: string) =>
      r.status === s &&
      r.endDate &&
      daysTo(r.endDate) >= 0 &&
      daysTo(r.endDate) <= 30 &&
      !r.resignDate;
    return {
      headcount: active.length,
      joiners: active.filter((e) => e.joinDate >= monthStart && e.joinDate <= day(0)).length,
      contracts: active.filter((e) => endIn30(e, "Contract") || endIn30(e, "Internship")).length,
      probation: active.filter((e) => endIn30(e, "Probation")).length,
      leaving: active.filter((e) => e.leaving).length,
      pkwt: active.filter((e) => e.pkwtOver5).length,
    };
  }, [active, monthStart]);

  const entityOpts = entities.filter((e) => scope.entityIds.includes(e.id));
  const filters: Filter<DirectoryRow>[] = [
    {
      key: "dept",
      label: "Departments",
      options: departments.map((d) => ({ value: d.id, label: d.name })),
      match: (r, v) => r.departmentId === v,
    },
    {
      key: "site",
      label: "Sites",
      options: branches
        .filter((b) => scope.entityIds.includes(b.entityId))
        .map((b) => ({ value: b.id, label: b.name })),
      match: (r, v) => r.branchId === v,
    },
    {
      key: "status",
      label: "Employment statuses",
      options: EMPLOYMENT_STATUSES.map((s) => ({ value: s, label: s })),
      match: (r, v) => r.status === v,
    },
    {
      key: "level",
      label: "Levels",
      options: jobLevels.map((l) => ({ value: l.id, label: `${l.name} (${l.grade})` })),
      match: (r, v) => r.levelId === v,
    },
    ...(entityOpts.length > 1
      ? [
          {
            key: "entity",
            label: "Companies",
            options: entityOpts.map((e) => ({ value: e.id, label: e.shortName })),
            match: (r: DirectoryRow, v: string) => r.entityId === v,
          },
        ]
      : []),
  ];

  const rowMenu = (r: DirectoryRow) => (
    <RowMenu label={`Actions for ${r.fullName}`}>
      <DropdownMenuItem asChild>
        <Link to="/employees/$employeeId" params={{ employeeId: r.id }}>
          <Eye /> View profile
        </Link>
      </DropdownMenuItem>
      {canEdit && r.active ? (
        <>
          {r.status !== "Permanent" ? (
            <DropdownMenuItem onClick={() => setDialog({ kind: "permanent", id: r.id })}>
              <BadgeCheck /> Make permanent
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onClick={() => setDialog({ kind: "transfer", id: r.id })}
            disabled={!!r.resignDate}
          >
            <ArrowRightLeft /> Transfer
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog({ kind: "reprimand", id: r.id })}>
            <ShieldAlert /> Issue reprimand
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-danger"
            onClick={() => setDialog({ kind: "resign", id: r.id })}
            disabled={!!r.resignDate}
          >
            <UserMinus /> Resign
          </DropdownMenuItem>
        </>
      ) : null}
      {canEdit && !r.active ? (
        <>
          <DropdownMenuItem asChild>
            <Link to="/employees/offboarding">
              <FileWarning /> Resignation details
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog({ kind: "rehire", id: r.id })}>
            <RotateCcw /> Rehire
          </DropdownMenuItem>
        </>
      ) : null}
    </RowMenu>
  );

  const baseCols: Column<DirectoryRow>[] = [
    {
      key: "name",
      header: "Employee",
      cell: (r) => <EmployeeCell employee={r} />,
      sort: (r) => r.fullName,
      csv: (r) => r.fullName,
      className: "min-w-[200px] max-w-[260px]",
    },
    {
      key: "id",
      header: "ID",
      cell: (r) => <span className="text-muted-foreground tabular">{r.employeeId}</span>,
      sort: (r) => r.employeeId,
      csv: (r) => r.employeeId,
    },
    {
      key: "position",
      header: "Position",
      cell: (r) => (
        <span className="block max-w-[160px] truncate">{positionName(r.positionId)}</span>
      ),
      sort: (r) => positionName(r.positionId),
    },
    {
      key: "department",
      header: "Department",
      cell: (r) => (
        <span className="block max-w-[150px] truncate">{departmentName(r.departmentId)}</span>
      ),
      sort: (r) => departmentName(r.departmentId),
      hideOnMobile: true,
    },
    {
      key: "site",
      header: "Site",
      cell: (r) => <span className="block max-w-[150px] truncate">{branchName(r.branchId)}</span>,
      sort: (r) => branchName(r.branchId),
      hideOnMobile: true,
    },
    {
      key: "email",
      header: "Email",
      cell: () => null,
      csv: (r) => r.email,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "company",
      header: "Company",
      cell: () => null,
      csv: (r) => entityShort(r.entityId),
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "level",
      header: "Level",
      cell: () => null,
      csv: (r) => levelName(r.levelId),
      className: "hidden",
      headClassName: "hidden",
    },
  ];

  const statusCell = (r: DirectoryRow) => {
    const ending = r.endDate && !r.resignDate ? daysTo(r.endDate) : null;
    return (
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        {r.leaving ? (
          <StatusBadge tone="danger">{`Leaving ${fmtDate(r.resignDate).replace(/ \d{4}$/, "")}`}</StatusBadge>
        ) : ending !== null && ending >= 0 && ending <= 30 ? (
          <StatusBadge tone="warning">{`${r.status === "Probation" ? "Probation" : "Contract"} ends ${fmtDate(r.endDate).replace(/ \d{4}$/, "")}`}</StatusBadge>
        ) : (
          <EmploymentStatus status={r.status} />
        )}
        {r.activeReprimand ? (
          <StatusBadge tone="danger">
            {r.activeReprimand === "Verbal warning" ? "Warning" : r.activeReprimand}
          </StatusBadge>
        ) : null}
      </div>
    );
  };

  const activeCols: Column<DirectoryRow>[] = [
    ...baseCols,
    {
      key: "status",
      header: "Status",
      cell: statusCell,
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
    {
      key: "join",
      header: "Join date",
      cell: () => null,
      csv: (r) => r.joinDate,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "end",
      header: "End date",
      cell: () => null,
      csv: (r) => r.endDate,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "manager",
      header: "Manager",
      cell: () => null,
      csv: (r) => personName(r.managerId),
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "schedule",
      header: "Schedule",
      cell: () => null,
      csv: (r) => scheduleName(r.scheduleId),
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "ess",
      header: "ESS",
      cell: () => null,
      csv: (r) => r.ess,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "actions",
      header: "",
      cell: (r) =>
        focus === "pkwt" && canEdit ? (
          <RowActions>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDialog({ kind: "permanent", id: r.id })}
            >
              Make permanent
            </Button>
            {rowMenu(r)}
          </RowActions>
        ) : (
          rowMenu(r)
        ),
      className: "w-10",
    },
  ];

  const inactiveCols: Column<DirectoryRow>[] = [
    ...baseCols,
    {
      key: "resign",
      header: "Last day",
      align: "right",
      cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.resignDate)}</span>,
      sort: (r) => r.resignDate,
    },
    {
      key: "reason",
      header: "Reason",
      cell: (r) => (
        <span className="block max-w-[220px] truncate text-muted-foreground">
          {r.resignReason ?? "-"}
        </span>
      ),
      sort: (r) => r.resignReason,
      hideOnMobile: true,
    },
    { key: "actions", header: "", cell: rowMenu, className: "w-10" },
  ];

  const activeRows =
    focus === "pkwt"
      ? active.filter((e) => e.pkwtOver5)
      : focus === "leaving"
        ? active.filter((e) => e.leaving)
        : active;
  const selectionIds = (rows: DirectoryRow[]) => rows.map((r) => r.id);
  const pick = (f: Focus) => {
    if (f === "contract" || f === "probation") {
      const next = focus === f && view === "ending" ? null : f;
      setFocus(next);
      setView(next ? "ending" : "active");
    } else {
      setFocus(focus === f ? null : f);
      if (view !== "active") setView("active");
    }
  };
  const metricCards = [
    {
      key: "contract" as const,
      label: "Contracts ending",
      foot: "In the next 30 days",
      value: metrics.contracts,
      tone: "warning" as const,
    },
    {
      key: "probation" as const,
      label: "Probation ending",
      foot: "In the next 30 days",
      value: metrics.probation,
      tone: "warning" as const,
    },
    {
      key: "pkwt" as const,
      label: "PKWT over 5 years",
      foot: "Convert to permanent",
      value: metrics.pkwt,
      tone: "danger" as const,
    },
    {
      key: "leaving" as const,
      label: "Leaving soon",
      foot: "Resignation approved",
      value: metrics.leaving,
      tone: "default" as const,
    },
  ].filter((m) => m.value > 0);

  return (
    <div>
      <PageHeader
        title="Employees"
        actions={
          canEdit ? (
            <Button asChild>
              <Link to="/employees/new">
                <Plus /> Add employee
              </Link>
            </Button>
          ) : null
        }
      />

      {metricCards.length ? (
        <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
          {metricCards.map((m) => (
            <Metric
              key={m.key}
              label={m.label}
              foot={m.foot}
              value={num(m.value)}
              tone={m.tone}
              onClick={() => pick(m.key)}
              active={
                focus === m.key &&
                (m.key === "contract" || m.key === "probation"
                  ? view === "ending"
                  : view === "active")
              }
            />
          ))}
        </div>
      ) : null}

      <Segmented
        className="mb-4"
        value={view}
        onChange={(v) => {
          setFocus(null);
          setView(v);
        }}
        options={[
          { value: "active", label: "Active", count: active.length },
          { value: "ending", label: "Ending soon", count: metrics.contracts + metrics.probation },
          { value: "inactive", label: "Former", count: inactive.length },
        ]}
      />

      <Panel flush>
        {view === "active" ? (
          <DataTable
            key="active"
            rows={data ? activeRows : undefined}
            loading={loading}
            columns={activeCols}
            rowKey={(r) => r.id}
            searchText={(r) =>
              `${r.fullName} ${r.employeeId} ${r.email} ${positionName(r.positionId)} ${r.phone}`
            }
            searchPlaceholder="Search employees"
            filters={filters}
            toolbar={
              focus === "pkwt" || focus === "leaving" ? (
                <FilterChip onClear={() => setFocus(null)}>
                  {focus === "pkwt" ? "PKWT over 5 years" : "Leaving soon"}
                </FilterChip>
              ) : null
            }
            onRowClick={(r) =>
              navigate({ to: "/employees/$employeeId", params: { employeeId: r.id } })
            }
            selectable={canEdit}
            bulkActions={(sel, clear) => (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={invite.pending}
                  onClick={async () => {
                    try {
                      const n = await invite.run(selectionIds(sel));
                      toast.success(
                        n
                          ? `ESS invitation sent to ${n} employee${n === 1 ? "" : "s"}`
                          : "Everyone selected already has ESS access",
                      );
                      clear();
                    } catch (e) {
                      toast.error(errorMessage(e));
                    }
                  }}
                >
                  <Mail /> Send ESS invitation
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setBulk({ kind: "schedule", ids: selectionIds(sel), clear })}
                >
                  <CalendarDays /> Assign schedule
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setBulk({ kind: "manager", ids: selectionIds(sel), clear })}
                >
                  <UserCog /> Set manager
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadCsv(
                      "employees-selected",
                      [
                        "Employee",
                        "Employee ID",
                        "Email",
                        "Phone",
                        "Position",
                        "Department",
                        "Site",
                        "Company",
                        "Level",
                        "Status",
                        "Join date",
                        "End date",
                        "Manager",
                      ],
                      sel.map((r) => [
                        r.fullName,
                        r.employeeId,
                        r.email,
                        r.phone,
                        positionName(r.positionId),
                        departmentName(r.departmentId),
                        branchName(r.branchId),
                        entityShort(r.entityId),
                        levelName(r.levelId),
                        r.status,
                        r.joinDate,
                        r.endDate,
                        personName(r.managerId),
                      ]),
                    )
                  }
                >
                  <Download /> Export selected
                </Button>
              </>
            )}
            exportName="employee-directory"
            initialSort={{ key: "name", dir: "asc" }}
            emptyTitle="No employees yet"
            emptyDescription="Add your first employee to get started."
          />
        ) : view === "ending" ? (
          <ContractEventsTable
            kind={focus === "contract" ? "Contract" : focus === "probation" ? "Probation" : null}
            onClearKind={() => setFocus(null)}
          />
        ) : (
          <DataTable
            key="inactive"
            rows={data ? inactive : undefined}
            loading={loading}
            columns={inactiveCols}
            rowKey={(r) => r.id}
            searchText={(r) =>
              `${r.fullName} ${r.employeeId} ${positionName(r.positionId)} ${r.resignReason ?? ""}`
            }
            searchPlaceholder="Search former employees"
            filters={filters.filter((f) => f.key !== "status" && f.key !== "level")}
            onRowClick={(r) =>
              navigate({ to: "/employees/$employeeId", params: { employeeId: r.id } })
            }
            exportName="former-employees"
            emptyTitle="No former employees"
            emptyDescription="People who resign show up here after their last working day."
          />
        )}
      </Panel>

      <TransferDialog
        open={dialog?.kind === "transfer"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={dialog?.kind === "transfer" ? dialog.id : undefined}
      />
      <ResignDialog
        open={dialog?.kind === "resign"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={dialog?.kind === "resign" ? dialog.id : undefined}
      />
      <ReprimandDialog
        open={dialog?.kind === "reprimand"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={dialog?.kind === "reprimand" ? dialog.id : undefined}
      />
      <ContractActionDialog
        open={dialog?.kind === "permanent"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={dialog?.kind === "permanent" ? dialog.id : null}
        action="permanent"
      />
      <RehireDialog
        open={dialog?.kind === "rehire"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={dialog?.kind === "rehire" ? dialog.id : null}
      />
      <AssignScheduleDialog
        open={bulk?.kind === "schedule"}
        onOpenChange={(v) => !v && setBulk(null)}
        employeeIds={bulk?.ids ?? []}
        onDone={() => bulk?.clear()}
      />
      <AssignManagerDialog
        open={bulk?.kind === "manager"}
        onOpenChange={(v) => !v && setBulk(null)}
        employeeIds={bulk?.ids ?? []}
        onDone={() => bulk?.clear()}
      />
    </div>
  );
}
