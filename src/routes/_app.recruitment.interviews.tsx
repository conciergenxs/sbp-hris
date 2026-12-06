import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Hourglass,
  List,
  MapPin,
  MoreHorizontal,
  Star,
  Video,
  XCircle,
} from "lucide-react";
import { EmptyState, LoadingBlock, Metric, PageHeader, Segmented } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { fmtTime, num } from "@/lib/format";
import { employeeById } from "@/mocks/data/employees";
import {
  cancelInterview,
  listInterviews,
  listJobs,
  STAGE_LABEL,
  type InterviewRow,
  type JobRow,
} from "@/lib/api/recruitment";
import {
  ErrorText,
  companyCode,
  scopeKey,
  siteLabel,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";
import { CandidateSheet } from "@/components/recruitment/candidate-sheet";
import { ScorecardDialog } from "@/components/recruitment/candidate-dialogs";

type View = "list" | "week";
type Filter = "upcoming" | "awaiting" | "due" | "completed" | "cancelled";

export const Route = createFileRoute("/_app/recruitment/interviews")({
  validateSearch: (s: Record<string, unknown>): { candidate?: string } =>
    typeof s.candidate === "string" ? { candidate: s.candidate } : {},
  component: Page,
});

const STATUS: Record<
  InterviewRow["status"],
  { label: string; tone: "warning" | "info" | "success" | "neutral" }
> = {
  "awaiting-booking": { label: "Waiting for slot", tone: "warning" },
  scheduled: { label: "Scheduled", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isDue = (i: InterviewRow) =>
  i.status === "scheduled" &&
  !!i.startsAt &&
  new Date(i.startsAt).getTime() + i.durationMin * 60_000 < Date.now();

function mondayOf(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

function dayHeading(key: string) {
  const d = new Date(`${key}T00:00:00`);
  const today = ymd(new Date());
  const tomorrow = ymd(new Date(Date.now() + 86_400_000));
  const label = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return key === today ? `Today, ${label}` : key === tomorrow ? `Tomorrow, ${label}` : label;
}

function Page() {
  useRecruitmentLive();
  const scope = useRecruitScope();
  const session = useSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data: rows, loading } = useApi(() => listInterviews(scope), [scopeKey(scope)]);
  const { data: jobs } = useApi(() => listJobs(scope), [scopeKey(scope)]);
  const [view, setView] = useState<View>("list");
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [mine, setMine] = useState(false);
  const [scoring, setScoring] = useState<InterviewRow | null>(null);
  const [cancelling, setCancelling] = useState<InterviewRow | null>(null);
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));

  const jobMap = useMemo(() => new Map((jobs ?? []).map((j) => [j.id, j])), [jobs]);
  const all = useMemo(
    () => (rows ?? []).filter((i) => !mine || i.interviewerIds.includes(session.employee.id)),
    [rows, mine, session.employee.id],
  );
  const now = Date.now();
  const today = ymd(new Date());
  const weekEnd = now + 7 * 86_400_000;

  const counts = {
    upcoming: all.filter((i) => i.status === "scheduled" && !isDue(i)).length,
    awaiting: all.filter((i) => i.status === "awaiting-booking").length,
    due: all.filter(isDue).length,
    completed: all.filter((i) => i.status === "completed").length,
    cancelled: all.filter((i) => i.status === "cancelled").length,
  };
  const list = all.filter((i) => {
    if (filter === "upcoming") return i.status === "scheduled" && !isDue(i);
    if (filter === "awaiting") return i.status === "awaiting-booking";
    if (filter === "due") return isDue(i);
    if (filter === "completed") return i.status === "completed";
    return i.status === "cancelled";
  });
  if (filter === "completed" || filter === "cancelled" || filter === "due") list.reverse();

  const groups = useMemo(() => {
    const m = new Map<string, InterviewRow[]>();
    for (const i of list) {
      const key =
        filter === "awaiting" ? "awaiting" : i.startsAt ? ymd(new Date(i.startsAt)) : "unscheduled";
      m.set(key, [...(m.get(key) ?? []), i]);
    }
    return [...m.entries()];
  }, [list, filter]);

  const openCandidate = (id: string) => navigate({ search: { candidate: id }, replace: true });
  const scoringJob = scoring ? jobMap.get(scoring.jobId) : undefined;

  return (
    <div>
      <PageHeader
        breadcrumb={[{ label: "Recruitment", to: "/recruitment" }, { label: "Interviews" }]}
        title="Interviews"
        description="Candidates pick their own slot from the times you offer. Bookings land in the interviewers' calendars, and the AI summarises the scorecards once everyone has submitted."
        actions={
          <Segmented
            value={view}
            onChange={setView}
            options={[
              {
                value: "list",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <List className="h-4 w-4" /> List
                  </span>
                ),
              },
              {
                value: "week",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4" /> Week
                  </span>
                ),
              },
            ]}
          />
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="Today"
          value={num(
            all.filter(
              (i) => i.status === "scheduled" && i.startsAt && ymd(new Date(i.startsAt)) === today,
            ).length,
          )}
          icon={CalendarClock}
          tone="brand"
        />
        <Metric
          label="Next 7 days"
          value={num(
            all.filter(
              (i) =>
                i.status === "scheduled" &&
                i.startsAt &&
                new Date(i.startsAt).getTime() >= now &&
                new Date(i.startsAt).getTime() <= weekEnd,
            ).length,
          )}
          icon={CalendarDays}
        />
        <Metric
          label="Waiting for the candidate"
          value={num(counts.awaiting)}
          icon={Hourglass}
          foot="Invitation sent, slot not picked yet"
        />
        <Metric
          label="Scorecards due"
          value={num(counts.due)}
          icon={ClipboardCheck}
          tone={counts.due ? "warning" : "default"}
          foot="Interview done, no scorecard yet"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        {view === "list" ? (
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: "upcoming", label: "Upcoming", count: counts.upcoming },
              { value: "awaiting", label: "Waiting for slot", count: counts.awaiting },
              { value: "due", label: "Scorecard due", count: counts.due },
              { value: "completed", label: "Completed", count: counts.completed },
              { value: "cancelled", label: "Cancelled", count: counts.cancelled },
            ]}
          />
        ) : (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              aria-label="Previous week"
              onClick={() => setWeekStart((d) => new Date(d.getTime() - 7 * 86_400_000))}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setWeekStart(mondayOf(new Date()))}
            >
              This week
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              aria-label="Next week"
              onClick={() => setWeekStart((d) => new Date(d.getTime() + 7 * 86_400_000))}
            >
              <ChevronRight />
            </Button>
            <span className="ml-1 text-sm font-medium">
              {weekStart.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} to{" "}
              {new Date(weekStart.getTime() + 5 * 86_400_000).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
          </div>
        )}
        <Segmented
          value={mine ? "mine" : "all"}
          onChange={(v) => setMine(v === "mine")}
          options={[
            { value: "all", label: "All interviews" },
            { value: "mine", label: "I'm interviewing" },
          ]}
        />
      </div>

      {loading && !rows ? (
        <LoadingBlock label="Loading interviews" />
      ) : view === "week" ? (
        <WeekCalendar
          start={weekStart}
          rows={all.filter((i) => i.startsAt && i.status !== "cancelled")}
          onOpen={(i) => openCandidate(i.candidateId)}
        />
      ) : groups.length ? (
        <div className="space-y-5">
          {groups.map(([key, items]) => (
            <section key={key}>
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">
                {key === "awaiting"
                  ? "Invitation sent, waiting for the candidate to book"
                  : key === "unscheduled"
                    ? "No time set"
                    : dayHeading(key)}
              </h2>
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {items.map((i) => (
                  <InterviewRowItem
                    key={i.id}
                    iv={i}
                    job={jobMap.get(i.jobId)}
                    onOpen={() => openCandidate(i.candidateId)}
                    onScore={() => setScoring(i)}
                    onCancel={() => setCancelling(i)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={CalendarClock}
            title={
              filter === "due"
                ? "All scorecards are in"
                : filter === "awaiting"
                  ? "No pending invitations"
                  : filter === "upcoming"
                    ? "No upcoming interviews"
                    : `No ${filter} interviews`
            }
            description={
              filter === "upcoming"
                ? "Schedule an interview from a candidate in the pipeline. They pick a slot that suits them."
                : undefined
            }
          />
        </div>
      )}

      <CandidateSheet
        candidateId={search.candidate ?? null}
        onClose={() => navigate({ search: {}, replace: true })}
      />
      {scoring && scoringJob ? (
        <ScorecardDialog
          open
          onOpenChange={(v) => !v && setScoring(null)}
          interview={scoring}
          job={scoringJob}
          candidateName={scoring.candidateName}
        />
      ) : null}
      <CancelDialog iv={cancelling} onOpenChange={(v) => !v && setCancelling(null)} />
    </div>
  );
}

function InterviewRowItem({
  iv,
  job,
  onOpen,
  onScore,
  onCancel,
}: {
  iv: InterviewRow;
  job?: JobRow;
  onOpen: () => void;
  onScore: () => void;
  onCancel: () => void;
}) {
  const s = STATUS[iv.status];
  const due = isDue(iv);
  const live =
    iv.startsAt &&
    iv.status === "scheduled" &&
    Math.abs(new Date(iv.startsAt).getTime() - Date.now()) < 30 * 60_000;
  const avg = iv.scorecards.length
    ? iv.scorecards.reduce(
        (a, c) => a + c.ratings.reduce((x, r) => x + r.score, 0) / Math.max(1, c.ratings.length),
        0,
      ) / iv.scorecards.length
    : null;
  return (
    <li
      className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted/40"
      onClick={onOpen}
    >
      <div className="w-20 shrink-0">
        {iv.startsAt && iv.status !== "awaiting-booking" ? (
          <>
            <p className="text-sm font-semibold tabular">{fmtTime(iv.startsAt)}</p>
            <p className="text-xs text-muted-foreground">{iv.durationMin} min</p>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">{iv.proposedSlots.length} slots offered</p>
        )}
      </div>
      <div className="flex min-w-[14rem] flex-1 items-center gap-2.5">
        <PersonAvatar name={iv.candidateName} hue={iv.candidateHue} size={34} />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-medium">{iv.candidateName}</p>
          <p className="truncate text-xs text-muted-foreground">
            {STAGE_LABEL[iv.stage]}, {iv.jobTitle} ({companyCode(iv.entityId)}{" "}
            {siteLabel(iv.branchId)})
          </p>
        </div>
      </div>
      <div className="hidden min-w-[10rem] text-xs text-muted-foreground md:block">
        <p className="flex items-center gap-1">
          {iv.mode === "online" ? (
            <Video className="h-3.5 w-3.5" />
          ) : (
            <MapPin className="h-3.5 w-3.5" />
          )}
          <span className="truncate">{iv.mode === "online" ? "Google Meet" : iv.location}</span>
        </p>
        <p className="mt-0.5 truncate">
          {iv.interviewerIds.map((id) => employeeById(id)?.fullName.split(" ")[0]).join(", ")}
        </p>
      </div>
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        {avg !== null ? (
          <span className="inline-flex items-center gap-1 text-sm font-medium tabular">
            <Star className="h-3.5 w-3.5 fill-warning text-warning" /> {avg.toFixed(1)}
          </span>
        ) : null}
        <StatusBadge tone={due ? "warning" : s.tone}>{due ? "Scorecard due" : s.label}</StatusBadge>
        {live && iv.meetLink ? (
          <Button size="sm" asChild>
            <a href={iv.meetLink} target="_blank" rel="noreferrer">
              <Video /> Join
            </a>
          </Button>
        ) : due ? (
          <Button size="sm" variant="outline" onClick={onScore} disabled={!job}>
            <ClipboardCheck /> Scorecard
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Interview actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onOpen}>Open candidate</DropdownMenuItem>
            {iv.status === "scheduled" || iv.status === "completed" ? (
              <DropdownMenuItem onClick={onScore} disabled={!job}>
                <ClipboardCheck /> {iv.scorecards.length ? "Update scorecard" : "Submit scorecard"}
              </DropdownMenuItem>
            ) : null}
            {iv.meetLink && iv.status === "scheduled" ? (
              <DropdownMenuItem asChild>
                <a href={iv.meetLink} target="_blank" rel="noreferrer">
                  <Video /> Open meeting link
                </a>
              </DropdownMenuItem>
            ) : null}
            {iv.status === "scheduled" || iv.status === "awaiting-booking" ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-danger focus:text-danger" onClick={onCancel}>
                  <XCircle /> Cancel interview
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

function CancelDialog({
  iv,
  onOpenChange,
}: {
  iv: InterviewRow | null;
  onOpenChange: (v: boolean) => void;
}) {
  const session = useSession();
  const cancel = useMutation(cancelInterview);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Dialog
      open={!!iv}
      onOpenChange={(v) => {
        if (!v) {
          setReason("");
          setErr(null);
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel interview with {iv?.candidateName}?</DialogTitle>
          <DialogDescription>
            The candidate and the interviewers get an email, and the calendar invitation is removed.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          rows={3}
          placeholder="Reason, for example: the hiring manager is travelling. We'll send new times."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <ErrorText>{err}</ErrorText>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep interview
          </Button>
          <Button
            className="bg-danger text-white hover:bg-danger/90"
            disabled={cancel.pending}
            onClick={async () => {
              if (!iv) return;
              setErr(null);
              try {
                await cancel.run(iv.id, reason, session.employee.id);
                toast.success("Interview cancelled", {
                  description: `${iv.candidateName} has been notified.`,
                });
                setReason("");
                onOpenChange(false);
              } catch (e) {
                setErr((e as Error).message);
              }
            }}
          >
            Cancel interview
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Side-by-side columns for overlapping interviews: each cluster of overlaps shares its width evenly. */
function columnLayout(items: InterviewRow[]) {
  const out = new Map<string, { col: number; cols: number }>();
  let cluster: { id: string; col: number }[] = [];
  let colEnds: number[] = [];
  let clusterEnd = 0;
  const flush = () => {
    for (const c of cluster) out.set(c.id, { col: c.col, cols: colEnds.length });
    cluster = [];
    colEnds = [];
  };
  for (const iv of items) {
    const start = new Date(iv.startsAt!).getTime();
    const end = start + iv.durationMin * 60_000;
    if (cluster.length && start >= clusterEnd) flush();
    let col = colEnds.findIndex((e) => e <= start);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(end);
    } else colEnds[col] = end;
    cluster.push({ id: iv.id, col });
    clusterEnd = Math.max(clusterEnd, end);
  }
  flush();
  return out;
}

const HOURS = Array.from({ length: 10 }, (_, i) => 8 + i); // 08:00 to 17:00
const HOUR_PX = 56;

function WeekCalendar({
  start,
  rows,
  onOpen,
}: {
  start: Date;
  rows: InterviewRow[];
  onOpen: (i: InterviewRow) => void;
}) {
  const days = Array.from({ length: 6 }, (_, i) => new Date(start.getTime() + i * 86_400_000));
  const today = ymd(new Date());
  const byDay = new Map<string, InterviewRow[]>();
  for (const r of rows) {
    const k = ymd(new Date(r.startsAt!));
    byDay.set(k, [...(byDay.get(k) ?? []), r]);
  }
  const total = days.reduce((a, d) => a + (byDay.get(ymd(d))?.length ?? 0), 0);
  const nowD = new Date();
  const nowTop = (nowD.getHours() + nowD.getMinutes() / 60 - HOURS[0]!) * HOUR_PX;

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <div className="min-w-[960px]">
        <div className="grid grid-cols-[56px_repeat(6,1fr)] border-b">
          <div />
          {days.map((d) => {
            const k = ymd(d);
            return (
              <div
                key={k}
                className={cn("border-l px-2 py-2 text-center", k === today && "bg-secondary/50")}
              >
                <p className="text-xs text-muted-foreground">
                  {d.toLocaleDateString("en-GB", { weekday: "short" })}
                </p>
                <p className={cn("text-lg font-semibold tabular", k === today && "text-primary")}>
                  {d.getDate()}
                </p>
              </div>
            );
          })}
        </div>
        <div
          className="relative grid grid-cols-[56px_repeat(6,1fr)]"
          style={{ height: HOURS.length * HOUR_PX }}
        >
          <div className="relative">
            {HOURS.map((h, i) => (
              <span
                key={h}
                className="absolute right-2 -translate-y-1/2 text-[11px] text-muted-foreground tabular"
                style={{ top: i * HOUR_PX }}
              >
                {i === 0 ? "" : `${String(h).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>
          {days.map((d) => {
            const k = ymd(d);
            const items = (byDay.get(k) ?? []).sort((a, b) =>
              a.startsAt!.localeCompare(b.startsAt!),
            );
            const layout = columnLayout(items);
            return (
              <div key={k} className={cn("relative border-l", k === today && "bg-secondary/30")}>
                {HOURS.map((h, i) => (
                  <div
                    key={h}
                    className="absolute inset-x-0 border-t border-dashed border-border/70"
                    style={{ top: i * HOUR_PX }}
                  />
                ))}
                {k === today && nowTop > 0 && nowTop < HOURS.length * HOUR_PX ? (
                  <div
                    className="absolute inset-x-0 z-10 border-t-2 border-primary"
                    style={{ top: nowTop }}
                  >
                    <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-primary" />
                  </div>
                ) : null}
                {items.map((iv, idx) => {
                  const s = new Date(iv.startsAt!);
                  const top = (s.getHours() + s.getMinutes() / 60 - HOURS[0]!) * HOUR_PX;
                  const h = Math.max(28, (iv.durationMin / 60) * HOUR_PX - 3);
                  const { col, cols } = layout.get(iv.id) ?? { col: 0, cols: 1 };
                  const width = 100 / cols;
                  const tone =
                    iv.status === "completed"
                      ? "border-success/40 bg-success/10"
                      : isDue(iv)
                        ? "border-warning/50 bg-warning/10"
                        : iv.stage === "interview-user"
                          ? "border-plum/30 bg-secondary"
                          : "border-info/30 bg-info/10";
                  return (
                    <button
                      key={iv.id}
                      type="button"
                      onClick={() => onOpen(iv)}
                      className={cn(
                        "absolute overflow-hidden rounded-md border px-1.5 py-1 text-left text-[11px] leading-tight transition-shadow hover:shadow-md",
                        tone,
                      )}
                      style={{
                        top: Math.max(0, top) + 1,
                        height: h,
                        left: `calc(${col * width}% + 2px)`,
                        width: `calc(${width}% - 4px)`,
                        zIndex: idx + 1,
                      }}
                      title={`${iv.candidateName}, ${STAGE_LABEL[iv.stage]}`}
                    >
                      <p className="truncate font-semibold">{iv.candidateName}</p>
                      <p className="truncate text-muted-foreground">
                        {fmtTime(iv.startsAt)} {iv.stage === "interview-hr" ? "HR" : "User"},{" "}
                        {iv.jobTitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {total === 0 ? (
        <p className="border-t px-4 py-3 text-center text-sm text-muted-foreground">
          No interviews booked this week.
        </p>
      ) : null}
    </div>
  );
}
