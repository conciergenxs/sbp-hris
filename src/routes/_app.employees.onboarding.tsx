import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlarmClock,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Play,
  Rocket,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Metric, PageHeader, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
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
import { errorMessage } from "@/components/employees/fields";
import {
  addOnboardingTask,
  completeOnboarding,
  listOnboarding,
  removeOnboardingTask,
  setOnboardingTaskStatus,
  setUpOnboarding,
  startOnboarding,
  type OnboardingRow,
} from "@/lib/api/employees";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { branchName, positionName } from "@/mocks/employees/labels";
import { fmtDate, fmtTenure, num } from "@/lib/format";
import { day } from "@/mocks/dates";

type View = "In progress" | "Not started" | "Completed" | "Not set up";
const CATEGORIES = ["Documents", "BPJS", "Accounts", "Assets", "Orientation", "Other"];

export const Route = createFileRoute("/_app/employees/onboarding")({
  validateSearch: (s: Record<string, unknown>): { open?: string } => ({
    open: typeof s.open === "string" ? s.open : undefined,
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const scope = useScope();
  const session = useSession();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(listOnboarding, []);
  const [view, setView] = useState<View>("In progress");
  const setup = useMutation(setUpOnboarding);

  const plans = useMemo(() => (data ? scope.byEmployee(data.plans) : undefined), [data, scope]);
  const notSetUp = useMemo(
    () => (data ? data.notSetUp.filter((e) => scope.visibleEmployee(e)) : undefined),
    [data, scope],
  );
  const selected = plans?.find((p) => p.id === search.open);
  const open = (id?: string) =>
    navigate({ to: "/employees/onboarding", search: { open: id }, replace: true });

  const count = (s: string) => plans?.filter((p) => p.status === s).length ?? 0;
  const completed30 =
    plans?.filter(
      (p) => p.status === "Completed" && p.completedAt && p.completedAt.slice(0, 10) >= day(-30),
    ).length ?? 0;
  const overdue = plans?.reduce((s, p) => s + p.overdue, 0) ?? 0;

  const doSetup = async (ids: string[]) => {
    try {
      const n = await setup.run(ids);
      toast.success(`Onboarding set up for ${n} employee${n === 1 ? "" : "s"}`);
      setView("Not started");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: Column<OnboardingRow>[] = [
    {
      key: "employee",
      header: "New joiner",
      cell: (p) => (
        <EmployeeCell
          employeeId={p.employeeId}
          sub={positionName(employeeById(p.employeeId)?.positionId)}
        />
      ),
      sort: (p) => employeeById(p.employeeId)?.fullName,
      csv: (p) => employeeById(p.employeeId)?.fullName,
      className: "min-w-[220px]",
    },
    {
      key: "site",
      header: "Site",
      cell: (p) => (
        <span className="text-sm">{branchName(employeeById(p.employeeId)?.branchId)}</span>
      ),
      sort: (p) => branchName(employeeById(p.employeeId)?.branchId),
      hideOnMobile: true,
    },
    {
      key: "join",
      header: "Join date",
      cell: (p) => (
        <span className="whitespace-nowrap">{fmtDate(employeeById(p.employeeId)?.joinDate)}</span>
      ),
      sort: (p) => employeeById(p.employeeId)?.joinDate,
    },
    {
      key: "progress",
      header: "Progress",
      cell: (p) => (
        <div className="flex min-w-[140px] items-center gap-2">
          <Progress value={p.progress} className="h-1.5 flex-1" />
          <span className="w-16 text-right text-xs text-muted-foreground tabular">
            {p.tasks.filter((t) => t.status === "Done").length} of {p.tasks.length}
          </span>
        </div>
      ),
      sort: (p) => p.progress,
      csv: (p) => `${p.progress}%`,
    },
    {
      key: "overdue",
      header: "Overdue",
      cell: (p) =>
        p.overdue ? (
          <StatusBadge tone="danger">{`${p.overdue} overdue`}</StatusBadge>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (p) => p.overdue,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (p) => (
        <StatusBadge
          tone={
            p.status === "Completed" ? "success" : p.status === "In progress" ? "info" : "neutral"
          }
        >
          {p.status}
        </StatusBadge>
      ),
      sort: (p) => p.status,
    },
  ];

  const nsCols: Column<Employee>[] = [
    {
      key: "employee",
      header: "New joiner",
      cell: (e) => <EmployeeCell employee={e} />,
      sort: (e) => e.fullName,
      csv: (e) => e.fullName,
    },
    {
      key: "site",
      header: "Site",
      cell: (e) => branchName(e.branchId),
      sort: (e) => branchName(e.branchId),
      hideOnMobile: true,
    },
    { key: "join", header: "Join date", cell: (e) => fmtDate(e.joinDate), sort: (e) => e.joinDate },
    {
      key: "tenure",
      header: "With us",
      cell: (e) => <span className="text-sm text-muted-foreground">{fmtTenure(e.joinDate)}</span>,
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (e) =>
        canEdit ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => doSetup([e.id])}
            disabled={setup.pending}
          >
            <ClipboardList /> Set up onboarding
          </Button>
        ) : null,
    },
  ];

  const filtered = plans?.filter((p) => p.status === view);

  return (
    <div>
      <PageHeader
        title="Onboarding"
        description="Checklists for new joiners: documents, BPJS registration, ESS account, asset handover and orientation."
        actions={
          canEdit ? (
            <Button asChild>
              <Link to="/employees/new">
                <UserPlus /> Add employee
              </Link>
            </Button>
          ) : null
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric label="In progress" value={num(count("In progress"))} icon={Rocket} tone="brand" />
        <Metric
          label="Not started"
          value={num(count("Not started"))}
          icon={Play}
          foot={
            notSetUp?.length
              ? `${notSetUp.length} joiners not set up yet`
              : "Every joiner has a plan"
          }
        />
        <Metric
          label="Completed in 30 days"
          value={num(completed30)}
          icon={CheckCircle2}
          tone="success"
        />
        <Metric
          label="Overdue tasks"
          value={num(overdue)}
          icon={AlarmClock}
          tone={overdue ? "danger" : "default"}
        />
      </div>
      <div className="mb-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "In progress", label: "In progress", count: count("In progress") },
            { value: "Not started", label: "Not started", count: count("Not started") },
            { value: "Completed", label: "Completed", count: count("Completed") },
            { value: "Not set up", label: "Not set up", count: notSetUp?.length ?? 0 },
          ]}
        />
      </div>
      <Panel flush>
        {view === "Not set up" ? (
          <DataTable
            key="ns"
            rows={notSetUp}
            loading={loading}
            columns={nsCols}
            rowKey={(e) => e.id}
            searchText={(e) => `${e.fullName} ${e.employeeId}`}
            selectable={canEdit}
            bulkActions={(sel, clear) => (
              <Button
                size="sm"
                variant="outline"
                disabled={setup.pending}
                onClick={async () => {
                  await doSetup(sel.map((e) => e.id));
                  clear();
                }}
              >
                <ClipboardList /> Set up onboarding
              </Button>
            )}
            emptyTitle="Every new joiner has an onboarding plan"
            emptyDescription="Employees who joined in the last 60 days without a plan show up here."
          />
        ) : (
          <DataTable
            key={view}
            rows={filtered}
            loading={loading}
            columns={columns}
            rowKey={(p) => p.id}
            searchText={(p) =>
              `${employeeById(p.employeeId)?.fullName} ${employeeById(p.employeeId)?.employeeId}`
            }
            searchPlaceholder="Search new joiner"
            onRowClick={(p) => open(p.id)}
            exportName="onboarding"
            initialSort={{ key: "join", dir: "desc" }}
            emptyTitle={
              view === "Completed"
                ? "No completed onboarding yet"
                : view === "Not started"
                  ? "Nothing waiting to start"
                  : "No onboarding in progress"
            }
            emptyDescription="Set up onboarding for new joiners from the Not set up tab."
          />
        )}
      </Panel>
      <OnboardingSheet plan={selected} onClose={() => open(undefined)} canEdit={canEdit} />
    </div>
  );
}

function OnboardingSheet({
  plan: p,
  onClose,
  canEdit,
}: {
  plan?: OnboardingRow;
  onClose: () => void;
  canEdit: boolean;
}) {
  const start = useMutation(startOnboarding);
  const complete = useMutation(completeOnboarding);
  const status = useMutation(setOnboardingTaskStatus);
  const add = useMutation(addOnboardingTask);
  const remove = useMutation(removeOnboardingTask);
  const e = employeeById(p?.employeeId);
  const allDone = p ? p.tasks.every((t) => t.status === "Done") : false;
  const assignees = p
    ? new Set(p.tasks.filter((t) => t.status !== "Done").map((t) => t.assigneeId)).size
    : 0;

  return (
    <Sheet open={!!p} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        {p && e ? (
          <>
            <SheetHeader className="border-b px-6 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle>Onboarding</SheetTitle>
                <StatusBadge
                  tone={
                    p.status === "Completed"
                      ? "success"
                      : p.status === "In progress"
                        ? "info"
                        : "neutral"
                  }
                >
                  {p.status}
                </StatusBadge>
              </div>
              <SheetDescription>
                Joined {fmtDate(e.joinDate)} at {branchName(e.branchId)}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 px-6 py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <EmployeeCell
                  employee={e}
                  sub={`${e.employeeId}, ${positionName(e.positionId)}`}
                  size={40}
                />
                <div className="w-full max-w-[220px]">
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>{p.progress}% complete</span>
                    <span>
                      {p.tasks.filter((t) => t.status === "Done").length} of {p.tasks.length} tasks
                    </span>
                  </div>
                  <Progress value={p.progress} className="h-2" />
                </div>
              </div>
              {p.status === "Completed" ? (
                <div className="flex items-center gap-2 rounded-lg border border-success/20 bg-success-soft px-3 py-2.5 text-sm text-success">
                  <Sparkles className="h-4 w-4" /> Completed on {fmtDate(p.completedAt)}.
                </div>
              ) : null}
              <Checklist
                tasks={p.tasks}
                categories={CATEGORIES}
                newJoinerId={e.id}
                locked={!canEdit || p.status === "Completed"}
                canRemove={canEdit && p.status === "Not started"}
                onStatus={async (taskId, s) => {
                  await status.run(p.id, taskId, s);
                }}
                onRemove={async (taskId) => {
                  await remove.run(p.id, taskId);
                }}
                onAdd={
                  canEdit
                    ? async (t) => {
                        await add.run(p.id, t);
                      }
                    : undefined
                }
              />
            </div>
            {canEdit && p.status !== "Completed" ? (
              <div className="mt-auto flex flex-wrap justify-end gap-2 border-t px-6 py-3">
                <Button
                  variant="outline"
                  onClick={() =>
                    toast.success(
                      `Reminder sent to ${assignees} ${assignees === 1 ? "person" : "people"} with open tasks`,
                    )
                  }
                  disabled={!assignees}
                >
                  <BellRing /> Send reminder
                </Button>
                {p.status === "Not started" ? (
                  <Button
                    disabled={start.pending}
                    onClick={async () => {
                      try {
                        await start.run(p.id);
                        toast.success("Onboarding started");
                      } catch (err) {
                        toast.error(errorMessage(err));
                      }
                    }}
                  >
                    {start.pending ? <Loader2 className="animate-spin" /> : <Play />} Start
                    onboarding
                  </Button>
                ) : (
                  <Button
                    disabled={!allDone || complete.pending}
                    title={allDone ? undefined : "Finish every task first"}
                    onClick={async () => {
                      try {
                        await complete.run(p.id);
                        toast.success("Onboarding completed");
                      } catch (err) {
                        toast.error(errorMessage(err));
                      }
                    }}
                  >
                    {complete.pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}{" "}
                    Complete onboarding
                  </Button>
                )}
              </div>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
