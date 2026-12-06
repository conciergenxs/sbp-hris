import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  Inbox,
  Loader2,
  Play,
  UserMinus,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DetailList, Metric, PageHeader, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Checklist } from "@/components/employees/checklist";
import { ResignDialog } from "@/components/employees/resign-dialog";
import { SeveranceBreakdown } from "@/components/employees/severance-breakdown";
import { ApprovalSteps, canActOn } from "@/components/employees/approval-steps";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import { errorMessage } from "@/components/employees/fields";
import {
  addOffboardingTask,
  cancelResignation,
  completeOffboarding,
  listResignations,
  setOffboarding,
  setOffboardingTaskStatus,
  startOffboarding,
  type ResignationRow,
} from "@/lib/api/employees";
import { reasonByKey } from "@/lib/api/employees-severance";
import { approveInboxItem, rejectInboxItem } from "@/lib/api/inbox";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
import { branchName, positionName } from "@/mocks/employees/labels";
import { fmtDate, fmtDateTime, idr, idrShort, num } from "@/lib/format";
import { day, today } from "@/mocks/dates";

type View = "requests" | "Ready to offboard" | "In progress" | "Completed" | "Cancelled";
const CATEGORIES = [
  "Interview",
  "Handover",
  "Assets",
  "Accounts",
  "Payroll",
  "BPJS",
  "Documents",
  "Other",
];

export const Route = createFileRoute("/_app/employees/offboarding")({
  validateSearch: (s: Record<string, unknown>): { open?: string } => ({
    open: typeof s.open === "string" ? s.open : undefined,
  }),
  component: Page,
});

const daysTo = (d: string) => Math.round((new Date(d).getTime() - today().getTime()) / 86_400_000);

function offState(r: ResignationRow): { label: string; tone: Tone } {
  if (r.status === "pending") return { label: "Waiting approval", tone: "warning" };
  if (r.status === "rejected") return { label: "Rejected", tone: "danger" };
  if (r.status === "cancelled") return { label: "Withdrawn", tone: "neutral" };
  const s = r.offboarding?.status;
  if (!s) return { label: "Offboarding not set", tone: "neutral" };
  if (s === "Cancelled") return { label: "Resignation withdrawn", tone: "neutral" };
  return { label: s, tone: s === "Completed" ? "success" : s === "In progress" ? "info" : "plum" };
}

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const scope = useScope();
  const session = useSession();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const canPay = session.can("payroll") || session.role.key === "super-admin";
  const { data, loading } = useApi(listResignations, []);
  const [resigning, setResigning] = useState(false);
  const rows = useMemo(() => (data ? scope.byEmployee(data) : undefined), [data, scope]);
  const pending = rows?.filter((r) => r.status === "pending") ?? [];
  const [view, setView] = useState<View>("requests");
  const selected = rows?.find((r) => r.id === search.open);
  const open = (id?: string) =>
    navigate({ to: "/employees/offboarding", search: { open: id }, replace: true });

  const approved = rows?.filter((r) => r.status === "approved") ?? [];
  const bucket = (s: View) =>
    s === "requests"
      ? pending
      : s === "Ready to offboard"
        ? approved.filter((r) => !r.offboarding || r.offboarding.status === "Ready to offboard")
        : s === "Cancelled"
          ? (rows ?? []).filter(
              (r) =>
                r.offboarding?.status === "Cancelled" ||
                r.status === "cancelled" ||
                r.status === "rejected",
            )
          : approved.filter((r) => r.offboarding?.status === s);
  const leaving30 = approved.filter(
    (r) =>
      r.offboarding?.status !== "Cancelled" && daysTo(r.lastDay) >= 0 && daysTo(r.lastDay) <= 30,
  ).length;
  const monthKey = day(0).slice(0, 7);
  const payable = approved
    .filter((r) => r.offboarding?.status !== "Cancelled" && r.lastDay.slice(0, 7) === monthKey)
    .reduce((s, r) => s + r.severance.net, 0);

  const columns: Column<ResignationRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => (
        <EmployeeCell
          employeeId={r.employeeId}
          sub={`${positionName(employeeById(r.employeeId)?.positionId)}, ${branchName(employeeById(r.employeeId)?.branchId)}`}
        />
      ),
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
      className: "min-w-[240px]",
    },
    {
      key: "last",
      header: "Last working day",
      cell: (r) => {
        const d = daysTo(r.lastDay);
        return (
          <div className="leading-tight">
            <p className="whitespace-nowrap">{fmtDate(r.lastDay)}</p>
            <p className="text-xs text-muted-foreground">
              {d > 0 ? `in ${d} days` : d === 0 ? "today" : `${-d} days ago`}
            </p>
          </div>
        );
      },
      sort: (r) => r.lastDay,
      csv: (r) => r.lastDay,
    },
    {
      key: "reason",
      header: "Reason",
      cell: (r) => <span className="text-sm">{reasonByKey(r.reasonKey).label}</span>,
      sort: (r) => r.reasonKey,
      csv: (r) => reasonByKey(r.reasonKey).label,
      hideOnMobile: true,
    },
    {
      key: "severance",
      header: "Severance estimate",
      align: "right",
      cell: (r) => (
        <span className="tabular">
          {canPay ? (r.severance.net ? idr(r.severance.net) : "None") : "Restricted"}
        </span>
      ),
      sort: (r) => r.severance.net,
      csv: (r) => (canPay ? r.severance.net : ""),
      hideOnMobile: true,
    },
    {
      key: "progress",
      header: "Checklist",
      cell: (r) => {
        const t = r.offboarding?.tasks ?? [];
        if (!t.length || r.offboarding?.status === "Cancelled")
          return <span className="text-muted-foreground">-</span>;
        const done = t.filter((x) => x.status === "Done").length;
        return (
          <div className="flex min-w-[120px] items-center gap-2">
            <Progress value={(done / t.length) * 100} className="h-1.5 flex-1" />
            <span className="text-xs text-muted-foreground tabular">
              {done}/{t.length}
            </span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <StatusBadge tone={offState(r).tone}>{offState(r).label}</StatusBadge>,
      sort: (r) => offState(r).label,
      csv: (r) => offState(r).label,
    },
  ];

  const reqColumns: Column<ResignationRow>[] = [
    columns[0]!,
    {
      key: "submitted",
      header: "Submitted",
      cell: (r) => <span className="whitespace-nowrap text-sm">{fmtDateTime(r.submittedAt)}</span>,
      sort: (r) => r.submittedAt,
    },
    columns[1]!,
    {
      key: "note",
      header: "Employee note",
      cell: (r) => (
        <span className="line-clamp-2 max-w-[260px] text-sm text-muted-foreground">
          {r.note || "-"}
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: "approval",
      header: "Approval",
      cell: (r) => {
        const cur = r.steps.find((s) => s.status === "waiting");
        return (
          <div className="leading-tight">
            <StatusBadge tone="warning">{`${r.steps.filter((s) => s.status === "approved").length} of ${r.steps.length} approved`}</StatusBadge>
            {cur ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                Waiting for {employeeById(cur.approverId)?.fullName}
              </p>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Offboarding"
        description="Resignations, exit checklists and PP 35/2021 severance for leavers."
        actions={
          canEdit ? (
            <Button
              variant="outline"
              className="border-danger/30 text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() => setResigning(true)}
            >
              <UserMinus /> Resign employee
            </Button>
          ) : null
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Resignation requests"
          value={num(pending.length)}
          icon={Inbox}
          tone={pending.length ? "warning" : "default"}
          foot="Waiting for approval"
        />
        <Metric
          label="Leaving in 30 days"
          value={num(leaving30)}
          icon={CalendarClock}
          foot="Approved resignations"
        />
        <Metric
          label="Offboarding in progress"
          value={num(bucket("In progress").length)}
          icon={ClipboardList}
          tone="brand"
          foot={`${bucket("Ready to offboard").length} ready to start`}
        />
        <Metric
          label="Severance this month"
          value={canPay ? idrShort(payable) : "Restricted"}
          icon={Wallet}
          foot="Net, for last days this month"
        />
      </div>
      <div className="mb-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "requests", label: "Requests", count: pending.length },
            {
              value: "Ready to offboard",
              label: "Ready",
              count: bucket("Ready to offboard").length,
            },
            { value: "In progress", label: "In progress", count: bucket("In progress").length },
            { value: "Completed", label: "Completed", count: bucket("Completed").length },
            {
              value: "Cancelled",
              label: "Withdrawn or rejected",
              count: bucket("Cancelled").length,
            },
          ]}
        />
      </div>
      <Panel flush>
        <DataTable
          key={view}
          rows={rows ? bucket(view) : undefined}
          loading={loading}
          columns={view === "requests" ? reqColumns : columns}
          rowKey={(r) => r.id}
          searchText={(r) =>
            `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId} ${r.number}`
          }
          searchPlaceholder="Search employee"
          onRowClick={(r) => open(r.id)}
          exportName="offboarding"
          initialSort={
            view === "Completed" || view === "Cancelled"
              ? { key: "last", dir: "desc" }
              : { key: "last", dir: "asc" }
          }
          emptyTitle={view === "requests" ? "No resignation requests waiting" : "Nobody here"}
          emptyDescription={
            view === "requests"
              ? "Resignations submitted through ESS appear here for approval."
              : "Resignations move through Ready, In progress and Completed."
          }
        />
      </Panel>
      <OffboardingSheet
        r={selected}
        onClose={() => open(undefined)}
        canEdit={canEdit}
        canPay={canPay}
      />
      <ResignDialog
        open={resigning}
        onOpenChange={setResigning}
        onDone={(id) => {
          setView("Ready to offboard");
          open(id);
        }}
      />
    </div>
  );
}

function OffboardingSheet({
  r,
  onClose,
  canEdit,
  canPay,
}: {
  r?: ResignationRow;
  onClose: () => void;
  canEdit: boolean;
  canPay: boolean;
}) {
  const session = useSession();
  const [decision, setDecision] = useState<"approve" | "reject" | "cancel" | null>(null);
  const setup = useMutation(setOffboarding);
  const start = useMutation(startOffboarding);
  const complete = useMutation(completeOffboarding);
  const status = useMutation(setOffboardingTaskStatus);
  const add = useMutation(addOffboardingTask);
  const cancel = useMutation(cancelResignation);
  const approve = useMutation(approveInboxItem);
  const reject = useMutation(rejectInboxItem);
  const e = employeeById(r?.employeeId);
  const off = r?.offboarding;
  const closed = !off || off.status === "Completed" || off.status === "Cancelled";
  const allDone = off ? off.tasks.every((t) => t.status === "Done") : false;
  const canAct = r
    ? r.status === "pending" &&
      canActOn(r.steps, session.employee.id, session.role.key === "super-admin")
    : false;
  const openAssignees = off
    ? new Set(off.tasks.filter((t) => t.status !== "Done").map((t) => t.assigneeId)).size
    : 0;

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Sheet open={!!r} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        {r && e ? (
          <>
            <SheetHeader className="border-b px-6 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle>Resignation</SheetTitle>
                <StatusBadge tone={offState(r).tone}>{offState(r).label}</StatusBadge>
              </div>
              <SheetDescription>
                {r.number}, submitted {fmtDateTime(r.submittedAt)} via{" "}
                {r.source === "ESS" ? "employee self-service" : "HR"}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 px-6 py-5">
              <EmployeeCell
                employee={e}
                sub={`${e.employeeId}, ${positionName(e.positionId)}, ${branchName(e.branchId)}`}
                size={40}
              />
              <DetailList
                items={[
                  { label: "Last working day", value: fmtDate(r.lastDay) },
                  { label: "Join date", value: fmtDate(e.joinDate) },
                  { label: "Reason", value: reasonByKey(r.reasonKey).label },
                  { label: "Final pay", value: r.payPeriod },
                  { label: "Employee note", value: r.note || "-" },
                  {
                    label: "Resignation letter",
                    value: (
                      <a
                        href={`/docs/resignation-letter/${r.id}`}
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" /> Open PDF
                      </a>
                    ),
                  },
                ]}
              />
              {canPay ? <SeveranceBreakdown result={r.severance} /> : null}
              {r.status === "pending" || r.steps.length > 1 ? (
                <div>
                  <p className="mb-3 text-sm font-semibold">Approval</p>
                  <ApprovalSteps
                    steps={r.steps}
                    submittedAt={r.submittedAt}
                    submittedById={r.source === "ESS" ? r.employeeId : undefined}
                  />
                </div>
              ) : null}
              {off && off.status !== "Cancelled" ? (
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-semibold">Offboarding checklist</p>
                    <span className="text-xs text-muted-foreground">
                      {off.tasks.filter((t) => t.status === "Done").length} of {off.tasks.length}{" "}
                      done
                    </span>
                  </div>
                  <Checklist
                    tasks={off.tasks}
                    categories={CATEGORIES}
                    newJoinerId={e.id}
                    locked={!canEdit || closed}
                    onStatus={async (taskId, s) => {
                      await status.run(r.id, taskId, s);
                    }}
                    onAdd={
                      canEdit
                        ? async (t) => {
                            await add.run(r.id, t);
                          }
                        : undefined
                    }
                  />
                </div>
              ) : r.status === "approved" && !off && canEdit ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-4">
                  <p className="text-sm text-muted-foreground">No offboarding checklist yet.</p>
                  <Button
                    size="sm"
                    onClick={() => act(() => setup.run(r.id), "Offboarding set up")}
                    disabled={setup.pending}
                  >
                    <ClipboardList /> Set up offboarding
                  </Button>
                </div>
              ) : null}
            </div>
            {canEdit || canAct ? (
              <div className="mt-auto flex flex-wrap justify-end gap-2 border-t px-6 py-3">
                {canEdit &&
                r.status !== "rejected" &&
                r.status !== "cancelled" &&
                off?.status !== "Completed" &&
                off?.status !== "Cancelled" ? (
                  <Button
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={() => setDecision("cancel")}
                  >
                    Cancel resignation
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
                {canEdit && off && !closed ? (
                  <Button
                    variant="outline"
                    disabled={!openAssignees}
                    onClick={() =>
                      toast.success(
                        `Reminder sent to ${openAssignees} ${openAssignees === 1 ? "person" : "people"} with open tasks`,
                      )
                    }
                  >
                    <BellRing /> Send reminder
                  </Button>
                ) : null}
                {canEdit && off?.status === "Ready to offboard" ? (
                  <Button
                    onClick={() => act(() => start.run(r.id), "Offboarding started")}
                    disabled={start.pending}
                  >
                    {start.pending ? <Loader2 className="animate-spin" /> : <Play />} Start
                    offboarding
                  </Button>
                ) : null}
                {canEdit && off?.status === "In progress" ? (
                  <Button
                    onClick={() => act(() => complete.run(r.id), "Offboarding completed")}
                    disabled={!allDone || complete.pending}
                    title={allDone ? undefined : "Finish every task first"}
                  >
                    {complete.pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}{" "}
                    Complete offboarding
                  </Button>
                ) : null}
              </div>
            ) : null}
            <DecisionDialog
              open={decision === "approve"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Approve resignation"
              description={`${e.fullName}, last working day ${fmtDate(r.lastDay)}. After final approval an offboarding checklist is created.`}
              confirmLabel="Approve"
              noteLabel="Note (optional)"
              onConfirm={(note) =>
                act(
                  () => approve.run(`emp-resign:${r.id}`, session.employee.id, note || undefined),
                  "Resignation approved",
                )
              }
            />
            <DecisionDialog
              open={decision === "reject"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Reject resignation"
              confirmLabel="Reject"
              destructive
              noteRequired
              noteLabel="Reason"
              onConfirm={(note) =>
                act(
                  () => reject.run(`emp-resign:${r.id}`, session.employee.id, note),
                  "Resignation rejected",
                )
              }
            />
            <DecisionDialog
              open={decision === "cancel"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Cancel this resignation?"
              description={`${e.fullName} stays employed and the offboarding checklist is closed.`}
              confirmLabel="Cancel resignation"
              destructive
              noteLabel="Reason (optional)"
              onConfirm={(note) => act(() => cancel.run(r.id, note), "Resignation cancelled")}
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
