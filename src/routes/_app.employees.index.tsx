import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  CalendarDays,
  Download,
  Eye,
  FileWarning,
  Mail,
  MoreHorizontal,
  Plus,
  RotateCcw,
  ShieldAlert,
  UserMinus,
  UserPlus,
  Users,
  UserCog,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel, Metric, Segmented } from "@/components/app/page";
import { DataTable, type Column, type Filter } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ContractEventsTable } from "@/components/employees/contract-events";
import { TransferDialog } from "@/components/employees/transfer-dialog";
import { ResignDialog } from "@/components/employees/resign-dialog";
import {
  AssignManagerDialog,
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
import { fmtDate, fmtTenure, num } from "@/lib/format";
import { day, today, ymd } from "@/mocks/dates";

type View = "active" | "ending" | "inactive";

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
  const [pkwtOnly, setPkwtOnly] = useState(false);
  const [dialog, setDialog] = useState<{
    kind: "transfer" | "resign" | "reprimand" | "rehire";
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
    {
      key: "site",
      label: "Sites",
      options: branches
        .filter((b) => scope.entityIds.includes(b.entityId))
        .map((b) => ({ value: b.id, label: b.name })),
      match: (r, v) => r.branchId === v,
    },
    {
      key: "dept",
      label: "Departments",
      options: departments.map((d) => ({ value: d.id, label: d.name })),
      match: (r, v) => r.departmentId === v,
    },
    {
      key: "level",
      label: "Levels",
      options: jobLevels.map((l) => ({ value: l.id, label: `${l.name} (${l.grade})` })),
      match: (r, v) => r.levelId === v,
    },
    {
      key: "status",
      label: "Employment statuses",
      options: EMPLOYMENT_STATUSES.map((s) => ({ value: s, label: s })),
      match: (r, v) => r.status === v,
    },
  ];

  const rowMenu = (r: DirectoryRow) => (
    <div onClick={(e) => e.stopPropagation()} className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label={`Actions for ${r.fullName}`}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem asChild>
            <Link to="/employees/$employeeId" params={{ employeeId: r.id }}>
              <Eye /> View profile
            </Link>
          </DropdownMenuItem>
          {canEdit && r.active ? (
            <>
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
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const baseCols: Column<DirectoryRow>[] = [
    {
      key: "name",
      header: "Employee",
      cell: (r) => <EmployeeCell employee={r} sub={r.email} />,
      sort: (r) => r.fullName,
      csv: (r) => r.fullName,
      className: "min-w-[220px]",
    },
    {
      key: "id",
      header: "Employee ID",
      cell: (r) => <span className="tabular text-sm">{r.employeeId}</span>,
      sort: (r) => r.employeeId,
    },
    {
      key: "position",
      header: "Position",
      cell: (r) => (
        <div className="min-w-[150px] leading-tight">
          <p className="text-sm">{positionName(r.positionId)}</p>
          <p className="text-xs text-muted-foreground">{departmentName(r.departmentId)}</p>
        </div>
      ),
      sort: (r) => positionName(r.positionId),
    },
    {
      key: "department",
      header: "Department",
      cell: () => null,
      csv: (r) => departmentName(r.departmentId),
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "site",
      header: "Site",
      cell: (r) => (
        <div className="leading-tight">
          <p className="whitespace-nowrap text-sm">{branchName(r.branchId)}</p>
          <p className="text-xs text-muted-foreground">{entityShort(r.entityId)}</p>
        </div>
      ),
      sort: (r) => branchName(r.branchId),
      hideOnMobile: true,
    },
    {
      key: "level",
      header: "Level",
      cell: (r) => <span className="whitespace-nowrap text-sm">{levelName(r.levelId)}</span>,
      sort: (r) => r.levelId,
      hideOnMobile: true,
    },
  ];

  const activeCols: Column<DirectoryRow>[] = [
    ...baseCols,
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusBadge>{r.status}</StatusBadge>
          {r.leaving ? <StatusBadge tone="danger">Leaving</StatusBadge> : null}
          {r.activeReprimand ? (
            <StatusBadge tone="danger" dot={false}>
              {r.activeReprimand === "Verbal warning" ? "Warning" : r.activeReprimand}
            </StatusBadge>
          ) : null}
        </div>
      ),
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
    {
      key: "join",
      header: "Join date",
      cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.joinDate)}</span>,
      sort: (r) => r.joinDate,
      hideOnMobile: true,
    },
    {
      key: "tenure",
      header: "Tenure",
      cell: (r) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {fmtTenure(r.joinDate)}
        </span>
      ),
      sort: (r) => r.joinDate,
      csv: (r) => fmtTenure(r.joinDate),
      hideOnMobile: true,
    },
    {
      key: "end",
      header: "End date",
      cell: (r) => {
        if (!r.endDate) return <span className="text-muted-foreground">-</span>;
        const d = daysTo(r.endDate);
        return (
          <span
            className={
              d >= 0 && d <= 30 ? "whitespace-nowrap font-medium text-warning" : "whitespace-nowrap"
            }
          >
            {fmtDate(r.endDate)}
          </span>
        );
      },
      sort: (r) => r.endDate ?? "9999",
      csv: (r) => r.endDate,
      hideOnMobile: true,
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
      cell: (r) => (
        <StatusBadge
          tone={r.ess === "Active" ? "success" : r.ess === "Invited" ? "info" : "neutral"}
        >
          {r.ess}
        </StatusBadge>
      ),
      sort: (r) => r.ess,
      hideOnMobile: true,
    },
    { key: "actions", header: "", cell: rowMenu, className: "w-10" },
  ];

  const inactiveCols: Column<DirectoryRow>[] = [
    ...baseCols,
    {
      key: "join",
      header: "Join date",
      cell: (r) => fmtDate(r.joinDate),
      sort: (r) => r.joinDate,
      hideOnMobile: true,
    },
    {
      key: "resign",
      header: "Last working day",
      cell: (r) => fmtDate(r.resignDate),
      sort: (r) => r.resignDate,
    },
    {
      key: "reason",
      header: "Reason",
      cell: (r) => <span className="text-sm">{r.resignReason ?? "-"}</span>,
      sort: (r) => r.resignReason,
    },
    { key: "state", header: "Status", cell: () => <StatusBadge>Resigned</StatusBadge> },
    { key: "actions", header: "", cell: rowMenu, className: "w-10" },
  ];

  const activeRows = pkwtOnly ? active.filter((e) => e.pkwtOver5) : active;
  const selectionIds = (rows: DirectoryRow[]) => rows.map((r) => r.id);

  return (
    <div>
      <PageHeader
        title="Employee directory"
        description="Everyone across SBP Group's companies and sites, with their placement, status and contract dates."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/employees/reprimands">
                <ShieldAlert /> Reprimands
              </Link>
            </Button>
            {canEdit ? (
              <Button asChild>
                <Link to="/employees/new">
                  <Plus /> Add employee
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Headcount"
          value={loading && !data ? "-" : num(metrics.headcount)}
          icon={Users}
          foot={metrics.leaving ? `${metrics.leaving} leaving soon` : "Active employees"}
        />
        <Metric
          label="New joiners this month"
          value={loading && !data ? "-" : num(metrics.joiners)}
          icon={UserPlus}
          tone="brand"
          foot={
            <Link to="/employees/onboarding" className="hover:text-primary">
              View onboarding
            </Link>
          }
        />
        <Metric
          label="Contracts ending in 30 days"
          value={loading && !data ? "-" : num(metrics.contracts)}
          icon={CalendarClock}
          tone={metrics.contracts ? "warning" : "default"}
          foot={
            <button
              type="button"
              className="cursor-pointer hover:text-primary"
              onClick={() => setView("ending")}
            >
              Review contracts
            </button>
          }
        />
        <Metric
          label="Probation ending in 30 days"
          value={loading && !data ? "-" : num(metrics.probation)}
          icon={CalendarDays}
          tone={metrics.probation ? "warning" : "default"}
          foot={
            <button
              type="button"
              className="cursor-pointer hover:text-primary"
              onClick={() => setView("ending")}
            >
              Review probation
            </button>
          }
        />
      </div>

      {metrics.pkwt > 0 && view === "active" ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-warning/20 bg-warning-soft px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
          <span className="flex-1 text-foreground">
            <strong>{metrics.pkwt} contract employees</strong> have worked more than 5 years on
            PKWT. Under PP 35/2021 total PKWT can't exceed 5 years; convert them to permanent.
          </span>
          <Button size="sm" variant="outline" onClick={() => setPkwtOnly((v) => !v)}>
            {pkwtOnly ? (
              <>
                <X /> Show everyone
              </>
            ) : (
              "View employees"
            )}
          </Button>
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "active", label: "Active", count: active.length },
            { value: "ending", label: "Ending soon", count: metrics.contracts + metrics.probation },
            { value: "inactive", label: "Resigned", count: inactive.length },
          ]}
        />
      </div>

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
            searchPlaceholder="Search name, ID, email or position"
            filters={filters}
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
          <ContractEventsTable />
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
            filters={filters.filter((f) => f.key !== "status")}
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
