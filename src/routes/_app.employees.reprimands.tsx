import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, CalendarClock, FileText, Gavel, Plus, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Metric, PageHeader, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ReprimandDialog } from "@/components/employees/action-dialogs";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import { errorMessage } from "@/components/employees/fields";
import {
  cancelReprimand,
  listReprimands,
  REPRIMAND_TYPES,
  type ReprimandRow,
} from "@/lib/api/employees";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
import { departmentName, personName, positionName } from "@/mocks/employees/labels";
import { fmtDate, fmtDateTime, num } from "@/lib/format";
import { day } from "@/mocks/dates";

type View = "active" | "all";

export const Route = createFileRoute("/_app/employees/reprimands")({
  validateSearch: (s: Record<string, unknown>): { open?: string; view?: View } => ({
    open: typeof s.open === "string" ? s.open : undefined,
    view: s.view === "all" ? "all" : undefined,
  }),
  component: Page,
});

const STATUS_TONE: Record<ReprimandRow["status"], Tone> = {
  Active: "warning",
  Expired: "neutral",
  Cancelled: "neutral",
};
const TYPE_TONE: Record<string, Tone> = {
  "Verbal warning": "info",
  SP1: "warning",
  SP2: "warning",
  SP3: "danger",
};

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const view: View = search.view ?? "active";
  const session = useSession();
  const scope = useScope();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(() => listReprimands(), []);
  const [creating, setCreating] = useState(false);
  const all = useMemo(() => (data ? scope.byEmployee(data) : undefined), [data, scope]);
  const rows = useMemo(
    () => (view === "active" ? all?.filter((r) => r.status === "Active") : all),
    [all, view],
  );
  const selected = all?.find((r) => r.id === search.open);
  const setOpen = (id?: string) =>
    navigate({ to: "/employees/reprimands", search: { ...search, open: id }, replace: true });
  const setView = (v: View) =>
    navigate({
      to: "/employees/reprimands",
      search: { view: v === "active" ? undefined : v },
      replace: true,
    });

  const m = useMemo(() => {
    const r = all ?? [];
    const active = r.filter((x) => x.status === "Active");
    const year = day(0).slice(0, 4);
    return {
      active: active.length,
      people: new Set(active.map((x) => x.employeeId)).size,
      sp3: active.filter((x) => x.type === "SP3").length,
      expiring: active.filter((x) => x.endDate <= day(30)).length,
      year: r.filter((x) => !x.cancelled && x.effectiveDate.slice(0, 4) === year).length,
    };
  }, [all]);

  const columns: Column<ReprimandRow>[] = [
    {
      key: "number",
      header: "Letter",
      cell: (r) => (
        <div className="leading-tight">
          <p className="whitespace-nowrap text-sm font-medium tabular">{r.number}</p>
          <p className="text-xs text-muted-foreground">Issued {fmtDate(r.issuedAt)}</p>
        </div>
      ),
      sort: (r) => r.issuedAt,
      csv: (r) => r.number,
    },
    {
      key: "employee",
      header: "Employee",
      cell: (r) => (
        <EmployeeCell employeeId={r.employeeId} sub={employeeById(r.employeeId)?.employeeId} />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[200px]",
    },
    {
      key: "type",
      header: "Type",
      cell: (r) => (
        <StatusBadge tone={TYPE_TONE[r.type]} dot={false}>
          {r.type}
        </StatusBadge>
      ),
      sort: (r) => REPRIMAND_TYPES.findIndex((t) => t.type === r.type),
      csv: (r) => r.type,
    },
    {
      key: "reason",
      header: "Violation",
      cell: (r) => <span className="line-clamp-2 text-sm">{r.reason}</span>,
      csv: (r) => r.reason,
      className: "min-w-[220px] max-w-[360px]",
      hideOnMobile: true,
    },
    {
      key: "period",
      header: "Valid",
      cell: (r) => (
        <span className="whitespace-nowrap text-sm">
          {fmtDate(r.effectiveDate)} to {fmtDate(r.endDate)}
        </span>
      ),
      sort: (r) => r.endDate,
      csv: (r) => `${r.effectiveDate} to ${r.endDate}`,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <StatusBadge tone={STATUS_TONE[r.status]}>{r.status}</StatusBadge>,
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Reprimands"
        breadcrumb={[{ label: "Employees", to: "/employees" }, { label: "Reprimands" }]}
        description="Verbal warnings and warning letters (SP1 to SP3). Each letter is valid for up to six months, per the company regulation (PP)."
        actions={
          canEdit ? (
            <Button onClick={() => setCreating(true)}>
              <Plus /> Issue reprimand
            </Button>
          ) : null
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Active reprimands"
          value={num(m.active)}
          icon={ShieldAlert}
          tone={m.active ? "warning" : "default"}
          foot={`${num(m.people)} employees affected`}
        />
        <Metric
          label="Active SP3"
          value={num(m.sp3)}
          icon={AlertTriangle}
          tone={m.sp3 ? "danger" : "default"}
          foot="Another violation can lead to termination"
        />
        <Metric
          label="Expiring in 30 days"
          value={num(m.expiring)}
          icon={CalendarClock}
          foot="Ends automatically"
        />
        <Metric
          label="Issued this year"
          value={num(m.year)}
          icon={Gavel}
          foot="Excludes cancelled letters"
        />
      </div>
      <div className="mb-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "active", label: "Active", count: m.active },
            { value: "all", label: "All reprimands", count: all?.length },
          ]}
        />
      </div>
      <Panel flush>
        <DataTable
          rows={rows}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) =>
            `${r.number} ${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId} ${r.reason}`
          }
          searchPlaceholder="Search letter, employee or violation"
          filters={[
            {
              key: "type",
              label: "Types",
              options: REPRIMAND_TYPES.map((t) => ({ value: t.type, label: t.type })),
              match: (r, v) => r.type === v,
            },
            ...(view === "all"
              ? [
                  {
                    key: "status",
                    label: "Statuses",
                    options: ["Active", "Expired", "Cancelled"].map((s) => ({
                      value: s,
                      label: s,
                    })),
                    match: (r: ReprimandRow, v: string) => r.status === v,
                  },
                ]
              : []),
          ]}
          onRowClick={(r) => setOpen(r.id)}
          exportName="employee-reprimands"
          initialSort={{ key: "number", dir: "desc" }}
          emptyTitle={view === "active" ? "No active reprimands" : "No reprimands yet"}
          emptyDescription={
            view === "active"
              ? "Expired and cancelled letters are under All reprimands."
              : "Warning letters you issue will be listed here."
          }
        />
      </Panel>

      <ReprimandDetail reprimand={selected} canEdit={canEdit} onClose={() => setOpen(undefined)} />
      <ReprimandDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function ReprimandDetail({
  reprimand: r,
  canEdit,
  onClose,
}: {
  reprimand?: ReprimandRow;
  canEdit: boolean;
  onClose: () => void;
}) {
  const [cancelling, setCancelling] = useState(false);
  const cancel = useMutation(cancelReprimand);
  const e = employeeById(r?.employeeId);
  const history = useApi(
    () => (r ? listReprimands(r.employeeId) : Promise.resolve([] as ReprimandRow[])),
    [r?.employeeId],
  );
  const others = (history.data ?? []).filter((x) => x.id !== r?.id);

  return (
    <Sheet open={!!r} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg">
        {r && e ? (
          <>
            <SheetHeader className="border-b px-6 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle>
                  {r.type === "Verbal warning" ? "Verbal warning" : `Warning letter ${r.type}`}
                </SheetTitle>
                <StatusBadge tone={STATUS_TONE[r.status]}>{r.status}</StatusBadge>
              </div>
              <SheetDescription>
                {r.number}, issued {fmtDateTime(r.issuedAt)} by {personName(r.issuedById)}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 px-6 py-5">
              <EmployeeCell
                employee={e}
                sub={`${e.employeeId}, ${positionName(e.positionId)}, ${departmentName(e.departmentId)}`}
                size={40}
              />
              <div className="grid grid-cols-2 gap-4 rounded-lg border p-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Effective</p>
                  <p className="font-medium">{fmtDate(r.effectiveDate)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Valid until</p>
                  <p className="font-medium">{fmtDate(r.endDate)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground">Violation</p>
                  <p>{r.reason}</p>
                </div>
                {r.notes ? (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Corrective action</p>
                    <p>{r.notes}</p>
                  </div>
                ) : null}
                {r.cancelled ? (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Cancellation reason</p>
                    <p>{r.cancelledReason || "-"}</p>
                  </div>
                ) : null}
              </div>
              {!r.cancelled ? (
                <a
                  href={`/docs/reprimand-letter/${r.id}`}
                  className="flex items-center gap-3 rounded-lg border p-3 text-sm hover:border-primary/40 hover:bg-magenta-soft/30"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-danger-soft text-danger">
                    <FileText className="h-4 w-4" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-medium">
                      {r.type === "Verbal warning"
                        ? "Verbal warning record"
                        : `Surat peringatan ${r.type}`}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Generated letter, PDF
                    </span>
                  </span>
                </a>
              ) : null}
              <div>
                <p className="mb-2 text-sm font-semibold">
                  Other reprimands for {e.fullName.split(" ")[0]}
                </p>
                {others.length ? (
                  <ul className="divide-y rounded-lg border text-sm">
                    {others.map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <span className="min-w-0">
                          <span className="font-medium">{o.type}</span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            {fmtDate(o.effectiveDate)} to {fmtDate(o.endDate)}
                          </span>
                        </span>
                        <StatusBadge tone={STATUS_TONE[o.status]}>{o.status}</StatusBadge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">None on record.</p>
                )}
              </div>
            </div>
            {canEdit && r.status === "Active" ? (
              <div className="mt-auto flex justify-end gap-2 border-t px-6 py-3">
                <Button
                  variant="outline"
                  onClick={() => setCancelling(true)}
                  disabled={cancel.pending}
                >
                  Cancel reprimand
                </Button>
              </div>
            ) : null}
            <DecisionDialog
              open={cancelling}
              onOpenChange={setCancelling}
              title="Cancel this reprimand?"
              description="The letter stays in the employee's history, marked as cancelled. It no longer counts toward the next warning level."
              confirmLabel="Cancel reprimand"
              destructive
              noteRequired
              noteLabel="Reason"
              onConfirm={async (note) => {
                try {
                  await cancel.run(r.id, note);
                  toast.success(`${r.number} cancelled`);
                } catch (err) {
                  toast.error(errorMessage(err));
                  throw err;
                }
              }}
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
