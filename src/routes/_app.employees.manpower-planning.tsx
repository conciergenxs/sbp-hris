/**
 * Manpower planning, as in Talenta: a yearly plan of headcount per job
 * position and month, requisitions (new headcount or replacement) checked
 * against it and approved once by the Super Admin, the upload history of the
 * plan, and the request form settings. Hiring itself happens in Recruitment.
 */
import { companyName, companyOptions } from "@/components/app/company";
import { SheetActions } from "@/components/app/sheet-actions";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarRange,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Info,
  Lock,
  MoreHorizontal,
  Plus,
  Rocket,
  Search,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Metric, PageHeader, Panel, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { EmployeePicker, Field, SelectField, errorMessage } from "@/components/employees/fields";
import { ApprovalSteps, canActOn } from "@/components/employees/approval-steps";
import { DecisionDialog } from "@/components/employees/decision-dialog";
import { ImportFlow } from "@/components/employees/import-flow";
import { downloadCsv } from "@/components/employees/csv";
import { cancelMppRequest, listMppRequests, type MppRequest } from "@/lib/api/employees";
import {
  addMonthKey,
  createRequisition,
  getMppSettings,
  importPlan,
  listPlan,
  listPlanUploads,
  MONTHS_SHORT,
  MPP_FIELD_LABELS,
  mppSettingsNow,
  planCheck,
  planYears,
  requestMonths,
  requisitionApprover,
  requisitionExtrasOf,
  saveMppSettings,
  type MppSettings,
  type PlanImportRow,
  type PlanRow,
  type PlanUpload,
  type WorkplaceType,
} from "@/lib/api/employees-mpp";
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
  EMPLOYMENT_STATUSES,
  jobLevels,
  jobPositions,
  positionById,
  type EmploymentStatus,
  branchById,
} from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  branchName,
  departmentName,
  levelName,
  personName,
  positionName,
} from "@/mocks/employees/labels";
import { fmtDate, fmtDateTime, fmtMonth, idrShort, num } from "@/lib/format";
import { today } from "@/mocks/dates";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";
import { SHOW_SETTINGS } from "@/lib/features";

type View = "planning" | "requisitions" | "history" | "settings";
const VIEWS: View[] = ["planning", "requisitions", "history", "settings"];

export const Route = createFileRoute("/_app/employees/manpower-planning")({
  validateSearch: (s: Record<string, unknown>): { open?: string; view?: View } => ({
    open: typeof s.open === "string" ? s.open : undefined,
    view: VIEWS.includes(s.view as View) ? (s.view as View) : undefined,
  }),
  component: Page,
});

const shortMonth = (key: string) => `${MONTHS_SHORT[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;
const periodOf = (r: MppRequest) => {
  const end = requisitionExtrasOf(r.id)?.endMonth;
  if (!end) return `From ${shortMonth(r.startMonth)}`;
  return end.slice(0, 4) === r.startMonth.slice(0, 4)
    ? `${MONTHS_SHORT[Number(r.startMonth.slice(5)) - 1]} to ${shortMonth(end)}`
    : `${shortMonth(r.startMonth)} to ${shortMonth(end)}`;
};

function reqState(r: MppRequest): { label: string; tone: Tone } {
  if (r.status === "pending") return { label: "Need approval", tone: "warning" };
  if (r.status === "approved") return { label: "Approved", tone: "success" };
  if (r.status === "rejected") return { label: "Rejected", tone: "danger" };
  return { label: "Canceled", tone: "neutral" };
}

/** Talenta's hiring statuses; only approved requisitions have one. */
function hiringState(r: MppRequest): { label: string; tone: Tone } | null {
  if (r.status !== "approved") return null;
  if (r.hiringStatus === "Filled") return { label: "Fulfilled", tone: "success" };
  if (r.hiringStatus === "Hiring") return { label: "Hiring", tone: "info" };
  return { label: "Hiring not started", tone: "neutral" };
}

/** The open job listing hiring for a requisition: linked to it, else any for its role and site. */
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
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const canRecruit = session.can("recruitment");
  const view: View = search.view ?? (search.open ? "requisitions" : "planning");
  const go = (v: View) =>
    navigate({ to: "/employees/manpower-planning", search: { view: v }, replace: true });
  const openReq = (id?: string) =>
    navigate({
      to: "/employees/manpower-planning",
      search: { view: "requisitions", open: id },
      replace: true,
    });

  const reqs = useApi(listMppRequests, []);
  const runs = useApi(
    () => (canRecruit ? listRecruitments(scope.entityIds) : Promise.resolve([])),
    [canRecruit, scope.entityIds.join(",")],
  );
  const requests = useMemo(
    () => reqs.data?.filter((r) => scope.entityIds.includes(r.entityId)),
    [reqs.data, scope.entityIds],
  );
  const selected = requests?.find((r) => r.id === search.open);

  const [requesting, setRequesting] = useState<MppRequest["type"] | null>(null);
  const [planning, setPlanning] = useState(false);
  const [recruitFor, setRecruitFor] = useState<MppRequest | null>(null);
  const [recruitOpen, setRecruitOpen] = useState(false);
  const startRecruitment = (r: MppRequest) => {
    setRecruitFor(r);
    setRecruitOpen(true);
  };
  const needApproval = requests?.filter((r) => r.status === "pending").length ?? 0;

  return (
    <div>
      <PageHeader
        title="Manpower planning"
        actions={
          canEdit ? (
            <>
              <Button variant="outline" onClick={() => setPlanning(true)}>
                <FileSpreadsheet /> Create planning
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button>
                    <Plus /> Request <ChevronDown className="-mr-1 opacity-80" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuItem onClick={() => setRequesting("New headcount")}>
                    <UserPlus /> New headcount
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setRequesting("Replacement")}>
                    <UserMinus /> Replacement
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null
        }
      />

      <Segmented
        variant="pill"
        className="mb-5"
        value={view}
        onChange={go}
        options={[
          { value: "planning", label: "Planning" },
          {
            value: "requisitions",
            label: "Requisitions",
            count: needApproval || undefined,
          },
          { value: "history", label: "Planning history" },
          { value: "settings", label: "Settings" },
        ]}
      />

      {view === "planning" ? (
        <PlanningView requests={requests} runs={runs.data} />
      ) : view === "requisitions" ? (
        <RequisitionsView
          requests={requests}
          loading={reqs.loading}
          runs={runs.data}
          canRecruit={canRecruit}
          onOpen={openReq}
          onRecruit={startRecruitment}
        />
      ) : view === "history" ? (
        <HistoryView />
      ) : (
        <SettingsView canEdit={canEdit} />
      )}

      <RequisitionSheet
        request={selected}
        run={selected ? runFor(selected, runs.data) : undefined}
        canRecruit={canRecruit}
        onRecruit={startRecruitment}
        onClose={() => openReq(undefined)}
      />
      <RequestSheet
        type={requesting}
        onClose={() => setRequesting(null)}
        onCreated={(r) => {
          setRequesting(null);
          openReq(r.id);
        }}
      />
      <CreatePlanningSheet open={planning} onOpenChange={setPlanning} />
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

// ── Planning ───────────────────────────────────────────────────────────────

const PAGE = 20;

function PlanningView({
  requests,
  runs,
}: {
  requests: MppRequest[] | undefined;
  runs: RecruitmentRow[] | undefined;
}) {
  const scope = useScope();
  const years = planYears();
  const thisYear = today().getFullYear();
  const [year, setYear] = useState(years.includes(thisYear + 1) ? thisYear + 1 : thisYear);
  const plan = useApi(() => listPlan(year), [year]);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("all");
  const [site, setSite] = useState("all");
  const [show, setShow] = useState<"all" | "hire" | "over">("all");
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [q, dept, site, show, year]);

  const rows = useMemo(
    () =>
      (plan.data ?? [])
        .filter((p) => scope.entityIds.includes(p.entityId))
        // Positions whose plan moves come first; the rest by department.
        .sort(
          (a, b) =>
            Math.max(...b.months.map((m) => Math.abs(m - b.current))) -
              Math.max(...a.months.map((m) => Math.abs(m - a.current))) ||
            departmentName(a.departmentId).localeCompare(departmentName(b.departmentId)) ||
            positionName(a.positionId).localeCompare(positionName(b.positionId)),
        ),
    [plan.data, scope.entityIds],
  );
  const peakGap = (p: PlanRow) => Math.max(...p.months) - p.current;
  const shown = rows.filter(
    (p) =>
      (!q.trim() ||
        `${positionName(p.positionId)} ${branchName(p.branchId)} ${departmentName(p.departmentId)}`
          .toLowerCase()
          .includes(q.trim().toLowerCase())) &&
      (dept === "all" || p.departmentId === dept) &&
      (site === "all" || branchById(p.branchId)?.entityId === site) &&
      (show === "all" || (show === "hire" ? peakGap(p) > 0 : p.months.some((m) => m < p.current))),
  );
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const pageRows = shown.slice(page * PAGE, page * PAGE + PAGE);

  const yearReqs = (requests ?? []).filter(
    (r) =>
      r.startMonth.startsWith(String(year)) && (r.status === "pending" || r.status === "approved"),
  );
  const totals = {
    current: rows.reduce((s, p) => s + p.current, 0),
    planned: rows.reduce((s, p) => s + (p.months[11] ?? 0), 0),
    budget: rows.reduce((s, p) => s + p.budget, 0),
    processed: yearReqs.reduce((s, r) => s + r.headcount, 0),
    open: (runs ?? []).filter((r) => !r.closed).length,
  };
  const nowKey = `${thisYear}-${String(today().getMonth() + 1).padStart(2, "0")}`;

  return (
    <>
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg border bg-card p-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label="Previous year"
            disabled={!years.includes(year - 1)}
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-[4.5rem] text-center text-sm font-semibold tabular">{year}</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label="Next year"
            disabled={!years.includes(year + 1)}
            onClick={() => setYear(year + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() =>
            downloadCsv(
              `manpower-plan-${year}`,
              [
                "Job position",
                "Department",
                "Site",
                "Current HC",
                ...MONTHS_SHORT,
                "Salary budget",
              ],
              shown.map((p) => [
                positionName(p.positionId),
                departmentName(p.departmentId),
                branchName(p.branchId),
                p.current,
                ...p.months,
                p.budget,
              ]),
            )
          }
        >
          <Download /> Export
        </Button>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Metric label="Total current" value={num(totals.current)} foot="Active employees today" />
        <Metric
          label="Total planned"
          value={num(totals.planned)}
          foot={`Dec ${year}, budget ${idrShort(totals.budget)}`}
        />
        <Metric
          label="Processed request"
          value={num(totals.processed)}
          foot={`In ${yearReqs.length} requisitions for ${year}`}
        />
        <Metric
          label="Total open job listing"
          value={num(totals.open)}
          foot="Open in Recruitment"
        />
      </div>

      <Panel flush>
        <div className="flex flex-wrap items-center gap-2 border-b px-6 py-3.5">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search job positions"
              className="h-9 pl-8"
            />
          </div>
          <SelectField
            className="w-48"
            value={dept}
            onChange={setDept}
            options={[
              { value: "all", label: "All departments" },
              ...departments.map((d) => ({ value: d.id, label: d.name })),
            ]}
          />
          <SelectField
            className="w-48"
            value={site}
            onChange={setSite}
            options={[{ value: "all", label: "All companies" }, ...companyOptions(scope.entityIds)]}
          />
          <SelectField
            className="w-44"
            value={show}
            onChange={(v) => setShow(v as typeof show)}
            options={[
              { value: "all", label: "All positions" },
              { value: "hire", label: "Still to hire" },
              { value: "over", label: "Over plan" },
            ]}
          />
          <p className="ml-auto flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <span className="font-semibold text-primary">+n</span> still to hire
            <span className="ml-2 font-semibold text-danger">−n</span> over plan
          </p>
        </div>

        {plan.loading && !plan.data ? (
          <p className="px-6 py-12 text-center text-sm text-muted-foreground">Loading plan</p>
        ) : !shown.length ? (
          <div className="px-6 py-14 text-center">
            <p className="font-medium">No plan for these filters</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Create planning for {year} to set the headcount per job position and month.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/45 text-[13px] text-muted-foreground">
                  <th className="sticky left-0 z-[1] min-w-[230px] bg-[color-mix(in_srgb,var(--muted)_45%,var(--card))] py-2.5 pl-6 pr-3 text-left font-medium shadow-[inset_-1px_0_0_var(--border)]">
                    Job Position
                  </th>
                  <th className="px-2 py-2.5 font-medium">Current HC</th>
                  {MONTHS_SHORT.map((m, i) => {
                    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
                    return (
                      <th
                        key={m}
                        className={cn(
                          "w-[56px] px-1 py-2.5 text-center font-medium",
                          key === nowKey && "text-primary",
                        )}
                      >
                        {m}
                      </th>
                    );
                  })}
                  <th className="w-4 pr-6" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {pageRows.map((p) => (
                  <tr key={p.id} className="group/row hover:bg-accent/40">
                    <td className="sticky left-0 z-[1] bg-card py-2.5 pl-6 pr-3 shadow-[inset_-1px_0_0_var(--border)] group-hover/row:bg-[color-mix(in_srgb,var(--accent)_40%,var(--card))]">
                      <span className="block max-w-[220px] truncate font-medium">
                        {positionName(p.positionId)}
                      </span>
                      <span className="block max-w-[220px] truncate text-[12px] text-muted-foreground">
                        {departmentName(p.departmentId)},{" "}
                        {companyName(branchById(p.branchId)?.entityId)}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 font-medium tabular">{p.current}</td>
                    {p.months.map((m, i) => {
                      const key = `${year}-${String(i + 1).padStart(2, "0")}`;
                      const gap = m - p.current;
                      const past = key < nowKey;
                      const left = Math.max(0, m - p.current - p.requested[i]!);
                      return (
                        <td key={i} className={cn("px-1 py-1.5 text-center", past && "opacity-55")}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                className={cn(
                                  "mx-auto flex w-[50px] cursor-default flex-col items-center rounded-md py-1 hover:bg-muted",
                                  key === nowKey && "ring-1 ring-primary/30",
                                )}
                              >
                                <span className="font-medium tabular">{m}</span>
                                <span
                                  className={cn(
                                    "text-[11px] font-semibold leading-tight tabular",
                                    gap > 0
                                      ? "text-primary"
                                      : gap < 0
                                        ? "text-danger"
                                        : "text-muted-foreground/50",
                                  )}
                                >
                                  {gap > 0 ? `+${gap}` : gap < 0 ? `−${-gap}` : "·"}
                                </span>
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="w-56 p-3 text-[13px]">
                              <p className="mb-1.5 font-semibold">
                                {positionName(p.positionId)}, {MONTHS_SHORT[i]} {year}
                              </p>
                              <Row k="Planned" v={m} />
                              <Row k="Current" v={p.current} />
                              <Row k="In requisitions" v={p.requested[i]!} />
                              <Row
                                k={gap < 0 ? "Over plan" : "Still to request"}
                                v={gap < 0 ? -gap : left}
                                strong
                              />
                            </TooltipContent>
                          </Tooltip>
                        </td>
                      );
                    })}
                    <td className="pr-6" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {shown.length ? (
          <div className="flex items-center justify-between gap-3 border-t px-6 py-3 text-xs text-muted-foreground">
            <span className="tabular">
              {num(page * PAGE + 1)}–{num(Math.min(shown.length, (page + 1) * PAGE))} of{" "}
              {num(shown.length)} positions
            </span>
            {pages > 1 ? (
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                  aria-label="Previous page"
                >
                  <ChevronLeft />
                </Button>
                <span className="px-2 tabular">
                  Page {page + 1} of {pages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  disabled={page >= pages - 1}
                  onClick={() => setPage(page + 1)}
                  aria-label="Next page"
                >
                  <ChevronRight />
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Panel>
    </>
  );
}

function Row({ k, v, strong }: { k: string; v: number; strong?: boolean }) {
  return (
    <p className={cn("flex justify-between gap-3", strong && "mt-1 border-t pt-1 font-semibold")}>
      <span className={strong ? "" : "text-muted-foreground"}>{k}</span>
      <span className="tabular">{num(v)}</span>
    </p>
  );
}

// ── Requisitions ─────────────────────────────────────────────────────────────

function RequisitionsView({
  requests,
  loading,
  runs,
  canRecruit,
  onOpen,
  onRecruit,
}: {
  requests: MppRequest[] | undefined;
  loading: boolean;
  runs: RecruitmentRow[] | undefined;
  canRecruit: boolean;
  onOpen: (id: string) => void;
  onRecruit: (r: MppRequest) => void;
}) {
  const session = useSession();
  const canDecide = (r: MppRequest) =>
    r.status === "pending" &&
    canActOn(r.steps, session.employee.id, session.role.key === "super-admin");

  const columns: Column<MppRequest>[] = [
    {
      key: "number",
      header: "Request ID",
      icon: null,
      cell: (r) => <span className="whitespace-nowrap">{r.number}</span>,
      sort: (r) => r.submittedAt,
      csv: (r) => r.number,
    },
    {
      key: "position",
      header: "Job position",
      cell: (r) => (
        <span className="block max-w-[170px] leading-tight">
          <span className="block truncate font-medium">{positionName(r.positionId)}</span>
          <span className="block truncate text-[12px] text-muted-foreground">
            {companyName(r.entityId)}
            {r.type === "Replacement" ? ", replacement" : ""}
          </span>
        </span>
      ),
      sort: (r) => positionName(r.positionId),
      csv: (r) => positionName(r.positionId),
    },
    {
      key: "type",
      header: "Request type",
      cell: (r) => r.type,
      sort: (r) => r.type,
      optional: "hidden",
    },
    {
      key: "headcount",
      header: "Headcount",
      icon: null,
      align: "right",
      cell: (r) => (
        <span className="whitespace-nowrap tabular">
          {r.headcount}
          {r.status === "approved" && r.filled ? (
            <span className="block text-[12px] text-muted-foreground">{r.filled} hired</span>
          ) : null}
        </span>
      ),
      sort: (r) => r.headcount,
    },
    {
      key: "period",
      header: "Period",
      cell: (r) => <span className="whitespace-nowrap">{periodOf(r)}</span>,
      sort: (r) => r.startMonth,
      csv: (r) => periodOf(r),
    },
    {
      key: "requester",
      header: "Requester",
      cell: (r) => <span className="whitespace-nowrap">{personName(r.requesterId)}</span>,
      sort: (r) => personName(r.requesterId),
      optional: "hidden",
    },
    {
      key: "submitted",
      header: "Request date",
      cell: (r) => <span className="whitespace-nowrap tabular">{fmtDate(r.submittedAt)}</span>,
      sort: (r) => r.submittedAt,
      optional: "hidden",
    },
    {
      key: "status",
      header: "Request status",
      cell: (r) => {
        const s = reqState(r);
        return (
          <StatusBadge tone={s.tone} dot={r.status === "pending"}>
            {s.label}
          </StatusBadge>
        );
      },
      sort: (r) => reqState(r).label,
      csv: (r) => reqState(r).label,
    },
    {
      key: "hiring",
      header: "Hiring status",
      cell: (r) => {
        const h = hiringState(r);
        return h ? (
          <StatusBadge tone={h.tone}>{h.label}</StatusBadge>
        ) : (
          <span className="text-muted-foreground">-</span>
        );
      },
      sort: (r) => hiringState(r)?.label ?? "",
      csv: (r) => hiringState(r)?.label ?? "",
    },
    {
      key: "action",
      header: "",
      align: "right",
      className: "w-px",
      cell: (r) => {
        const run = runFor(r, runs);
        return (
          <span className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            {canDecide(r) ? (
              <Button size="sm" variant="outline" className="h-8" onClick={() => onOpen(r.id)}>
                Review
              </Button>
            ) : r.status === "approved" && r.hiringStatus !== "Filled" && canRecruit ? (
              run ? (
                <Button size="sm" variant="outline" className="h-8" asChild>
                  <Link to="/recruitment/jobs/$jobId" params={{ jobId: run.id }}>
                    Hiring
                  </Link>
                </Button>
              ) : (
                <Button size="sm" variant="outline" className="h-8" onClick={() => onRecruit(r)}>
                  Job listing
                </Button>
              )
            ) : (
              <Button size="sm" variant="outline" className="h-8" onClick={() => onOpen(r.id)}>
                Details
              </Button>
            )}
          </span>
        );
      },
    },
  ];

  return (
    <Panel flush>
      <DataTable
        rows={requests}
        loading={loading}
        columns={columns}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.number} ${positionName(r.positionId)} ${branchName(r.branchId)}`}
        searchPlaceholder="Search ID or position"
        filters={[
          {
            key: "status",
            label: "Request statuses",
            options: ["Need approval", "Approved", "Rejected", "Canceled"].map((s) => ({
              value: s,
              label: s,
            })),
            match: (r, v) => reqState(r).label === v,
          },
          {
            key: "type",
            label: "Request types",
            options: ["New headcount", "Replacement"].map((s) => ({ value: s, label: s })),
            match: (r, v) => r.type === v,
          },
          {
            key: "hiring",
            label: "Hiring statuses",
            options: ["Hiring not started", "Hiring", "Fulfilled"].map((s) => ({
              value: s,
              label: s,
            })),
            match: (r, v) => hiringState(r)?.label === v,
          },
          {
            key: "dept",
            label: "Departments",
            options: departments.map((d) => ({ value: d.id, label: d.name })),
            match: (r, v) => r.departmentId === v,
          },
        ]}
        onRowClick={(r) => onOpen(r.id)}
        exportName="requisitions"
        initialSort={{ key: "number", dir: "desc" }}
        emptyTitle="No requisitions yet"
        emptyDescription="Request new headcount or a replacement when a team needs people."
      />
    </Panel>
  );
}

function RequisitionSheet({
  request: r,
  run,
  canRecruit,
  onRecruit,
  onClose,
}: {
  request?: MppRequest;
  run: RecruitmentRow | undefined;
  canRecruit: boolean;
  onRecruit: (r: MppRequest) => void;
  onClose: () => void;
}) {
  const session = useSession();
  const approve = useMutation(approveInboxItem);
  const reject = useMutation(rejectInboxItem);
  const cancel = useMutation(cancelMppRequest);
  const [decision, setDecision] = useState<"reject" | "cancel" | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    setNote("");
    setNoteOpen(false);
  }, [r?.id]);
  if (!r) return <Sheet open={false} />;

  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const canAct =
    r.status === "pending" &&
    canActOn(r.steps, session.employee.id, session.role.key === "super-admin");
  const s = reqState(r);
  const h = hiringState(r);
  const ext = requisitionExtrasOf(r.id);
  const room = planCheck(r.positionId, r.branchId, r.startMonth);
  // The plan check before this requisition was counted in it.
  const roomBefore = room.hasPlan
    ? Math.max(
        0,
        room.planned -
          room.current -
          (room.requested - (r.status === "pending" || r.status === "approved" ? r.headcount : 0)),
      )
    : 0;
  const approver = employeeById(r.steps.find((x) => x.status === "waiting")?.approverId);
  const replaced = employeeById(r.replacedEmployeeId);

  const banner =
    r.status === "pending"
      ? canAct
        ? { tone: "action", text: "Your approval is needed. Approving lets HR open a job listing." }
        : {
            tone: "wait",
            text: `Waiting for ${approver?.fullName ?? "the Super Admin"} to approve.`,
          }
      : r.status === "approved"
        ? r.hiringStatus === "Filled"
          ? { tone: "done", text: "Fulfilled. Every requested position has been hired." }
          : r.hiringStatus === "Hiring"
            ? {
                tone: "info",
                text: `Hiring in progress: ${r.filled} of ${r.headcount} hired so far.`,
              }
            : {
                tone: "info",
                text: "Approved. Create a job listing in Recruitment to start hiring.",
              }
        : r.status === "rejected"
          ? {
              tone: "bad",
              text: `Rejected${r.steps.find((x) => x.note)?.note ? `: ${r.steps.find((x) => x.note)?.note}` : "."}`,
            }
          : { tone: "off", text: "Canceled before a decision." };

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="space-y-2 border-b px-6 pb-4 pt-5 text-left">
          <div className="flex items-center gap-2 pr-16">
            <SheetTitle className="text-lg">
              {r.headcount} × {positionName(r.positionId)}
            </SheetTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="neutral">{r.type}</StatusBadge>
            <StatusBadge tone={s.tone} dot={r.status === "pending"}>
              {s.label}
            </StatusBadge>
            {h ? <StatusBadge tone={h.tone}>{h.label}</StatusBadge> : null}
            <span className="text-[13px] text-muted-foreground tabular">{r.number}</span>
          </div>
          <SheetDescription>
            Requested by {personName(r.requesterId)}, {fmtDateTime(r.submittedAt)}
          </SheetDescription>
          {canEdit && r.status === "pending" ? (
            <div className="absolute right-14 top-4">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="More">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem className="text-danger" onClick={() => setDecision("cancel")}>
                    <X /> Cancel request
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null}
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <div
            className={cn(
              "flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-sm",
              banner.tone === "action" && "bg-magenta-soft/70",
              banner.tone === "wait" && "bg-warning-soft",
              banner.tone === "info" && "bg-info-soft",
              banner.tone === "done" && "bg-success-soft",
              banner.tone === "bad" && "bg-danger-soft",
              banner.tone === "off" && "bg-muted text-muted-foreground",
            )}
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 opacity-70" />
            <span>{banner.text}</span>
          </div>

          {r.status === "approved" ? (
            <section>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="font-semibold">Fulfilment</span>
                <span className="text-muted-foreground tabular">
                  {r.filled} of {r.headcount} hired
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-success"
                  style={{ width: `${(r.filled / r.headcount) * 100}%` }}
                />
              </div>
            </section>
          ) : null}

          <Section title="General information">
            <Facts
              rows={[
                ["Job position", positionName(r.positionId)],
                ["Job level", levelName(r.levelId)],
                ["Department", departmentName(r.departmentId)],
                ["Company", companyName(r.entityId)],
                ["Employment status", r.employmentStatus],
                ["Workplace type", ext?.workplaceType ?? "-"],
                ["Employment period", periodOf(r)],
                ...(replaced
                  ? ([
                      [
                        "Replacing",
                        <Link
                          key="r"
                          to="/employees/$employeeId"
                          params={{ employeeId: replaced.id }}
                          className="font-medium text-primary hover:underline"
                        >
                          {replaced.fullName}
                        </Link>,
                      ],
                    ] as [string, ReactNode][])
                  : []),
              ]}
            />
          </Section>

          <Section title="Requested headcount">
            {room.hasPlan ? (
              <div className="rounded-lg border">
                <div className="grid grid-cols-4 divide-x text-center">
                  <Stat k={`Planned, ${shortMonth(r.startMonth)}`} v={room.planned} />
                  <Stat k="Current" v={room.current} />
                  <Stat k="Room before" v={roomBefore} />
                  <Stat k="This request" v={r.headcount} />
                </div>
                <p
                  className={cn(
                    "border-t px-4 py-2.5 text-[13px]",
                    r.headcount > roomBefore ? "text-danger" : "text-muted-foreground",
                  )}
                >
                  {r.headcount > roomBefore
                    ? `Above the plan by ${r.headcount - roomBefore}. Approving it exceeds the planned headcount.`
                    : "Within the plan for this position and month."}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No plan for this position and site in {r.startMonth.slice(0, 4)} yet.
              </p>
            )}
          </Section>

          {r.justification || ext?.approverNote || ext?.recruiterNote ? (
            <Section title="Notes">
              <Facts
                rows={[
                  ...(r.justification
                    ? ([["Description", r.justification]] as [string, ReactNode][])
                    : []),
                  ...(ext?.approverNote
                    ? ([["For the approver", ext.approverNote]] as [string, ReactNode][])
                    : []),
                  ...(ext?.recruiterNote
                    ? ([["For the recruiter", ext.recruiterNote]] as [string, ReactNode][])
                    : []),
                ]}
                full
              />
            </Section>
          ) : null}

          <Section title="Approvals">
            <ApprovalSteps
              steps={r.steps}
              submittedAt={r.submittedAt}
              submittedById={ext?.createdById ?? r.requesterId}
              me={session.employee.id}
            />
          </Section>

          {r.status === "approved" ? (
            <Section title="Hiring">
              {run ? (
                <Link
                  to="/recruitment/jobs/$jobId"
                  params={{ jobId: run.id }}
                  className="flex items-center gap-3 rounded-lg border p-3 text-sm hover:border-primary/40 hover:bg-magenta-soft/30"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-plum/10 text-plum">
                    <Users className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {run.role}, {run.branchName}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">
                      {run.candidateCount} candidates, {run.hired} hired
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              ) : r.hiringStatus === "Filled" ? (
                <p className="text-sm text-muted-foreground">All positions are filled.</p>
              ) : canRecruit ? (
                <Button onClick={() => onRecruit(r)}>
                  <Rocket /> Create job listing
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Recruitment opens the job listing for this requisition.
                </p>
              )}
            </Section>
          ) : null}
        </div>

        {canAct ? (
          <SheetActions
            note={
              noteOpen ? (
                <Textarea
                  autoFocus
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  placeholder="Note for HR and the requester (optional)"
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
              disabled={
                approve.pending || (mppSettingsNow().approverNotesMandatory && !note.trim())
              }
              onClick={async () => {
                try {
                  await approve.run(
                    `emp-mpp:${r.id}`,
                    session.employee.id,
                    note.trim() || undefined,
                  );
                  toast.success("Requisition approved. HR can now open a job listing.");
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            >
              <Check /> Approve
            </Button>
          </SheetActions>
        ) : null}

        <DecisionDialog
          open={decision === "reject"}
          onOpenChange={(v) => !v && setDecision(null)}
          title="Reject requisition"
          description="The requester sees your reason."
          confirmLabel="Reject"
          destructive
          noteRequired
          noteLabel="Reason"
          onConfirm={async (n) => {
            try {
              await reject.run(`emp-mpp:${r.id}`, session.employee.id, n);
              toast.success("Requisition rejected");
            } catch (e) {
              toast.error(errorMessage(e));
            }
          }}
        />
        <DecisionDialog
          open={decision === "cancel"}
          onOpenChange={(v) => !v && setDecision(null)}
          title="Cancel this requisition?"
          description="It leaves the approver's queue. You can request again later."
          confirmLabel="Cancel request"
          destructive
          noteLabel="Reason (optional)"
          onConfirm={async () => {
            try {
              await cancel.run(r.id);
              toast.success("Requisition canceled");
            } catch (e) {
              toast.error(errorMessage(e));
            }
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2.5 text-sm font-semibold">{titleNode(title)}</h3>
      {children}
    </section>
  );
}

function Facts({ rows, full }: { rows: [string, ReactNode][]; full?: boolean }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3.5 text-sm", !full && "grid-cols-2")}>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[12px] text-muted-foreground">{k}</dt>
          <dd className="mt-0.5 leading-relaxed">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Stat({ k, v }: { k: string; v: number }) {
  return (
    <div className="px-2 py-3">
      <p className="text-lg font-semibold tabular">{num(v)}</p>
      <p className="text-[12px] text-muted-foreground">{k}</p>
    </div>
  );
}

// ── Request form ─────────────────────────────────────────────────────────────

const WORKPLACE: WorkplaceType[] = ["On site", "Hybrid", "Remote"];

function RequestSheet({
  type: initial,
  onClose,
  onCreated,
}: {
  type: MppRequest["type"] | null;
  onClose: () => void;
  onCreated: (r: MppRequest) => void;
}) {
  const session = useSession();
  const scope = useScope();
  const create = useMutation(createRequisition);
  const settings = mppSettingsNow();
  const months = requestMonths();
  const [type, setType] = useState<MppRequest["type"]>("New headcount");
  const [replaced, setReplaced] = useState<string | null>(null);
  const [start, setStart] = useState(months[1]!);
  const [ranged, setRanged] = useState(false);
  const [end, setEnd] = useState(months[6]!);
  const [positionId, setPositionId] = useState("");
  const [levelId, setLevelId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [status, setStatus] = useState<EmploymentStatus>("Contract");
  const [workplace, setWorkplace] = useState<WorkplaceType | "">("On site");
  const [headcount, setHeadcount] = useState(1);
  const [description, setDescription] = useState("");
  const [attachment, setAttachment] = useState<string | null>(null);
  const [approverNote, setApproverNote] = useState("");
  const [recruiterNote, setRecruiterNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!initial) return;
    setType(initial);
    setReplaced(null);
    setStart(months[1]!);
    setRanged(false);
    setEnd(months[6]!);
    setPositionId("");
    setLevelId("");
    setBranchId("");
    setStatus("Contract");
    setWorkplace("On site");
    setHeadcount(1);
    setDescription("");
    setAttachment(null);
    setApproverNote("");
    setRecruiterNote("");
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const pickReplaced = (id: string | null) => {
    setReplaced(id);
    const e = employeeById(id);
    if (!e) return;
    setPositionId(e.positionId);
    setLevelId(e.levelId);
    setBranchId(e.branchId);
    setStatus(e.status);
    setHeadcount(1);
  };
  const pos = positionById(positionId);
  const room = positionId && branchId ? planCheck(positionId, branchId, start) : null;
  const count = type === "Replacement" ? 1 : headcount;
  const over = !!room?.hasPlan && count > room.available;
  const isSuper = session.role.key === "super-admin";
  const f = settings.fields;
  const siteOpts = branches.filter((b) => scope.entityIds.includes(b.entityId));

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (type === "Replacement" && !replaced) errs.replaced = "Choose the employee being replaced.";
    if (!positionId) errs.position = "Choose the job position.";
    if (!branchId) errs.site = "Choose the site.";
    if (ranged && end < start) errs.end = "The period can't end before it starts.";
    if (f.description.enabled && f.description.mandatory && !description.trim())
      errs.description = "Describe the need for the approver and recruiter.";
    if (f.attachment.enabled && f.attachment.mandatory && !attachment)
      errs.attachment = "Attach a supporting document.";
    if (over && !settings.allowExceed)
      errs.headcount = room?.available
        ? `The plan leaves room for ${room.available}.`
        : "The plan has no room left for this month.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      const r = await create.run({
        type,
        positionId,
        branchId,
        levelId: f.jobLevel.enabled ? levelId || null : null,
        employmentStatus: status,
        headcount: count,
        startMonth: start,
        endMonth: ranged ? end : null,
        replacedEmployeeId: type === "Replacement" ? replaced : null,
        workplaceType: f.workplaceType.enabled && workplace ? workplace : null,
        description,
        approverNote,
        recruiterNote,
        createdById: session.employee.id,
      });
      toast.success(
        r.status === "approved"
          ? `${r.number} approved. You can open a job listing now.`
          : `${r.number} sent to ${personName(requisitionApprover())} for approval`,
      );
      onCreated(r);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Sheet open={!!initial} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle>
            Request {type === "Replacement" ? "replacement" : "new headcount"}
          </SheetTitle>
          <SheetDescription>
            {type === "Replacement"
              ? "Hire someone to take over the role of an employee who is leaving."
              : "Add headcount to a job position, checked against the manpower plan."}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <Segmented
            variant="pill"
            value={type}
            onChange={(v) => {
              setType(v);
              setErrors({});
            }}
            options={[
              { value: "New headcount", label: "New headcount" },
              { value: "Replacement", label: "Replacement" },
            ]}
          />

          {type === "Replacement" ? (
            <Field
              label="Employee replaced"
              required
              error={errors.replaced}
              hint="The job position, site and status are taken from this employee."
            >
              <EmployeePicker
                value={replaced}
                onChange={pickReplaced}
                includeInactive
                invalid={!!errors.replaced}
              />
            </Field>
          ) : null}

          <div className="space-y-3">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Employment start" required>
                <SelectField
                  value={start}
                  onChange={setStart}
                  options={months.map((m) => ({ value: m, label: fmtMonth(m) }))}
                />
              </Field>
              {ranged ? (
                <Field label="Employment end" required error={errors.end}>
                  <SelectField
                    value={end}
                    onChange={setEnd}
                    options={months
                      .filter((m) => m >= start)
                      .concat(addMonthKey(months[months.length - 1]!, 1))
                      .map((m) => ({ value: m, label: fmtMonth(m) }))}
                    invalid={!!errors.end}
                  />
                </Field>
              ) : null}
            </div>
            <label className="flex items-center gap-2.5 text-sm">
              <Checkbox checked={ranged} onCheckedChange={(v) => setRanged(!!v)} />
              Period with Range
              <span className="text-muted-foreground">
                {ranged ? "" : "(no end month: the need is open-ended)"}
              </span>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Job position" required error={errors.position} className="sm:col-span-2">
              <SelectField
                value={positionId}
                onChange={(v) => {
                  setPositionId(v);
                  setLevelId(positionById(v)?.levelId ?? "");
                }}
                placeholder="Choose job position"
                disabled={type === "Replacement"}
                invalid={!!errors.position}
                options={jobPositions
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((p) => ({
                    value: p.id,
                    label: `${p.name}, ${departmentName(p.departmentId)}`,
                  }))}
              />
            </Field>
            {f.jobLevel.enabled ? (
              <Field label="Job level" required={f.jobLevel.mandatory}>
                <SelectField
                  value={levelId}
                  onChange={setLevelId}
                  options={jobLevels.map((l) => ({ value: l.id, label: `${l.name} (${l.grade})` }))}
                />
              </Field>
            ) : null}
            {f.department.enabled ? (
              <Field label="Department" hint="Follows the job position.">
                <Input value={pos ? departmentName(pos.departmentId) : ""} disabled />
              </Field>
            ) : null}
            <Field label="Site" required error={errors.site}>
              <SelectField
                value={branchId}
                onChange={setBranchId}
                placeholder="Choose site"
                disabled={type === "Replacement"}
                invalid={!!errors.site}
                options={siteOpts.map((b) => ({ value: b.id, label: b.name }))}
              />
            </Field>
            <Field label="Employment status" required>
              <SelectField
                value={status}
                onChange={(v) => setStatus(v as EmploymentStatus)}
                options={EMPLOYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
              />
            </Field>
            {f.workplaceType.enabled ? (
              <Field label="Workplace type" required={f.workplaceType.mandatory}>
                <SelectField
                  value={workplace}
                  onChange={(v) => setWorkplace(v as WorkplaceType)}
                  options={WORKPLACE.map((w) => ({ value: w, label: w }))}
                />
              </Field>
            ) : null}
            <Field label="Requested headcount" required error={errors.headcount}>
              <Input
                type="number"
                min={1}
                value={count}
                disabled={type === "Replacement"}
                onChange={(e) => setHeadcount(Math.max(1, Number(e.target.value) || 1))}
                className={cn(errors.headcount && "border-danger")}
              />
            </Field>
          </div>

          {room ? (
            <div
              className={cn(
                "rounded-lg border px-4 py-3 text-sm",
                over
                  ? settings.allowExceed
                    ? "border-amber/50 bg-amber/10"
                    : "border-danger/30 bg-danger-soft"
                  : "bg-muted/40",
              )}
            >
              <p className="flex items-center gap-2 font-medium">
                <CalendarRange className="h-4 w-4 opacity-70" />
                Plan for {fmtMonth(start)}
              </p>
              {room.hasPlan ? (
                <p className="mt-1 text-muted-foreground">
                  {room.planned} planned, {room.current} working now, {room.requested} already
                  requested.{" "}
                  <span className={cn("font-medium", over ? "text-danger" : "text-foreground")}>
                    {room.available} left
                    {over
                      ? settings.allowExceed
                        ? `; this request goes ${count - room.available} over the plan.`
                        : `; lower the headcount or update the plan.`
                      : "."}
                  </span>
                </p>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  No plan for this position and site in {start.slice(0, 4)}, so it isn't limited.
                </p>
              )}
            </div>
          ) : null}

          {f.description.enabled ? (
            <Field
              label="Description"
              required={f.description.mandatory}
              error={errors.description}
            >
              <Textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Why the team needs this, the criteria and requirements"
              />
            </Field>
          ) : null}
          {f.attachment.enabled ? (
            <Field
              label="Supporting document"
              required={f.attachment.mandatory}
              error={errors.attachment}
            >
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-3 text-sm hover:bg-muted/40">
                <Upload className="h-4 w-4 text-plum" />
                <span className="min-w-0 flex-1 truncate">
                  {attachment ?? "Attach a file, for example the production forecast"}
                </span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setAttachment(e.target.files?.[0]?.name ?? null)}
                />
              </label>
            </Field>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Note for the approver">
              <Textarea
                rows={2}
                value={approverNote}
                onChange={(e) => setApproverNote(e.target.value)}
              />
            </Field>
            <Field label="Note for the recruiter">
              <Textarea
                rows={2}
                value={recruiterNote}
                onChange={(e) => setRecruiterNote(e.target.value)}
              />
            </Field>
          </div>
        </div>
        <SheetActions
          note={
            <p className="text-[13px] text-muted-foreground">
              {isSuper
                ? "You're a Super Admin, so it's approved when you submit."
                : `Goes to ${personName(requisitionApprover())} (Super Admin) for approval.`}
            </p>
          }
        >
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={create.pending}>
            {isSuper ? "Submit" : "Submit for approval"}
          </Button>
        </SheetActions>
      </SheetContent>
    </Sheet>
  );
}

// ── Create planning ────────────────────────────────────────────────────────

const norm = (s: string) => s.trim().toLowerCase();

function CreatePlanningSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const session = useSession();
  const scope = useScope();
  const thisYear = today().getFullYear();
  const [year, setYear] = useState(thisYear + 1);
  const [note, setNote] = useState("");
  const [current, setCurrent] = useState<PlanRow[]>([]);
  const imp = useMutation(importPlan);
  useEffect(() => {
    if (!open) return;
    setNote("");
    void listPlan(year).then((rows) =>
      setCurrent(rows.filter((r) => scope.entityIds.includes(r.entityId))),
    );
  }, [open, year, scope.entityIds]);

  const columns = [
    { key: "position", label: "Job position", required: true },
    { key: "site", label: "Site", required: true },
    ...MONTHS_SHORT.map((m) => ({
      key: m.toLowerCase(),
      label: m,
      required: true,
      hint: "0 or more",
    })),
  ];
  const toRow = (p: PlanRow) => [
    positionName(p.positionId),
    branchName(p.branchId),
    ...p.months.map(String),
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-3xl">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle>Create planning</SheetTitle>
          <SheetDescription>
            Upload the planned headcount per job position, site and month. Rows in the file replace
            the plan for those positions; others stay as they are.
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-canvas px-6 py-5">
          <Panel>
            <div className="flex items-start gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-magenta-soft text-sm font-semibold text-primary">
                1
              </span>
              <div className="grid flex-1 gap-4 sm:grid-cols-[10rem_1fr]">
                <Field label="Period" required>
                  <SelectField
                    value={String(year)}
                    onChange={(v) => setYear(Number(v))}
                    options={[thisYear, thisYear + 1].map((y) => ({
                      value: String(y),
                      label: String(y),
                    }))}
                  />
                </Field>
                <Field label="Notes">
                  <Input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="For example: plan from the budget meeting"
                  />
                </Field>
              </div>
            </div>
          </Panel>
          <ImportFlow<PlanImportRow>
            key={year}
            firstStep={2}
            templateName={`MPP_${year}`}
            columns={columns}
            templateRows={() => current.map(toRow)}
            templateNote={
              <p className="mt-1 text-sm text-muted-foreground">
                The template holds today&apos;s plan for {year}. Change the monthly numbers, add
                rows for new positions, then upload it.
              </p>
            }
            sampleRows={[
              ...current.slice(0, 6).map((p, i) => {
                const row = toRow(p);
                return i === 1
                  ? [row[0]!, row[1]!, ...p.months.map((m, j) => String(m + (j >= 3 ? 2 : 0)))]
                  : row;
              }),
              ["Packing Operator", "Gudang Dadap", ...MONTHS_SHORT.map(() => "4")],
            ]}
            check={(v) => {
              const errors: string[] = [];
              const pos = jobPositions.find((p) => norm(p.name) === norm(v.position ?? ""));
              const br = branches.find((b) => norm(b.name) === norm(v.site ?? ""));
              if (!pos) errors.push(`Job position "${v.position}" doesn't exist.`);
              if (!br) errors.push(`Site "${v.site}" doesn't exist.`);
              else if (!scope.entityIds.includes(br.entityId))
                errors.push(`${br.name} isn't in your companies.`);
              const months = MONTHS_SHORT.map((m) => Number(v[m.toLowerCase()]));
              if (months.some((n) => !Number.isInteger(n) || n < 0))
                errors.push("Every month needs a whole number, 0 or more.");
              return {
                errors,
                parsed: pos && br ? { positionId: pos.id, branchId: br.id, months } : undefined,
              };
            }}
            previewColumns={[
              { key: "position", label: "Job position" },
              { key: "site", label: "Site" },
              { key: "jan", label: "Jan" },
              { key: "jun", label: "Jun" },
              { key: "dec", label: "Dec" },
            ]}
            noun={["row", "rows"]}
            submitLabel={(n) => `Submit ${n} ${n === 1 ? "row" : "rows"}`}
            successMessage={(n) => `Plan for ${year} updated, ${n} ${n === 1 ? "row" : "rows"}`}
            onSubmit={(items) =>
              imp.run({
                year,
                note,
                fileName: `MPP_${year}.csv`,
                rows: items,
                byId: session.employee.id,
              })
            }
            renderDone={(n, reset) => (
              <Panel>
                <p className="font-semibold">Plan for {year} updated</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {n} {n === 1 ? "row was" : "rows were"} saved and logged in Planning history.
                </p>
                <div className="mt-4 flex gap-2">
                  <Button variant="outline" onClick={reset}>
                    Upload another file
                  </Button>
                  <Button onClick={() => onOpenChange(false)}>Done</Button>
                </div>
              </Panel>
            )}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── Planning history ───────────────────────────────────────────────────────

function HistoryView() {
  const { data, loading } = useApi(listPlanUploads, []);
  const columns: Column<PlanUpload>[] = [
    {
      key: "when",
      header: "Updated on",
      cell: (u) => <span className="whitespace-nowrap tabular">{fmtDateTime(u.updatedAt)}</span>,
      sort: (u) => u.updatedAt,
    },
    {
      key: "by",
      header: "Updated by",
      cell: (u) => <EmployeeCell employeeId={u.updatedById} size={26} />,
      sort: (u) => personName(u.updatedById),
      csv: (u) => personName(u.updatedById),
    },
    {
      key: "year",
      header: "Period",
      cell: (u) => u.year,
      sort: (u) => u.year,
    },
    {
      key: "file",
      header: "File",
      cell: (u) => (
        <span className="flex max-w-[260px] items-start gap-2">
          <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-plum" />
          <span className="min-w-0">
            <span className="block truncate">{u.fileName}</span>
            {u.note ? (
              <span className="block truncate text-[12px] text-muted-foreground">{u.note}</span>
            ) : null}
          </span>
        </span>
      ),
      csv: (u) => u.fileName,
    },
    {
      key: "rows",
      header: "Rows",
      align: "right",
      cell: (u) => <span className="tabular">{u.rows || "-"}</span>,
      sort: (u) => u.rows,
    },
    {
      key: "status",
      header: "Status",
      cell: (u) => (
        <span className="block w-[240px] whitespace-normal">
          <StatusBadge tone={u.status === "Success" ? "success" : "danger"}>{u.status}</StatusBadge>
          {u.error ? (
            <span className="mt-1 block text-[12px] leading-snug text-danger">{u.error}</span>
          ) : null}
        </span>
      ),
      sort: (u) => u.status,
      csv: (u) => u.status,
    },
  ];
  return (
    <Panel flush>
      <DataTable
        rows={data}
        loading={loading}
        columns={columns}
        rowKey={(u) => u.id}
        searchText={(u) => `${u.fileName} ${u.note} ${personName(u.updatedById)}`}
        searchPlaceholder="Search history"
        filters={[
          {
            key: "by",
            label: "Updated by",
            options: [...new Set((data ?? []).map((u) => u.updatedById))].map((id) => ({
              value: id,
              label: personName(id),
            })),
            match: (u, v) => u.updatedById === v,
          },
          {
            key: "status",
            label: "Statuses",
            options: ["Success", "Failed"].map((s) => ({ value: s, label: s })),
            match: (u, v) => u.status === v,
          },
        ]}
        exportName="planning-history"
        initialSort={{ key: "when", dir: "desc" }}
        emptyTitle="No uploads yet"
        emptyDescription="Each Create planning upload is logged here."
      />
    </Panel>
  );
}

// ── Settings ───────────────────────────────────────────────────────────────

function SettingsView({ canEdit }: { canEdit: boolean }) {
  const { data } = useApi(getMppSettings, []);
  const save = useMutation(saveMppSettings);
  const [draft, setDraft] = useState<MppSettings | null>(null);
  useEffect(() => {
    if (data) setDraft(data);
  }, [data]);
  if (!draft) return null;
  const locked = canEdit ? false : true;
  const setField = (
    k: keyof MppSettings["fields"],
    p: Partial<{ enabled: boolean; mandatory: boolean }>,
  ) => setDraft({ ...draft, fields: { ...draft.fields, [k]: { ...draft.fields[k], ...p } } });

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel
        title="Form settings"
        description="Fields on the new headcount and replacement request"
        actions={
          canEdit ? (
            <Button
              size="sm"
              disabled={save.pending}
              onClick={async () => {
                try {
                  await save.run(draft);
                  toast.success("Form settings saved");
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            >
              Save changes
            </Button>
          ) : null
        }
        flush
      >
        <div className="divide-y">
          <div className="px-6 py-4">
            <p className="mb-2 text-[13px] font-medium text-muted-foreground">
              Always on and mandatory
            </p>
            <div className="flex flex-wrap gap-2">
              {["Job position", "Employment start", "Requested headcount", "Employment status"].map(
                (x) => (
                  <span
                    key={x}
                    className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-sm"
                  >
                    <Lock className="h-3 w-3 text-muted-foreground" /> {x}
                  </span>
                ),
              )}
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="mb-1 grid grid-cols-[1fr_6rem_6rem] text-[13px] font-medium text-muted-foreground">
              <span>Configurable fields</span>
              <span className="text-center">Shown</span>
              <span className="text-center">Mandatory</span>
            </div>
            {(Object.keys(draft.fields) as (keyof MppSettings["fields"])[]).map((k) => (
              <div key={k} className="grid grid-cols-[1fr_6rem_6rem] items-center py-2 text-sm">
                <span>{MPP_FIELD_LABELS[k]}</span>
                <span className="flex justify-center">
                  <Switch
                    disabled={locked}
                    checked={draft.fields[k].enabled}
                    onCheckedChange={(v) =>
                      setField(k, { enabled: v, mandatory: v && draft.fields[k].mandatory })
                    }
                    aria-label={`Show ${MPP_FIELD_LABELS[k]}`}
                  />
                </span>
                <span className="flex justify-center">
                  <Checkbox
                    disabled={locked || !draft.fields[k].enabled}
                    checked={draft.fields[k].mandatory}
                    onCheckedChange={(v) => setField(k, { mandatory: !!v })}
                    aria-label={`${MPP_FIELD_LABELS[k]} mandatory`}
                  />
                </span>
              </div>
            ))}
          </div>
          <div className="space-y-4 px-6 py-4">
            <p className="text-[13px] font-medium text-muted-foreground">Approval and plan</p>
            <ToggleRow
              label="Approver notes are mandatory"
              hint="The approver must write a note when approving."
              checked={draft.approverNotesMandatory}
              disabled={locked}
              onChange={(v) => setDraft({ ...draft, approverNotesMandatory: v })}
            />
            <ToggleRow
              label="Approver can attach a file"
              checked={draft.approverAttachment}
              disabled={locked}
              onChange={(v) => setDraft({ ...draft, approverAttachment: v })}
            />
            <ToggleRow
              label="Allow exceeding the planned headcount"
              hint="Off: a request can't ask for more than the plan has left. Only applies where a plan exists."
              checked={draft.allowExceed}
              disabled={locked}
              onChange={(v) => setDraft({ ...draft, allowExceed: v })}
            />
          </div>
        </div>
      </Panel>

      <Panel title="Access" description="Who does what in Manpower planning">
        <ul className="space-y-4 text-sm">
          <li>
            <p className="font-medium">Super Admin</p>
            <p className="text-muted-foreground">
              Views and edits the plan, requests headcount and approves every requisition.
            </p>
          </li>
          <li>
            <p className="font-medium">HR Admin</p>
            <p className="text-muted-foreground">
              Views and edits the plan and requests headcount for their companies. Requests go to
              the Super Admin.
            </p>
          </li>
        </ul>
        {SHOW_SETTINGS ? (
          <Button variant="outline" size="sm" className="mt-5" asChild>
            <Link to="/settings/users">Manage roles</Link>
          </Button>
        ) : null}
      </Panel>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-4 text-sm">
      <span>
        {titleNode(label)}
        {hint ? (
          <span className="mt-0.5 block text-[13px] text-muted-foreground">{hint}</span>
        ) : null}
      </span>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </label>
  );
}
