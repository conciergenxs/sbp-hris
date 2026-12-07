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
import { Check, Loader2, Plus, Rocket, Users, X } from "lucide-react";
import { toast } from "sonner";
import { DetailList, Metric, PageHeader, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { FilterChip, RowActions } from "@/components/employees/ui";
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
import { listRecruitments, type RecruitmentRow } from "@/lib/api/recruitment";
import {
  OpenRecruitmentDialog,
  type RecruitmentPrefill,
} from "@/components/recruitment/open-recruitment-dialog";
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
  h === "Filled" ? "success" : h === "Hiring" ? "info" : "neutral";

const hiringLabel = (r: MppRequest) =>
  r.hiringStatus === "Hiring" ? `${r.filled} of ${r.headcount} filled` : r.hiringStatus;

/** The open recruitment hiring for a request: the one linked to it, else any for its role and site. */
function runFor(r: MppRequest, runs: RecruitmentRow[] | undefined) {
  const open = (runs ?? []).filter((x) => !x.closed);
  return (
    open.find((x) => x.mppRequestId === r.id) ??
    open.find((x) => x.positionId === r.positionId && x.branchId === r.branchId)
  );
}

const prefillOf = (r: MppRequest): RecruitmentPrefill => ({
  mppRequestId: r.id,
  mppNumber: r.number,
  headcount: r.headcount,
  positionId: r.positionId,
  branchId: r.branchId,
});

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const session = useSession();
  const scope = useScope();
  const year = today().getFullYear();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const plan = useApi(() => listManpowerPlan(year), [year]);
  const reqs = useApi(listMppRequests, []);
  const canRecruit = session.can("recruitment");
  const runs = useApi(
    () => (canRecruit ? listRecruitments(scope.entityIds) : Promise.resolve([])),
    [canRecruit, scope.entityIds.join(",")],
  );
  const [recruitFor, setRecruitFor] = useState<MppRequest | null>(null);
  const [recruitOpen, setRecruitOpen] = useState(false);
  const startRecruitment = (r: MppRequest) => {
    setRecruitFor(r);
    setRecruitOpen(true);
  };
  const [view, setView] = useState<View>(search.open ? "requests" : "planning");
  const [editing, setEditing] = useState<MppRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [gapFocus, setGapFocus] = useState(false);
  const [reqFocus, setReqFocus] = useState(false);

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
        <span className="block max-w-[220px] truncate font-medium">
          {departmentName(p.departmentId)}
        </span>
      ),
      sort: (p) => departmentName(p.departmentId),
      csv: (p) => departmentName(p.departmentId),
    },
    {
      key: "site",
      header: "Site",
      cell: (p) => <span className="block max-w-[220px] truncate">{branchName(p.branchId)}</span>,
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
      cell: (p) => num(p.planned),
      sort: (p) => p.planned,
    },
    {
      key: "gap",
      header: "Gap",
      cell: (p) => {
        const g = p.planned - p.actual;
        return g === 0 ? (
          <span className="text-muted-foreground">On plan</span>
        ) : g > 0 ? (
          <span className="whitespace-nowrap">{g} to hire</span>
        ) : (
          <StatusBadge tone="warning">{`${-g} over plan`}</StatusBadge>
        );
      },
      sort: (p) => p.planned - p.actual,
      csv: (p) => p.planned - p.actual,
    },
    {
      key: "pipeline",
      header: "Requests",
      cell: (p) =>
        p.openRequests || p.approvedOpen ? (
          <span className="whitespace-nowrap text-muted-foreground">
            {[
              p.openRequests ? `${p.openRequests} waiting` : "",
              p.approvedOpen ? `${p.approvedOpen} approved` : "",
            ]
              .filter(Boolean)
              .join(", ")}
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
      cell: () => null,
      csv: (p) => p.budget,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "use",
      header: "Budget used",
      cell: (p) => {
        const u = p.budget ? (p.actualCost / p.budget) * 100 : 0;
        return (
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
              <div
                className={u > 100 ? "h-full bg-danger" : "h-full bg-plum/70"}
                style={{ width: `${Math.min(100, u)}%` }}
              />
            </div>
            {u > 100 ? (
              <StatusBadge tone="danger">{pct(u, 0)}</StatusBadge>
            ) : (
              <span className="text-[13px] text-muted-foreground tabular">{pct(u, 0)}</span>
            )}
          </div>
        );
      },
      sort: (p) => (p.budget ? p.actualCost / p.budget : 0),
      csv: (p) => p.actualCost,
      hideOnMobile: true,
    },
  ];

  const reqCols: Column<MppRequest>[] = [
    {
      key: "position",
      header: "Position",
      cell: (r) => (
        <span className="block max-w-[220px] truncate font-medium">
          {positionName(r.positionId)}
        </span>
      ),
      sort: (r) => positionName(r.positionId),
      csv: (r) => positionName(r.positionId),
    },
    {
      key: "site",
      header: "Site",
      cell: (r) => <span className="block max-w-[200px] truncate">{branchName(r.branchId)}</span>,
      sort: (r) => branchName(r.branchId),
      csv: (r) => branchName(r.branchId),
      hideOnMobile: true,
    },
    {
      key: "type",
      header: "Type",
      cell: (r) => <span className="whitespace-nowrap">{r.type}</span>,
      sort: (r) => r.type,
      hideOnMobile: true,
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
      align: "right",
      cell: (r) => <span className="whitespace-nowrap">{fmtMonth(r.startMonth)}</span>,
      sort: (r) => r.startMonth,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) =>
        r.status === "pending" ? (
          <StatusBadge tone="warning" dot>
            Waiting approval
          </StatusBadge>
        ) : r.status === "approved" ? (
          r.hiringStatus === "Filled" ? (
            <span className="text-muted-foreground">Filled</span>
          ) : (
            <StatusBadge tone={hiringTone(r.hiringStatus)}>{hiringLabel(r)}</StatusBadge>
          )
        ) : (
          <span className="text-muted-foreground">{reqState(r).label}</span>
        ),
      sort: (r) => reqState(r).label,
      csv: (r) => (r.status === "approved" ? hiringLabel(r) : reqState(r).label),
    },
    {
      key: "number",
      header: "Number",
      cell: () => null,
      sort: (r) => r.submittedAt,
      csv: (r) => r.number,
      className: "hidden",
      headClassName: "hidden",
    },
    {
      key: "act",
      header: "",
      align: "right",
      className: "w-28",
      cell: (r) =>
        r.status === "pending" &&
        canActOn(r.steps, session.employee.id, session.role.key === "super-admin") ? (
          <RowActions>
            <Button size="sm" variant="outline" onClick={() => openReq(r.id)}>
              Review
            </Button>
          </RowActions>
        ) : canRecruit && r.status === "approved" && r.hiringStatus !== "Filled" ? (
          <RowActions>
            <RecruitButton
              size="sm"
              run={runFor(r, runs.data)}
              onOpen={() => startRecruitment(r)}
            />
          </RowActions>
        ) : null,
    },
  ];

  const entityOptions = entities.filter((e) => scope.entityIds.includes(e.id));
  const reqRows = reqFocus ? requests?.filter((r) => r.status === "pending") : requests;
  const planRows = gapFocus ? rows?.filter((p) => p.planned > p.actual) : rows;

  return (
    <div>
      <PageHeader
        title="Manpower planning"
        description={`Headcount and salary budget against the ${year} plan.`}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> Request headcount
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label={`Planned headcount ${year}`}
          value={num(totals.planned)}
          foot={`${num(totals.actual)} employed today`}
        />
        <Metric
          label="Open positions"
          value={num(totals.gap)}
          foot="Planned, not yet filled"
          onClick={() => {
            setGapFocus((v) => !(v && view === "planning"));
            setView("planning");
          }}
          active={gapFocus && view === "planning"}
        />
        <Metric
          label="Requests waiting approval"
          value={num(pendingReqs.length)}
          tone={pendingReqs.length ? "warning" : "default"}
          foot={`${num(pendingReqs.reduce((s, r) => s + r.headcount, 0))} headcount requested`}
          onClick={() => {
            setReqFocus((v) => !(v && view === "requests"));
            setView("requests");
          }}
          active={reqFocus && view === "requests"}
        />
        <Metric
          label="Salary budget used"
          value={totals.budget ? pct((totals.cost / totals.budget) * 100, 0) : "-"}
          foot={`${idrShort(totals.cost)} of ${idrShort(totals.budget)} a year`}
        />
      </div>
      <Segmented
        className="mb-4"
        value={view}
        onChange={(v) => {
          setGapFocus(false);
          setReqFocus(false);
          setView(v);
        }}
        options={[
          { value: "planning", label: "Plan by department" },
          { value: "requests", label: "Headcount requests", count: requests?.length },
        ]}
      />

      {view === "planning" ? (
        <div className="grid gap-6">
          <Panel flush>
            <DataTable
              rows={planRows}
              loading={plan.loading}
              columns={planCols}
              rowKey={(p) => p.id}
              searchText={(p) => `${departmentName(p.departmentId)} ${branchName(p.branchId)}`}
              searchPlaceholder="Search departments"
              onRowClick={canEdit ? (p) => setEditing(p) : undefined}
              toolbar={
                gapFocus ? (
                  <FilterChip onClear={() => setGapFocus(false)}>Needs hiring</FilterChip>
                ) : null
              }
              filters={[
                {
                  key: "site",
                  label: "Sites",
                  options: branches
                    .filter((b) => scope.entityIds.includes(b.entityId))
                    .map((b) => ({ value: b.id, label: b.name })),
                  match: (p, v) => p.branchId === v,
                },
                ...(gapFocus
                  ? []
                  : [
                      {
                        key: "gap",
                        label: "Gaps",
                        options: [
                          { value: "hire", label: "Needs hiring" },
                          { value: "over", label: "Over plan" },
                          { value: "on", label: "On plan" },
                        ],
                        match: (p: MppRow, v: string) =>
                          v === "hire"
                            ? p.planned > p.actual
                            : v === "over"
                              ? p.planned < p.actual
                              : p.planned === p.actual,
                      },
                    ]),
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
              ]}
              exportName={`manpower-plan-${year}`}
              initialSort={{ key: "gap", dir: "desc" }}
              pageSize={30}
              emptyTitle="No plan for this year"
            />
          </Panel>
          <Panel title="Headcount by department" description={`Current against the ${year} plan`}>
            {chart.length ? (
              <div className="h-64">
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
                      height={64}
                      angle={-30}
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
                      maxBarSize={18}
                    />
                    <Bar
                      dataKey="Planned"
                      fill={CHART.amber}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : null}
          </Panel>
        </div>
      ) : (
        <Panel flush>
          <DataTable
            rows={reqRows}
            loading={reqs.loading}
            columns={reqCols}
            rowKey={(r) => r.id}
            searchText={(r) =>
              `${r.number} ${positionName(r.positionId)} ${personName(r.requesterId)}`
            }
            searchPlaceholder="Search requests"
            toolbar={
              reqFocus ? (
                <FilterChip onClear={() => setReqFocus(false)}>Waiting approval</FilterChip>
              ) : null
            }
            filters={[
              ...(reqFocus
                ? []
                : [
                    {
                      key: "status",
                      label: "Statuses",
                      options: ["Need approval", "Approved", "Rejected", "Cancelled"].map((s) => ({
                        value: s,
                        label: s === "Need approval" ? "Waiting approval" : s,
                      })),
                      match: (r: MppRequest, v: string) => reqState(r).label === v,
                    },
                  ]),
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
      <RequestSheet
        r={selected}
        onClose={() => openReq(undefined)}
        canEdit={canEdit}
        recruit={
          canRecruit && selected
            ? { run: runFor(selected, runs.data), onOpen: () => startRecruitment(selected) }
            : null
        }
      />
      {recruitFor ? (
        <OpenRecruitmentDialog
          key={recruitFor.id}
          prefill={prefillOf(recruitFor)}
          open={recruitOpen}
          onOpenChange={setRecruitOpen}
          onLaunched={(run) => {
            setRecruitOpen(false);
            void navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: run.id } });
          }}
        />
      ) : null}
    </div>
  );
}

/** "View recruitment" when a run is already open for the request, else "Open recruitment". */
function RecruitButton({
  run,
  onOpen,
  size,
}: {
  run: RecruitmentRow | undefined;
  onOpen: () => void;
  size?: "sm";
}) {
  return run ? (
    <Button size={size} variant="outline" asChild>
      <Link to="/recruitment/jobs/$jobId" params={{ jobId: run.id }}>
        {size ? null : <Users />} View recruitment
      </Link>
    </Button>
  ) : (
    <Button size={size} variant={size ? "outline" : "default"} onClick={onOpen}>
      {size ? null : <Rocket />} Open recruitment
    </Button>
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
            Goes to Human Capital and the director for approval.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Request type" required className="sm:col-span-2">
            <Segmented
              variant="pill"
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
  recruit,
}: {
  r?: MppRequest;
  onClose: () => void;
  canEdit: boolean;
  /** Set when the viewer can open or view the recruitment for this request. */
  recruit: { run: RecruitmentRow | undefined; onOpen: () => void } | null;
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
            <div className="grid min-w-0 grid-cols-1 gap-5 px-6 py-5">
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
                          value:
                            r.hiringStatus === "Hiring not started"
                              ? r.hiringStatus
                              : `${r.filled} of ${r.headcount} filled`,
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
            </div>
            {r.status === "approved" && r.hiringStatus !== "Filled" && (canEdit || recruit) ? (
              <div className="mt-auto flex flex-wrap justify-end gap-2 border-t px-6 py-3">
                {canEdit && r.hiringStatus === "Hiring not started" ? (
                  <Button
                    variant="outline"
                    disabled={hiring.pending}
                    onClick={() => act(() => hiring.run(r.id, "Hiring"), "Marked as hiring")}
                  >
                    Mark as hiring
                  </Button>
                ) : null}
                {canEdit && r.hiringStatus === "Hiring" ? (
                  <Button
                    variant="outline"
                    disabled={hiring.pending}
                    onClick={() => act(() => hiring.run(r.id, "Filled"), "Request filled")}
                  >
                    Mark as filled
                  </Button>
                ) : null}
                {recruit ? <RecruitButton run={recruit.run} onOpen={recruit.onOpen} /> : null}
              </div>
            ) : null}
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
