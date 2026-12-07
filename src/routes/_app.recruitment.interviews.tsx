import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Hourglass,
  Loader2,
  MapPin,
  MoreHorizontal,
  Star,
  Video,
  XCircle,
} from "lucide-react";
import { LoadingBlock, PageHeader, Segmented } from "@/components/app/page";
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
import { fmtTime } from "@/lib/format";
import { employeeById } from "@/mocks/data/employees";
import {
  cancelInterview,
  listInterviews,
  listJobs,
  ROUND_LABEL,
  type InterviewRow,
  type JobRow,
} from "@/lib/api/recruitment";
import {
  ErrorText,
  companyCode,
  fmtSlot,
  scopeKey,
  siteLabel,
  useRecruitScope,
  useRecruitmentLive,
} from "@/components/recruitment/shared";
import { CandidateSheet } from "@/components/recruitment/candidate-sheet";
import { ScorecardDialog } from "@/components/recruitment/candidate-dialogs";

export const Route = createFileRoute("/_app/recruitment/interviews")({
  validateSearch: (s: Record<string, unknown>): { candidate?: string } =>
    typeof s.candidate === "string" ? { candidate: s.candidate } : {},
  component: Page,
});

type Kind = "hr" | "user" | "pending" | "done";

const KIND: Record<Kind, { label: string; dot: string; pill: string }> = {
  hr: {
    label: "HR interview",
    dot: "bg-plum",
    pill: "border-plum/20 bg-secondary text-plum",
  },
  user: {
    label: "User interview",
    dot: "bg-primary",
    pill: "border-primary/20 bg-magenta-soft text-primary",
  },
  pending: {
    label: "Slot offered",
    dot: "bg-amber",
    pill: "border-dashed border-amber bg-amber-soft text-plum-700",
  },
  done: {
    label: "Completed",
    dot: "bg-muted-foreground/50",
    pill: "border-border bg-muted text-muted-foreground",
  },
};

const STATUS: Record<
  InterviewRow["status"],
  { label: string; tone: "warning" | "info" | "success" | "neutral" }
> = {
  "awaiting-booking": { label: "Waiting for booking", tone: "warning" },
  scheduled: { label: "Booked", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isDue = (i: InterviewRow) =>
  i.status === "scheduled" &&
  !!i.startsAt &&
  new Date(i.startsAt).getTime() + i.durationMin * 60_000 < Date.now();
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A calendar entry: a booked or held interview, or a slot offered to a candidate. */
interface Entry {
  key: string;
  at: string;
  kind: Kind;
  iv: InterviewRow;
}

function entriesOf(rows: InterviewRow[]): Entry[] {
  const out: Entry[] = [];
  for (const iv of rows) {
    if (iv.status === "cancelled") continue;
    if (iv.status === "awaiting-booking") {
      for (const s of iv.proposedSlots)
        out.push({ key: `${iv.id}-${s}`, at: s, kind: "pending", iv });
    } else if (iv.startsAt) {
      out.push({
        key: iv.id,
        at: iv.startsAt,
        kind: iv.status === "completed" ? "done" : iv.round,
        iv,
      });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

function monthGrid(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function Page() {
  useRecruitmentLive();
  const scope = useRecruitScope();
  const session = useSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data: rows, loading } = useApi(() => listInterviews(scope), [scopeKey(scope)]);
  const { data: jobs } = useApi(() => listJobs(scope), [scopeKey(scope)]);
  const [mine, setMine] = useState(false);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => ymd(new Date()));
  const [scoring, setScoring] = useState<InterviewRow | null>(null);
  const [cancelling, setCancelling] = useState<InterviewRow | null>(null);

  const jobMap = useMemo(() => new Map((jobs ?? []).map((j) => [j.id, j])), [jobs]);
  const all = useMemo(
    () => (rows ?? []).filter((i) => !mine || i.interviewerIds.includes(session.employee.id)),
    [rows, mine, session.employee.id],
  );
  const entries = useMemo(() => entriesOf(all), [all]);
  const byDay = useMemo(() => {
    const m = new Map<string, Entry[]>();
    for (const e of entries) {
      const k = ymd(new Date(e.at));
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return m;
  }, [entries]);
  const today = ymd(new Date());
  const days = monthGrid(month);
  const dayEntries = byDay.get(selected) ?? [];
  const awaiting = all.filter((i) => i.status === "awaiting-booking");
  const due = all.filter(isDue);
  const selDate = new Date(`${selected}T00:00:00`);

  const openCandidate = (id: string) => navigate({ search: { candidate: id }, replace: true });
  const scoringJob = scoring ? jobMap.get(scoring.jobId) : undefined;
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  return (
    <div>
      <PageHeader
        title="Calendar"
        description="Interviews across every opening. Candidates book their own slot from the times you offer, and bookings land in the interviewers' calendars."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(KIND) as Kind[]).map((k) => (
              <span
                key={k}
                className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium"
              >
                <span className={cn("h-2 w-2 rounded-full", KIND[k].dot)} />
                {KIND[k].label}
              </span>
            ))}
          </div>
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented
          value={mine ? "mine" : "all"}
          onChange={(v) => setMine(v === "mine")}
          options={[
            { value: "all", label: "All interviews" },
            { value: "mine", label: "I'm interviewing" },
          ]}
        />
        <p className="text-xs text-muted-foreground">
          {awaiting.length} waiting for a booking, {due.length} scorecard
          {due.length === 1 ? "" : "s"} due
        </p>
      </div>

      {loading && !rows ? (
        <LoadingBlock label="Loading interviews" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] [&>*]:min-w-0">
          <section className="rounded-xl border bg-card p-3 shadow-[0_1px_2px_rgba(58,18,54,0.04)] sm:p-5">
            <header className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold tracking-[-0.01em]">
                {month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
              </h2>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const d = new Date();
                    setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                    setSelected(ymd(d));
                  }}
                >
                  Today
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Previous month"
                  onClick={() => shift(-1)}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Next month"
                  onClick={() => shift(1)}
                >
                  <ChevronRight />
                </Button>
              </div>
            </header>
            <div className="grid grid-cols-7 pb-1.5 text-center text-xs font-medium text-muted-foreground">
              {WEEKDAYS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 overflow-hidden rounded-lg border bg-border [gap:1px]">
              {days.map((d) => {
                const k = ymd(d);
                const inMonth = d.getMonth() === month.getMonth();
                const items = byDay.get(k) ?? [];
                const isSel = k === selected;
                return (
                  <div
                    key={k}
                    role="button"
                    tabIndex={0}
                    aria-label={`${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${items.length} item${items.length === 1 ? "" : "s"}`}
                    onClick={() => setSelected(k)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") setSelected(k);
                    }}
                    className={cn(
                      "min-h-[58px] cursor-pointer bg-card p-1 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:min-h-[104px] sm:p-1.5",
                      !inMonth && "text-muted-foreground/50",
                      isSel && "ring-2 ring-inset ring-primary/60",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs tabular",
                        k === today && "bg-primary font-semibold text-primary-foreground",
                      )}
                    >
                      {d.getDate()}
                    </span>
                    <div className="mt-1 hidden space-y-1 sm:block">
                      {items.slice(0, 3).map((e) => (
                        <button
                          key={e.key}
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setSelected(k);
                            openCandidate(e.iv.candidateId);
                          }}
                          title={`${fmtTime(e.at)} ${e.iv.candidateName}, ${ROUND_LABEL[e.iv.round]}`}
                          className={cn(
                            "block w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight",
                            KIND[e.kind].pill,
                          )}
                        >
                          {fmtTime(e.at)} {e.iv.candidateName.split(" ")[0]}
                        </button>
                      ))}
                      {items.length > 3 ? (
                        <span className="block px-1 text-[11px] text-muted-foreground">
                          {items.length - 3} more
                        </span>
                      ) : null}
                    </div>
                    {items.length ? (
                      <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                        {items.slice(0, 4).map((e) => (
                          <span
                            key={e.key}
                            className={cn("h-1.5 w-1.5 rounded-full", KIND[e.kind].dot)}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>

          <div className="space-y-4">
            <section className="rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgba(58,18,54,0.04)] sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold">
                  {selDate.toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </h2>
                {selected === today ? (
                  <StatusBadge tone="brand" dot={false}>
                    Today
                  </StatusBadge>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">{selDate.getFullYear()}</p>
              {dayEntries.length ? (
                <ul className="mt-4 space-y-2.5">
                  {dayEntries.map((e) => (
                    <EntryCard
                      key={e.key}
                      e={e}
                      job={jobMap.get(e.iv.jobId)}
                      onOpen={() => openCandidate(e.iv.candidateId)}
                      onScore={() => setScoring(e.iv)}
                      onCancel={() => setCancelling(e.iv)}
                    />
                  ))}
                </ul>
              ) : (
                <div className="mt-4 rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                  No interviews on this day
                </div>
              )}
            </section>

            {awaiting.length ? (
              <section className="rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgba(58,18,54,0.04)] sm:p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Hourglass className="h-4 w-4 text-amber" /> Waiting for the candidate to book
                </h2>
                <ul className="mt-3 divide-y">
                  {awaiting.map((iv) => (
                    <li key={iv.id}>
                      <button
                        type="button"
                        onClick={() => openCandidate(iv.candidateId)}
                        className="flex w-full items-center gap-2.5 py-2 text-left hover:text-primary"
                      >
                        <PersonAvatar name={iv.candidateName} hue={iv.candidateHue} size={28} />
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-sm font-medium">
                            {iv.candidateName}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {ROUND_LABEL[iv.round]}, {iv.proposedSlots.length} slot
                            {iv.proposedSlots.length === 1 ? "" : "s"} offered
                          </span>
                        </span>
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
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

function EntryCard({
  e,
  job,
  onOpen,
  onScore,
  onCancel,
}: {
  e: Entry;
  job?: JobRow;
  onOpen: () => void;
  onScore: () => void;
  onCancel: () => void;
}) {
  const iv = e.iv;
  const due = isDue(iv);
  const s = STATUS[iv.status];
  const avg = iv.scorecards.length
    ? iv.scorecards.reduce(
        (a, c) => a + c.ratings.reduce((x, r) => x + r.score, 0) / Math.max(1, c.ratings.length),
        0,
      ) / iv.scorecards.length
    : null;
  return (
    <li
      className="cursor-pointer rounded-lg border p-3 transition-colors hover:border-primary/40"
      onClick={onOpen}
    >
      <div className="flex items-start gap-2.5">
        <PersonAvatar name={iv.candidateName} hue={iv.candidateHue} size={34} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", KIND[e.kind].dot)} />
            <span className="truncate">{iv.candidateName}</span>
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {ROUND_LABEL[iv.round]}, {iv.jobTitle} ({companyCode(iv.entityId)}{" "}
            {siteLabel(iv.branchId)})
          </p>
          <p className="mt-1 text-xs tabular">
            {e.kind === "pending"
              ? `Offered ${fmtSlot(e.at)}, not booked yet`
              : `${fmtTime(e.at)}, ${iv.durationMin} min`}
          </p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
            {iv.mode === "online" ? (
              <Video className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <MapPin className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">
              {iv.mode === "online" ? "Google Meet" : iv.location}, with{" "}
              {iv.interviewerIds.map((id) => employeeById(id)?.fullName.split(" ")[0]).join(", ")}
            </span>
          </p>
        </div>
        <div onClick={(ev) => ev.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label="Interview actions"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onOpen}>Open candidate</DropdownMenuItem>
              {iv.status === "scheduled" || iv.status === "completed" ? (
                <DropdownMenuItem onClick={onScore} disabled={!job}>
                  <ClipboardCheck />{" "}
                  {iv.scorecards.length ? "Update scorecard" : "Submit scorecard"}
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
      </div>
      <div
        className="mt-2 flex flex-wrap items-center gap-2"
        onClick={(ev) => ev.stopPropagation()}
      >
        <StatusBadge tone={due ? "warning" : s.tone}>{due ? "Scorecard due" : s.label}</StatusBadge>
        {avg !== null ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium tabular">
            <Star className="h-3.5 w-3.5 fill-warning text-warning" /> {avg.toFixed(1)}
          </span>
        ) : null}
        {due ? (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto h-7"
            onClick={onScore}
            disabled={!job}
          >
            <ClipboardCheck /> Scorecard
          </Button>
        ) : iv.meetLink && iv.status === "scheduled" ? (
          <Button size="sm" variant="outline" className="ml-auto h-7" asChild>
            <a href={iv.meetLink} target="_blank" rel="noreferrer">
              <Video /> Join
            </a>
          </Button>
        ) : iv.status === "scheduled" ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarClock className="h-3.5 w-3.5" /> In the calendar
          </span>
        ) : null}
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
