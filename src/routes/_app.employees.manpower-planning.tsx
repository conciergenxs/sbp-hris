import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Briefcase,
  Check,
  ExternalLink,
  Inbox,
  Loader2,
  Pencil,
  Plus,
  Target,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DetailList, Metric, PageHeader, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Field,
  SelectField,
  EmployeePicker,
  MoneyInput,
  errorMessage,
} from "@/components/employees/fields";
import { ApprovalSteps, canActOn } from "@/components/employees/approval-steps";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import {
  cancelMppRequest,
  createMppRequest,
  listManpowerPlan,
  listMppRequests,
  setHiringStatus,
  updatePlan,
  type MppRequest,
  type MppRow,
} from "@/lib/api/employees";
import { approveInboxItem, rejectInboxItem } from "@/lib/api/inbox";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  branches,
  departments,
  entities,
  EMPLOYMENT_STATUSES,
  entityById,
  jobPositions,
  positionById,
  type EmploymentStatus,
} from "@/mocks/data/company";
import { employeeById, employees } from "@/mocks/data/employees";
import {
  branchName,
  departmentName,
  entityShort,
  personName,
  positionName,
} from "@/mocks/employees/labels";
import { fmtDateTime, fmtMonth, idr, idrShort, num, pct } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import { monthKey, today } from "@/mocks/dates";

type View = "planning" | "requests";

export const Route = createFileRoute("/_app/employees/manpower-planning")({
  validateSearch: (s: Record<string, unknown>): { open?: string } => ({
    open: typeof s.open === "string" ? s.open : undefined,
  }),
  component: Page,
});

function reqState(r: MppRequest): { label: string; tone: Tone } {
  if (r.status === "pending") return { label: "Need approval", tone: "warning" };
  if (r.status === "approved") return { label: "Approved", tone: "success" };
  if (r.status === "rejected") return { label: "Rejected", tone: "danger" };
  return { label: "Cancelled", tone: "neutral" };
}

const hiringTone = (h: MppRequest["hiringStatus"]): Tone =>
  h === "Fulfilled" ? "success" : h === "Hiring" ? "info" : "neutral";

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const session = useSession();
  const scope = useScope();
  const year = today().getFullYear();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const plan = useApi(() => listManpowerPlan(year), [year]);
  const reqs = useApi(listMppRequests, []);
  const [view, setView] = useState<View>(search.open ? "requests" : "planning");
  const [editing, setEditing] = useState<MppRow | null>(null);
  const [creating, setCreating] = useState(false);

  const rows = useMemo(
    () => plan.data?.filter((p) => scope.entityIds.includes(p.entityId)),
    [plan.data, scope.entityIds],
  );
  const requests = useMemo(
    () => reqs.data?.filter((r) => scope.entityIds.includes(r.entityId)),
    [reqs.data, scope.entityIds],
  );
  const selected = requests?.find((r) => r.id === search.open);
  const openReq = (id?: string) =>
    navigate({ to: "/employees/manpower-planning", search: { open: id }, replace: true });

  const totals = useMemo(() => {
    const r = rows ?? [];
    const planned = r.reduce((s, p) => s + p.planned, 0);
    const actual = r.reduce((s, p) => s + p.actual, 0);
    const budget = r.reduce((s, p) => s + p.budget, 0);
    const cost = r.reduce((s, p) => s + p.actualCost, 0);
    const gap = r.reduce((s, p) => s + Math.max(0, p.planned - p.actual), 0);
    return { planned, actual, budget, cost, gap };
  }, [rows]);
  const pendingReqs = requests?.filter((r) => r.status === "pending") ?? [];

  const chart = useMemo(() => {
    const m = new Map<string, { name: string; Current: number; Planned: number }>();
    for (const p of rows ?? []) {
      const k = p.departmentId;
      const cur = m.get(k) ?? { name: departmentName(k), Current: 0, Planned: 0 };
      cur.Current += p.actual;
      cur.Planned += p.planned;
      m.set(k, cur);
    }
    return [...m.values()].sort((a, b) => b.Planned - a.Planned);
  }, [rows]);

  const planCols: Column<MppRow>[] = [
    {
      key: "dept",
      header: "Department",
      cell: (p) => (
        <div className="leading-tight">
          <p className="text-sm font-medium">{departmentName(p.departmentId)}</p>
          {p.note ? (
            <p className="max-w-[260px] truncate text-xs text-muted-foreground">{p.note}</p>
          ) : null}
        </div>
      ),
      sort: (p) => departmentName(p.departmentId),
      csv: (p) => departmentName(p.departmentId),
    },
    {
      key: "site",
      header: "Site",
      cell: (p) => (
        <div className="leading-tight">
          <p className="whitespace-nowrap text-sm">{branchName(p.branchId)}</p>
          <p className="text-xs text-muted-foreground">{entityShort(p.entityId)}</p>
        </div>
      ),
      sort: (p) => branchName(p.branchId),
      csv: (p) => branchName(p.branchId),
    },
    {
      key: "actual",
      header: "Current",
      align: "right",
      cell: (p) => num(p.actual),
      sort: (p) => p.actual,
    },
    {
      key: "planned",
      header: `Plan ${year}`,
      align: "right",
      cell: (p) => <span className="font-medium">{num(p.planned)}</span>,
      sort: (p) => p.planned,
    },
    {
      key: "gap",
      header: "Gap",
      align: "right",
      cell: (p) => {
        const g = p.planned - p.actual;
        return g === 0 ? (
          <span className="text-muted-foreground">On plan</span>
        ) : (
          <StatusBadge tone={g > 0 ? "info" : "warning"} dot={false}>
            {g > 0 ? `+${g} to hire` : `${g} over plan`}
          </StatusBadge>
        );
      },
      sort: (p) => p.planned - p.actual,
      csv: (p) => p.planned - p.actual,
    },
    {
      key: "pipeline",
      header: "Requests",
      align: "right",
      cell: (p) =>
        p.openRequests || p.approvedOpen ? (
          <span className="text-xs text-muted-foreground">
            {p.approvedOpen ? `${p.approvedOpen} approved` : ""}
            {p.approvedOpen && p.openRequests ? ", " : ""}
            {p.openRequests ? `${p.openRequests} pending` : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (p) => p.openRequests + p.approvedOpen,
      hideOnMobile: true,
    },
    {
      key: "budget",
      header: "Budget",
      align: "right",
      cell: (p) => idrShort(p.budget),
      sort: (p) => p.budget,
      csv: (p) => p.budget,
      hideOnMobile: true,
    },
    {
      key: "use",
      header: "Budget used",
      cell: (p) => {
        const u = p.budget ? (p.actualCost / p.budget) * 100 : 0;
        return (
          <div className="flex min-w-[120px] items-center gap-2">
            <Progress value={Math.min(100, u)} className="h-1.5 flex-1" />
            <span
              className={
                u > 100
                  ? "w-12 text-right text-xs font-medium text-danger tabular"
                  : "w-12 text-right text-xs text-muted-foreground tabular"
              }
            >
              {pct(u, 0)}
            </span>
          </div>
        );
      },
      sort: (p) => (p.budget ? p.actualCost / p.budget : 0),
      csv: (p) => p.actualCost,
      hideOnMobile: true,
    },
    {
      key: "edit",
      header: "",
      className: "w-10",
      cell: (p) =>
        canEdit ? (
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label="Edit plan"
            onClick={(e) => {
              e.stopPropagation();
              setEditing(p);
            }}
          >
            <Pencil />
          </Button>
        ) : null,
    },
  ];

  const reqCols: Column<MppRequest>[] = [
    {
      key: "number",
      header: "Request",
      cell: (r) => (
        <div className="leading-tight">
          <p className="whitespace-nowrap text-sm font-medium tabular">{r.number}</p>
          <p className="text-xs text-muted-foreground">{r.type}</p>
        </div>
      ),
      sort: (r) => r.submittedAt,
      csv: (r) => r.number,
    },
    {
      key: "position",
      header: "Position",
      cell: (r) => (
        <div className="leading-tight">
          <p className="text-sm">{positionName(r.positionId)}</p>
          <p className="text-xs text-muted-foreground">
            {branchName(r.branchId)}, {entityShort(r.entityId)}
          </p>
        </div>
      ),
      sort: (r) => positionName(r.positionId),
      csv: (r) => positionName(r.positionId),
    },
    {
      key: "hc",
      header: "Headcount",
      align: "right",
      cell: (r) => num(r.headcount),
      sort: (r) => r.headcount,
    },
    {
      key: "start",
      header: "Start",
      cell: (r) => <span className="whitespace-nowrap">{fmtMonth(r.startMonth)}</span>,
      sort: (r) => r.startMonth,
      hideOnMobile: true,
    },
    {
      key: "requester",
      header: "Requester",
      cell: (r) => <EmployeeCell employeeId={r.requesterId} size={26} />,
      sort: (r) => personName(r.requesterId),
      csv: (r) => personName(r.requesterId),
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <StatusBadge tone={reqState(r).tone}>{reqState(r).label}</StatusBadge>,
      sort: (r) => reqState(r).label,
      csv: (r) => reqState(r).label,
    },
    {
      key: "hiring",
      header: "Hiring",
      cell: (r) =>
        r.status === "approved" ? (
          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <StatusBadge tone={hiringTone(r.hiringStatus)}>
              {r.hiringStatus === "Hiring"
                ? `Hiring, ${r.filled} of ${r.headcount}`
                : r.hiringStatus}
            </StatusBadge>
            {r.hiringStatus !== "Fulfilled" ? (
              <Link
                to="/recruitment"
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-primary hover:underline"
              >
                Open job <ExternalLink className="h-3 w-3" />
              </Link>
            ) : null}
          </div>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      sort: (r) => r.hiringStatus,
      csv: (r) => (r.status === "approved" ? r.hiringStatus : ""),
    },
  ];

  const entityOptions = entities.filter((e) => scope.entityIds.includes(e.id));

  return (
    <div>
      <PageHeader
        title="Manpower planning"
        description={`Planned versus actual headcount and salary budget for ${year}, and requests for new or replacement headcount.`}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> Request headcount
          </Button>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label={`Planned headcount ${year}`}
          value={num(totals.planned)}
          icon={Target}
          foot={`${num(totals.actual)} employed today`}
        />
        <Metric
          label="Open positions"
          value={num(totals.gap)}
          icon={Briefcase}
          tone="brand"
          foot="Planned but not yet filled"
        />
        <Metric
          label="Salary budget used"
          value={totals.budget ? pct((totals.cost / totals.budget) * 100, 0) : "-"}
          icon={Wallet}
          foot={`${idrShort(totals.cost)} of ${idrShort(totals.budget)} a year`}
        />
        <Metric
          label="Requests waiting"
          value={num(pendingReqs.length)}
          icon={Inbox}
          tone={pendingReqs.length ? "warning" : "default"}
          foot={
            <button
              type="button"
              className="cursor-pointer hover:text-primary"
              onClick={() => setView("requests")}
            >
              {num(pendingReqs.reduce((s, r) => s + r.headcount, 0))} headcount requested
            </button>
          }
        />
      </div>
      <div className="mb-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "planning", label: "Planning" },
            { value: "requests", label: "Requests", count: requests?.length },
          ]}
        />
      </div>

      {view === "planning" ? (
        <div className="grid gap-4">
          <Panel
            title="Headcount by department"
            description={`Current employees against the ${year} plan`}
          >
            {chart.length ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chart}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    barGap={2}
                  >
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis
                      dataKey="name"
                      {...axisProps}
                      interval={0}
                      tick={{ ...axisProps.tick, fontSize: 11 }}
                      height={56}
                      angle={-25}
                      textAnchor="end"
                    />
                    <YAxis {...axisProps} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(101,39,97,0.06)" }}
                      contentStyle={{ borderRadius: 8, border: "1px solid #EFE6EC", fontSize: 12 }}
                    />
                    <Legend
                      iconType="circle"
                      wrapperStyle={{ fontSize: 12 }}
                      verticalAlign="top"
                      align="right"
                      height={28}
                    />
                    <Bar
                      dataKey="Current"
                      fill={CHART.plum}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="Planned"
                      fill={CHART.amber}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : null}
          </Panel>
          <Panel flush>
            <DataTable
              rows={rows}
              loading={plan.loading}
              columns={planCols}
              rowKey={(p) => p.id}
              searchText={(p) => `${departmentName(p.departmentId)} ${branchName(p.branchId)}`}
              searchPlaceholder="Search department or site"
              filters={[
                ...(entityOptions.length > 1
                  ? [
                      {
                        key: "ent",
                        label: "Companies",
                        options: entityOptions.map((e) => ({ value: e.id, label: e.shortName })),
                        match: (p: MppRow, v: string) => p.entityId === v,
                      },
                    ]
                  : []),
                {
                  key: "site",
                  label: "Sites",
                  options: branches
                    .filter((b) => scope.entityIds.includes(b.entityId))
                    .map((b) => ({ value: b.id, label: b.name })),
                  match: (p, v) => p.branchId === v,
                },
                {
                  key: "gap",
                  label: "Gaps",
                  options: [
                    { value: "hire", label: "Needs hiring" },
                    { value: "over", label: "Over plan" },
                    { value: "on", label: "On plan" },
                  ],
                  match: (p, v) =>
                    v === "hire"
                      ? p.planned > p.actual
                      : v === "over"
                        ? p.planned < p.actual
                        : p.planned === p.actual,
                },
              ]}
              exportName={`manpower-plan-${year}`}
              initialSort={{ key: "gap", dir: "desc" }}
              pageSize={30}
              emptyTitle="No plan for this year"
            />
          </Panel>
        </div>
      ) : (
        <Panel flush>
          <DataTable
            rows={requests}
            loading={reqs.loading}
            columns={reqCols}
            rowKey={(r) => r.id}
            searchText={(r) =>
              `${r.number} ${positionName(r.positionId)} ${personName(r.requesterId)}`
            }
            searchPlaceholder="Search request or position"
            filters={[
              {
                key: "status",
                label: "Statuses",
                options: ["Need approval", "Approved", "Rejected", "Cancelled"].map((s) => ({
                  value: s,
                  label: s,
                })),
                match: (r, v) => reqState(r).label === v,
              },
              {
                key: "type",
                label: "Types",
                options: ["New headcount", "Replacement"].map((s) => ({ value: s, label: s })),
                match: (r, v) => r.type === v,
              },
            ]}
            onRowClick={(r) => openReq(r.id)}
            exportName="manpower-requests"
            initialSort={{ key: "number", dir: "desc" }}
            emptyTitle="No headcount requests"
            emptyDescription="Department heads request new or replacement headcount here."
          />
        </Panel>
      )}

      <PlanDialog row={editing} onClose={() => setEditing(null)} />
      <RequestDialog
        open={creating}
        onOpenChange={setCreating}
        onDone={(id) => {
          setView("requests");
          openReq(id);
        }}
      />
      <RequestSheet r={selected} onClose={() => openReq(undefined)} canEdit={canEdit} />
    </div>
  );
}

function PlanDialog({ row, onClose }: { row: MppRow | null; onClose: () => void }) {
  const [planned, setPlanned] = useState<number | "">("");
  const [budget, setBudget] = useState<number | "">("");
  const [note, setNote] = useState("");
  const { run, pending } = useMutation(updatePlan);
  useEffect(() => {
    if (row) {
      setPlanned(row.planned);
      setBudget(row.budget);
      setNote(row.note);
    }
  }, [row]);
  return (
    <Dialog open={!!row} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit plan</DialogTitle>
          <DialogDescription>
            {row
              ? `${departmentName(row.departmentId)}, ${branchName(row.branchId)}. ${row.actual} employed today.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Planned headcount at year end" required>
            <Input
              type="number"
              min={0}
              value={planned}
              onChange={(e) => setPlanned(e.target.value === "" ? "" : Number(e.target.value))}
            />
          </Field>
          <Field label="Annual salary budget" required hint="Basic salary × 13, including THR">
            <MoneyInput value={budget} onChange={setBudget} />
          </Field>
          <Field label="Note">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending}
            onClick={async () => {
              if (!row) return;
              if (planned === "" || budget === "")
                return toast.error("Fill in headcount and budget.");
              try {
                await run(row.id, { planned, budget, note });
                toast.success("Plan updated");
                onClose();
              } catch (e) {
                toast.error(errorMessage(e));
              }
            }}
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Save plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onDone: (id: string) => void;
}) {
  const session = useSession();
  const [type, setType] = useState<MppRequest["type"]>("New headcount");
  const [replacedId, setReplacedId] = useState<string | null>(null);
  const [positionId, setPositionId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [status, setStatus] = useState<EmploymentStatus>("Contract");
  const [headcount, setHeadcount] = useState<number | "">(1);
  const [startMonth, setStartMonth] = useState(monthKey(1));
  const [justification, setJustification] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(createMppRequest);
  useEffect(() => {
    if (open) {
      setType("New headcount");
      setReplacedId(null);
      setPositionId("");
      setBranchId(session.employee.branchId);
      setStatus("Contract");
      setHeadcount(1);
      setStartMonth(monthKey(1));
      setJustification("");
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const e = employeeById(replacedId);
    if (type === "Replacement" && e) {
      setPositionId(e.positionId);
      setBranchId(e.branchId);
      setHeadcount(1);
      setStatus(e.status);
    }
  }, [replacedId, type]);
  const allowed = session.allowedEntities.map((e) => e.id);
  const entityId = branches.find((b) => b.id === branchId)?.entityId;
  const deptIds = new Set(
    departments.filter((d) => !entityId || d.entityIds.includes(entityId)).map((d) => d.id),
  );

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (type === "Replacement" && !replacedId) errs.replaced = "Choose who is being replaced.";
    if (!positionId) errs.position = "Choose a position.";
    if (!branchId) errs.site = "Choose a site.";
    if (headcount === "" || headcount < 1) errs.hc = "At least 1.";
    if (!justification.trim()) errs.just = "Explain why this headcount is needed.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      const r = await run({
        type,
        positionId,
        branchId,
        employmentStatus: status,
        headcount: headcount as number,
        startMonth,
        replacedEmployeeId: type === "Replacement" ? replacedId : null,
        justification,
        requesterId: session.employee.id,
      });
      toast.success("Headcount request submitted for approval");
      onOpenChange(false);
      onDone(r.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request headcount</DialogTitle>
          <DialogDescription>
            Goes to Human Capital and the director for approval. Approved requests can be opened as
            jobs in Recruitment.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Request type" required className="sm:col-span-2">
            <Segmented
              value={type}
              onChange={setType}
              options={[
                { value: "New headcount", label: "New headcount" },
                { value: "Replacement", label: "Replacement" },
              ]}
            />
          </Field>
          {type === "Replacement" ? (
            <Field
              label="Employee being replaced"
              required
              error={errors.replaced}
              className="sm:col-span-2"
            >
              <EmployeePicker
                value={replacedId}
                onChange={setReplacedId}
                includeInactive
                filter={(e) => !e.active || !!e.resignDate}
                placeholder="Select a leaver"
                invalid={!!errors.replaced}
              />
            </Field>
          ) : null}
          <Field label="Site" required error={errors.site}>
            <SelectField
              value={branchId}
              onChange={setBranchId}
              options={branches
                .filter((b) => allowed.includes(b.entityId))
                .map((b) => ({
                  value: b.id,
                  label: `${b.name} (${entityById(b.entityId)?.code})`,
                }))}
              invalid={!!errors.site}
            />
          </Field>
          <Field label="Job position" required error={errors.position}>
            <SelectField
              value={positionId}
              onChange={setPositionId}
              options={jobPositions
                .filter((p) => deptIds.has(p.departmentId))
                .map((p) => ({ value: p.id, label: p.name }))}
              placeholder="Select position"
              invalid={!!errors.position}
            />
          </Field>
          <Field label="Employment status" required>
            <SelectField
              value={status}
              onChange={(v) => setStatus(v as EmploymentStatus)}
              options={EMPLOYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
            />
          </Field>
          <Field label="Headcount" required error={errors.hc}>
            <Input
              type="number"
              min={1}
              value={headcount}
              disabled={type === "Replacement"}
              onChange={(e) => setHeadcount(e.target.value === "" ? "" : Number(e.target.value))}
            />
          </Field>
          <Field label="Start month" required>
            <Input
              type="month"
              value={startMonth}
              onChange={(e) => setStartMonth(e.target.value)}
            />
          </Field>
          <Field label="Department">
            <Input
              value={positionId ? departmentName(positionById(positionId)?.departmentId) : ""}
              disabled
              placeholder="From the position"
            />
          </Field>
          <Field label="Justification" required error={errors.just} className="sm:col-span-2">
            <Textarea
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Orders, workload or the gap against plan"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Submit request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestSheet({
  r,
  onClose,
  canEdit,
}: {
  r?: MppRequest;
  onClose: () => void;
  canEdit: boolean;
}) {
  const session = useSession();
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const cancel = useMutation(cancelMppRequest);
  const hiring = useMutation(setHiringStatus);
  const approve = useMutation(approveInboxItem);
  const reject = useMutation(rejectInboxItem);
  const canAct = r
    ? r.status === "pending" &&
      canActOn(r.steps, session.employee.id, session.role.key === "super-admin")
    : false;
  const currentHc = r
    ? employees.filter(
        (e) => e.active && e.branchId === r.branchId && e.positionId === r.positionId,
      ).length
    : 0;
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet open={!!r} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-xl">
        {r ? (
          <>
            <SheetHeader className="border-b px-6 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle>
                  {r.headcount} × {positionName(r.positionId)}
                </SheetTitle>
                <StatusBadge tone={reqState(r).tone}>{reqState(r).label}</StatusBadge>
              </div>
              <SheetDescription>
                {r.number}, {r.type.toLowerCase()}, submitted {fmtDateTime(r.submittedAt)}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 px-6 py-5">
              <DetailList
                items={[
                  { label: "Department", value: departmentName(r.departmentId) },
                  {
                    label: "Company and site",
                    value: `${entityShort(r.entityId)}, ${branchName(r.branchId)}`,
                  },
                  { label: "Employment status", value: r.employmentStatus },
                  { label: "Start month", value: fmtMonth(r.startMonth) },
                  { label: "Current in this position", value: num(currentHc) },
                  { label: "Requester", value: personName(r.requesterId) },
                  ...(r.replacedEmployeeId
                    ? [{ label: "Replacing", value: personName(r.replacedEmployeeId) }]
                    : []),
                  ...(r.status === "approved"
                    ? [
                        {
                          label: "Hiring",
                          value: `${r.hiringStatus}, ${r.filled} of ${r.headcount} filled`,
                        },
                      ]
                    : []),
                ]}
              />
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Justification</p>
                <p className="text-sm">{r.justification}</p>
              </div>
              <div>
                <p className="mb-3 text-sm font-semibold">Approval</p>
                <ApprovalSteps
                  steps={r.steps}
                  submittedAt={r.submittedAt}
                  submittedById={r.requesterId}
                />
              </div>
              {r.status === "approved" && r.hiringStatus !== "Fulfilled" ? (
                <div className="rounded-lg border bg-muted/30 p-4">
                  <p className="text-sm font-medium">Next step: open the job in Recruitment</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Post the vacancy and track candidates against this request.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" asChild>
                      <Link to="/recruitment">
                        <Users /> Open job
                      </Link>
                    </Button>
                    {canEdit && r.hiringStatus === "Hiring not started" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={hiring.pending}
                        onClick={() => act(() => hiring.run(r.id, "Hiring"), "Marked as hiring")}
                      >
                        Mark as hiring
                      </Button>
                    ) : null}
                    {canEdit && r.hiringStatus === "Hiring" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={hiring.pending}
                        onClick={() =>
                          act(() => hiring.run(r.id, "Fulfilled"), "Request fulfilled")
                        }
                      >
                        Mark as fulfilled
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
            {r.status === "pending" &&
            (canAct || canEdit || r.requesterId === session.employee.id) ? (
              <div className="mt-auto flex flex-wrap justify-end gap-2 border-t px-6 py-3">
                {canEdit || r.requesterId === session.employee.id ? (
                  <Button
                    variant="ghost"
                    className="text-muted-foreground"
                    disabled={cancel.pending}
                    onClick={() => act(() => cancel.run(r.id), "Request cancelled")}
                  >
                    Cancel request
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
              title="Approve headcount request"
              description={`${r.headcount} × ${positionName(r.positionId)} at ${branchName(r.branchId)}, salary impact about ${idr(r.headcount * 13 * (employees.find((e) => e.positionId === r.positionId)?.basicSalary ?? 0))} a year.`}
              confirmLabel="Approve"
              noteLabel="Note (optional)"
              onConfirm={(note) =>
                act(
                  () => approve.run(`emp-mpp:${r.id}`, session.employee.id, note || undefined),
                  "Request approved",
                )
              }
            />
            <DecisionDialog
              open={decision === "reject"}
              onOpenChange={(v) => !v && setDecision(null)}
              title="Reject headcount request"
              confirmLabel="Reject"
              destructive
              noteRequired
              noteLabel="Reason"
              onConfirm={(note) =>
                act(
                  () => reject.run(`emp-mpp:${r.id}`, session.employee.id, note),
                  "Request rejected",
                )
              }
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
