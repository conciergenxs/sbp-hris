import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowRight,
  Ban,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  Inbox as InboxIcon,
  Loader2,
  MapPin,
  MinusCircle,
  MoreHorizontal,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  UserCheck,
  UserMinus,
  Archive,
  Video,
  XCircle,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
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
import { DetailList, EmptyState, LoadingBlock } from "@/components/app/page";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { age, fmtDate, fmtDateTime, fmtRelative, idr } from "@/lib/format";
import { employeeById } from "@/mocks/data/employees";
import { branchById } from "@/mocks/data/company";
import { resolveMockFileUrl } from "@/mocks/files";
import {
  addNote,
  cancelInterview,
  cvPath,
  getCandidate,
  markOpened,
  moveCandidates,
  offerPath,
  reanalyze,
  sendOffer,
  requestOfferApproval,
  STAGE_LABEL,
  videoPath,
  type Candidate,
  type CandidateDetail,
  type Interview,
  type Job,
  type Offer,
  type Stage,
} from "@/lib/api/recruitment";
import {
  AiLabel,
  ScoreRing,
  SourceBadge,
  StageBadge,
  fmtSlot,
  scoreTone,
  JobStreetMark,
  relLower,
} from "./shared";
import {
  HireDialog,
  OfferDialog,
  RejectDialog,
  ScheduleInterviewDialog,
  ScorecardDialog,
  SendAssessmentDialog,
  TalentPoolDialog,
  WithdrawDialog,
} from "./candidate-dialogs";

const MOVE_STAGES: Stage[] = [
  "applied",
  "screening",
  "assessment",
  "interview-hr",
  "interview-user",
  "offer",
];

type DialogKey =
  | "reject"
  | "schedule-hr"
  | "schedule-user"
  | "assessment"
  | "offer"
  | "hire"
  | "pool"
  | "withdraw"
  | null;

export function CandidateSheet({
  candidateId,
  onClose,
}: {
  candidateId: string | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!candidateId} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-3xl">
        {candidateId ? <SheetBody id={candidateId} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function SheetBody({ id }: { id: string }) {
  const { data, loading, error } = useApi(() => getCandidate(id), [id]);
  useEffect(() => {
    void markOpened(id);
  }, [id]);
  if (error)
    return (
      <>
        <SheetTitle className="sr-only">Candidate</SheetTitle>
        <EmptyState
          title="Candidate not found"
          description="They may have been removed from this job."
        />
      </>
    );
  if (loading && !data)
    return (
      <>
        <SheetTitle className="sr-only">Candidate</SheetTitle>
        <LoadingBlock label="Loading candidate" />
      </>
    );
  if (!data) return null;
  return <Detail d={data} />;
}

function Detail({ d }: { d: CandidateDetail }) {
  const c = d.candidate;
  const job = d.job;
  const session = useSession();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<DialogKey>(null);
  const [tab, setTab] = useState("overview");
  const move = useMutation(moveCandidates);
  const approve = useMutation(requestOfferApproval);
  const send = useMutation(sendOffer);
  const active = !["rejected", "withdrawn", "hired"].includes(c.stage);
  const hrIv = d.interviews
    .filter((i) => i.stage === "interview-hr" && i.status !== "cancelled")
    .at(-1);
  const userIv = d.interviews
    .filter((i) => i.stage === "interview-user" && i.status !== "cancelled")
    .at(-1);

  const doMove = async (stage: Stage) => {
    try {
      await move.run([c.id], stage, session.employee.id);
      toast.success(`${c.name} moved to ${STAGE_LABEL[stage]}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const primary = ((): {
    label: string;
    icon: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    pending?: boolean;
  } | null => {
    switch (c.stage) {
      case "applied":
        return {
          label: "Shortlist",
          icon: <ArrowRight />,
          onClick: () => doMove("screening"),
          pending: move.pending,
        };
      case "screening":
        return { label: "Send assessment", icon: <Send />, onClick: () => setDialog("assessment") };
      case "assessment":
        if (c.assessment?.status === "completed")
          return {
            label: "Schedule HR interview",
            icon: <CalendarPlus />,
            onClick: () => setDialog("schedule-hr"),
          };
        if (!c.assessment)
          return {
            label: "Send assessment",
            icon: <Send />,
            onClick: () => setDialog("assessment"),
          };
        return {
          label: "Waiting for results",
          icon: <Loader2 className="animate-spin" />,
          disabled: true,
        };
      case "interview-hr":
        if (!hrIv)
          return {
            label: "Schedule HR interview",
            icon: <CalendarPlus />,
            onClick: () => setDialog("schedule-hr"),
          };
        if (hrIv.status === "completed")
          return {
            label: "Schedule user interview",
            icon: <CalendarPlus />,
            onClick: () => setDialog("schedule-user"),
          };
        if (hrIv.status === "awaiting-booking")
          return {
            label: "Waiting for a slot",
            icon: <Loader2 className="animate-spin" />,
            disabled: true,
          };
        if (hrIv.startsAt && new Date(hrIv.startsAt).getTime() > Date.now())
          return {
            label: `Interview ${fmtSlot(hrIv.startsAt)}`,
            icon: <CalendarClock />,
            onClick: () => setTab("interviews"),
          };
        return {
          label: "Submit scorecard",
          icon: <ClipboardCheck />,
          onClick: () => setTab("interviews"),
        };
      case "interview-user":
        if (!userIv)
          return {
            label: "Schedule user interview",
            icon: <CalendarPlus />,
            onClick: () => setDialog("schedule-user"),
          };
        if (userIv.status === "completed")
          return { label: "Create offer", icon: <FileText />, onClick: () => setDialog("offer") };
        if (userIv.status === "awaiting-booking")
          return {
            label: "Waiting for a slot",
            icon: <Loader2 className="animate-spin" />,
            disabled: true,
          };
        if (userIv.startsAt && new Date(userIv.startsAt).getTime() > Date.now())
          return {
            label: `Interview ${fmtSlot(userIv.startsAt)}`,
            icon: <CalendarClock />,
            onClick: () => setTab("interviews"),
          };
        return {
          label: "Submit scorecard",
          icon: <ClipboardCheck />,
          onClick: () => setTab("interviews"),
        };
      case "offer": {
        const o = c.offer;
        if (!o || o.status === "draft" || o.status === "rejected")
          return {
            label: o ? "Edit offer" : "Create offer",
            icon: <FileText />,
            onClick: () => setDialog("offer"),
          };
        if (o.status === "pending-approval")
          return {
            label: "In approval",
            icon: <InboxIcon />,
            onClick: () => navigate({ to: "/inbox" }),
          };
        if (o.status === "approved")
          return {
            label: "Send offer",
            icon: <Send />,
            pending: send.pending,
            onClick: async () => {
              try {
                await send.run(c.id, session.employee.id);
                toast.success("Offer sent for e-signature", {
                  description: `${c.name.split(" ")[0]} gets an email with the signing link.`,
                });
              } catch (e) {
                toast.error((e as Error).message);
              }
            },
          };
        if (o.status === "sent" || o.status === "viewed")
          return {
            label: "Waiting for signature",
            icon: <Loader2 className="animate-spin" />,
            disabled: true,
          };
        if (o.status === "signed")
          return { label: "Mark as hired", icon: <UserCheck />, onClick: () => setDialog("hire") };
        return null;
      }
      case "hired":
        return {
          label: "Open onboarding",
          icon: <ArrowRight />,
          onClick: () => navigate({ to: "/employees/onboarding" }),
        };
      default:
        return {
          label: "Restore to pipeline",
          icon: <RotateCcw />,
          onClick: () => doMove(c.furthestStage === "hired" ? "offer" : c.furthestStage),
          pending: move.pending,
        };
    }
  })();

  const ageNum = age(c.birthDate);
  return (
    <div className="pb-10">
      <header className="border-b px-6 pb-4 pt-6">
        <div className="flex items-start gap-4 pr-6">
          <PersonAvatar name={c.name} hue={c.hue} size={52} />
          <div className="min-w-0 flex-1">
            <SheetTitle className="text-xl">{c.name}</SheetTitle>
            <SheetDescription className="mt-0.5">
              <Link
                to="/recruitment/jobs/$jobId"
                params={{ jobId: job.id }}
                className="hover:text-primary"
              >
                {job.title}
              </Link>
              , {branchById(job.branchId)?.name}. Applied {fmtRelative(c.appliedAt)}
            </SheetDescription>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StageBadge stage={c.stage} />
              <SourceBadge source={c.source} />
              {c.tags.map((t) => (
                <StatusBadge
                  key={t}
                  tone={t === "Restricted" ? "danger" : t === "Top match" ? "success" : "plum"}
                  dot={false}
                >
                  {t}
                </StatusBadge>
              ))}
            </div>
          </div>
          <div className="hidden text-center sm:block">
            {c.ai.status === "pending" ? (
              <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full bg-muted text-[11px] text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Screening
              </div>
            ) : (
              <ScoreRing score={c.ai.score} />
            )}
            <p className="mt-1 text-[11px] text-muted-foreground">AI match</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {primary ? (
            <Button onClick={primary.onClick} disabled={primary.disabled || primary.pending}>
              {primary.pending ? <Loader2 className="animate-spin" /> : primary.icon}
              {primary.label}
            </Button>
          ) : null}
          {active ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  Move to <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuLabel>Move only, no email</DropdownMenuLabel>
                {MOVE_STAGES.filter((s) => s !== c.stage).map((s) => (
                  <DropdownMenuItem key={s} onClick={() => doMove(s)}>
                    {STAGE_LABEL[s]}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setDialog("assessment")}>
                  <Send /> Send assessment
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDialog("schedule-hr")}>
                  <CalendarPlus /> Schedule interview
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {active ? (
            <Button
              variant="outline"
              className="text-danger hover:text-danger"
              onClick={() => setDialog("reject")}
            >
              <XCircle /> Reject
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="More actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <a href={cvPath(c.id)}>
                  <Download /> Download CV
                </a>
              </DropdownMenuItem>
              {active ? (
                <DropdownMenuItem onClick={() => setDialog("withdraw")}>
                  <UserMinus /> Mark as withdrawn
                </DropdownMenuItem>
              ) : null}
              {c.stage !== "hired" ? (
                <DropdownMenuItem onClick={() => setDialog("pool")}>
                  <Archive /> Add to talent pool
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {c.stage === "rejected" && c.rejection ? (
          <p className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
            {c.rejection.byAi ? "Auto-rejected by AI screening" : "Rejected"}{" "}
            {relLower(c.rejection.at)}: {c.rejection.reason}.{" "}
            {c.rejection.emailSent ? "Rejection email sent." : "No email sent."}
          </p>
        ) : null}
        {c.stage === "withdrawn" ? (
          <p className="mt-3 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Withdrawn: {c.withdrawnReason}
          </p>
        ) : null}
        {c.stage === "hired" && c.hired ? (
          <p className="mt-3 rounded-md bg-success-soft px-3 py-2 text-sm text-success">
            Hired. Joins on {fmtDate(c.hired.joinDate)}.{" "}
            {c.hired.newJoinerForm ? "New Joiner form sent." : ""}
          </p>
        ) : null}
      </header>

      <Tabs value={tab} onValueChange={setTab} className="px-6 pt-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="cv">CV</TabsTrigger>
          <TabsTrigger value="assessment">Assessment</TabsTrigger>
          <TabsTrigger value="interviews">
            Interviews
            {d.interviews.filter((i) => i.status !== "cancelled").length
              ? ` (${d.interviews.filter((i) => i.status !== "cancelled").length})`
              : ""}
          </TabsTrigger>
          <TabsTrigger value="offer">Offer</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5 pt-3">
          <AiMatchCard c={c} job={job} />
          <Section title="Profile">
            <DetailList
              items={[
                { label: "Email", value: c.email },
                { label: "Phone", value: c.phone },
                { label: "Domicile", value: `${c.area}, ${c.city}` },
                { label: "Commute to site", value: `About ${c.commuteMin} minutes` },
                { label: "Age", value: `${ageNum} (${fmtDate(c.birthDate)})` },
                {
                  label: "Education",
                  value: `${c.education.level} ${c.education.major}, ${c.education.institution}`,
                },
                {
                  label: "Experience",
                  value: c.yearsExperience
                    ? `${c.yearsExperience} year${c.yearsExperience > 1 ? "s" : ""}`
                    : "Fresh graduate",
                },
                { label: "Current salary", value: c.currentSalary ? idr(c.currentSalary) : "-" },
                { label: "Expected salary", value: idr(c.expectedSalary) },
                { label: "Availability", value: c.availability },
                ...(c.referredById
                  ? [{ label: "Referred by", value: employeeById(c.referredById)?.fullName ?? "-" }]
                  : []),
                ...(d.otherApplications.length
                  ? [
                      {
                        label: "Other applications",
                        value: d.otherApplications
                          .map((o) => `${o.jobTitle} (${STAGE_LABEL[o.stage]})`)
                          .join(", "),
                      },
                    ]
                  : []),
              ]}
            />
          </Section>
          {c.screeningAnswers.length ? (
            <Section title="Screening answers">
              <ul className="divide-y rounded-lg border">
                {c.screeningAnswers.map((a) => (
                  <li
                    key={a.question}
                    className="flex items-start justify-between gap-4 px-3 py-2 text-sm"
                  >
                    <span className="text-muted-foreground">{a.question}</span>
                    <span
                      className={cn("shrink-0 text-right font-medium", a.flagged && "text-danger")}
                    >
                      {a.question.includes("GMV") ? idr(Number(a.answer)) : a.answer}
                      {a.flagged ? (
                        <span className="block text-[11px] font-normal">Knockout answer</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          <Notes c={c} />
        </TabsContent>

        <TabsContent value="cv" className="space-y-5 pt-3">
          <CvTab c={c} />
        </TabsContent>

        <TabsContent value="assessment" className="pt-3">
          <AssessmentTab
            c={c}
            job={job}
            onSend={() => setDialog("assessment")}
            onSchedule={() => setDialog("schedule-hr")}
          />
        </TabsContent>

        <TabsContent value="interviews" className="pt-3">
          <InterviewsTab
            c={c}
            job={job}
            interviews={d.interviews}
            onSchedule={(s) => setDialog(s === "interview-hr" ? "schedule-hr" : "schedule-user")}
          />
        </TabsContent>

        <TabsContent value="offer" className="pt-3">
          <OfferTab
            c={c}
            job={job}
            onEdit={() => setDialog("offer")}
            onHire={() => setDialog("hire")}
            approvePending={approve.pending}
            onRequestApproval={async () => {
              try {
                await approve.run(c.id, session.employee.id);
                toast.success("Offer sent for approval");
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
            sendPending={send.pending}
            onSend={async () => {
              try {
                await send.run(c.id, session.employee.id);
                toast.success("Offer sent for e-signature");
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          />
        </TabsContent>

        <TabsContent value="activity" className="pt-3">
          <ol className="relative space-y-4 border-l pl-5">
            {[...c.timeline].reverse().map((t) => (
              <li key={t.id} className="relative">
                <span
                  className={cn(
                    "absolute -left-[27px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border bg-card",
                    t.actor === "ai" && "border-plum/30 bg-secondary",
                  )}
                >
                  {t.actor === "ai" ? (
                    <Sparkles className="h-2.5 w-2.5 text-plum" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60" />
                  )}
                </span>
                <p className="text-sm">{t.text}</p>
                <p className="text-xs text-muted-foreground">
                  {t.actor === "ai"
                    ? "AI Assistant"
                    : t.actor === "candidate"
                      ? c.name
                      : t.actor === "system"
                        ? "SBP People"
                        : (employeeById(t.actor)?.fullName ?? "SBP People")}
                  , {fmtDateTime(t.at)}
                </p>
              </li>
            ))}
          </ol>
        </TabsContent>
      </Tabs>

      <RejectDialog
        open={dialog === "reject"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidates={[c]}
        job={job}
      />
      <ScheduleInterviewDialog
        open={dialog === "schedule-hr" || dialog === "schedule-user"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidate={c}
        job={job}
        defaultStage={dialog === "schedule-user" ? "interview-user" : "interview-hr"}
      />
      <SendAssessmentDialog
        open={dialog === "assessment"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidate={c}
        job={job}
      />
      <OfferDialog
        open={dialog === "offer"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidate={c}
        job={job}
      />
      <HireDialog
        open={dialog === "hire"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidate={c}
        job={job}
      />
      <TalentPoolDialog
        open={dialog === "pool"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidate={c}
      />
      <WithdrawDialog
        open={dialog === "withdraw"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidate={c}
      />
    </div>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function AiMatchCard({ c, job }: { c: Candidate; job: Job }) {
  const re = useMutation(reanalyze);
  if (c.ai.status === "pending" || re.pending)
    return (
      <div className="rounded-xl border border-plum/15 bg-secondary/40 p-4">
        <p className="flex items-center gap-2 text-sm font-medium text-plum">
          <Sparkles className="h-4 w-4 animate-pulse" /> Comparing the CV with {job.title}{" "}
          requirements
        </p>
        <div className="mt-3 space-y-2">
          {[90, 70, 82].map((w, i) => (
            <div
              key={i}
              className="h-2.5 animate-pulse rounded-full bg-plum/10"
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
      </div>
    );
  const m = c.ai;
  return (
    <div className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="sm:hidden">
            <ScoreRing score={m.score} size={52} />
          </div>
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold">
              AI match score <AiLabel />
            </p>
            <p className="text-xs text-muted-foreground">
              Analysed {m.analyzedAt ? relLower(m.analyzedAt) : ""} against{" "}
              {job.requirements.length} requirements
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await re.run(c.id);
            toast.success("CV re-analysed");
          }}
        >
          <RefreshCw /> Re-analyse
        </Button>
      </div>
      <div className="space-y-4 p-4">
        <p className="text-sm leading-relaxed">{m.summary}</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {m.factors.map((f) => {
            const t = scoreTone(f.score);
            return (
              <div key={f.key} className="rounded-lg border px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">
                    {f.label} <span className="text-muted-foreground">({f.weight}%)</span>
                  </span>
                  <span className={cn("font-semibold tabular", t.text)}>{f.score}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      f.score >= 80
                        ? "bg-success"
                        : f.score >= 65
                          ? "bg-info"
                          : f.score >= 50
                            ? "bg-warning"
                            : "bg-danger",
                    )}
                    style={{ width: `${f.score}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{f.note}</p>
              </div>
            );
          })}
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">Requirements check</p>
          <ul className="divide-y rounded-lg border">
            {m.checks.map((r) => (
              <li key={r.requirementId} className="flex items-start gap-2.5 px-3 py-2 text-sm">
                {r.result === "met" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                ) : r.result === "partial" ? (
                  <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                )}
                <span className="min-w-0">
                  <span className="block font-medium">{r.label}</span>
                  <span className="block text-xs text-muted-foreground">{r.evidence}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-medium text-success">Strengths</p>
            <ul className="space-y-1 text-sm">
              {m.strengths.map((s) => (
                <li key={s} className="flex gap-1.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                  {s}
                </li>
              ))}
              {!m.strengths.length ? (
                <li className="text-muted-foreground">No clear strengths for this role.</li>
              ) : null}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-warning">Gaps to probe</p>
            <ul className="space-y-1 text-sm">
              {m.gaps.map((s) => (
                <li key={s} className="flex gap-1.5">
                  <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  {s}
                </li>
              ))}
              {!m.gaps.length ? <li className="text-muted-foreground">No major gaps.</li> : null}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Notes({ c }: { c: Candidate }) {
  const session = useSession();
  const [text, setText] = useState("");
  const m = useMutation(addNote);
  return (
    <Section title="Hiring team notes">
      <div className="flex gap-2">
        <Textarea
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Share feedback with the hiring team"
        />
        <Button
          className="self-end"
          disabled={!text.trim() || m.pending}
          onClick={async () => {
            await m.run(c.id, text, session.employee.id);
            setText("");
            toast.success("Note added");
          }}
        >
          Add
        </Button>
      </div>
      <ul className="mt-3 space-y-3">
        {c.notes.map((n) => {
          const e = employeeById(n.authorId);
          return (
            <li key={n.id} className="flex gap-2.5">
              <PersonAvatar name={e?.fullName ?? "?"} hue={e?.avatarHue} size={28} />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{e?.fullName}</span>,{" "}
                  {fmtRelative(n.at)}
                </p>
                <p className="text-sm">{n.text}</p>
              </div>
            </li>
          );
        })}
        {!c.notes.length ? <li className="text-sm text-muted-foreground">No notes yet.</li> : null}
      </ul>
    </Section>
  );
}

function CvTab({ c }: { c: Candidate }) {
  return (
    <>
      {c.source === "jobstreet" ? (
        <div className="flex items-start gap-3 rounded-lg border bg-card px-4 py-3">
          <JobStreetMark className="mt-0.5 h-6 w-6 rounded-md text-xs" />
          <div className="text-sm">
            <p className="font-medium">Applied via SEEK Optimised Apply</p>
            <p className="text-xs text-muted-foreground">
              JobStreet profile: {c.history[0]?.role ?? "No recent role"}, {c.yearsExperience} yrs
              experience, {c.education.level}. Right to work: Indonesian citizen. Available{" "}
              {c.availability.toLowerCase()}.
            </p>
          </div>
        </div>
      ) : null}
      <div className="flex items-center justify-between rounded-lg border bg-card px-4 py-3">
        <span className="flex items-center gap-2 text-sm">
          <FileText className="h-4 w-4 text-plum" />
          CV_{c.name.replace(/\s+/g, "_")}.pdf
        </span>
        <Button variant="outline" size="sm" asChild>
          <a href={cvPath(c.id)}>
            <ExternalLink /> Open CV
          </a>
        </Button>
      </div>
      <Section title="Work experience">
        {c.history.length ? (
          <ol className="space-y-3">
            {c.history.map((h, i) => (
              <li key={i} className="rounded-lg border px-4 py-3">
                <p className="text-sm font-semibold">{h.role}</p>
                <p className="text-sm text-muted-foreground">{h.company}</p>
                <p className="text-xs text-muted-foreground">
                  {fmtDate(h.start)} to {h.end ? fmtDate(h.end) : "present"}
                </p>
                <p className="mt-1 text-sm">{h.summary}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">
            No formal work experience. Fresh graduate.
          </p>
        )}
      </Section>
      <Section title="Education">
        <div className="rounded-lg border px-4 py-3 text-sm">
          <p className="font-semibold">
            {c.education.level} {c.education.major}
          </p>
          <p className="text-muted-foreground">
            {c.education.institution}, graduated {c.education.year}
          </p>
        </div>
      </Section>
      <Section title="Skills">
        <div className="flex flex-wrap gap-1.5">
          {c.skills.map((s) => (
            <span key={s} className="rounded-full border bg-card px-2.5 py-1 text-xs">
              {s}
            </span>
          ))}
          {!c.skills.length ? (
            <span className="text-sm text-muted-foreground">No skills listed.</span>
          ) : null}
        </div>
      </Section>
    </>
  );
}

function VideoAnswerCard({
  candidateId,
  index,
  q,
}: {
  candidateId: string;
  index: number;
  q: NonNullable<Candidate["assessment"]>["videoAnswers"][number];
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const t = scoreTone(q.score);
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="relative aspect-video bg-plum-900">
        {src ? (
          <video src={src} controls autoPlay className="h-full w-full" />
        ) : (
          <button
            type="button"
            className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/90"
            onClick={async () => {
              setLoading(true);
              setSrc(await resolveMockFileUrl(videoPath(candidateId, index)));
              setLoading(false);
            }}
          >
            {loading ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : (
              <PlayCircle className="h-10 w-10" />
            )}
            <span className="text-xs">
              {Math.floor(q.durationSec / 60)}:{String(q.durationSec % 60).padStart(2, "0")}
            </span>
          </button>
        )}
      </div>
      <div className="space-y-1.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium">
            {index + 1}. {q.question}
          </p>
          <span
            className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", t.bg, t.text)}
          >
            {q.score}
          </span>
        </div>
        <p className="text-xs italic text-muted-foreground">"{q.transcript}"</p>
        <p className="flex items-start gap-1.5 text-xs text-plum">
          <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
          {q.aiNote}
        </p>
      </div>
    </div>
  );
}

function AssessmentTab({
  c,
  job,
  onSend,
  onSchedule,
}: {
  c: Candidate;
  job: Job;
  onSend: () => void;
  onSchedule: () => void;
}) {
  const a = c.assessment;
  if (!a)
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="No assessment sent yet"
        description={`${job.assessment.name}, ${job.assessment.durationMin} minutes.`}
        action={
          !["rejected", "withdrawn", "hired"].includes(c.stage) ? (
            <Button onClick={onSend}>
              <Send /> Send assessment
            </Button>
          ) : undefined
        }
      />
    );
  if (a.status !== "completed")
    return (
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-center gap-3">
          <Loader2 className="h-5 w-5 animate-spin text-info" />
          <div>
            <p className="text-sm font-semibold">
              {a.status === "invited"
                ? "Invitation sent, not started yet"
                : a.status === "in-progress"
                  ? `${c.name.split(" ")[0]} is taking the assessment`
                  : "Assessment expired"}
            </p>
            <p className="text-xs text-muted-foreground">
              {a.name}. Sent {fmtDateTime(a.sentAt)}, due {fmtDateTime(a.dueAt)}
              {a.location ? `. ${a.location}` : ""}
            </p>
          </div>
        </div>
      </div>
    );
  const t = scoreTone(a.score ?? 0);
  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-4">
          <ScoreRing score={a.score ?? 0} size={60} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{a.name}</p>
            <p className="text-xs text-muted-foreground">Completed {fmtDateTime(a.completedAt)}</p>
          </div>
          {c.stage === "assessment" ? (
            <Button size="sm" onClick={onSchedule}>
              <CalendarPlus /> Schedule HR interview
            </Button>
          ) : null}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {a.breakdown.map((b) => (
            <div key={b.label} className="rounded-lg border px-3 py-2">
              <p className="text-xs text-muted-foreground">{b.label}</p>
              <p className={cn("text-lg font-bold tabular", scoreTone(b.score).text)}>{b.score}</p>
            </div>
          ))}
        </div>
        {a.recommendation ? (
          <p className={cn("mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm", t.bg)}>
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-plum" />
            {a.recommendation}
          </p>
        ) : null}
      </div>
      {a.videoAnswers.length ? (
        <Section title="Recorded answers" action={<AiLabel>Transcribed and scored</AiLabel>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {a.videoAnswers.map((q, i) => (
              <VideoAnswerCard key={i} candidateId={c.id} index={i} q={q} />
            ))}
          </div>
        </Section>
      ) : null}
    </div>
  );
}

const IV_STATUS: Record<
  Interview["status"],
  { label: string; tone: "warning" | "info" | "success" | "neutral" }
> = {
  "awaiting-booking": { label: "Waiting for slot", tone: "warning" },
  scheduled: { label: "Scheduled", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export function InterviewCard({
  iv,
  c,
  job,
  onReschedule,
}: {
  iv: Interview;
  c: Pick<Candidate, "name">;
  job: Job;
  onReschedule?: () => void;
}) {
  const session = useSession();
  const [score, setScore] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const cancel = useMutation(cancelInterview);
  const s = IV_STATUS[iv.status];
  return (
    <div className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold">
            {STAGE_LABEL[iv.stage]} <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {iv.startsAt ? (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" />
                {fmtSlot(iv.startsAt)}, {iv.durationMin} min
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              {iv.mode === "online" ? (
                <Video className="h-3.5 w-3.5" />
              ) : (
                <MapPin className="h-3.5 w-3.5" />
              )}
              {iv.location}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            With {iv.interviewerIds.map((id) => employeeById(id)?.fullName).join(", ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {iv.meetLink && iv.status === "scheduled" ? (
            <Button variant="outline" size="sm" asChild>
              <a href={iv.meetLink} target="_blank" rel="noreferrer">
                <Video /> Join
              </a>
            </Button>
          ) : null}
          {iv.status === "scheduled" ? (
            <Button size="sm" onClick={() => setScore(true)}>
              <ClipboardCheck /> Scorecard
            </Button>
          ) : null}
          {iv.status === "completed" &&
          iv.interviewerIds.some((id) => !iv.scorecards.some((x) => x.interviewerId === id)) ? (
            <Button size="sm" variant="outline" onClick={() => setScore(true)}>
              <ClipboardCheck /> Add scorecard
            </Button>
          ) : null}
          {(iv.status === "scheduled" || iv.status === "awaiting-booking") && onReschedule ? (
            <Button size="sm" variant="outline" onClick={onReschedule}>
              <RefreshCw /> Reschedule
            </Button>
          ) : null}
          {iv.status === "scheduled" || iv.status === "awaiting-booking" ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger hover:text-danger"
              onClick={() => setCancelOpen(true)}
            >
              <Ban /> Cancel
            </Button>
          ) : null}
        </div>
      </div>
      {iv.status === "awaiting-booking" ? (
        <div className="border-t px-4 py-3 text-sm">
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Waiting for {c.name.split(" ")[0]} to
            pick a slot
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {iv.proposedSlots.map((sl) => (
              <span key={sl} className="rounded-md border bg-muted/40 px-2 py-1 text-xs">
                {fmtSlot(sl)}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {iv.scorecards.length ? (
        <div className="space-y-3 border-t px-4 py-3">
          {iv.aiSummary ? (
            <p className="flex items-start gap-2 rounded-lg bg-secondary/50 px-3 py-2 text-sm">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-plum" />
              {iv.aiSummary}
            </p>
          ) : null}
          {iv.scorecards.map((sc) => (
            <div key={sc.interviewerId} className="text-sm">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{employeeById(sc.interviewerId)?.fullName}</span>
                <StatusBadge
                  tone={
                    sc.recommendation === "No hire"
                      ? "danger"
                      : sc.recommendation === "Hold"
                        ? "warning"
                        : "success"
                  }
                >
                  {sc.recommendation}
                </StatusBadge>
              </p>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                {sc.ratings.map((r) => (
                  <span key={r.criterion}>
                    {r.criterion} <span className="font-semibold text-foreground">{r.score}/5</span>
                  </span>
                ))}
              </div>
              <p className="mt-1 text-muted-foreground">{sc.notes}</p>
            </div>
          ))}
        </div>
      ) : null}
      <ScorecardDialog
        open={score}
        onOpenChange={setScore}
        interview={iv}
        job={job}
        candidateName={c.name}
      />
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this interview?</AlertDialogTitle>
            <AlertDialogDescription>
              The candidate and interviewers get a cancellation email with your reason.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason, e.g. Interviewer unavailable"
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Keep interview</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (e) => {
                e.preventDefault();
                try {
                  await cancel.run(iv.id, reason, session.employee.id);
                  toast.success("Interview cancelled");
                  setCancelOpen(false);
                  setReason("");
                } catch (err) {
                  toast.error((err as Error).message);
                }
              }}
            >
              Cancel interview
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InterviewsTab({
  c,
  job,
  interviews,
  onSchedule,
}: {
  c: Candidate;
  job: Job;
  interviews: Interview[];
  onSchedule: (s: "interview-hr" | "interview-user") => void;
}) {
  const list = interviews.filter((i) => i.status !== "cancelled");
  if (!list.length)
    return (
      <EmptyState
        icon={CalendarClock}
        title="No interviews yet"
        description="Invite the candidate and they pick a slot that suits the interviewers."
        action={
          !["rejected", "withdrawn", "hired"].includes(c.stage) ? (
            <Button onClick={() => onSchedule("interview-hr")}>
              <CalendarPlus /> Schedule HR interview
            </Button>
          ) : undefined
        }
      />
    );
  return (
    <div className="space-y-3">
      {list.map((iv) => (
        <InterviewCard
          key={iv.id}
          iv={iv}
          c={c}
          job={job}
          onReschedule={() => onSchedule(iv.stage)}
        />
      ))}
    </div>
  );
}

const OFFER_LABEL: Record<Offer["status"], string> = {
  drafting: "Drafting",
  draft: "Draft",
  "pending-approval": "In approval",
  approved: "Approved, ready to send",
  sent: "Sent, waiting for signature",
  viewed: "Opened by candidate",
  signed: "Signed",
  declined: "Declined",
  rejected: "Returned for revision",
};

function OfferTab({
  c,
  job,
  onEdit,
  onHire,
  onRequestApproval,
  approvePending,
  onSend,
  sendPending,
}: {
  c: Candidate;
  job: Job;
  onEdit: () => void;
  onHire: () => void;
  onRequestApproval: () => void;
  approvePending: boolean;
  onSend: () => void;
  sendPending: boolean;
}) {
  const o = c.offer;
  if (!o)
    return (
      <EmptyState
        icon={FileText}
        title="No offer yet"
        description="Set the terms and the AI drafts the offer letter. It goes to the hiring manager and Human Capital for approval."
        action={
          !["rejected", "withdrawn", "hired"].includes(c.stage) ? (
            <Button onClick={onEdit}>
              <Sparkles /> Create offer
            </Button>
          ) : undefined
        }
      />
    );
  const steps = [
    { label: "Draft", done: o.status !== "draft" && o.status !== "drafting", at: o.createdAt },
    {
      label: `Hiring manager: ${employeeById(o.steps[0]?.approverId)?.fullName ?? ""}`,
      done: o.steps[0]?.status === "approved",
      at: o.steps[0]?.actedAt,
      rejected: o.steps[0]?.status === "rejected",
      note: o.steps[0]?.note,
    },
    {
      label: `Human Capital: ${employeeById(o.steps[1]?.approverId)?.fullName ?? ""}`,
      done: o.steps[1]?.status === "approved",
      at: o.steps[1]?.actedAt,
      rejected: o.steps[1]?.status === "rejected",
      note: o.steps[1]?.note,
    },
    { label: "Sent for e-signature", done: !!o.sentAt, at: o.sentAt ?? undefined },
    {
      label: o.status === "declined" ? "Declined" : "Signed",
      done: !!o.signedAt || o.status === "declined",
      at: o.signedAt ?? undefined,
      rejected: o.status === "declined",
      note: o.declinedReason ?? undefined,
    },
  ];
  const gross = o.baseSalary + o.allowances.reduce((a, x) => a + x.amount, 0);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div>
          <p className="text-sm font-semibold">{OFFER_LABEL[o.status]}</p>
          <p className="text-xs text-muted-foreground">
            {idr(o.baseSalary)} basic, {idr(gross)} fixed monthly. Starts {fmtDate(o.startDate)}.
            Expires {fmtDate(o.expiresAt)}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={offerPath(c.id)}>
              <Download /> PDF
            </a>
          </Button>
          {o.status === "draft" || o.status === "rejected" ? (
            <>
              <Button variant="outline" size="sm" onClick={onEdit}>
                Edit
              </Button>
              <Button size="sm" onClick={onRequestApproval} disabled={approvePending}>
                {approvePending ? <Loader2 className="animate-spin" /> : <Send />} Request approval
              </Button>
            </>
          ) : null}
          {o.status === "approved" ? (
            <Button size="sm" onClick={onSend} disabled={sendPending}>
              {sendPending ? <Loader2 className="animate-spin" /> : <Send />} Send offer
            </Button>
          ) : null}
          {o.status === "signed" && c.stage === "offer" ? (
            <Button size="sm" onClick={onHire}>
              <UserCheck /> Mark as hired
            </Button>
          ) : null}
          {o.status === "pending-approval" ? (
            <Button size="sm" variant="outline" asChild>
              <Link to="/inbox">
                <InboxIcon /> Open Inbox
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                s.rejected
                  ? "border-danger bg-danger-soft text-danger"
                  : s.done
                    ? "border-success bg-success text-white"
                    : "bg-card text-muted-foreground",
              )}
            >
              {s.rejected ? (
                <XCircle className="h-3 w-3" />
              ) : s.done ? (
                <Check className="h-3 w-3" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
              )}
            </span>
            <div className="text-sm">
              <p className={cn("font-medium", !s.done && !s.rejected && "text-muted-foreground")}>
                {s.label}
              </p>
              {s.at && (s.done || s.rejected) ? (
                <p className="text-xs text-muted-foreground">{fmtDateTime(s.at)}</p>
              ) : null}
              {s.note && (s.done || s.rejected) ? (
                <p className="text-xs text-muted-foreground">"{s.note}"</p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      <Section title="Offer letter" action={<AiLabel>AI draft</AiLabel>}>
        <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-card p-4 font-sans text-sm leading-relaxed">
          {o.letter}
        </pre>
      </Section>
      <p className="text-xs text-muted-foreground">
        Budget for {job.title}: {idr(job.salaryMin)} – {idr(job.salaryMax)}.
      </p>
    </div>
  );
}
