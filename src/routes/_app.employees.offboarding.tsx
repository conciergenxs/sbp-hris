/**
 * Offboarding (Talenta: Employees > Offboarding). A resignation recorded by HR,
 * or one an employee submitted from ESS that their approval line approved,
 * lands here. HR reviews the to-do list, starts offboarding, the PICs finish
 * their tasks, and HR completes it. Final pay under PP 35/2021 is SBP's extra.
 */
import { SheetActions } from "@/components/app/sheet-actions";
import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FileText,
  Loader2,
  MoreHorizontal,
  Package,
  Play,
  Send,
  Settings2,
  Star,
  UserMinus,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checklist } from "@/components/employees/checklist";
import { InlineProgress, RowActions } from "@/components/employees/ui";
import { ResignDialog } from "@/components/employees/resign-dialog";
import { SeveranceBreakdown } from "@/components/employees/severance-breakdown";
import { ApprovalSteps, canActOn } from "@/components/employees/approval-steps";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import { errorMessage } from "@/components/employees/fields";
import {
  addOffboardingTask,
  cancelResignation,
  listResignations,
  setOffboarding,
  setOffboardingTaskStatus,
  startOffboarding,
  type ResignationRow,
} from "@/lib/api/employees";
import {
  assetsFor,
  exitInterviewFor,
  finishOffboarding,
  finishOffboardings,
  openFinanceFor,
  removeOffboardingTask,
  sendExitInterview,
  startOffboardings,
} from "@/lib/api/employees-offboarding";
import { reasonByKey } from "@/lib/api/employees-severance";
import { approveInboxItem, rejectInboxItem } from "@/lib/api/inbox";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { positionName } from "@/mocks/employees/labels";
import { entityById } from "@/mocks/data/company";
import { fmtDate, fmtDateTime, fmtTenure, idr, num } from "@/lib/format";
import { today } from "@/mocks/dates";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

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
  validateSearch: (s: Record<string, unknown>): { open?: string; employee?: string } => ({
    open: typeof s.open === "string" ? s.open : undefined,
    /** Opens that employee's latest resignation (from the directory). */
    employee: typeof s.employee === "string" ? s.employee : undefined,
  }),
  component: Page,
});

const daysTo = (d: string) => Math.round((new Date(d).getTime() - today().getTime()) / 86_400_000);
const relative = (d: string) => {
  const n = daysTo(d);
  return n === 0 ? "today" : n > 0 ? `in ${n} ${n === 1 ? "day" : "days"}` : `${-n} days ago`;
};

function offState(r: ResignationRow): { label: string; tone: Tone } {
  if (r.status === "pending") return { label: "Waiting for approval", tone: "warning" };
  if (r.status === "rejected") return { label: "Rejected", tone: "danger" };
  if (r.status === "cancelled") return { label: "Withdrawn", tone: "neutral" };
  const s = r.offboarding?.status;
  if (!s) return { label: "Not set up", tone: "neutral" };
  if (s === "Cancelled") return { label: "Resignation cancelled", tone: "neutral" };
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
  const [finishing, setFinishing] = useState<ResignationRow[] | null>(null);
  const [cancelling, setCancelling] = useState<ResignationRow | null>(null);
  const rows = useMemo(() => (data ? scope.byEmployee(data) : undefined), [data, scope]);
  const pending = rows?.filter((r) => r.status === "pending") ?? [];
  const [picked, setView] = useState<View | null>(null);
  const selected =
    rows?.find((r) => r.id === search.open) ??
    (search.employee
      ? rows
          ?.filter((r) => r.employeeId === search.employee && r.status !== "cancelled")
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0]
      : undefined);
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
  const view: View = picked ?? (pending.length ? "requests" : "Ready to offboard");
  const startOne = useMutation(startOffboarding);
  const setUp = useMutation(setOffboarding);
  const startMany = useMutation(startOffboardings);
  const finishMany = useMutation(finishOffboardings);
  const finishOne = useMutation(finishOffboarding);
  const cancelOne = useMutation(cancelResignation);
  const emp = (id: string) => employeeById(id);
  /** Ready or in-progress offboarding can still be called off: the employee stays. */
  const cancellable = (r: ResignationRow) =>
    canEdit &&
    (r.offboarding?.status === "Ready to offboard" || r.offboarding?.status === "In progress");

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const columns: Column<ResignationRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => emp(r.employeeId)?.fullName,
      csv: (r) => emp(r.employeeId)?.fullName,
      className: "max-w-[230px]",
    },
    {
      key: "last",
      header: "Last day",
      cell: (r) => {
        const d = daysTo(r.lastDay);
        return (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            {fmtDate(r.lastDay)}
            {view !== "Completed" && view !== "Cancelled" && d >= -7 && d <= 30 ? (
              <span className={cn(d <= 7 && d >= 0 ? "text-danger" : "text-muted-foreground")}>
                {relative(r.lastDay)}
              </span>
            ) : null}
          </span>
        );
      },
      sort: (r) => r.lastDay,
      csv: (r) => r.lastDay,
    },
    {
      key: "reason",
      header: "Reason",
      cell: (r) => (
        <span className="block max-w-[200px] truncate">{reasonByKey(r.reasonKey).label}</span>
      ),
      sort: (r) => r.reasonKey,
      csv: (r) => reasonByKey(r.reasonKey).label,
      hideOnMobile: true,
    },
  ];

  const approvalCol: Column<ResignationRow> = {
    key: "approval",
    header: "Approval",
    cell: (r) => {
      const cur = r.steps.find((s) => s.status === "waiting");
      return (
        <span className="block max-w-[220px] truncate text-muted-foreground">
          {cur ? `Waiting for ${emp(cur.approverId)?.fullName ?? "approver"}` : "-"}
        </span>
      );
    },
    hideOnMobile: true,
  };
  const checklistCol: Column<ResignationRow> = {
    key: "progress",
    header: "To-do list",
    cell: (r) => {
      const t = r.offboarding?.tasks ?? [];
      if (!t.length) return <span className="text-muted-foreground">Not set up</span>;
      return (
        <InlineProgress value={t.filter((x) => x.status === "Done").length} total={t.length} />
      );
    },
  };
  const payCol: Column<ResignationRow> = {
    key: "pay",
    header: "Final pay",
    cell: (r) => (
      <span className="whitespace-nowrap tabular">
        {r.severance.net ? idr(r.severance.net) : <span className="text-muted-foreground">-</span>}
      </span>
    ),
    sort: (r) => r.severance.net,
    csv: (r) => r.severance.net,
    hideOnMobile: true,
  };
  const statusCol: Column<ResignationRow> = {
    key: "status",
    header: "Status",
    cell: (r) => <StatusBadge tone={offState(r).tone}>{offState(r).label}</StatusBadge>,
    sort: (r) => offState(r).label,
    csv: (r) => offState(r).label,
  };
  /** What can be done on a row next; the row itself opens the details. */
  const nextSteps = (r: ResignationRow) => {
    const off = r.offboarding;
    const name = emp(r.employeeId)?.fullName;
    const steps: { label: string; icon: ReactNode; onSelect: () => void }[] = [];
    if (
      view === "requests" &&
      canActOn(r.steps, session.employee.id, session.role.key === "super-admin")
    )
      steps.push({ label: "Review request", icon: <ClipboardList />, onSelect: () => open(r.id) });
    else if (canEdit && view === "Ready to offboard" && !off)
      steps.push({
        label: "Set up offboarding",
        icon: <Settings2 />,
        onSelect: () => run(() => setUp.run(r.id), "Offboarding set up"),
      });
    else if (canEdit && off?.status === "Ready to offboard")
      steps.push({
        label: "Start offboarding",
        icon: <Play />,
        onSelect: () => run(() => startOne.run(r.id), `Offboarding started for ${name}`),
      });
    else if (canEdit && off?.status === "In progress")
      steps.push({
        label: "Complete offboarding",
        icon: <CheckCircle2 />,
        onSelect: () => setFinishing([r]),
      });
    return steps;
  };
  const actionCol: Column<ResignationRow> = {
    key: "act",
    header: "",
    align: "right",
    className: "w-px",
    cell: (r) => {
      const steps = nextSteps(r);
      if (!steps.length) return null;
      return (
        <RowActions>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="h-8 gap-1">
                Action <ChevronDown className="-mr-0.5 opacity-80" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {steps.map((st) => (
                <DropdownMenuItem key={st.label} onClick={st.onSelect}>
                  {st.icon} {st.label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => open(r.id)}>
                <FileText /> View details
              </DropdownMenuItem>
              {cancellable(r) ? (
                <DropdownMenuItem className="text-danger" onClick={() => setCancelling(r)}>
                  <X /> Cancel offboarding
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </RowActions>
      );
    },
  };
  // The main bulk step per view; cancelling sits next to it for a single row.
  const bulkMain = (sel: ResignationRow[], clear: () => void) =>
    view === "Ready to offboard" ? (
      <Button
        size="sm"
        disabled={startMany.pending}
        onClick={async () => {
          try {
            const n = await startMany.run(sel.filter((r) => r.offboarding).map((r) => r.id));
            toast.success(`Offboarding started for ${num(n)} employees`);
            clear();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      >
        <Play /> Start offboarding
      </Button>
    ) : (
      <Button size="sm" onClick={() => setFinishing(sel)}>
        <CheckCircle2 /> Complete offboarding
      </Button>
    );

  // Only views where a row can have a next step get the Action column.
  const hasActions = (rows ? bucket(view) : []).some((r) => nextSteps(r).length > 0);

  const act = hasActions ? [actionCol] : [];
  const viewColumns =
    view === "requests"
      ? [...columns, approvalCol, ...act]
      : view === "Cancelled"
        ? [...columns, statusCol]
        : [...columns, checklistCol, ...(canPay ? [payCol] : []), ...act];
  const bulkable = canEdit && (view === "Ready to offboard" || view === "In progress");

  // The view tabs sit in the table toolbar, with search and Filter on the right.
  const tabs = (
    <Segmented
      value={view}
      onChange={setView}
      options={[
        { value: "requests", label: "Requests", count: pending.length },
        {
          value: "Ready to offboard",
          label: "Ready to offboard",
          count: bucket("Ready to offboard").length,
        },
        { value: "In progress", label: "In progress", count: bucket("In progress").length },
        { value: "Completed", label: "Completed", count: bucket("Completed").length },
        { value: "Cancelled", label: "Cancelled", count: bucket("Cancelled").length },
      ]}
    />
  );

  return (
    <div>
      <PageHeader
        title="Offboarding"
        actions={
          canEdit ? (
            <Button onClick={() => setResigning(true)}>
              <UserMinus /> Record resignation
            </Button>
          ) : null
        }
      />
      <DataTable
        layout="detached"
        toolbarStart={tabs}
        key={view}
        rows={rows ? bucket(view) : undefined}
        loading={loading}
        columns={viewColumns}
        rowKey={(r) => r.id}
        searchText={(r) =>
          `${emp(r.employeeId)?.fullName} ${emp(r.employeeId)?.employeeId} ${r.number}`
        }
        searchPlaceholder="Search employees"
        onRowClick={(r) => open(r.id)}
        selectable={bulkable}
        bulkActions={
          bulkable
            ? (sel, clear) => (
                <>
                  {bulkMain(sel, clear)}
                  {sel.length === 1 && cancellable(sel[0]!) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-danger hover:text-danger"
                      onClick={() => {
                        setCancelling(sel[0]!);
                        clear();
                      }}
                    >
                      <X /> Cancel offboarding
                    </Button>
                  ) : null}
                </>
              )
            : undefined
        }
        initialSort={
          view === "Completed" || view === "Cancelled"
            ? { key: "last", dir: "desc" }
            : { key: "last", dir: "asc" }
        }
        emptyTitle={
          view === "requests"
            ? "No resignation requests waiting"
            : view === "Ready to offboard"
              ? "Nobody is waiting to start offboarding"
              : "No resignations here"
        }
      />

      <OffboardingSheet
        r={selected}
        onClose={() => open(undefined)}
        canEdit={canEdit}
        canPay={canPay}
        onComplete={(r) => setFinishing([r])}
      />
      <ResignDialog
        open={resigning}
        onOpenChange={setResigning}
        onDone={(id) => {
          setView("Ready to offboard");
          open(id);
        }}
      />

      <DecisionDialog
        open={!!cancelling}
        onOpenChange={(v) => !v && setCancelling(null)}
        title="Cancel this offboarding?"
        description={
          cancelling
            ? `${emp(cancelling.employeeId)?.fullName} stays employed, keeps access, and the to-do list is closed.`
            : ""
        }
        confirmLabel="Cancel offboarding"
        destructive
        noteLabel="Reason (optional)"
        onConfirm={async (n) => {
          if (cancelling) await run(() => cancelOne.run(cancelling.id, n), "Offboarding cancelled");
        }}
      />
      <AlertDialog open={!!finishing} onOpenChange={(v) => !v && setFinishing(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {finishing?.length === 1
                ? `Complete offboarding for ${emp(finishing[0]!.employeeId)?.fullName}?`
                : `Complete offboarding for ${finishing?.length} employees?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {(() => {
                const openTasks = (finishing ?? []).reduce(
                  (s, r) =>
                    s + (r.offboarding?.tasks.filter((t) => t.status !== "Done").length ?? 0),
                  0,
                );
                return openTasks
                  ? `This is final. ${openTasks} open ${openTasks === 1 ? "task is" : "tasks are"} marked done and ESS access is closed.`
                  : "This is final. Every task is done and ESS access is closed.";
              })()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not yet</AlertDialogCancel>
            <AlertDialogAction
              disabled={finishOne.pending || finishMany.pending}
              onClick={async (ev) => {
                ev.preventDefault();
                if (!finishing) return;
                try {
                  if (finishing.length === 1) await finishOne.run(finishing[0]!.id);
                  else await finishMany.run(finishing.map((r) => r.id));
                  toast.success(
                    finishing.length === 1
                      ? "Offboarding completed"
                      : `${finishing.length} offboardings completed`,
                  );
                  setFinishing(null);
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              }}
            >
              Complete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2.5 flex min-h-6 items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{titleNode(title)}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn(wide && "col-span-2")}>
      <dt className="text-[12px] text-muted-foreground">{titleNode(label)}</dt>
      <dd className="mt-0.5 text-sm leading-snug">{children}</dd>
    </div>
  );
}

function OffboardingSheet({
  r,
  onClose,
  canEdit,
  canPay,
  onComplete,
}: {
  r?: ResignationRow;
  onClose: () => void;
  canEdit: boolean;
  canPay: boolean;
  onComplete: (r: ResignationRow) => void;
}) {
  const session = useSession();
  const [decision, setDecision] = useState<"reject" | "cancel" | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const setup = useMutation(setOffboarding);
  const start = useMutation(startOffboarding);
  const status = useMutation(setOffboardingTaskStatus);
  const add = useMutation(addOffboardingTask);
  const remove = useMutation(removeOffboardingTask);
  const cancel = useMutation(cancelResignation);
  const approve = useMutation(approveInboxItem);
  const reject = useMutation(rejectInboxItem);
  const sendForm = useMutation(sendExitInterview);
  const e = employeeById(r?.employeeId);
  const off = r?.offboarding;
  const closed = !off || off.status === "Completed" || off.status === "Cancelled";
  const canAct = r
    ? r.status === "pending" &&
      canActOn(r.steps, session.employee.id, session.role.key === "super-admin")
    : false;
  const cancellable =
    !!r &&
    canEdit &&
    r.status !== "rejected" &&
    r.status !== "cancelled" &&
    off?.status !== "Completed" &&
    off?.status !== "Cancelled";

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const banner = !r
    ? null
    : r.status === "pending"
      ? canAct
        ? {
            tone: "action",
            text: `Your approval is needed. After the last approval, ${e?.firstName} moves to Ready to offboard.`,
          }
        : {
            tone: "wait",
            text: `Waiting for ${employeeById(r.steps.find((s) => s.status === "waiting")?.approverId)?.fullName ?? "the approver"}.`,
          }
      : r.status === "rejected"
        ? { tone: "off", text: "Rejected. The employee stays." }
        : r.status === "cancelled" || off?.status === "Cancelled"
          ? { tone: "off", text: "Resignation cancelled. The employee stays and keeps access." }
          : !off
            ? { tone: "wait", text: "No offboarding yet. Set it up to create the to-do list." }
            : off.status === "Ready to offboard"
              ? {
                  tone: "action",
                  text: "Check the to-do list and PICs, then start offboarding so they're notified.",
                }
              : off.status === "In progress"
                ? {
                    tone: "info",
                    text: `${off.tasks.filter((t) => t.status === "Done").length} of ${off.tasks.length} tasks done. Last day ${relative(r.lastDay)}.`,
                  }
                : { tone: "done", text: `Completed on ${fmtDate(off.completedAt)}.` };

  const picOpen = useMemo(() => {
    const m = new Map<string, number>();
    off?.tasks
      .filter((t) => t.status !== "Done")
      .forEach((t) => {
        m.set(t.assigneeId, (m.get(t.assigneeId) ?? 0) + 1);
      });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [off]);

  return (
    <Sheet open={!!r} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        {r && e && banner ? (
          <>
            <SheetHeader className="relative space-y-3 border-b px-6 pb-4 pt-5 text-left">
              <div className="flex items-center gap-3 pr-16">
                <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={44} />
                <div className="min-w-0 flex-1">
                  <SheetTitle className="truncate text-lg">
                    <Link
                      to="/employees/$employeeId"
                      params={{ employeeId: e.id }}
                      className="hover:text-primary"
                    >
                      {e.fullName}
                    </Link>
                  </SheetTitle>
                  <SheetDescription className="truncate">
                    {e.employeeId}, {positionName(e.positionId)},{" "}
                    {entityById(e.entityId)?.legalName}
                  </SheetDescription>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={offState(r).tone}>{offState(r).label}</StatusBadge>
                <StatusBadge tone="neutral">
                  {r.source === "ESS" ? "Submitted from ESS" : "Recorded by HR"}
                </StatusBadge>
                <span className="text-[13px] text-muted-foreground tabular">{r.number}</span>
              </div>
              <div className="absolute right-14 top-4">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="More">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem asChild>
                      <Link to="/employees/$employeeId" params={{ employeeId: e.id }}>
                        <UserRound /> Open profile
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a href={`/docs/resignation-letter/${r.id}`}>
                        <FileText /> Resignation letter
                      </a>
                    </DropdownMenuItem>
                    {cancellable ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-danger"
                          onClick={() => setDecision("cancel")}
                        >
                          <X /> Cancel resignation
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <div
                className={cn(
                  "flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-sm",
                  banner.tone === "action" && "bg-magenta-soft/70",
                  banner.tone === "wait" && "bg-warning-soft",
                  banner.tone === "info" && "bg-info-soft",
                  banner.tone === "done" && "bg-success-soft",
                  banner.tone === "off" && "bg-muted text-muted-foreground",
                )}
              >
                {banner.tone === "done" ? (
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                ) : (
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 opacity-70" />
                )}
                <span>{banner.text}</span>
              </div>

              <Section title="Resignation">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                  <Fact label="Last working date">
                    {fmtDate(r.lastDay)}{" "}
                    <span className="text-muted-foreground">({relative(r.lastDay)})</span>
                  </Fact>
                  <Fact label="Joined">
                    {fmtDate(e.joinDate)}{" "}
                    <span className="text-muted-foreground">
                      ({fmtTenure(e.joinDate, r.lastDay)})
                    </span>
                  </Fact>
                  <Fact label="Reason">{reasonByKey(r.reasonKey).label}</Fact>
                  <Fact label="Final pay">{r.payPeriod}</Fact>
                  {r.note ? (
                    <Fact label={r.source === "ESS" ? "Employee's note" : "Note"} wide>
                      {r.note}
                    </Fact>
                  ) : null}
                </dl>
              </Section>

              {canPay ? (
                <SeveranceBreakdown result={r.severance} title="Final pay estimate" />
              ) : null}

              {off && off.status !== "Cancelled" ? (
                <Section
                  title="To-do list"
                  aside={
                    <span className="text-[13px] text-muted-foreground">
                      {off.tasks.filter((t) => t.status === "Done").length} of {off.tasks.length}{" "}
                      done
                    </span>
                  }
                >
                  {picOpen.length && !closed ? (
                    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 px-3 py-2.5">
                      <span className="text-[13px] text-muted-foreground">Open by PIC</span>
                      {picOpen.map(([id, n]) => {
                        const p = employeeById(id);
                        return p ? (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1.5 rounded-full border bg-card py-0.5 pl-0.5 pr-2 text-[13px]"
                          >
                            <PersonAvatar id={p.id} name={p.fullName} hue={p.avatarHue} size={20} />
                            {p.firstName}
                            <span className="text-muted-foreground tabular">{n}</span>
                          </span>
                        ) : null;
                      })}
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() =>
                            toast.success(
                              `Reminder sent to ${picOpen.length} ${picOpen.length === 1 ? "person" : "people"} with open tasks`,
                            )
                          }
                          className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline"
                        >
                          <BellRing className="h-3.5 w-3.5" /> Send Reminder
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  <Checklist
                    tasks={off.tasks}
                    categories={CATEGORIES}
                    newJoinerId={e.id}
                    locked={!canEdit || closed}
                    canRemove={canEdit && !closed}
                    onStatus={async (taskId, s) => {
                      await status.run(r.id, taskId, s);
                    }}
                    onRemove={
                      canEdit && !closed
                        ? async (taskId) => {
                            await remove.run(r.id, taskId);
                          }
                        : undefined
                    }
                    onAdd={
                      canEdit && !closed
                        ? async (t) => {
                            await add.run(r.id, t);
                          }
                        : undefined
                    }
                  />
                </Section>
              ) : null}

              {r.status === "approved" && off?.status !== "Cancelled" ? (
                <AssetsAndLoans employee={e} r={r} />
              ) : null}

              {r.status === "approved" && off?.status !== "Cancelled" ? (
                <ExitInterview
                  employee={e}
                  onSend={() =>
                    act(() => sendForm.run(e.id), `Exit interview link sent to ${e.email}`)
                  }
                />
              ) : null}

              {r.source === "ESS" ? (
                <Section title="Approval">
                  <ApprovalSteps
                    steps={r.steps}
                    submittedAt={r.submittedAt}
                    submittedById={r.employeeId}
                    me={session.employee.id}
                  />
                </Section>
              ) : null}
            </div>

            {canAct ? (
              <SheetActions
                note={
                  noteOpen ? (
                    <Textarea
                      autoFocus
                      rows={2}
                      value={note}
                      onChange={(ev) => setNote(ev.target.value)}
                      placeholder="Note for the next approver and HR (optional)"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setNoteOpen(true)}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Add a Note
                    </button>
                  )
                }
              >
                <Button
                  variant="outline"
                  className="text-danger hover:text-danger"
                  onClick={() => setDecision("reject")}
                >
                  <X /> Reject
                </Button>
                <Button
                  disabled={approve.pending}
                  onClick={() =>
                    act(async () => {
                      await approve.run(
                        `emp-resign:${r.id}`,
                        session.employee.id,
                        note.trim() || undefined,
                      );
                      setNote("");
                      setNoteOpen(false);
                    }, "Resignation approved")
                  }
                >
                  <Check /> Approve
                </Button>
              </SheetActions>
            ) : canEdit &&
              r.status === "approved" &&
              off?.status !== "Cancelled" &&
              off?.status !== "Completed" ? (
              <SheetActions>
                {!off ? (
                  <Button
                    onClick={() => act(() => setup.run(r.id), "Offboarding set up")}
                    disabled={setup.pending}
                  >
                    <ClipboardList /> Set up offboarding
                  </Button>
                ) : off.status === "Ready to offboard" ? (
                  <Button
                    onClick={() =>
                      act(() => start.run(r.id), "Offboarding started. PICs are notified.")
                    }
                    disabled={start.pending}
                  >
                    {start.pending ? <Loader2 className="animate-spin" /> : <Play />} Start
                    offboarding
                  </Button>
                ) : (
                  <Button onClick={() => onComplete(r)}>
                    <CheckCircle2 /> Complete offboarding
                  </Button>
                )}
              </SheetActions>
            ) : null}

            <DecisionDialog
              open={decision === "reject"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Reject resignation"
              description={`${e.fullName} stays employed. They see the reason in ESS.`}
              confirmLabel="Reject"
              destructive
              noteRequired
              noteLabel="Reason"
              onConfirm={(n) =>
                act(
                  () => reject.run(`emp-resign:${r.id}`, session.employee.id, n),
                  "Resignation rejected",
                )
              }
            />
            <DecisionDialog
              open={decision === "cancel"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Cancel this resignation?"
              description={`${e.fullName} stays employed and the to-do list is closed.`}
              confirmLabel="Cancel resignation"
              destructive
              noteLabel="Reason (optional)"
              onConfirm={(n) => act(() => cancel.run(r.id, n), "Resignation cancelled")}
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function AssetsAndLoans({ employee: e, r }: { employee: Employee; r: ResignationRow }) {
  const assets = assetsFor(e, r);
  const fin = openFinanceFor(e.id);
  const out = assets.filter((a) => a.status === "With employee").length;
  return (
    <Section title="Assets and loans">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-3.5">
          <p className="flex items-center gap-2 text-[13px] font-medium">
            <Package className="h-4 w-4 text-muted-foreground" /> Company assets
            <span className="ml-auto text-[12px] font-normal text-muted-foreground">
              {out ? `${out} to return` : "All returned"}
            </span>
          </p>
          <ul className="mt-2.5 space-y-2 text-sm">
            {assets.map((a) => (
              <li key={a.code + a.name} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{a.name}</span>
                  <span className="block text-[12px] text-muted-foreground tabular">{a.code}</span>
                </span>
                <StatusBadge tone={a.status === "Returned" ? "success" : "warning"}>
                  {a.status === "Returned" ? "Returned" : "To return"}
                </StatusBadge>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border p-3.5">
          <p className="flex items-center gap-2 text-[13px] font-medium">
            <Wallet className="h-4 w-4 text-muted-foreground" /> Loans
          </p>
          {fin.loans.length ? (
            <>
              <ul className="mt-2.5 space-y-2 text-sm">
                {fin.loans.map((l) => (
                  <li key={l.code} className="flex items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{l.policy}</span>
                      <span className="block text-[12px] text-muted-foreground">
                        {l.code}, {idr(l.monthly)} a month
                      </span>
                    </span>
                    <span className="whitespace-nowrap tabular">{idr(l.remaining)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t pt-2.5 text-[12px] text-muted-foreground">
                {idr(fin.total)} still open. It is deducted from the final pay unless paid off
                before the last day.
              </p>
            </>
          ) : (
            <p className="mt-2.5 text-sm text-muted-foreground">
              No open loan. Nothing to deduct from the final pay.
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}

function ExitInterview({ employee: e, onSend }: { employee: Employee; onSend: () => void }) {
  const x = exitInterviewFor(e.id);
  if (!x) return null;
  const s = x.submission;
  const q = (id: string) => x.form.questions.find((qq) => qq.id === id)?.text ?? id;
  return (
    <Section title="Exit interview">
      {s ? (
        <div className="rounded-lg border p-3.5 text-sm">
          <p className="text-[12px] text-muted-foreground">Answered {fmtDateTime(s.submittedAt)}</p>
          <dl className="mt-2.5 grid gap-3 sm:grid-cols-2">
            <Fact label={q("q1")}>{String(s.answers.q1 ?? "-")}</Fact>
            <Fact label={q("q2")}>
              <span className="inline-flex items-center gap-0.5">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star
                    key={i}
                    className={cn(
                      "h-3.5 w-3.5",
                      i < Number(s.answers.q2 ?? 0) ? "fill-amber text-amber" : "text-border",
                    )}
                  />
                ))}
                <span className="ml-1 text-muted-foreground tabular">{String(s.answers.q2)}/5</span>
              </span>
            </Fact>
            <Fact label={q("q3")}>{String(s.answers.q3 ?? "-")}</Fact>
            {s.answers.q4 ? (
              <Fact label={q("q4")} wide>
                {String(s.answers.q4)}
              </Fact>
            ) : null}
          </dl>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-3.5 py-3 text-sm">
          <span className="min-w-0 flex-1 text-muted-foreground">
            Not answered yet. {e.firstName} gets the form in ESS during their last two weeks.
          </span>
          <Button size="sm" variant="outline" onClick={onSend}>
            <Send /> Send the link now
          </Button>
        </div>
      )}
    </Section>
  );
}
