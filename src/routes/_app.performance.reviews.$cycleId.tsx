import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Bell,
  CalendarCheck2,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Eye,
  MoreHorizontal,
  Pencil,
  PlayCircle,
  Scale,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtDateTime, fmtRelative, num } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import { cn } from "@/lib/utils";
import { day } from "@/mocks/dates";
import { departmentById, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  bandByKey,
  BANDS,
  closeReviews,
  deleteCycle,
  getCycle,
  launchCycle,
  publishCycle,
  remindAcknowledgements,
  remindReviewers,
  REVIEWER_LABEL,
  type CycleDetail,
  type ParticipantRow,
} from "@/lib/api/performance";
import {
  DetailList,
  EmptyState,
  LoadingBlock,
  Metric,
  PageHeader,
  Panel,
  Segmented,
} from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  BandBadge,
  companyCode,
  CycleStatusBadge,
  Meter,
  REVIEWER_COLOR,
  ReviewChips,
  ScoreValue,
  usePerfScope,
} from "@/components/performance/common";
import { ResultSheet } from "@/components/performance/result-sheet";
import { ReviewersDialog } from "@/components/performance/reviewers-dialog";
import { CalibrationPanel } from "@/components/performance/calibration";
import { ScoringModel } from "@/components/performance/scoring-model";

export const Route = createFileRoute("/_app/performance/reviews/$cycleId")({
  validateSearch: (s: Record<string, unknown>): { employee?: string } =>
    typeof s.employee === "string" ? { employee: s.employee } : {},
  component: CyclePage,
});

type Tab = "progress" | "participants" | "calibration" | "settings" | "activity";
type Confirm = "launch" | "close" | "publish" | "delete" | "remind" | "ack" | null;

function CyclePage() {
  const { cycleId } = Route.useParams();
  const search = Route.useSearch();
  const { scope, key } = usePerfScope();
  const session = useSession();
  const navigate = useNavigate();
  const q = useApi(() => getCycle(cycleId, scope), [cycleId, key]);
  const [tab, setTab] = useState<Tab>("participants");
  const [result, setResult] = useState<string | null>(search.employee ?? null);
  const [editReviewers, setEditReviewers] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const remind = useMutation(remindReviewers);
  const launch = useMutation(launchCycle);
  const close = useMutation(closeReviews);
  const publish = useMutation(publishCycle);
  const del = useMutation(deleteCycle);
  const ack = useMutation(remindAcknowledgements);

  if (q.error && !q.data)
    return (
      <Panel>
        <EmptyState
          icon={ClipboardList}
          title="Review cycle not found"
          description="It may have been deleted."
          action={
            <Button onClick={() => navigate({ to: "/performance/reviews" })}>
              Back to review cycles
            </Button>
          }
        />
      </Panel>
    );
  const d = q.data;
  if (!d || d.cycle.id !== cycleId) return <LoadingBlock />;
  const c = d.cycle;
  const s = d.stats;
  const pct = s.reviewsTotal ? Math.round((s.submitted / s.reviewsTotal) * 100) : 0;
  const scored = d.rows.filter((r) => r.finalScore !== null);
  const avg = scored.length ? scored.reduce((t, r) => t + r.finalScore!, 0) / scored.length : null;
  const pendingAck = d.rows.filter((r) => r.acknowledgement?.status === "Pending").length;

  const doRemind = (ids: string[] | null) =>
    remind
      .run(c.id, ids, session.employee.id)
      .then((r) =>
        toast.success(
          r.reviewers
            ? `Reminder sent to ${num(r.reviewers)} reviewer${r.reviewers === 1 ? "" : "s"} for ${num(r.reviews)} pending review${r.reviews === 1 ? "" : "s"}`
            : "Everyone has already submitted",
        ),
      )
      .catch((e) => toast.error(e instanceof Error ? e.message : "Couldn't send reminders."));

  const runConfirm = () => {
    const done = () => setConfirm(null);
    const err = (e: unknown) => {
      toast.error(e instanceof Error ? e.message : "Something went wrong.");
      done();
    };
    if (confirm === "launch")
      launch
        .run(c.id, session.employee.id)
        .then(() => (toast.success("Reviews opened and reviewers notified"), done()))
        .catch(err);
    if (confirm === "close")
      close
        .run(c.id, session.employee.id)
        .then(
          () => (
            toast.success("Reviews closed. Calibration is open."),
            setTab("calibration"),
            done()
          ),
        )
        .catch(err);
    if (confirm === "publish")
      publish
        .run(c.id, session.employee.id)
        .then((r) => (toast.success(`Results published to ${num(r.published)} employees`), done()))
        .catch(err);
    if (confirm === "delete")
      del
        .run(c.id)
        .then(() => (toast.success("Cycle deleted"), navigate({ to: "/performance/reviews" })))
        .catch(err);
    if (confirm === "remind") doRemind(null).then(done);
    if (confirm === "ack")
      ack
        .run(c.id)
        .then(
          (n) => (toast.success(`Acknowledgement reminder sent to ${num(n)} employees`), done()),
        )
        .catch(err);
  };
  const busy =
    remind.pending ||
    launch.pending ||
    close.pending ||
    publish.pending ||
    del.pending ||
    ack.pending;

  const CONFIRM_TEXT: Record<
    Exclude<Confirm, null>,
    { title: string; body: string; action: string }
  > = {
    launch: {
      title: "Open reviews?",
      body: `${num(s.participants)} employees and ${num(s.reviewsTotal)} reviews. Reviewers get an email and a push notification with their task list.`,
      action: "Open reviews",
    },
    close: {
      title: "Close reviews and start calibration?",
      body: `${num(s.reviewsTotal - s.submitted)} reviews are still unsubmitted and will be excluded. Group weights are redistributed where a group has no usable responses.`,
      action: "Close reviews",
    },
    publish: {
      title: "Publish results?",
      body: `${num(s.participants)} employees and their managers will see final scores, bands and anonymised 360 feedback. Calibration locks when you publish. Employees are asked to acknowledge their result.`,
      action: "Publish results",
    },
    delete: {
      title: "Delete this cycle?",
      body: `The cycle and its ${num(s.reviewsTotal)} reviewer assignments will be removed. This can't be undone.`,
      action: "Delete cycle",
    },
    remind: {
      title: "Remind all pending reviewers?",
      body: `Everyone with a review that isn't submitted gets an email and push reminder. ${num(s.reviewsTotal - s.submitted)} reviews are pending.`,
      action: "Send reminders",
    },
    ack: {
      title: "Remind employees to acknowledge?",
      body: `${num(pendingAck)} employees haven't acknowledged their result yet.`,
      action: "Send reminders",
    },
  };

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {c.name} <CycleStatusBadge status={c.status} />
          </span>
        }
        description={c.description}
        breadcrumb={[
          { label: "Performance", to: "/performance" },
          { label: "Review cycles", to: "/performance/reviews" },
          { label: c.name },
        ]}
        actions={
          <>
            {c.status === "Scheduled" ? (
              <>
                <Button variant="outline" onClick={() => setConfirm("delete")}>
                  <Trash2 /> Delete
                </Button>
                <Button onClick={() => setConfirm("launch")}>
                  <PlayCircle /> Open reviews
                </Button>
              </>
            ) : null}
            {c.status === "In progress" ? (
              <>
                <Button variant="outline" onClick={() => setConfirm("remind")}>
                  <Bell /> Remind pending
                </Button>
                {!c.rolling ? (
                  <Button onClick={() => setConfirm("close")}>
                    <CalendarCheck2 /> Close reviews
                  </Button>
                ) : null}
              </>
            ) : null}
            {c.status === "Calibration" ? (
              <Button onClick={() => setConfirm("publish")}>
                <Send /> Publish results
              </Button>
            ) : null}
            {c.status === "Published" && pendingAck ? (
              <Button variant="outline" onClick={() => setConfirm("ack")}>
                <Bell /> Remind to acknowledge
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Employees"
          value={num(s.participants)}
          icon={Users}
          foot={
            c.rolling
              ? "Joins automatically on hire"
              : `${num(s.fullyComplete)} with every review in`
          }
        />
        <Metric
          label="Reviews submitted"
          value={`${pct}%`}
          tone="brand"
          foot={`${num(s.submitted)} of ${num(s.reviewsTotal)}, ${num(s.drafts)} in draft`}
        />
        <Metric
          label={
            c.status === "Published"
              ? "Acknowledged"
              : c.rolling
                ? "Review window"
                : "Reviews close"
          }
          value={
            c.status === "Published"
              ? `${num(d.rows.filter((r) => r.acknowledgement?.status === "Acknowledged").length)} of ${num(d.rows.length)}`
              : c.rolling
                ? "Rolling"
                : fmtDate(c.reviewEnd)
          }
          foot={
            c.status === "Published"
              ? `Published ${fmtDate(c.publishedAt)}`
              : c.rolling
                ? "Due 7 days before probation ends"
                : c.status === "Scheduled" || c.status === "Draft"
                  ? `Opens ${fmtDate(c.reviewStart)}`
                  : `Opened ${fmtDate(c.reviewStart)}`
          }
        />
        <Metric
          label={c.status === "Published" ? "Average final score" : "Average so far"}
          value={avg !== null ? avg.toFixed(2) : "-"}
          foot={`${num(scored.length)} employees scored${c.status === "In progress" ? ", provisional" : ""}`}
        />
      </div>

      <div className="mb-4 overflow-x-auto">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "participants", label: "Participants", count: d.rows.length },
            { value: "progress", label: "Progress" },
            ...(c.purpose === "Performance review"
              ? [{ value: "calibration" as Tab, label: "Calibration" }]
              : []),
            { value: "settings", label: "Settings" },
            { value: "activity", label: "Activity" },
          ]}
        />
      </div>

      {tab === "participants" ? (
        <Participants
          d={d}
          onOpen={setResult}
          onEdit={setEditReviewers}
          onRemind={(ids) => doRemind(ids)}
        />
      ) : null}
      {tab === "progress" ? (
        <Progress d={d} onOpen={setResult} onRemind={(ids) => doRemind(ids)} />
      ) : null}
      {tab === "calibration" ? <CalibrationPanel detail={d} onOpenResult={setResult} /> : null}
      {tab === "settings" ? <Settings d={d} /> : null}
      {tab === "activity" ? (
        <Panel title="Activity">
          <ol className="relative space-y-4 border-l pl-5">
            {[...c.activity].reverse().map((a, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[1.6rem] top-1 h-2.5 w-2.5 rounded-full border-2 border-card bg-plum" />
                <p className="text-sm">{a.text}</p>
                <p className="text-xs text-muted-foreground">
                  {fmtDateTime(a.at)}, {employeeById(a.byId)?.fullName}
                </p>
              </li>
            ))}
          </ol>
        </Panel>
      ) : null}

      <ResultSheet
        cycleId={c.id}
        employeeId={result}
        onOpenChange={(o) => {
          if (!o) {
            setResult(null);
            if (search.employee)
              navigate({
                to: "/performance/reviews/$cycleId",
                params: { cycleId: c.id },
                search: { employee: undefined },
                replace: true,
              });
          }
        }}
        onEditReviewers={(id) => setEditReviewers(id)}
      />
      <ReviewersDialog
        cycleId={c.id}
        employeeId={editReviewers}
        types={c.reviewerTypes}
        onOpenChange={(o) => !o && setEditReviewers(null)}
      />

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          {confirm ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{CONFIRM_TEXT[confirm].title}</AlertDialogTitle>
                <AlertDialogDescription>{CONFIRM_TEXT[confirm].body}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  disabled={busy}
                  className={cn(
                    confirm === "delete" &&
                      "bg-destructive text-destructive-foreground hover:bg-destructive/90",
                  )}
                  onClick={(e) => {
                    e.preventDefault();
                    runConfirm();
                  }}
                >
                  {CONFIRM_TEXT[confirm].action}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ── Participants ─────────────────────────────────────────────────────────

function Participants({
  d,
  onOpen,
  onEdit,
  onRemind,
}: {
  d: CycleDetail;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onRemind: (ids: string[]) => void;
}) {
  const c = d.cycle;
  const open = c.status === "In progress";
  const canEdit = c.status === "In progress" || c.status === "Scheduled";
  const columns: Column<ParticipantRow>[] = [
    {
      key: "emp",
      header: "Employee",
      sort: (r) => employeeById(r.employeeId)?.fullName ?? "",
      csv: (r) => employeeById(r.employeeId)?.fullName ?? "",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} size={30} />,
    },
    {
      key: "org",
      header: "Department",
      sort: (r) => departmentById(r.departmentId)?.name ?? "",
      csv: (r) => `${departmentById(r.departmentId)?.name}, ${companyCode(r.entityId)}`,
      hideOnMobile: true,
      cell: (r) => (
        <div className="whitespace-nowrap text-sm leading-tight">
          {departmentById(r.departmentId)?.name}
          <div className="text-xs text-muted-foreground">{entityById(r.entityId)?.code}</div>
        </div>
      ),
    },
    {
      key: "reviews",
      header: "Reviews",
      sort: (r) => (r.total ? r.submitted / r.total : 0),
      csv: (r) => `${r.submitted}/${r.total}`,
      cell: (r) => (
        <div className="min-w-[9rem] space-y-1.5">
          <ReviewChips reviews={r.reviews} types={c.reviewerTypes} />
          {r.crossCompanyReviewers ? (
            <div className="text-[11px] text-info">
              {r.crossCompanyReviewers} from another company
            </div>
          ) : null}
        </div>
      ),
    },
    ...(c.weights.kpi > 0
      ? [
          {
            key: "kpi",
            header: "KPI",
            align: "right" as const,
            sort: (r: ParticipantRow) => r.kpiScore ?? -1,
            csv: (r: ParticipantRow) => r.kpiScore ?? "",
            cell: (r: ParticipantRow) => <ScoreValue score={r.kpiScore} muted />,
          },
        ]
      : []),
    {
      key: "c360",
      header: c.purpose === "Probation review" ? "Assessment" : "360",
      align: "right",
      sort: (r) => r.competencyScore ?? -1,
      csv: (r) => r.competencyScore ?? "",
      cell: (r) => <ScoreValue score={r.competencyScore} muted />,
    },
    {
      key: "final",
      header: "Final",
      align: "right",
      sort: (r) => r.finalScore ?? -1,
      csv: (r) => r.finalScore ?? "",
      cell: (r) => <ScoreValue score={r.finalScore} />,
    },
    {
      key: "band",
      header: "Band",
      sort: (r) => r.finalBand ?? 0,
      csv: (r) => (r.finalBand ? bandByKey(r.finalBand).label : ""),
      cell: (r) => (
        <div className="flex items-center gap-1">
          <BandBadge band={r.finalBand} short />
          {r.calibration ? (
            <Scale className="h-3.5 w-3.5 text-plum" aria-label="Calibrated" />
          ) : null}
        </div>
      ),
    },
    c.status === "Published"
      ? {
          key: "ack",
          header: "Acknowledgement",
          sort: (r) => r.acknowledgement?.status ?? "",
          csv: (r) => r.acknowledgement?.status ?? "",
          cell: (r) =>
            r.acknowledgement?.status === "Acknowledged" ? (
              <StatusBadge tone="success">Acknowledged</StatusBadge>
            ) : (
              <StatusBadge tone="neutral">Pending</StatusBadge>
            ),
        }
      : c.rolling
        ? {
            key: "due",
            header: "Due",
            sort: (r) => r.dueDate ?? "",
            csv: (r) => r.dueDate ?? "",
            cell: (r) => (
              <div className="whitespace-nowrap text-sm">
                {fmtDate(r.dueDate)}
                {r.recommendation ? (
                  <div className="text-xs text-muted-foreground">{r.recommendation}</div>
                ) : r.dueDate && r.dueDate < day(0) && r.pendingReviewers ? (
                  <div className="text-xs text-danger">Overdue</div>
                ) : null}
              </div>
            ),
          }
        : {
            key: "remind",
            header: "Last reminder",
            hideOnMobile: true,
            sort: (r) => r.lastRemindedAt ?? "",
            cell: (r) => (
              <span className="whitespace-nowrap text-xs text-muted-foreground">
                {r.lastRemindedAt
                  ? fmtRelative(r.lastRemindedAt)
                  : r.pendingReviewers
                    ? "Not reminded"
                    : "-"}
              </span>
            ),
          },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) => (
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onOpen(r.employeeId)}>
                <Eye /> View result
              </DropdownMenuItem>
              {canEdit ? (
                <DropdownMenuItem onClick={() => onEdit(r.employeeId)}>
                  <Pencil /> Edit reviewers
                </DropdownMenuItem>
              ) : null}
              {open && r.pendingReviewers ? (
                <DropdownMenuItem onClick={() => onRemind([r.employeeId])}>
                  <Bell /> Remind {r.pendingReviewers} pending
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];
  const deptOptions = [...new Set(d.rows.map((r) => r.departmentId))]
    .map((id) => ({ value: id, label: departmentById(id)?.name ?? id }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const entOptions = [...new Set(d.rows.map((r) => r.entityId))].map((id) => ({
    value: id,
    label: entityById(id)?.shortName ?? id,
  }));
  return (
    <Panel flush>
      <DataTable
        rows={d.rows}
        columns={columns}
        rowKey={(r) => r.employeeId}
        onRowClick={(r) => onOpen(r.employeeId)}
        searchText={(r) =>
          `${employeeById(r.employeeId)?.fullName} ${employeeById(r.employeeId)?.employeeId}`
        }
        searchPlaceholder="Search employee"
        selectable={open}
        bulkActions={(sel, clear) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onRemind(sel.map((r) => r.employeeId));
              clear();
            }}
          >
            <Bell /> Remind pending reviewers
          </Button>
        )}
        filters={[
          ...(entOptions.length > 1
            ? [
                {
                  key: "ent",
                  label: "Companies",
                  options: entOptions,
                  match: (r: ParticipantRow, v: string) => r.entityId === v,
                },
              ]
            : []),
          {
            key: "dept",
            label: "Departments",
            options: deptOptions,
            match: (r, v) => r.departmentId === v,
          },
          {
            key: "prog",
            label: "Progress",
            options: [
              { value: "complete", label: "All reviews in" },
              { value: "partial", label: "Some reviews in" },
              { value: "none", label: "No reviews in" },
            ],
            match: (r, v) =>
              v === "complete"
                ? r.total > 0 && r.submitted === r.total
                : v === "none"
                  ? r.submitted === 0
                  : r.submitted > 0 && r.submitted < r.total,
          },
          {
            key: "band",
            label: "Bands",
            options: BANDS.map((b) => ({ value: String(b.key), label: b.label })),
            match: (r, v) => String(r.finalBand) === v,
          },
        ]}
        exportName={`${c.name.toLowerCase().replace(/\s+/g, "-")}-results`}
        initialSort={{ key: "emp", dir: "asc" }}
        emptyTitle="No participants in view"
        emptyDescription="Change the company filter in the top bar to see other participants."
      />
    </Panel>
  );
}

// ── Progress ─────────────────────────────────────────────────────────────

function Progress({
  d,
  onOpen,
  onRemind,
}: {
  d: CycleDetail;
  onOpen: (id: string) => void;
  onRemind: (ids: string[]) => void;
}) {
  const c = d.cycle;
  const s = d.stats;
  const depData = s.byDepartment.map((x) => ({
    name: x.name,
    pct: x.total ? Math.round((x.submitted / x.total) * 100) : 0,
    label: `${x.submitted}/${x.total}`,
  }));
  const behind = [...d.rows]
    .filter((r) => r.pendingReviewers > 0)
    .sort((a, b) => b.pendingReviewers - a.pendingReviewers || a.submitted - b.submitted)
    .slice(0, 8);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Completion by reviewer type" description="Submitted, in draft and not started.">
        <div className="space-y-4">
          {s.byType.map((t) => {
            const p = (n: number) => (t.total ? (n / t.total) * 100 : 0);
            return (
              <div key={t.type}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: REVIEWER_COLOR[t.type] }}
                    />
                    {REVIEWER_LABEL[t.type]}
                  </span>
                  <span className="tabular text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {Math.round(p(t.submitted))}%
                    </span>{" "}
                    ({num(t.submitted)} of {num(t.total)})
                  </span>
                </div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
                  <div className="bg-success" style={{ width: `${p(t.submitted)}%` }} />
                  <div className="bg-warning/70" style={{ width: `${p(t.draft)}%` }} />
                </div>
                <div className="mt-1 flex gap-3 text-[11px] text-muted-foreground">
                  <span>{num(t.draft)} draft</span>
                  <span>{num(t.notStarted)} not started</span>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="Timeline">
        <ol className="space-y-3">
          {[{ key: "open", label: "Reviews opened", date: c.reviewStart }, ...c.timeline].map(
            (t) => {
              const isDate = /^\d{4}-\d{2}-\d{2}$/.test(t.date);
              const past = isDate && t.date < day(0);
              const todayish = isDate && t.date === day(0);
              return (
                <li key={t.key} className="flex items-center gap-3 text-sm">
                  {past ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  ) : (
                    <CircleDot
                      className={cn(
                        "h-4 w-4 shrink-0",
                        todayish ? "text-primary" : "text-muted-foreground",
                      )}
                    />
                  )}
                  <span className={cn("flex-1", past && "text-muted-foreground")}>{t.label}</span>
                  <span className="whitespace-nowrap text-xs tabular text-muted-foreground">
                    {isDate ? fmtDate(t.date) : t.date}
                  </span>
                </li>
              );
            },
          )}
        </ol>
        {c.reminders.enabled ? (
          <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
            Automatic reminders every {c.reminders.everyDays} days, plus a final reminder{" "}
            {c.reminders.beforeDueDays} days before each due date.
          </p>
        ) : null}
      </Panel>

      <Panel
        title="Completion by department"
        description="Share of submitted reviews for employees in each department."
      >
        {depData.length ? (
          <div style={{ height: Math.max(180, depData.length * 30) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={depData}
                layout="vertical"
                margin={{ top: 0, right: 24, bottom: 0, left: 0 }}
              >
                <CartesianGrid stroke={CHART.grid} horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" {...axisProps} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  {...axisProps}
                  tick={{ fill: CHART.axis, fontSize: 11 }}
                />
                <RTooltip
                  formatter={(v, _n, p) => [
                    `${v}% (${(p.payload as { label: string }).label})`,
                    "Submitted",
                  ]}
                />
                <Bar dataKey="pct" fill={CHART.plum} radius={[0, 3, 3, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState title="No reviews assigned yet" />
        )}
      </Panel>

      <Panel
        title="Most reviews outstanding"
        description="Employees waiting on the most reviewers."
      >
        {behind.length ? (
          <ul className="divide-y">
            {behind.map((r) => (
              <li key={r.employeeId} className="flex items-center gap-3 py-2.5">
                <button
                  type="button"
                  className="min-w-0 flex-1 cursor-pointer text-left"
                  onClick={() => onOpen(r.employeeId)}
                >
                  <EmployeeCell employeeId={r.employeeId} size={28} link={false} />
                </button>
                <div className="hidden w-28 sm:block">
                  <Meter value={r.total ? (r.submitted / r.total) * 100 : 0} />
                  <div className="mt-1 text-[11px] text-muted-foreground tabular">
                    {r.submitted} of {r.total} in
                  </div>
                </div>
                {c.status === "In progress" ? (
                  <Button size="sm" variant="outline" onClick={() => onRemind([r.employeeId])}>
                    <Bell /> Remind {r.pendingReviewers}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={CheckCircle2} title="Every review is in" />
        )}
      </Panel>
    </div>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────

function Settings({ d }: { d: CycleDetail }) {
  const c = d.cycle;
  return (
    <div className="space-y-6">
      <Panel title="How the final score is calculated">
        <ScoringModel
          weights={c.weights}
          reviewerWeights={c.reviewerWeights}
          reviewerTypes={c.reviewerTypes}
          anonymous={c.anonymous}
          minAnonymous={c.minAnonymous}
        />
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Cycle setup">
          <DetailList
            items={[
              { label: "Purpose", value: c.purpose },
              {
                label: "Performance period",
                value: c.rolling
                  ? "Per employee (probation period)"
                  : `${fmtDate(c.periodStart)} to ${fmtDate(c.periodEnd)}`,
              },
              {
                label: "Review window",
                value: c.rolling
                  ? "Rolling"
                  : `${fmtDate(c.reviewStart)} to ${fmtDate(c.reviewEnd)}`,
              },
              {
                label: "Companies",
                value: c.entityIds.map((id) => entityById(id)?.code).join(", "),
              },
              {
                label: "Departments",
                value: c.departmentIds.length
                  ? c.departmentIds.map((id) => departmentById(id)?.name).join(", ")
                  : "All departments",
              },
              { label: "Template", value: d.template.name },
              {
                label: "Anonymity",
                value: c.reviewerTypes.some((t) => t === "peer" || t === "report")
                  ? `Peers ${c.anonymous.peer ? "anonymous" : "named"}, direct reports ${c.anonymous.report ? "anonymous" : "named"}; minimum ${c.minAnonymous} responses`
                  : "Not applicable",
              },
              {
                label: "Peers per employee",
                value: c.maxPeers ? String(c.maxPeers) : "No peer reviews",
              },
              {
                label: "Reminders",
                value: c.reminders.enabled
                  ? `Every ${c.reminders.everyDays} days, final ${c.reminders.beforeDueDays} days before due`
                  : "Off",
              },
              {
                label: "Created",
                value: `${fmtDate(c.createdAt)} by ${employeeById(c.createdById)?.fullName}`,
              },
            ]}
          />
        </Panel>
        <Panel title="Rating scale">
          <ul className="space-y-2">
            {c.scale.map((l) => (
              <li key={l.value} className="flex items-center gap-3 text-sm">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-secondary text-sm font-bold text-plum">
                  {l.value}
                </span>
                {l.label}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="Questionnaire" description={d.template.description}>
        <div className="grid gap-4 md:grid-cols-2">
          {d.template.competencies.map((comp) => (
            <div key={comp.id} className="rounded-lg border p-4">
              <h4 className="text-sm font-semibold">{comp.name}</h4>
              <p className="text-xs text-muted-foreground">{comp.description}</p>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-sm">
                {comp.questions.map((qq) => (
                  <li key={qq.id}>{qq.text}</li>
                ))}
              </ol>
            </div>
          ))}
          {d.template.openQuestions.map((oq) => (
            <div key={oq.id} className="rounded-lg border border-dashed p-4 text-sm">
              <span className="text-xs font-semibold text-muted-foreground">Open question</span>
              <p>{oq.text}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
