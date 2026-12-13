import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BadgeCheck,
  ArrowRightLeft,
  ChevronDown,
  ClipboardList,
  Eye,
  FileSpreadsheet,
  FileWarning,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
  UserMinus,
} from "lucide-react";
import { toast } from "sonner";
import { Metric, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column, type Filter } from "@/components/app/data-table";
import { companyColumn } from "@/components/app/company";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DirectoryHeader, DirectoryViewToggle } from "@/components/employees/directory-nav";
import { ContractEventsTable } from "@/components/employees/contract-events";
import { TransferDialog } from "@/components/employees/transfer-dialog";
import { ResignDialog } from "@/components/employees/resign-dialog";
import { EmploymentStatus, FilterChip, RowActions, RowMenu } from "@/components/employees/ui";
import {
  ContractActionDialog,
  RehireDialog,
  ReprimandDialog,
} from "@/components/employees/action-dialogs";
import { errorMessage } from "@/components/employees/fields";
import {
  MetricSheet,
  type MetricKind,
  type MetricSheetData,
} from "@/components/employees/metric-sheet";
import { deleteEmployees, listDirectory, type DirectoryRow } from "@/lib/api/employees";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { departments, entities, EMPLOYMENT_STATUSES, jobLevels } from "@/mocks/data/company";
import {
  departmentName,
  levelName,
  personName,
  positionName,
  scheduleName,
} from "@/mocks/employees/labels";
import { fmtDate, num } from "@/lib/format";
import { day, today } from "@/mocks/dates";

type View = "active" | "ending" | "inactive";
type Focus = "ending" | "contract" | "probation" | "pkwt" | "leaving" | "joiners" | null;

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
  const remove = useMutation(deleteEmployees);
  const [deleting, setDeleting] = useState<{ rows: DirectoryRow[]; clear?: () => void } | null>(
    null,
  );
  const [sheet, setSheet] = useState<MetricSheetData | null>(null);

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
  const metrics = useMemo(() => {
    const endIn30 = (r: DirectoryRow, s: string) =>
      r.status === s &&
      r.endDate &&
      daysTo(r.endDate) >= 0 &&
      daysTo(r.endDate) <= 30 &&
      !r.resignDate;
    const joinerRows = active.filter((e) => e.joinDate >= day(-30) && e.joinDate <= day(0));
    const leavingRows = active.filter((e) => e.leaving);
    const endingRows = active.filter(
      (e) => endIn30(e, "Contract") || endIn30(e, "Apprentice") || endIn30(e, "Probation"),
    );
    return {
      headcount: active.length,
      joiners: joinerRows.length,
      contracts: active.filter((e) => endIn30(e, "Contract") || endIn30(e, "Apprentice")).length,
      probation: active.filter((e) => endIn30(e, "Probation")).length,
      leaving: leavingRows.length,
      pkwt: active.filter((e) => e.pkwtOver5).length,
      rows: { joiners: joinerRows, leaving: leavingRows, ending: endingRows },
    };
  }, [active]);

  const entityOpts = entities.filter((e) => scope.entityIds.includes(e.id));
  const filters: Filter<DirectoryRow>[] = [
    {
      key: "dept",
      label: "Departments",
      options: departments.map((d) => ({ value: d.id, label: d.name })),
      match: (r, v) => r.departmentId === v,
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
            options: entityOpts.map((e) => ({ value: e.id, label: e.legalName })),
            match: (r: DirectoryRow, v: string) => r.entityId === v,
          },
        ]
      : []),
  ];

  const rowMenu = (r: DirectoryRow) => (
    <RowMenu label={`Actions for ${r.fullName}`}>
      <DropdownMenuItem asChild>
        <Link to="/employees/$employeeId" params={{ employeeId: r.id }}>
          <Eye /> View employee info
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
          {r.resignDate ? (
            <>
              <DropdownMenuItem asChild>
                <Link to="/employees/offboarding" search={{ employee: r.id }}>
                  <FileWarning /> Resignation details
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/employees/offboarding" search={{ employee: r.id }}>
                  <ClipboardList /> Set offboarding
                </Link>
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem
              className="text-danger"
              onClick={() => setDialog({ kind: "resign", id: r.id })}
            >
              <UserMinus /> Resign
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className="text-danger" onClick={() => setDeleting({ rows: [r] })}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </>
      ) : null}
      {canEdit && !r.active ? (
        <>
          <DropdownMenuItem asChild>
            <Link to="/employees/offboarding" search={{ employee: r.id }}>
              <FileWarning /> Resignation details
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog({ kind: "rehire", id: r.id })}>
            <RotateCcw /> Rehire
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-danger" onClick={() => setDeleting({ rows: [r] })}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </>
      ) : null}
    </RowMenu>
  );

  const text = (v: string | null | undefined, w = 180) => (
    <span className="block truncate" style={{ maxWidth: w }} title={v ?? undefined}>
      {v || "-"}
    </span>
  );
  const date = (v: string | null | undefined) => (
    <span className="whitespace-nowrap tabular">{v ? fmtDate(v) : "-"}</span>
  );

  // Talenta's employee list: a wide table that scrolls sideways, with the
  // name and Actions pinned. Rarely needed fields start hidden in Columns.
  const baseCols: Column<DirectoryRow>[] = [
    {
      key: "name",
      header: "Employee name",
      cell: (r) => <EmployeeCell employee={r} sub={positionName(r.positionId)} />,
      sort: (r) => r.fullName,
      csv: (r) => r.fullName,
      className: "min-w-[170px] max-w-[176px]",
    },
    companyColumn((r) => r.entityId),
    {
      key: "id",
      header: "Employee ID",
      icon: null,
      cell: (r) => <span className="whitespace-nowrap">{r.employeeId}</span>,
      sort: (r) => r.employeeId,
      csv: (r) => r.employeeId,
    },
    {
      key: "nik",
      header: "NIK",
      cell: (r) => <span className="whitespace-nowrap text-muted-foreground tabular">{r.nik}</span>,
      csv: (r) => r.nik,
      optional: "hidden",
    },
    {
      key: "department",
      header: "Department",
      cell: (r) => text(departmentName(r.departmentId), 96),
      sort: (r) => departmentName(r.departmentId),
    },
    {
      key: "position",
      header: "Job position",
      cell: (r) => text(positionName(r.positionId), 180),
      sort: (r) => positionName(r.positionId),
      optional: "hidden",
    },
    {
      key: "level",
      header: "Job level",
      cell: (r) => <span className="whitespace-nowrap">{levelName(r.levelId)}</span>,
      sort: (r) => levelName(r.levelId),
      optional: "hidden",
    },
  ];

  const personalCols: Column<DirectoryRow>[] = [
    {
      key: "grade",
      header: "Grade",
      cell: (r) => r.grade,
      sort: (r) => r.grade,
      optional: "hidden",
    },
    {
      key: "join",
      header: "Join date",
      icon: null,
      cell: (r) => date(r.joinDate),
      sort: (r) => r.joinDate,
    },
    {
      key: "end",
      header: "End date",
      cell: (r) => date(r.endDate),
      sort: (r) => r.endDate ?? "",
      csv: (r) => r.endDate,
      optional: "hidden",
    },
    {
      key: "manager",
      header: "Manager",
      cell: (r) => text(personName(r.managerId), 170),
      sort: (r) => personName(r.managerId),
      optional: "hidden",
    },
    {
      key: "phone",
      header: "Phone number",
      cell: (r) => <span className="whitespace-nowrap tabular">{r.phone}</span>,
      csv: (r) => r.phone,
      optional: "hidden",
    },
    {
      key: "birth",
      header: "Birth date",
      cell: (r) => date(r.birthDate),
      sort: (r) => r.birthDate,
      optional: "hidden",
    },
    {
      key: "birthPlace",
      header: "Birth place",
      cell: (r) => text(r.birthPlace, 140),
      sort: (r) => r.birthPlace,
      optional: "hidden",
    },
    {
      key: "address",
      header: "Address",
      cell: (r) => text(r.address, 220),
      csv: (r) => r.address,
      optional: "hidden",
    },
    {
      key: "religion",
      header: "Religion",
      cell: (r) => r.religion,
      sort: (r) => r.religion,
      optional: "hidden",
    },
    {
      key: "gender",
      header: "Gender",
      cell: (r) => r.gender,
      sort: (r) => r.gender,
      optional: "hidden",
    },
    {
      key: "marital",
      header: "Marital status",
      cell: (r) => r.maritalStatus,
      sort: (r) => r.maritalStatus,
      optional: "hidden",
    },
    {
      key: "ptkp",
      header: "PTKP status",
      cell: (r) => r.ptkp,
      sort: (r) => r.ptkp,
      optional: "hidden",
    },
    {
      key: "schedule",
      header: "Schedule",
      cell: (r) => text(scheduleName(r.scheduleId), 170),
      sort: (r) => scheduleName(r.scheduleId),
      optional: "hidden",
    },
    {
      key: "ess",
      header: "ESS",
      cell: (r) => r.ess,
      sort: (r) => r.ess,
      optional: "hidden",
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

  const actionsCol: Column<DirectoryRow> = {
    key: "actions",
    header: "",
    cell: (r) =>
      focus === "pkwt" && canEdit ? (
        <RowActions>
          <Button
            size="sm"
            variant="outline"
            className="h-8"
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
    ...personalCols,
    actionsCol,
  ];

  const inactiveCols: Column<DirectoryRow>[] = [
    ...baseCols,
    {
      key: "resign",
      header: "Resign date",
      cell: (r) => date(r.resignDate),
      sort: (r) => r.resignDate,
    },
    {
      key: "reason",
      header: "Resign reason",
      cell: (r) => <span className="text-muted-foreground">{text(r.resignReason, 240)}</span>,
      sort: (r) => r.resignReason,
    },
    ...personalCols.filter((c) => c.key === "join" || c.key === "company"),
    actionsCol,
  ];

  const activeRows =
    focus === "pkwt"
      ? active.filter((e) => e.pkwtOver5)
      : focus === "leaving"
        ? active.filter((e) => e.leaving)
        : focus === "joiners"
          ? active.filter((e) => e.joinDate >= day(-30) && e.joinDate <= day(0))
          : active;
  const pick = (f: Focus) => {
    if (f === "ending" || f === "contract" || f === "probation") {
      const next = focus === f && view === "ending" ? null : f;
      setFocus(next);
      setView(next ? "ending" : "active");
    } else {
      setFocus(focus === f ? null : f);
      if (view !== "active") setView("active");
    }
  };
  const focusLabel: Partial<Record<NonNullable<Focus>, string>> = {
    pkwt: "PKWT over 5 years",
    leaving: "Leaving",
    joiners: "New hires, last 30 days",
  };
  const cards: {
    key: Focus;
    kind: MetricKind;
    label: string;
    foot: string;
    value: number;
    tone: "default" | "warning";
  }[] = [
    {
      key: null,
      kind: "headcount",
      label: "Total employees",
      foot:
        entityOpts.length > 1
          ? `Active across ${entityOpts.length} companies`
          : `Active at ${entityOpts[0]?.shortName ?? "the company"}`,
      value: metrics.headcount,
      tone: "default",
    },
    {
      key: "joiners",
      kind: "joiners",
      label: "New hires",
      foot: "Joined in the last 30 days",
      value: metrics.joiners,
      tone: "default",
    },
    {
      key: "leaving",
      kind: "leaving",
      label: "Leaving",
      foot: "Resignation in process",
      value: metrics.leaving,
      tone: "default",
    },
    {
      key: "ending",
      kind: "ending",
      label: "Contracts ending",
      foot: "Contract or probation, next 30 days",
      value: metrics.contracts + metrics.probation,
      tone: "warning",
    },
  ];
  const cardActive = (k: Focus) =>
    k !== null && focus === k && (k === "ending" ? view === "ending" : view === "active");

  return (
    <div>
      <DirectoryHeader
        actions={
          canEdit ? (
            <>
              <Button variant="outline" asChild>
                <Link to="/employees/bulk-update">
                  <FileSpreadsheet /> Bulk update data
                </Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button>
                    <Plus /> Add employee <ChevronDown className="-mr-1 opacity-80" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuItem asChild>
                    <Link to="/employees/new">
                      <Plus /> Add employee
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/employees/import">
                      <Upload /> Import employees
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
        {cards.map((m) => (
          <Metric
            key={m.label}
            label={m.label}
            foot={m.foot}
            value={num(m.value)}
            tone={m.tone}
            onClick={() => (m.key ? pick(m.key) : (setFocus(null), setView("active")))}
            active={cardActive(m.key)}
            onOpen={() =>
              setSheet({
                kind: m.kind,
                title: m.label,
                description: m.foot,
                rows: m.kind === "headcount" ? active : metrics.rows[m.kind],
              })
            }
          />
        ))}
      </div>
      <MetricSheet
        data={sheet}
        companies={entityOpts}
        onClose={() => setSheet(null)}
        onShowInList={(k) => {
          if (k === "ending") {
            setFocus("ending");
            setView("ending");
          } else {
            setFocus(k === "headcount" ? null : k);
            setView("active");
          }
        }}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          variant="pill"
          value={view}
          onChange={(v) => {
            setFocus(null);
            setView(v);
          }}
          options={[
            { value: "active", label: "Active", count: active.length },
            {
              value: "ending",
              label: "Ending soon",
              count: metrics.contracts + metrics.probation,
            },
            { value: "inactive", label: "Resigned", count: inactive.length },
          ]}
        />
        <DirectoryViewToggle value="list" />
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
            searchPlaceholder="Search employees"
            filters={filters}
            toolbar={
              focus && focusLabel[focus] ? (
                <FilterChip onClear={() => setFocus(null)}>{focusLabel[focus]}</FilterChip>
              ) : null
            }
            onRowClick={(r) =>
              navigate({ to: "/employees/$employeeId", params: { employeeId: r.id } })
            }
            selectable={canEdit}
            bulkActions={(sel, clear) => {
              // The same actions as each row's menu. Transfer and reprimand are decided per
              // person (current placement, next warning level), so they need exactly one.
              const one = sel.length === 1 ? sel[0] : null;
              const canResign = sel.filter((r) => !r.resignDate);
              return (
                <>
                  {one ? (
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/employees/$employeeId" params={{ employeeId: one.id }}>
                        <Eye /> View employee info
                      </Link>
                    </Button>
                  ) : null}
                  {one && canEdit ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!!one.resignDate}
                        onClick={() => {
                          setDialog({ kind: "transfer", id: one.id });
                          clear();
                        }}
                      >
                        <ArrowRightLeft /> Transfer
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setDialog({ kind: "reprimand", id: one.id });
                          clear();
                        }}
                      >
                        <ShieldAlert /> Issue reprimand
                      </Button>
                    </>
                  ) : null}
                  {canEdit && canResign.length ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-danger hover:text-danger"
                      onClick={() => {
                        if (canResign.length === 1)
                          setDialog({ kind: "resign", id: canResign[0]!.id });
                        else
                          navigate({
                            to: "/employees/mass-resign",
                            search: { ids: canResign.map((r) => r.id).join(",") },
                          });
                        clear();
                      }}
                    >
                      <UserMinus /> Resign
                      {sel.length > 1 ? ` ${num(canResign.length)}` : ""}
                    </Button>
                  ) : null}
                  {canEdit ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-danger hover:text-danger"
                      onClick={() => setDeleting({ rows: sel, clear })}
                    >
                      <Trash2 /> Delete
                    </Button>
                  ) : null}
                </>
              );
            }}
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
      <AlertDialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleting?.rows.length === 1
                ? `Delete ${deleting.rows[0].fullName}?`
                : `Delete ${deleting?.rows.length} employees?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              The record is removed from the directory and from every list. Use Delete only for data
              added by mistake. For someone who is leaving, use Resign so their history and final
              pay are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              disabled={remove.pending}
              onClick={async (e) => {
                e.preventDefault();
                if (!deleting) return;
                try {
                  const n = await remove.run(deleting.rows.map((x) => x.id));
                  toast.success(
                    n === 1
                      ? `${deleting.rows[0].fullName} was deleted`
                      : `${n} employees were deleted`,
                  );
                  deleting.clear?.();
                  setDeleting(null);
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
