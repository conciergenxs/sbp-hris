import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BellRing, CheckCircle2, Loader2, Play, Sparkles, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel, Segmented } from "@/components/app/page";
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
import { InlineProgress, RowActions } from "@/components/employees/ui";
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
import { fmtDate } from "@/lib/format";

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
  const [picked, setView] = useState<View | null>(null);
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
  const begin = useMutation(startOnboarding);
  const view: View = picked ?? (notSetUp?.length ? "Not set up" : "In progress");

  const doSetup = async (ids: string[]) => {
    try {
      const n = await setup.run(ids);
      toast.success(`Onboarding set up for ${n} employee${n === 1 ? "" : "s"}`);
      setView("Not started");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const joiner = (id: string) => employeeById(id);
  const columns: Column<OnboardingRow>[] = [
    {
      key: "employee",
      header: "New joiner",
      cell: (p) => <EmployeeCell employeeId={p.employeeId} />,
      sort: (p) => joiner(p.employeeId)?.fullName,
      csv: (p) => joiner(p.employeeId)?.fullName,
      className: "min-w-[200px]",
    },
    {
      key: "position",
      header: "Position",
      cell: (p) => (
        <span className="block max-w-[200px] truncate">
          {positionName(joiner(p.employeeId)?.positionId)}
        </span>
      ),
      sort: (p) => positionName(joiner(p.employeeId)?.positionId),
      hideOnMobile: true,
    },
    {
      key: "site",
      header: "Site",
      cell: (p) => (
        <span className="block max-w-[200px] truncate">
          {branchName(joiner(p.employeeId)?.branchId)}
        </span>
      ),
      sort: (p) => branchName(joiner(p.employeeId)?.branchId),
      hideOnMobile: true,
    },
    {
      key: "join",
      header: "Join date",
      align: "right",
      cell: (p) => (
        <span className="whitespace-nowrap">{fmtDate(joiner(p.employeeId)?.joinDate)}</span>
      ),
      sort: (p) => joiner(p.employeeId)?.joinDate,
    },
    {
      key: "progress",
      header: "Tasks done",
      cell: (p) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <InlineProgress
            value={p.tasks.filter((t) => t.status === "Done").length}
            total={p.tasks.length}
          />
          {p.overdue ? <StatusBadge tone="danger">{`${p.overdue} overdue`}</StatusBadge> : null}
        </span>
      ),
      sort: (p) => p.progress,
      csv: (p) => `${p.progress}%`,
    },
    ...(view === "Not started" && canEdit
      ? [
          {
            key: "act",
            header: "",
            align: "right" as const,
            cell: (p: OnboardingRow) => (
              <RowActions>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={begin.pending}
                  onClick={async () => {
                    try {
                      await begin.run(p.id);
                      toast.success(`Onboarding started for ${joiner(p.employeeId)?.fullName}`);
                    } catch (err) {
                      toast.error(errorMessage(err));
                    }
                  }}
                >
                  Start
                </Button>
              </RowActions>
            ),
          },
        ]
      : []),
  ];

  const nsCols: Column<Employee>[] = [
    {
      key: "employee",
      header: "New joiner",
      cell: (e) => <EmployeeCell employee={e} />,
      sort: (e) => e.fullName,
      csv: (e) => e.fullName,
      className: "min-w-[200px]",
    },
    {
      key: "position",
      header: "Position",
      cell: (e) => (
        <span className="block max-w-[200px] truncate">{positionName(e.positionId)}</span>
      ),
      sort: (e) => positionName(e.positionId),
      hideOnMobile: true,
    },
    {
      key: "site",
      header: "Site",
      cell: (e) => <span className="block max-w-[200px] truncate">{branchName(e.branchId)}</span>,
      sort: (e) => branchName(e.branchId),
      hideOnMobile: true,
    },
    {
      key: "join",
      header: "Join date",
      align: "right",
      cell: (e) => <span className="whitespace-nowrap">{fmtDate(e.joinDate)}</span>,
      sort: (e) => e.joinDate,
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (e) =>
        canEdit ? (
          <RowActions>
            <Button
              size="sm"
              variant="outline"
              onClick={() => doSetup([e.id])}
              disabled={setup.pending}
            >
              Set up onboarding
            </Button>
          </RowActions>
        ) : null,
    },
  ];

  const filtered = plans?.filter((p) => p.status === view);

  return (
    <div>
      <PageHeader
        title="Onboarding"
        description="Checklists for new joiners: documents, BPJS, ESS account, assets and orientation."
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
      <Segmented
        className="mb-4"
        value={view}
        onChange={setView}
        options={[
          ...(notSetUp?.length
            ? [{ value: "Not set up" as View, label: "To set up", count: notSetUp.length }]
            : []),
          { value: "Not started", label: "Not started", count: count("Not started") },
          { value: "In progress", label: "In progress", count: count("In progress") },
          { value: "Completed", label: "Completed", count: count("Completed") },
        ]}
      />
      <Panel flush>
        {view === "Not set up" ? (
          <DataTable
            key="ns"
            rows={notSetUp}
            loading={loading}
            columns={nsCols}
            rowKey={(e) => e.id}
            searchText={(e) => `${e.fullName} ${e.employeeId}`}
            searchPlaceholder="Search new joiners"
            selectable={canEdit}
            bulkActions={(sel, clear) => (
              <Button
                size="sm"
                disabled={setup.pending}
                onClick={async () => {
                  await doSetup(sel.map((e) => e.id));
                  clear();
                }}
              >
                Set up onboarding for {sel.length}
              </Button>
            )}
            emptyTitle="Every new joiner has an onboarding plan"
          />
        ) : (
          <DataTable
            key={view}
            rows={filtered}
            loading={loading}
            columns={columns}
            rowKey={(p) => p.id}
            searchText={(p) =>
              `${joiner(p.employeeId)?.fullName} ${joiner(p.employeeId)?.employeeId}`
            }
            searchPlaceholder="Search new joiners"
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
            <div className="grid min-w-0 grid-cols-1 gap-5 px-6 py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <EmployeeCell employee={e} size={36} />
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
