import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowRightLeft,
  CalendarCheck,
  CalendarClock,
  Check,
  Clock,
  FileText,
  Plus,
  X,
} from "lucide-react";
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
import { fmtDate, fmtDateTime, num } from "@/lib/format";
import { day, today, ymd } from "@/mocks/dates";

type View = "history" | "contracts";

export const Route = createFileRoute("/_app/employees/transfers")({
  validateSearch: (s: Record<string, unknown>): { open?: string; view?: View } => ({
    open: typeof s.open === "string" ? s.open : undefined,
    view: s.view === "contracts" ? "contracts" : undefined,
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

const TYPE_TONE: Record<string, Tone> = {
  Promotion: "success",
  Demotion: "warning",
  "Status change": "plum",
  Mutation: "info",
  Rotation: "info",
  "Entity transfer": "brand",
};

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const view: View = search.view ?? "history";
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
      search: { view: v === "history" ? undefined : v },
      replace: true,
    });

  const monthStart = ymd(new Date(today().getFullYear(), today().getMonth(), 1));
  const m = useMemo(() => {
    const r = rows ?? [];
    return {
      pending: r.filter((t) => t.status === "pending").length,
      scheduled: r.filter((t) => t.status === "approved" && !t.applied).length,
      applied: r.filter(
        (t) => t.applied && t.effectiveDate >= monthStart && t.effectiveDate <= day(0),
      ).length,
      appliedYear: r.filter((t) => t.applied && t.effectiveDate.slice(0, 4) === day(0).slice(0, 4))
        .length,
    };
  }, [rows, monthStart]);
  const endingCount = ending.data
    ? scope.byEmployee(ending.data).filter((e) => !e.actionTaken).length
    : 0;

  const columns: Column<TransferRecord>[] = [
    {
      key: "number",
      header: "Transaction",
      cell: (t) => (
        <div className="leading-tight">
          <p className="whitespace-nowrap text-sm font-medium tabular">{t.number}</p>
          <p className="text-xs text-muted-foreground">{fmtDate(t.createdAt)}</p>
        </div>
      ),
      sort: (t) => t.createdAt,
      csv: (t) => t.number,
    },
    {
      key: "employee",
      header: "Employee",
      cell: (t) => (
        <EmployeeCell
          employeeId={t.employeeId}
          sub={(() => {
            const e = employeeById(t.employeeId);
            return e ? e.employeeId : "";
          })()}
        />
      ),
      sort: (t) => employeeById(t.employeeId)?.fullName,
      csv: (t) => employeeById(t.employeeId)?.fullName,
      className: "min-w-[200px]",
    },
    {
      key: "type",
      header: "Type",
      cell: (t) => (
        <StatusBadge tone={TYPE_TONE[t.type]} dot={false}>
          {t.type}
        </StatusBadge>
      ),
      sort: (t) => t.type,
    },
    {
      key: "change",
      header: "Change",
      cell: (t) => <span className="text-sm">{placementSummary(t.from, t.to)}</span>,
      csv: (t) => placementSummary(t.from, t.to),
      className: "min-w-[200px]",
    },
    {
      key: "effective",
      header: "Effective",
      cell: (t) => <span className="whitespace-nowrap">{fmtDate(t.effectiveDate)}</span>,
      sort: (t) => t.effectiveDate,
    },
    {
      key: "status",
      header: "Status",
      cell: (t) => {
        const s = transferState(t);
        const done = t.steps.filter((x) => x.status === "approved").length;
        return (
          <div className="flex flex-col items-start gap-0.5">
            <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
            {t.status === "pending" ? (
              <span className="text-[11px] text-muted-foreground">
                {done} of {t.steps.length} approvals
              </span>
            ) : null}
          </div>
        );
      },
      sort: (t) => transferState(t).label,
      csv: (t) => transferState(t).label,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Transfers"
        description="Promotions, mutations, rotations, status changes and moves between SBP companies, with approval and effective dates."
        actions={
          canEdit ? (
            <Button onClick={() => setCreating(true)}>
              <Plus /> New transfer
            </Button>
          ) : null
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Waiting approval"
          value={num(m.pending)}
          icon={Clock}
          tone={m.pending ? "warning" : "default"}
          foot="Pending in the approval line"
        />
        <Metric
          label="Scheduled"
          value={num(m.scheduled)}
          icon={CalendarClock}
          foot="Approved, effective later"
        />
        <Metric
          label="Applied this month"
          value={num(m.applied)}
          icon={CalendarCheck}
          tone="success"
          foot={`${m.appliedYear} so far this year`}
        />
        <Metric
          label="Contracts and probation ending"
          value={num(endingCount)}
          icon={ArrowRightLeft}
          tone={endingCount ? "warning" : "default"}
          foot={
            <button
              type="button"
              className="cursor-pointer hover:text-primary"
              onClick={() => setView("contracts")}
            >
              Next 30 days, needs a decision
            </button>
          }
        />
      </div>
      <div className="mb-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "history", label: "Transfer history", count: rows?.length },
            { value: "contracts", label: "Contracts and probation", count: endingCount },
          ]}
        />
      </div>
      <Panel flush>
        {view === "history" ? (
          <DataTable
            rows={rows}
            loading={loading}
            columns={columns}
            rowKey={(t) => t.id}
            searchText={(t) =>
              `${t.number} ${employeeById(t.employeeId)?.fullName} ${employeeById(t.employeeId)?.employeeId} ${placementSummary(t.from, t.to)}`
            }
            searchPlaceholder="Search transaction or employee"
            filters={[
              {
                key: "type",
                label: "Types",
                options: TRANSFER_TYPES.map((t) => ({ value: t, label: t })),
                match: (t, v) => t.type === v,
              },
              {
                key: "status",
                label: "Statuses",
                options: ["Waiting approval", "Scheduled", "Applied", "Rejected", "Cancelled"].map(
                  (s) => ({ value: s, label: s }),
                ),
                match: (t, v) => transferState(t).label === v,
              },
            ]}
            onRowClick={(t) => setOpen(t.id)}
            exportName="employee-transfers"
            initialSort={{ key: "number", dir: "desc" }}
            emptyTitle="No transfers yet"
            emptyDescription="Promotions, mutations and status changes will be listed here."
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
            <div className="grid gap-5 px-6 py-5">
              <EmployeeCell
                employee={e}
                sub={`${e.employeeId}, ${positionName(e.positionId)}`}
                size={40}
              />
              <div className="grid grid-cols-2 gap-4 rounded-lg border p-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Effective date</p>
                  <p className="font-medium">{fmtDate(t.effectiveDate)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Applied</p>
                  <p className="font-medium">
                    {t.applied
                      ? fmtDate(t.appliedAt)
                      : t.status === "approved"
                        ? "On the effective date"
                        : "-"}
                  </p>
                </div>
                {t.previousEmployeeId ? (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Previous employee ID</p>
                    <p className="font-medium tabular">{t.previousEmployeeId}</p>
                  </div>
                ) : null}
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground">Reason</p>
                  <p>{t.reason || "-"}</p>
                </div>
              </div>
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
