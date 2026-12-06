import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, ChevronDown, ChevronRight, ListTree, Plus, Rows3, Target, X } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtRelative, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { departmentById, departments, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  fmtGoalValue,
  GOAL_LEVEL_LABEL,
  HEALTH_RULE,
  listGoalRequests,
  listGoals,
  type GoalRequestRow,
  type GoalRow,
} from "@/lib/api/performance";
import {
  EmptyState,
  LoadingBlock,
  Metric,
  PageHeader,
  Panel,
  Segmented,
} from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AchievementBar,
  EmployeePicker,
  InfoTip,
  usePerfScope,
} from "@/components/performance/common";
import {
  DecideDialog,
  DirectionIcon,
  GoalSheet,
  GoalStatusBadge,
  goalStatusLabel,
  LevelChip,
  NewGoalDialog,
} from "@/components/performance/goal-dialogs";

export const Route = createFileRoute("/_app/performance/goals")({
  validateSearch: (s: Record<string, unknown>): { goal?: string } =>
    typeof s.goal === "string" ? { goal: s.goal } : {},
  component: GoalsPage,
});

type View = "list" | "tree" | "requests" | "weights";

function GoalsPage() {
  const { scope, key } = usePerfScope();
  const session = useSession();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const goalsQ = useApi(() => listGoals(scope), [key]);
  const reqQ = useApi(() => listGoalRequests(scope), [key]);
  const [view, setView] = useState<View>("list");
  const [openGoal, setOpenGoal] = useState<string | null>(search.goal ?? null);
  const [newOpen, setNewOpen] = useState(false);
  const [entity, setEntity] = useState("all");
  const [dept, setDept] = useState("all");
  const [emp, setEmp] = useState<string | null>(null);

  const goals = goalsQ.data;
  const filtered = useMemo(() => {
    if (!goals) return undefined;
    return goals.filter(
      (g) =>
        (entity === "all" || g.entityId === entity) &&
        (dept === "all" || g.departmentId === dept) &&
        (!emp || g.ownerId === emp),
    );
  }, [goals, entity, dept, emp]);

  const indiv = (filtered ?? []).filter((g) => g.level === "individual");
  const live = indiv.filter((g) => g.health);
  const pendingReq = (reqQ.data ?? []).filter((r) => r.status === "pending");

  const weightRows = useMemo(() => {
    const m = new Map<
      string,
      { employeeId: string; approved: number; pending: number; count: number }
    >();
    for (const g of goals ?? []) {
      if (g.level !== "individual" || g.approval === "rejected") continue;
      const r = m.get(g.ownerId) ?? { employeeId: g.ownerId, approved: 0, pending: 0, count: 0 };
      if (g.approval === "approved") r.approved += g.weight ?? 0;
      else r.pending += g.weight ?? 0;
      r.count += 1;
      m.set(g.ownerId, r);
    }
    return [...m.values()].filter((r) => r.approved + r.pending !== 100);
  }, [goals]);

  const entOptions = session.allowedEntities.filter((e) => session.entityIdsInView.includes(e.id));
  const deptOptions = departments.filter((d) => (goals ?? []).some((g) => g.departmentId === d.id));

  const closeSheet = (o: boolean) => {
    if (!o) {
      setOpenGoal(null);
      if (search.goal)
        navigate({ to: "/performance/goals", search: { goal: undefined }, replace: true });
    }
  };

  return (
    <>
      <PageHeader
        title="Goals & KPI"
        description="Company goals cascade to department goals and individual KPIs. Check-ins keep progress current; individual KPIs and target changes go through approval."
        breadcrumb={[{ label: "Performance", to: "/performance" }, { label: "Goals & KPI" }]}
        actions={
          <Button onClick={() => setNewOpen(true)}>
            <Plus /> New goal
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Metric
          label="Individual KPIs"
          value={num(indiv.length)}
          foot={`${num(new Set(indiv.map((g) => g.ownerId)).size)} employees`}
          icon={Target}
        />
        <Metric
          label="On track"
          value={num(live.filter((g) => g.health === "On track").length)}
          tone="success"
          foot={
            live.length
              ? `${Math.round((live.filter((g) => g.health === "On track").length / live.length) * 100)}% of active KPIs`
              : undefined
          }
        />
        <Metric
          label="At risk"
          value={num(live.filter((g) => g.health === "At risk").length)}
          tone="warning"
          foot="80–95% of target pace"
        />
        <Metric
          label="Off track"
          value={num(live.filter((g) => g.health === "Off track").length)}
          tone="danger"
          foot="Below 80% of target pace"
        />
        <Metric
          label="Waiting for approval"
          value={num(pendingReq.length)}
          tone={pendingReq.length ? "brand" : "default"}
          foot="New goals and target changes"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            {
              value: "list",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <Rows3 className="h-3.5 w-3.5" /> All goals
                </span>
              ),
            },
            {
              value: "tree",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <ListTree className="h-3.5 w-3.5" /> Cascade
                </span>
              ),
            },
            { value: "requests", label: "Approval requests", count: pendingReq.length },
            { value: "weights", label: "Weight check", count: weightRows.length },
          ]}
        />
        {view === "list" || view === "tree" ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {entOptions.length > 1 ? (
              <Select value={entity} onValueChange={setEntity}>
                <SelectTrigger
                  className={cn(
                    "h-9 w-auto min-w-[10rem]",
                    entity !== "all" && "border-primary/40 bg-magenta-soft/40",
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All companies</SelectItem>
                  {entOptions.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.shortName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <Select value={dept} onValueChange={setDept}>
              <SelectTrigger
                className={cn(
                  "h-9 w-auto min-w-[10rem]",
                  dept !== "all" && "border-primary/40 bg-magenta-soft/40",
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All departments</SelectItem>
                {deptOptions.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <EmployeePicker
              value={emp}
              onChange={setEmp}
              placeholder="All employees"
              allowClear
              className="w-56"
              filter={(e) => session.entityIdsInView.includes(e.entityId)}
            />
            {entity !== "all" || dept !== "all" || emp ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEntity("all");
                  setDept("all");
                  setEmp(null);
                }}
              >
                <X /> Clear
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {view === "list" ? (
        <GoalTable rows={filtered} loading={goalsQ.loading} onOpen={setOpenGoal} />
      ) : null}
      {view === "tree" ? (
        <CascadeTree goals={filtered} all={goals} employeeFilter={emp} onOpen={setOpenGoal} />
      ) : null}
      {view === "requests" ? (
        <RequestsTable rows={reqQ.data} loading={reqQ.loading} onOpen={setOpenGoal} />
      ) : null}
      {view === "weights" ? (
        <WeightCheck
          rows={weightRows}
          loading={!goals}
          onView={(id) => {
            setEmp(id);
            setView("list");
          }}
        />
      ) : null}

      <GoalSheet goalId={openGoal} onOpenChange={closeSheet} />
      <NewGoalDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        goals={goals ?? []}
        defaultOwnerId={emp}
      />
    </>
  );
}

function GoalTable({
  rows,
  loading,
  onOpen,
}: {
  rows: GoalRow[] | undefined;
  loading: boolean;
  onOpen: (id: string) => void;
}) {
  const columns: Column<GoalRow>[] = [
    {
      key: "name",
      header: "Goal",
      sort: (g) => g.name,
      csv: (g) => g.name,
      className: "max-w-[22rem]",
      cell: (g) => (
        <div className="min-w-[14rem]">
          <div className="flex items-center gap-1.5">
            <LevelChip level={g.level} />
            <span className="truncate font-medium text-foreground">{g.name}</span>
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {g.departmentId
              ? departmentById(g.departmentId)?.name
              : entityById(g.entityId)?.shortName}
            {g.level !== "company" ? `, ${entityById(g.entityId)?.code}` : ""}
          </div>
        </div>
      ),
    },
    {
      key: "owner",
      header: "Owner",
      sort: (g) => employeeById(g.ownerId)?.fullName ?? "",
      csv: (g) => employeeById(g.ownerId)?.fullName ?? "",
      cell: (g) => <EmployeeCell employeeId={g.ownerId} size={28} />,
    },
    {
      key: "target",
      header: "Target",
      align: "right",
      csv: (g) => g.target,
      cell: (g) => (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <DirectionIcon direction={g.direction} />
          {fmtGoalValue(g.unit, g.unitLabel, g.target)}
        </span>
      ),
    },
    {
      key: "actual",
      header: "Actual",
      align: "right",
      csv: (g) => g.actual,
      cell: (g) => (
        <span className="whitespace-nowrap">
          {g.approval === "approved" ? fmtGoalValue(g.unit, g.unitLabel, g.actual) : "-"}
        </span>
      ),
    },
    {
      key: "progress",
      header: (
        <span className="inline-flex items-center gap-1">
          Progress <InfoTip>{HEALTH_RULE} Cumulative KPIs are measured against pace.</InfoTip>
        </span>
      ),
      sort: (g) => g.paceAchievement,
      csv: (g) => g.paceAchievement,
      cell: (g) =>
        g.approval === "approved" ? (
          <AchievementBar value={g.paceAchievement} health={g.health} />
        ) : (
          <span className="text-xs text-muted-foreground">Not started</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      sort: (g) => goalStatusLabel(g),
      csv: (g) => goalStatusLabel(g),
      cell: (g) => <GoalStatusBadge goal={g} />,
    },
    {
      key: "weight",
      header: "Weight",
      align: "right",
      sort: (g) => g.weight ?? -1,
      csv: (g) => g.weight ?? "",
      cell: (g) => (g.weight !== null ? `${g.weight}%` : "-"),
      hideOnMobile: true,
    },
    {
      key: "checkin",
      header: "Last check-in",
      sort: (g) => g.lastCheckIn?.date ?? "",
      csv: (g) => g.lastCheckIn?.date ?? "",
      hideOnMobile: true,
      cell: (g) => (
        <span className="whitespace-nowrap text-xs text-muted-foreground">
          {g.lastCheckIn ? fmtRelative(g.lastCheckIn.date) : "None"}
        </span>
      ),
    },
  ];
  return (
    <Panel flush>
      <DataTable
        rows={rows}
        loading={loading}
        columns={columns}
        rowKey={(g) => g.id}
        onRowClick={(g) => onOpen(g.id)}
        searchText={(g) => `${g.name} ${employeeById(g.ownerId)?.fullName ?? ""}`}
        searchPlaceholder="Search goal or owner"
        filters={[
          {
            key: "level",
            label: "Levels",
            options: [
              { value: "company", label: "Company" },
              { value: "department", label: "Department" },
              { value: "individual", label: "Individual" },
            ],
            match: (g, v) => g.level === v,
          },
          {
            key: "status",
            label: "Statuses",
            options: [
              "On track",
              "At risk",
              "Off track",
              "Pending approval",
              "Rejected",
              "Closed",
            ].map((s) => ({ value: s, label: s })),
            match: (g, v) => goalStatusLabel(g) === v,
          },
          {
            key: "category",
            label: "Categories",
            options: ["Financial", "Customer", "Internal process", "People & growth"].map((s) => ({
              value: s,
              label: s,
            })),
            match: (g, v) => g.category === v,
          },
        ]}
        exportName="goals-and-kpis"
        emptyTitle="No goals yet"
        emptyDescription="Create a company goal first, then cascade it to departments and individual KPIs."
        initialSort={{ key: "progress", dir: "asc" }}
      />
    </Panel>
  );
}

// ── Cascade tree ─────────────────────────────────────────────────────────

function CascadeTree({
  goals,
  all,
  employeeFilter,
  onOpen,
}: {
  goals: GoalRow[] | undefined;
  all: GoalRow[] | undefined;
  employeeFilter: string | null;
  onOpen: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const data = useMemo(() => {
    if (!goals || !all) return null;
    const byId = new Map(all.map((g) => [g.id, g]));
    const kids = new Map<string, GoalRow[]>();
    // Keep every ancestor of a matching goal so the chain stays visible.
    const keep = new Set<string>();
    for (const g of goals) {
      let cur: GoalRow | undefined = g;
      while (cur && !keep.has(cur.id)) {
        keep.add(cur.id);
        cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      }
    }
    for (const g of all) {
      if (!keep.has(g.id) || !g.parentId || !keep.has(g.parentId)) continue;
      kids.set(g.parentId, [...(kids.get(g.parentId) ?? []), g]);
    }
    const order = { company: 0, department: 1, individual: 2 } as const;
    const roots = all
      .filter((g) => keep.has(g.id) && (!g.parentId || !keep.has(g.parentId)))
      .sort((a, b) => order[a.level] - order[b.level] || a.name.localeCompare(b.name));
    return { roots, kids };
  }, [goals, all]);

  if (!data) return <LoadingBlock />;
  if (!data.roots.length)
    return (
      <Panel>
        <EmptyState
          icon={ListTree}
          title="No goals match these filters"
          description="Clear the filters to see the full cascade."
        />
      </Panel>
    );

  const autoOpen = !!employeeFilter;
  const isOpen = (g: GoalRow, depth: number) =>
    expanded.has(g.id) ? true : expanded.has(`-${g.id}`) ? false : autoOpen || depth === 0;

  const renderNode = (g: GoalRow, depth: number): ReactNode => {
    const children = (data.kids.get(g.id) ?? []).sort(
      (a, b) => a.name.localeCompare(b.name) || a.ownerId.localeCompare(b.ownerId),
    );
    const open = children.length > 0 && isOpen(g, depth);
    const owner = employeeById(g.ownerId);
    return (
      <div key={g.id}>
        <div
          className="group flex items-center gap-2 border-b px-3 py-2.5 hover:bg-muted/40"
          style={{ paddingLeft: 12 + depth * 22 }}
        >
          <button
            type="button"
            onClick={() =>
              setExpanded((s) => {
                const n = new Set(s);
                if (open) {
                  n.delete(g.id);
                  n.add(`-${g.id}`);
                } else {
                  n.add(g.id);
                  n.delete(`-${g.id}`);
                }
                return n;
              })
            }
            className={cn(
              "flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-muted",
              !children.length && "invisible",
            )}
            aria-label={open ? "Collapse" : "Expand"}
          >
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
          <LevelChip level={g.level} />
          <button
            type="button"
            onClick={() => onOpen(g.id)}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <span className="block truncate text-sm font-medium text-foreground hover:text-primary">
              {g.name}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {g.level === "individual"
                ? departmentById(g.departmentId ?? "")?.name
                : g.departmentId
                  ? `${departmentById(g.departmentId)?.name}, ${entityById(g.entityId)?.code}`
                  : entityById(g.entityId)?.legalName}
              {children.length ? `, ${children.length} aligned` : ""}
            </span>
          </button>
          <div className="hidden w-44 items-center gap-2 md:flex">
            {owner ? <PersonAvatar name={owner.fullName} hue={owner.avatarHue} size={22} /> : null}
            <span className="truncate text-xs text-muted-foreground">{owner?.fullName}</span>
          </div>
          <span className="hidden w-28 text-right text-xs tabular text-muted-foreground sm:block">
            {fmtGoalValue(g.unit, g.unitLabel, g.actual)} /{" "}
            {fmtGoalValue(g.unit, g.unitLabel, g.target)}
          </span>
          <div className="w-32 sm:w-40">
            {g.approval === "approved" ? (
              <AchievementBar value={g.paceAchievement} health={g.health} />
            ) : (
              <GoalStatusBadge goal={g} />
            )}
          </div>
        </div>
        {open ? children.map((c) => renderNode(c, depth + 1)) : null}
      </div>
    );
  };

  return (
    <Panel
      flush
      title="Goal cascade"
      description="Company → department → individual. Expand a goal to see what's aligned to it; select a goal to open it."
      actions={
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setExpanded(new Set(all?.filter((g) => g.level !== "individual").map((g) => g.id)))
            }
          >
            Expand all
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExpanded(new Set(all?.map((g) => `-${g.id}`)))}
          >
            Collapse all
          </Button>
        </div>
      }
    >
      <div className="overflow-x-auto">
        <div className="min-w-[36rem]">{data.roots.map((g) => renderNode(g, 0))}</div>
      </div>
    </Panel>
  );
}

// ── Requests ─────────────────────────────────────────────────────────────

function RequestsTable({
  rows,
  loading,
  onOpen,
}: {
  rows: GoalRequestRow[] | undefined;
  loading: boolean;
  onOpen: (id: string) => void;
}) {
  const [decide, setDecide] = useState<{ row: GoalRequestRow; d: "approved" | "rejected" } | null>(
    null,
  );
  const columns: Column<GoalRequestRow>[] = [
    {
      key: "emp",
      header: "Employee",
      sort: (r) => employeeById(r.requesterId)?.fullName ?? "",
      csv: (r) => employeeById(r.requesterId)?.fullName ?? "",
      cell: (r) => <EmployeeCell employeeId={r.requesterId} size={28} />,
    },
    {
      key: "req",
      header: "Request",
      sort: (r) => r.goal.name,
      csv: (r) => `${r.kind}: ${r.goal.name}`,
      cell: (r) => (
        <div className="min-w-[14rem]">
          <div className="text-xs text-muted-foreground">{r.kind}</div>
          <button
            type="button"
            className="cursor-pointer text-left font-medium hover:text-primary"
            onClick={() => onOpen(r.goal.id)}
          >
            {r.goal.name}
          </button>
        </div>
      ),
    },
    {
      key: "detail",
      header: "Detail",
      cell: (r) =>
        r.kind === "Target change" ? (
          <span className="whitespace-nowrap text-sm">
            {fmtGoalValue(r.goal.unit, r.goal.unitLabel, r.fromTarget ?? 0)} to{" "}
            <span className="font-medium">
              {fmtGoalValue(r.goal.unit, r.goal.unitLabel, r.toTarget ?? 0)}
            </span>
          </span>
        ) : (
          <span className="whitespace-nowrap text-sm">
            Target {fmtGoalValue(r.goal.unit, r.goal.unitLabel, r.goal.target)}, weight{" "}
            {r.goal.weight ?? 0}%
          </span>
        ),
    },
    {
      key: "reason",
      header: "Reason",
      hideOnMobile: true,
      cell: (r) => (
        <p className="line-clamp-2 max-w-xs text-xs text-muted-foreground">{r.reason}</p>
      ),
    },
    {
      key: "steps",
      header: "Approval line",
      hideOnMobile: true,
      cell: (r) => (
        <div className="flex items-center gap-1">
          {r.steps.map((s, i) => {
            const e = employeeById(s.approverId);
            return (
              <span
                key={i}
                title={`${e?.fullName}: ${s.status}`}
                className={cn(
                  "relative rounded-full ring-2",
                  s.status === "approved"
                    ? "ring-success"
                    : s.status === "rejected"
                      ? "ring-danger"
                      : "ring-border",
                )}
              >
                {e ? <PersonAvatar name={e.fullName} hue={e.avatarHue} size={22} /> : null}
              </span>
            );
          })}
        </div>
      ),
    },
    {
      key: "submitted",
      header: "Submitted",
      sort: (r) => r.submittedAt,
      csv: (r) => r.submittedAt,
      cell: (r) => (
        <span className="whitespace-nowrap text-xs text-muted-foreground">
          {fmtDate(r.submittedAt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sort: (r) => r.status,
      csv: (r) => r.status,
      cell: (r) => (
        <StatusBadge>
          {r.status === "pending"
            ? "Pending"
            : r.status === "approved"
              ? "Approved"
              : r.status === "rejected"
                ? "Rejected"
                : "Cancelled"}
        </StatusBadge>
      ),
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) =>
        r.status === "pending" ? (
          <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDecide({ row: r, d: "rejected" })}
            >
              <X /> Reject
            </Button>
            <Button size="sm" onClick={() => setDecide({ row: r, d: "approved" })}>
              <Check /> Approve
            </Button>
          </div>
        ) : null,
    },
  ];
  return (
    <Panel flush>
      <DataTable
        rows={rows}
        loading={loading}
        columns={columns}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.goal.name} ${employeeById(r.requesterId)?.fullName ?? ""}`}
        filters={[
          {
            key: "status",
            label: "Statuses",
            options: [
              { value: "pending", label: "Pending" },
              { value: "approved", label: "Approved" },
              { value: "rejected", label: "Rejected" },
            ],
            match: (r, v) => r.status === v,
          },
        ]}
        emptyTitle="No goal requests"
        emptyDescription="New individual KPIs and target changes appear here for approval."
        exportName="goal-requests"
      />
      <DecideDialog
        request={decide?.row ?? null}
        decision={decide?.d ?? "approved"}
        onClose={() => setDecide(null)}
      />
    </Panel>
  );
}

function WeightCheck({
  rows,
  loading,
  onView,
}: {
  rows: { employeeId: string; approved: number; pending: number; count: number }[];
  loading: boolean;
  onView: (id: string) => void;
}) {
  const columns: Column<(typeof rows)[number]>[] = [
    {
      key: "emp",
      header: "Employee",
      sort: (r) => employeeById(r.employeeId)?.fullName ?? "",
      csv: (r) => employeeById(r.employeeId)?.fullName ?? "",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} size={28} />,
    },
    {
      key: "dept",
      header: "Department",
      sort: (r) => departmentById(employeeById(r.employeeId)?.departmentId ?? "")?.name ?? "",
      cell: (r) => departmentById(employeeById(r.employeeId)?.departmentId ?? "")?.name ?? "-",
      hideOnMobile: true,
    },
    { key: "count", header: "KPIs", align: "right", sort: (r) => r.count, cell: (r) => r.count },
    {
      key: "approved",
      header: "Approved weight",
      align: "right",
      sort: (r) => r.approved,
      cell: (r) => `${r.approved}%`,
    },
    {
      key: "pending",
      header: "Pending",
      align: "right",
      sort: (r) => r.pending,
      cell: (r) => (r.pending ? `${r.pending}%` : "-"),
    },
    {
      key: "issue",
      header: "Issue",
      sort: (r) => r.approved + r.pending,
      csv: (r) => (r.approved + r.pending > 100 ? "Over 100%" : "Under 100%"),
      cell: (r) =>
        r.approved + r.pending > 100 ? (
          <StatusBadge tone="danger">{`Over by ${r.approved + r.pending - 100}%`}</StatusBadge>
        ) : (
          <StatusBadge tone="warning">{`Short by ${100 - r.approved - r.pending}%`}</StatusBadge>
        ),
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) => (
        <Button size="sm" variant="outline" onClick={() => onView(r.employeeId)}>
          View KPIs
        </Button>
      ),
    },
  ];
  return (
    <Panel
      flush
      title="KPI sets that don't total 100%"
      description="Each employee's individual KPI weights must add up to exactly 100% so their KPI score is comparable. Fix these before the review closes."
    >
      <DataTable
        rows={loading ? undefined : rows}
        loading={loading}
        columns={columns}
        rowKey={(r) => r.employeeId}
        exportName="kpi-weight-check"
        emptyTitle="All KPI sets total 100%"
        emptyDescription="Every employee's KPI weights add up correctly."
      />
    </Panel>
  );
}
