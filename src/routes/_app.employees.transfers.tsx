import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check, FileText, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { DetailList, PageHeader, Panel, Segmented } from "@/components/app/page";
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
import { TransferDialog } from "@/components/employees/transfer-dialog";
import { ContractEventsTable } from "@/components/employees/contract-events";
import { ApprovalSteps, canActOn } from "@/components/employees/approval-steps";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import { errorMessage } from "@/components/employees/fields";
import {
  cancelTransfer,
  contractEvents,
  listTransfers,
  TRANSFER_TYPES,
  type TransferRecord,
} from "@/lib/api/employees";
import { approveInboxItem, rejectInboxItem } from "@/lib/api/inbox";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
import { placementDiff, placementSummary, positionName } from "@/mocks/employees/labels";
import { fmtDate, fmtDateTime } from "@/lib/format";

type View = "all" | "pending" | "scheduled" | "contracts";

export const Route = createFileRoute("/_app/employees/transfers")({
  validateSearch: (s: Record<string, unknown>): { open?: string; view?: View } => ({
    open: typeof s.open === "string" ? s.open : undefined,
    view:
      s.view === "contracts" || s.view === "pending" || s.view === "scheduled" ? s.view : undefined,
  }),
  component: Page,
});

function transferState(t: TransferRecord): { label: string; tone: Tone } {
  if (t.status === "pending") return { label: "Waiting approval", tone: "warning" };
  if (t.status === "rejected") return { label: "Rejected", tone: "danger" };
  if (t.status === "cancelled") return { label: "Cancelled", tone: "neutral" };
  if (t.applied) return { label: "Applied", tone: "success" };
  return { label: "Scheduled", tone: "info" };
}

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const view: View = search.view ?? "all";
  const session = useSession();
  const scope = useScope();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(listTransfers, []);
  const ending = useApi(() => contractEvents(30, scope.entityIds), [scope.entityIds.join()]);
  const [creating, setCreating] = useState(false);
  const rows = useMemo(() => (data ? scope.byEmployee(data) : undefined), [data, scope]);
  const selected =
    rows?.find((t) => t.id === search.open) ?? data?.find((t) => t.id === search.open);
  const setOpen = (id?: string) =>
    navigate({ to: "/employees/transfers", search: { ...search, open: id }, replace: true });
  const setView = (v: View) =>
    navigate({
      to: "/employees/transfers",
      search: { view: v === "all" ? undefined : v },
      replace: true,
    });

  const pending = useMemo(() => rows?.filter((t) => t.status === "pending") ?? [], [rows]);
  const scheduled = useMemo(
    () => rows?.filter((t) => t.status === "approved" && !t.applied) ?? [],
    [rows],
  );
  const endingCount = ending.data
    ? scope.byEmployee(ending.data).filter((e) => !e.actionTaken).length
    : 0;
  const canReview = (t: TransferRecord) =>
    t.status === "pending" &&
    canActOn(t.steps, session.employee.id, session.role.key === "super-admin");

  const columns: Column<TransferRecord>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (t) => <EmployeeCell employeeId={t.employeeId} />,
      sort: (t) => employeeById(t.employeeId)?.fullName,
      csv: (t) => employeeById(t.employeeId)?.fullName,
      className: "min-w-[200px]",
    },
    {
      key: "type",
      header: "Type",
      cell: (t) => <span className="whitespace-nowrap">{t.type}</span>,
      sort: (t) => t.type,
    },
    {
      key: "change",
      header: "Change",
      cell: (t) => (
        <span className="block max-w-[340px] truncate">{placementSummary(t.from, t.to)}</span>
      ),
      csv: (t) => placementSummary(t.from, t.to),
    },
    {
      key: "effective",
      header: "Effective",
      align: "right",
      cell: (t) => <span className="whitespace-nowrap">{fmtDate(t.effectiveDate)}</span>,
      sort: (t) => t.effectiveDate,
    },
    {
      key: "status",
      header: "Status",
      cell: (t) => {
        const s = transferState(t);
        if (s.label === "Applied" || s.label === "Cancelled")
          return <span className="text-muted-foreground">{s.label}</span>;
        const done = t.steps.filter((x) => x.status === "approved").length;
        return (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <StatusBadge tone={s.tone} dot={t.status === "pending"}>
              {s.label}
            </StatusBadge>
            {t.status === "pending" ? (
              <span className="text-xs text-muted-foreground tabular">
                {done} of {t.steps.length}
              </span>
            ) : null}
          </span>
        );
      },
      sort: (t) => transferState(t).label,
      csv: (t) => transferState(t).label,
    },
    {
      key: "number",
      header: "Number",
      cell: () => null,
      sort: (t) => t.createdAt,
      csv: (t) => t.number,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (t) =>
        canReview(t) ? (
          <Button size="sm" variant="outline" onClick={() => setOpen(t.id)}>
            Review
          </Button>
        ) : null,
      className: "w-24",
    },
  ];

  const tableRows = view === "pending" ? pending : view === "scheduled" ? scheduled : rows;

  return (
    <div>
      <PageHeader
        title="Transfers"
        actions={
          canEdit ? (
            <Button onClick={() => setCreating(true)}>
              <Plus /> New transfer
            </Button>
          ) : null
        }
      />
      <Segmented
        className="mb-4"
        value={view}
        onChange={setView}
        options={[
          { value: "all", label: "All transfers", count: rows?.length },
          { value: "pending", label: "Waiting approval", count: pending.length },
          { value: "scheduled", label: "Scheduled", count: scheduled.length },
          { value: "contracts", label: "Contracts ending", count: endingCount },
        ]}
      />
      <Panel flush>
        {view !== "contracts" ? (
          <DataTable
            key={view}
            rows={rows ? tableRows : undefined}
            loading={loading}
            columns={columns}
            rowKey={(t) => t.id}
            searchText={(t) =>
              `${t.number} ${employeeById(t.employeeId)?.fullName} ${employeeById(t.employeeId)?.employeeId} ${placementSummary(t.from, t.to)}`
            }
            searchPlaceholder="Search transfers"
            filters={[
              {
                key: "type",
                label: "Types",
                options: TRANSFER_TYPES.map((t) => ({ value: t, label: t })),
                match: (t, v) => t.type === v,
              },
              ...(view === "all"
                ? [
                    {
                      key: "status",
                      label: "Statuses",
                      options: [
                        "Waiting approval",
                        "Scheduled",
                        "Applied",
                        "Rejected",
                        "Cancelled",
                      ].map((s) => ({ value: s, label: s })),
                      match: (t: TransferRecord, v: string) => transferState(t).label === v,
                    },
                  ]
                : []),
            ]}
            onRowClick={(t) => setOpen(t.id)}
            exportName="employee-transfers"
            initialSort={{ key: "number", dir: "desc" }}
            emptyTitle={
              view === "pending"
                ? "Nothing waiting for approval"
                : view === "scheduled"
                  ? "No scheduled transfers"
                  : "No transfers yet"
            }
            emptyDescription={
              view === "all"
                ? "Create a transfer for a promotion, mutation or status change."
                : undefined
            }
          />
        ) : (
          <ContractEventsTable />
        )}
      </Panel>

      <TransferDetail transfer={selected} onClose={() => setOpen(undefined)} />
      <TransferDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function TransferDetail({
  transfer: t,
  onClose,
}: {
  transfer?: TransferRecord;
  onClose: () => void;
}) {
  const session = useSession();
  const [decision, setDecision] = useState<"approve" | "reject" | "cancel" | null>(null);
  const cancel = useMutation(cancelTransfer);
  const approve = useMutation(approveInboxItem);
  const reject = useMutation(rejectInboxItem);
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const e = employeeById(t?.employeeId);
  const state = t ? transferState(t) : null;
  const diff = t ? placementDiff(t.from, t.to) : [];
  const canAct = t
    ? t.status === "pending" &&
      canActOn(t.steps, session.employee.id, session.role.key === "super-admin")
    : false;

  return (
    <Sheet open={!!t} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-xl">
        {t && e && state ? (
          <>
            <SheetHeader className="border-b px-6 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle>{t.type}</SheetTitle>
                <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
              </div>
              <SheetDescription>
                {t.number}, created {fmtDateTime(t.createdAt)}
              </SheetDescription>
            </SheetHeader>
            <div className="grid min-w-0 grid-cols-1 gap-5 px-6 py-5">
              <EmployeeCell employee={e} size={36} />
              <DetailList
                items={[
                  { label: "Effective date", value: fmtDate(t.effectiveDate) },
                  {
                    label: "Applied",
                    value: t.applied
                      ? fmtDate(t.appliedAt)
                      : t.status === "approved"
                        ? "On the effective date"
                        : "-",
                  },
                  { label: "Position", value: positionName(e.positionId) },
                  { label: "Employee ID", value: e.employeeId },
                  ...(t.previousEmployeeId
                    ? [{ label: "Previous employee ID", value: t.previousEmployeeId }]
                    : []),
                  { label: "Reason", value: t.reason || "-" },
                ]}
              />
              <div>
                <p className="mb-2 text-sm font-semibold">Changes</p>
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium">Field</th>
                        <th className="px-3 py-2 text-left font-medium">Before</th>
                        <th className="w-6" />
                        <th className="px-3 py-2 text-left font-medium">After</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {diff.map((d) => (
                        <tr key={d.label}>
                          <td className="px-3 py-2 text-muted-foreground">{d.label}</td>
                          <td className="px-3 py-2">{d.from}</td>
                          <td>
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          </td>
                          <td className="px-3 py-2 font-medium">{d.to}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div>
                <p className="mb-3 text-sm font-semibold">Approval</p>
                <ApprovalSteps
                  steps={t.steps}
                  submittedAt={t.createdAt}
                  submittedById={t.createdById}
                />
              </div>
              {t.status === "approved" ? (
                <a
                  href={`/docs/transfer-letter/${t.id}`}
                  className="flex items-center gap-3 rounded-lg border p-3 text-sm hover:border-primary/40 hover:bg-magenta-soft/30"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-danger-soft text-danger">
                    <FileText className="h-4 w-4" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-medium">{t.type} decree (SK)</span>
                    <span className="block text-xs text-muted-foreground">
                      Generated letter, PDF
                    </span>
                  </span>
                </a>
              ) : null}
            </div>
            {canAct ||
            (canEdit && (t.status === "pending" || (t.status === "approved" && !t.applied))) ? (
              <div className="mt-auto flex flex-wrap justify-end gap-2 border-t px-6 py-3">
                {canEdit && (t.status === "pending" || (t.status === "approved" && !t.applied)) ? (
                  <Button variant="outline" onClick={() => setDecision("cancel")}>
                    Cancel transfer
                  </Button>
                ) : null}
                {canAct ? (
                  <>
                    <Button
                      variant="outline"
                      className="text-danger"
                      onClick={() => setDecision("reject")}
                    >
                      <X /> Reject
                    </Button>
                    <Button onClick={() => setDecision("approve")}>
                      <Check /> Approve
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
            <DecisionDialog
              open={decision === "approve"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Approve transfer"
              description={`${e.fullName}: ${placementSummary(t.from, t.to)}, effective ${fmtDate(t.effectiveDate)}.`}
              confirmLabel="Approve"
              noteLabel="Note (optional)"
              onConfirm={async (note) => {
                try {
                  await approve.run(`emp-transfer:${t.id}`, session.employee.id, note || undefined);
                  toast.success("Transfer approved");
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              }}
            />
            <DecisionDialog
              open={decision === "reject"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Reject transfer"
              confirmLabel="Reject"
              destructive
              noteRequired
              noteLabel="Reason"
              onConfirm={async (note) => {
                try {
                  await reject.run(`emp-transfer:${t.id}`, session.employee.id, note);
                  toast.success("Transfer rejected");
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              }}
            />
            <DecisionDialog
              open={decision === "cancel"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Cancel this transfer?"
              description="The employee's placement stays as it is. Approvers are notified."
              confirmLabel="Cancel transfer"
              destructive
              noteLabel="Reason (optional)"
              onConfirm={async (note) => {
                try {
                  await cancel.run(t.id, note);
                  toast.success("Transfer cancelled");
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              }}
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
