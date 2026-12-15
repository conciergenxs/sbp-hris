import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  RefreshCw,
  RotateCcw,
  Upload,
  UserX,
  Video,
  Loader2,
  MessageCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/app/status-badge";
import { invalidate, useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDateTime, idr } from "@/lib/format";
import {
  ONBOARDING_DOC_LABEL,
  SHORTLIST_THRESHOLD,
  STAGE_LABEL,
  analyzeCv,
  approveAssessment,
  approveOffer,
  approveSourced,
  createEmployeeProfile,
  onboardingOf,
  markCvReceived,
  markInterviewCompleted,
  markOpened,
  moveToOffer,
  offerLetterPath,
  rejectCandidate,
  resendAssessmentInvite,
  sendInterviewInvite,
  sendOfferFeedback,
  suggestedWorkEmail,
  undoReject,
  uploadSignedOffer,
  type Candidate,
  type CvMatch,
  type RecruitmentRow,
  type Stage,
} from "@/lib/api/recruitment";
import { branchById } from "@/mocks/data/company";
import {
  AnswerVideo,
  CandidatePhoto,
  FileLink,
  Note,
  Waiting,
  scoreBar,
  scoreTone,
  sourceDetail,
} from "./shared";
import { titleNode } from "@/lib/title-case";

type Tab = "personal" | "assessment" | "interview" | "offering" | "onboarding";
const TABS: { key: Tab; label: string }[] = [
  { key: "personal", label: "Personal Information" },
  { key: "assessment", label: "Assessment" },
  { key: "interview", label: "Interview" },
  { key: "offering", label: "Offering" },
  { key: "onboarding", label: "Onboarding" },
];
const STAGE_TAB: Record<Stage, Tab> = {
  sourced: "personal",
  shortlisted: "personal",
  assessment: "assessment",
  "assessment-review": "assessment",
  "interview-scheduled": "interview",
  interviewed: "interview",
  offer: "offering",
  onboarding: "onboarding",
};

/** Runs one action at a time, toasts its outcome and refreshes the views. */
function useAct() {
  const [pending, setPending] = useState(false);
  const run = async <T,>(fn: () => Promise<T>, onDone?: (r: T) => void) => {
    setPending(true);
    try {
      const r = await fn();
      invalidate();
      onDone?.(r);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setPending(false);
    }
  };
  return { pending, run };
}

export function CandidateDialog({
  c,
  rec,
  onClose,
}: {
  c: Candidate | null;
  rec: RecruitmentRow;
  onClose: () => void;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const id = c?.id;
  const isNew = c ? !c.firstOpenedAt : false;

  useEffect(() => {
    setRejectOpen(false);
    setOfferOpen(false);
  }, [id]);

  useEffect(() => {
    if (id && isNew) void markOpened(id).then(() => invalidate());
  }, [id, isNew]);

  const tabs = c ? TABS.slice(0, TABS.findIndex((x) => x.key === STAGE_TAB[c.stage]) + 1) : [];
  return (
    <Dialog open={!!c} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="max-h-[85vh] max-w-3xl overflow-y-auto"
      >
        {c ? (
          <>
            <DialogHeader className="pr-6 text-left">
              <DialogTitle className="text-lg">{c.name}</DialogTitle>
              <DialogDescription>
                Applied for: {c.appliedFor}, sourced via {sourceDetail(c)}
              </DialogDescription>
            </DialogHeader>
            {/* Only the stages the candidate has reached, like nxsync. */}
            <Tabs key={c.id} defaultValue={STAGE_TAB[c.stage]} className="w-full min-w-0">
              <TabsList
                className="grid h-auto w-full gap-1 rounded-xl bg-muted p-1 shadow-none"
                style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
              >
                {tabs.map((t) => (
                  <TabsTrigger
                    key={t.key}
                    value={t.key}
                    className="h-8 min-w-0 rounded-lg border-b-0 px-2 hover:border-b-0 data-[state=active]:bg-card data-[state=active]:shadow-sm"
                  >
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="personal" className="mt-3 space-y-3">
                <PersonalTab
                  c={c}
                  rec={rec}
                  rejectOpen={rejectOpen}
                  setRejectOpen={setRejectOpen}
                />
              </TabsContent>
              <TabsContent value="assessment" className="mt-3 space-y-3">
                <AssessmentTab c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
              </TabsContent>
              <TabsContent value="interview" className="mt-3 space-y-3">
                <InterviewTab
                  c={c}
                  rec={rec}
                  rejectOpen={rejectOpen}
                  setRejectOpen={setRejectOpen}
                  offerOpen={offerOpen}
                  setOfferOpen={setOfferOpen}
                />
              </TabsContent>
              <TabsContent value="offering" className="mt-3 space-y-3">
                <OfferingTab c={c} />
              </TabsContent>
              <TabsContent value="onboarding" className="mt-3 space-y-2">
                <OnboardingTab c={c} />
              </TabsContent>
            </Tabs>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

// ── Building blocks, laid out like nxsync's candidate dialog ───────────────

/** A card: small title (and an action) on top, the content below. */
function Block({
  title,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2.5 rounded-xl border bg-card p-4", className)}>
      {title || actions ? (
        <div className="flex min-h-6 items-center justify-between gap-3">
          {title ? <h3 className="text-sm font-medium">{titleNode(title)}</h3> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Label on the left, value on the right. */
function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="shrink-0 text-muted-foreground">{titleNode(label)}</span>
      <span className="min-w-0 break-words text-right text-foreground">{value ?? "-"}</span>
    </div>
  );
}

function Rows({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <div className="space-y-2">
      {items.map((it) => (
        <InfoRow key={it.label} label={it.label} value={it.value} />
      ))}
    </div>
  );
}

/** The stage's decision: buttons sharing the width, an optional note above. */
function ActionBar({ prompt, children }: { prompt?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2.5">
      {prompt ? (
        <span className="inline-flex rounded-full border border-primary/25 bg-magenta-soft px-2.5 py-0.5 text-xs font-medium text-primary">
          {prompt}
        </span>
      ) : null}
      <div className="flex gap-2 [&>*]:flex-1">{children}</div>
    </div>
  );
}

interface RejectProps {
  rejectOpen: boolean;
  setRejectOpen: (v: boolean) => void;
}

// ── Personal information ───────────────────────────────────────────────────
function PersonalTab({
  c,
  rec,
  rejectOpen,
  setRejectOpen,
}: { c: Candidate; rec: RecruitmentRow } & RejectProps) {
  const act = useAct();
  const closed = rec.closed;
  return (
    <>
      <Block title="Personal information">
        {c.photoUrl ? <CandidatePhoto c={c} className="mb-1 h-28 w-28 rounded-xl text-xl" /> : null}
        <Rows
          items={[
            { label: "Email", value: c.email ?? "Not on file yet" },
            { label: "Phone or WhatsApp", value: c.phone ?? "Not on file yet" },
            ...(c.linkedinUrl
              ? [
                  {
                    label: "Contact via",
                    value: (
                      <a
                        href={c.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        LinkedIn <ExternalLink className="h-3 w-3" />
                      </a>
                    ),
                  },
                ]
              : []),
            {
              label: "City",
              value: [c.area, c.city].filter(Boolean).join(", ") || "Not on file yet",
            },
            { label: "Birth date", value: c.birthDate ? fmtDate(c.birthDate) : "Not on file yet" },
            { label: "Employment status", value: c.employmentStatus },
            { label: "Current salary", value: c.currentSalary ? idr(c.currentSalary) : "-" },
            { label: "Expected salary", value: c.expectedSalary ? idr(c.expectedSalary) : "-" },
            ...(c.expectedJoin
              ? [{ label: "Expected join date", value: fmtDate(c.expectedJoin) }]
              : []),
            { label: "Applied", value: fmtDate(c.appliedAt) },
            { label: "Pipeline status", value: STAGE_LABEL[c.stage] },
            {
              label: "CV",
              value: c.cv ? (
                <FileLink href={c.cv.url} className="max-w-full">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{c.cv.fileName}</span>
                </FileLink>
              ) : (
                "Not on file yet"
              ),
            },
          ]}
        />
      </Block>

      {c.cv ? (
        <CvMatchCard
          match={c.cvMatch}
          analyzing={c.analyzing}
          role={c.appliedFor}
          pending={act.pending}
          onAnalyze={() =>
            act.run(
              () => analyzeCv(c.id),
              (u) =>
                toast.success("CV analyzed", {
                  description:
                    u.stage === "shortlisted"
                      ? `Match score ${u.cvMatch?.score}/100, shortlisted automatically.`
                      : `Match score ${u.cvMatch?.score}/100 against the ${c.appliedFor} requirements.`,
                }),
            )
          }
        />
      ) : null}

      {c.stage === "sourced" && !c.cv && !c.excluded ? (
        <Note tone="warning" icon={<MessageCircle />}>
          <div className="space-y-2.5">
            <p>No CV on file, first-contact email sent.</p>
            <Button
              size="sm"
              variant="outline"
              className="bg-card text-foreground"
              disabled={act.pending}
              onClick={() =>
                act.run(
                  () => markCvReceived(c.id),
                  (u) =>
                    toast.success("CV received", {
                      description:
                        u.stage === "shortlisted"
                          ? `Match score ${u.cvMatch?.score}/100, shortlisted automatically.`
                          : `Match score ${u.cvMatch?.score}/100, below the shortlist bar. Needs a manual look.`,
                    }),
                )
              }
            >
              Mark CV received
            </Button>
          </div>
        </Note>
      ) : null}

      {c.stage === "sourced" && !c.excluded && !c.analyzing && !closed ? (
        rejectOpen ? (
          <RejectConfirm
            c={c}
            onCancel={() => setRejectOpen(false)}
            onDone={() => setRejectOpen(false)}
          />
        ) : (
          <>
            <Block>
              <p className="text-sm text-muted-foreground">
                {c.cvMatch
                  ? `AI auto-shortlists anyone scoring ${SHORTLIST_THRESHOLD} or above. This one scored ${c.cvMatch.score}, so it's waiting on a manual look.`
                  : c.cv
                    ? "A CV is on file. Review it and decide."
                    : "No CV on file yet. Review the profile and decide."}{" "}
                {c.source === "database"
                  ? "Approve moves them to Shortlisted and emails them an invitation to apply, with their own application link."
                  : "Approve moves them to Shortlisted and sends the intake form."}
              </p>
            </Block>
            <ActionBar>
              <RejectButton onClick={() => setRejectOpen(true)} />
              <Button
                disabled={act.pending}
                onClick={() =>
                  act.run(
                    () => approveSourced(c.id),
                    () =>
                      toast.success(`${c.name} shortlisted`, {
                        description:
                          c.source === "database"
                            ? "Invitation to apply sent with their own application link."
                            : "AI is sending the welcome message and intake form.",
                      }),
                  )
                }
              >
                <Check /> Approve
              </Button>
            </ActionBar>
          </>
        )
      ) : null}

      {c.stage === "sourced" && c.excluded ? <RejectedPanel c={c} /> : null}

      {c.stage === "shortlisted" && (!c.intake || c.intake.status === "sending") ? (
        <Waiting>
          {c.source === "database"
            ? "AI is sending the invitation to apply…"
            : "AI is sending the welcome message and requesting the assessment…"}
        </Waiting>
      ) : null}
      {c.stage === "shortlisted" && c.intake && c.intake.status !== "sending" ? (
        <IntakeFormCard c={c} />
      ) : null}

      {c.stage === "shortlisted" && c.excluded ? <RejectedPanel c={c} /> : null}
    </>
  );
}

/** The score in the colour of its band, with a bar under it. */
function ScoreFigure({ score, size = "text-2xl" }: { score: number; size?: string }) {
  return (
    <div className={cn("font-semibold tabular", size, scoreTone(score))}>
      {score}
      <span className="text-base font-normal text-muted-foreground">/100</span>
    </div>
  );
}

function ScoreBarLine({ score }: { score: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full", scoreBar(score))} style={{ width: `${score}%` }} />
    </div>
  );
}

export function CvMatchCard({
  match,
  analyzing,
  role,
  pending,
  onAnalyze,
}: {
  match: CvMatch | null;
  analyzing?: boolean;
  role: string;
  pending?: boolean;
  onAnalyze?: () => void;
}) {
  return (
    <Block>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="mb-1 text-xs text-muted-foreground">CV match with job requirements</div>
          {analyzing ? (
            <Waiting>AI is reading the CV…</Waiting>
          ) : match ? (
            <ScoreFigure score={match.score} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Not analyzed yet. AI compares the CV with the {role} requirements.
            </p>
          )}
        </div>
        {onAnalyze ? (
          <Button size="sm" variant="outline" disabled={pending || analyzing} onClick={onAnalyze}>
            {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            {match ? "Re-analyze" : "Analyze CV"}
          </Button>
        ) : null}
      </div>
      {match && !analyzing ? (
        <>
          <ScoreBarLine score={match.score} />
          {match.summary ? <p className="text-sm leading-relaxed">{match.summary}</p> : null}
          {match.strengths.length ? (
            <div>
              <div className="mb-1 text-xs text-success">Matches</div>
              <ul className="list-disc space-y-1 pl-4 text-sm">
                {match.strengths.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {match.gaps.length ? (
            <div>
              <div className="mb-1 text-xs text-warning">Gaps</div>
              <ul className="list-disc space-y-1 pl-4 text-sm">
                {match.gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Analyzed {fmtDate(match.analyzedAt)} by AI from the uploaded CV, a starting point for
            review, not a decision.
          </p>
        </>
      ) : null}
    </Block>
  );
}

function OpenAsCandidate({
  to,
  token,
  label = "Open as candidate",
}: {
  to: "apply" | "assessment" | "offer" | "onboarding";
  token: string;
  label?: string;
}) {
  const cls = "inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline";
  const icon = <ExternalLink className="h-3.5 w-3.5" />;
  switch (to) {
    case "apply":
      return (
        <Link to="/careers/apply/$token" params={{ token }} className={cls}>
          {titleNode(label)} {icon}
        </Link>
      );
    case "assessment":
      return (
        <Link to="/careers/assessment/$token" params={{ token }} className={cls}>
          {titleNode(label)} {icon}
        </Link>
      );
    case "offer":
      return (
        <Link to="/careers/offer/$token" params={{ token }} className={cls}>
          {titleNode(label)} {icon}
        </Link>
      );
    case "onboarding":
      return (
        <Link to="/careers/onboarding/$token" params={{ token }} className={cls}>
          {titleNode(label)} {icon}
        </Link>
      );
  }
}

function IntakeFormCard({ c }: { c: Candidate }) {
  const [copied, setCopied] = useState(false);
  const intake = c.intake!;
  const copy = () => {
    void navigator.clipboard
      ?.writeText(intake.message)
      .then(() => {
        setCopied(true);
        toast.success("Message copied");
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => toast.error("Couldn't copy. Select the text and copy it instead."));
  };
  return (
    <Block
      title={c.source === "database" ? "Invitation to apply" : "Candidate intake form"}
      actions={
        <div className="flex items-center gap-3">
          {intake.status !== "submitted" ? (
            <OpenAsCandidate to="apply" token={intake.token} />
          ) : null}
          <Button size="sm" variant="outline" onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy message"}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-muted-foreground">
        Sent by email and WhatsApp{intake.sentAt ? ` on ${fmtDateTime(intake.sentAt)}` : ""}. When
        the candidate submits it, AI sends the assessment.
      </p>
      <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2.5 font-sans text-[14px] leading-relaxed">
        {intake.message}
      </pre>
      {intake.openedAt ? (
        <Waiting className="text-[14px]">
          Opened {fmtDateTime(intake.openedAt)}, the candidate is filling it in…
        </Waiting>
      ) : null}
    </Block>
  );
}

// ── Reject ─────────────────────────────────────────────────────────────────
function RejectButton({ onClick, label = "Reject" }: { onClick: () => void; label?: string }) {
  return (
    <Button
      variant="outline"
      className="border-danger/40 text-danger hover:bg-danger-soft hover:text-danger"
      onClick={onClick}
    >
      <UserX /> {titleNode(label)}
    </Button>
  );
}

function RejectConfirm({
  c,
  onCancel,
  onDone,
}: {
  c: Candidate;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [sendEmail, setSendEmail] = useState(!!c.email);
  const [feedback, setFeedback] = useState("");
  const act = useAct();
  return (
    <div className="space-y-3 rounded-xl border border-danger/30 bg-danger-soft/40 p-4">
      <div className="text-sm font-medium">Reject {c.name}?</div>
      <div className="space-y-1.5">
        <Textarea
          autoFocus
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Why is this candidate being rejected? For example skills gap, salary mismatch, candidate withdrew"
          aria-label="Reason"
          className="min-h-[90px] bg-card text-sm"
        />
        <p className="text-xs text-muted-foreground">
          Your feedback as HR, kept on the candidate's record, not sent to them.
        </p>
      </div>
      <label
        className={cn(
          "flex items-start gap-2.5 text-sm",
          c.email ? "cursor-pointer" : "opacity-60",
        )}
      >
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
          checked={sendEmail}
          disabled={!c.email || act.pending}
          onChange={(e) => setSendEmail(e.target.checked)}
        />
        <span>
          Email {c.email ?? "the candidate"} that we won't be moving forward
          {!c.email ? (
            <span className="block text-xs text-muted-foreground">
              No email on file, so none can be sent.
            </span>
          ) : null}
        </span>
      </label>
      <p className="text-xs text-muted-foreground">
        {sendEmail
          ? "Once the email is sent this can't be undone. Untick it if the candidate withdrew."
          : "No email will be sent. You can undo this rejection later."}
      </p>
      <div className="flex gap-2 [&>*]:flex-1">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="outline"
          className="border-danger/40 text-danger hover:bg-danger-soft hover:text-danger"
          disabled={act.pending || !feedback.trim()}
          onClick={() =>
            act.run(
              () => rejectCandidate(c.id, sendEmail, feedback),
              (u) => {
                toast(`${u.name} rejected`, {
                  description: u.rejectionEmailSentAt
                    ? "Rejection email sent, not moving forward."
                    : "No email sent, removed from further consideration.",
                });
                onDone();
              },
            )
          }
        >
          {act.pending ? <Loader2 className="animate-spin" /> : <UserX />}
          {sendEmail ? "Reject and send email" : "Reject"}
        </Button>
      </div>
    </div>
  );
}

function RejectedPanel({ c, children }: { c: Candidate; children?: ReactNode }) {
  const act = useAct();
  return (
    <>
      <div className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger">
        <UserX className="h-4 w-4 shrink-0" /> Rejected, not moving forward with this candidate.
      </div>
      {children}
      {c.rejectionFeedback ? (
        <Block>
          <div className="text-xs text-muted-foreground">HR feedback</div>
          <p className="whitespace-pre-line text-sm leading-relaxed">{c.rejectionFeedback}</p>
        </Block>
      ) : null}
      {c.rejectionEmailSentAt ? (
        <div className="flex items-start gap-2 rounded-xl border bg-card px-3 py-2.5 text-sm text-muted-foreground">
          <Mail className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Rejection email sent to {c.email ?? "the candidate"}, this can no longer be undone.
          </span>
        </div>
      ) : (
        <Button
          variant="outline"
          className="w-full"
          disabled={act.pending}
          onClick={() =>
            act.run(
              () => undoReject(c.id),
              (u) => toast(`${u.name} re-included`),
            )
          }
        >
          Undo reject
        </Button>
      )}
    </>
  );
}

// ── Assessment ─────────────────────────────────────────────────────────────
function AssessmentTab({ c, rejectOpen, setRejectOpen }: { c: Candidate } & RejectProps) {
  const a = c.assessment;
  const act = useAct();
  if (!a) return <Note>No assessment for this candidate.</Note>;
  const inFlight = a.invite.status === "pending";
  const waiting = c.stage === "assessment" && a.status !== "completed" && !c.excluded;
  return (
    <>
      <Block title="Preview of assessment">
        <p className="text-sm leading-relaxed">{a.brief}</p>
        {waiting ? (
          <OpenAsCandidate to="assessment" token={a.token} label="Open assessment" />
        ) : null}
      </Block>

      {a.status === "completed" && a.answers.length ? <RecordedAnswers c={c} /> : null}

      {waiting ? (
        <Waiting>
          {a.status === "in-progress"
            ? "Candidate is working on the assessment…"
            : "Waiting for the candidate to start the assessment…"}
        </Waiting>
      ) : null}

      {waiting ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border bg-card p-3">
          <div className="flex items-start gap-2 text-sm text-muted-foreground">
            {inFlight ? (
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" />
            ) : (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            )}
            <span className="break-words">
              {inFlight
                ? `Emailing the assessment link to ${c.email ?? "the candidate"}…`
                : `Assessment link emailed to ${c.email ?? "the candidate"}${a.invite.sentAt ? ` on ${fmtDateTime(a.invite.sentAt)}` : ""}.`}
            </span>
          </div>
          {!inFlight && c.email ? (
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              disabled={act.pending}
              onClick={() =>
                act.run(
                  () => resendAssessmentInvite(c.id),
                  () =>
                    toast.success("Assessment email queued", {
                      description: `AI is emailing ${c.name}.`,
                    }),
                )
              }
            >
              <Mail /> Resend
            </Button>
          ) : null}
        </div>
      ) : null}

      {a.scores ? <ScoreCard c={c} /> : null}

      {c.stage === "assessment-review" && !c.excluded ? (
        rejectOpen ? (
          <RejectConfirm
            c={c}
            onCancel={() => setRejectOpen(false)}
            onDone={() => setRejectOpen(false)}
          />
        ) : (
          <ActionBar prompt="Pending HR review, AI can't approve this step itself">
            <RejectButton onClick={() => setRejectOpen(true)} />
            <Button
              disabled={act.pending}
              onClick={() =>
                act.run(
                  () => approveAssessment(c.id),
                  (u) =>
                    toast.success(`${u.name} approved for interview`, {
                      description: "Send the interview invite from the Interview tab.",
                    }),
                )
              }
            >
              <Check /> Approve
            </Button>
          </ActionBar>
        )
      ) : null}
      {(c.stage === "assessment-review" || c.stage === "assessment") && c.excluded ? (
        <RejectedPanel c={c} />
      ) : null}
    </>
  );
}

function RecordedAnswers({ c }: { c: Candidate }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Block title="Recorded answers">
      <div className="space-y-1.5">
        {c.assessment!.answers.map((a) => (
          <div key={a.index} className="space-y-1.5">
            <button
              type="button"
              onClick={() => setOpen(open === a.index ? null : a.index)}
              aria-expanded={open === a.index}
              className="flex w-full cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs hover:text-primary"
            >
              <Video className="mt-px h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                Q{a.index + 1}: {a.question}
              </span>
              <span className="shrink-0">{open === a.index ? "Hide" : "Play"}</span>
            </button>
            {open === a.index ? <AnswerVideo url={a.url} /> : null}
          </div>
        ))}
      </div>
    </Block>
  );
}

function ScoreLine({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{titleNode(label)}</span>
        <span className="font-medium tabular">{value}</span>
      </div>
      <ScoreBarLine score={value} />
    </div>
  );
}

function ScoreCard({ c }: { c: Candidate }) {
  const a = c.assessment!;
  const s = a.scores!;
  const avg = Math.round((s.technical + s.problemSolving + s.communication) / 3);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Block className="min-w-0">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Assessment Scores</span>
            <span className="font-semibold tabular">{avg}/100</span>
          </div>
          <ScoreLine label="Technical skills" value={s.technical} />
          <ScoreLine label="Problem solving" value={s.problemSolving} />
          <ScoreLine label="Communication" value={s.communication} />
        </Block>
        <Block className="min-w-0" title="Assessment summary">
          {a.summary ? <p className="break-words text-sm leading-relaxed">{a.summary}</p> : null}
          {a.tags.length ? (
            <div className="flex flex-wrap gap-1.5">
              {a.tags.map((t) => (
                <StatusBadge key={t} tone="neutral">
                  {t}
                </StatusBadge>
              ))}
            </div>
          ) : null}
        </Block>
      </div>
      <Block>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm text-muted-foreground">Composite score</div>
            <div className="mt-1 text-3xl font-semibold tabular">
              {a.composite ?? "-"}
              <span className="text-base font-normal text-muted-foreground">/100</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Weighted average across assessment sections
            </div>
          </div>
          {a.recommendation ? (
            <StatusBadge tone={(a.composite ?? 0) >= 65 ? "success" : "warning"}>
              {a.recommendation}
            </StatusBadge>
          ) : null}
        </div>
      </Block>
    </>
  );
}

// ── Interview ──────────────────────────────────────────────────────────────
function InterviewTab({
  c,
  rec,
  rejectOpen,
  setRejectOpen,
  offerOpen,
  setOfferOpen,
}: {
  c: Candidate;
  rec: RecruitmentRow;
  offerOpen: boolean;
  setOfferOpen: (v: boolean) => void;
} & RejectProps) {
  const iv = c.interview;
  const act = useAct();
  const address = branchById(rec.branchId);
  return (
    <>
      {c.stage === "interview-scheduled" && !iv && !c.excluded ? (
        <SendInviteForm c={c} rec={rec} />
      ) : null}

      {c.stage === "interview-scheduled" && iv && iv.status !== "scheduled" ? (
        <Waiting>
          {iv.status === "reschedule-requested"
            ? "Finding a new slot…"
            : "Invite sent, waiting for the candidate to book an interview slot…"}
        </Waiting>
      ) : null}

      {c.stage === "interview-scheduled" && iv?.status === "scheduled" ? (
        <>
          <Block>
            <p className="text-sm text-muted-foreground">
              Booked for <span className="text-foreground">{fmtDateTime(iv.startsAt)}</span>, email
              reminder scheduled for the day before.
            </p>
            {iv.format === "offline" ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Offline, {address ? `${address.name}, ${address.address}` : iv.location}
                </span>
              </p>
            ) : iv.meetLink ? (
              <a
                href={iv.meetLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 break-all text-xs text-primary hover:underline"
              >
                <Video className="h-3.5 w-3.5 shrink-0" /> {iv.meetLink}
              </a>
            ) : null}
          </Block>
          {!c.excluded && !rejectOpen ? (
            <ActionBar>
              <Button
                disabled={act.pending}
                onClick={() =>
                  act.run(
                    () => markInterviewCompleted(c.id),
                    (u) =>
                      toast.success(`Interview completed for ${u.name}`, {
                        description: "AI is reviewing the interview.",
                      }),
                  )
                }
              >
                <Check /> Mark interview completed
              </Button>
            </ActionBar>
          ) : null}
        </>
      ) : null}

      {c.stage === "interview-scheduled" && c.excluded ? <RejectedPanel c={c} /> : null}

      {c.stage === "interviewed" && !c.excluded ? (
        <>
          <InterviewReviewCard c={c} showWaiting />
          {offerOpen ? (
            <OfferSalaryConfirm
              c={c}
              onCancel={() => setOfferOpen(false)}
              onDone={() => setOfferOpen(false)}
            />
          ) : rejectOpen ? (
            <RejectConfirm
              c={c}
              onCancel={() => setRejectOpen(false)}
              onDone={() => setRejectOpen(false)}
            />
          ) : (
            <ActionBar>
              <RejectButton onClick={() => setRejectOpen(true)} label="Reject candidate" />
              <Button onClick={() => setOfferOpen(true)}>Move to offer</Button>
            </ActionBar>
          )}
        </>
      ) : null}

      {c.stage === "interviewed" && c.excluded ? (
        <RejectedPanel c={c}>
          <InterviewReviewCard c={c} />
        </RejectedPanel>
      ) : null}

      {(c.stage === "offer" || c.stage === "onboarding") && iv ? (
        <>
          <div className="rounded-xl border bg-card px-3 py-2.5 text-sm text-muted-foreground">
            Interviewed <span className="text-foreground">{fmtDateTime(iv.startsAt)}</span>
          </div>
          {c.offer ? (
            <div className="rounded-xl border bg-card px-3 py-2.5">
              <InfoRow label="Offer salary" value={idr(c.offer.salary)} />
            </div>
          ) : null}
          <InterviewReviewCard c={c} />
        </>
      ) : null}
    </>
  );
}

function SendInviteForm({ c, rec }: { c: Candidate; rec: RecruitmentRow }) {
  const [link, setLink] = useState(
    `https://calendar.app.google/sbp-${rec.branchId.replace("br-", "")}-interview`,
  );
  const [format, setFormat] = useState<"online" | "offline" | null>(null);
  const act = useAct();
  const br = branchById(rec.branchId);
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <label htmlFor="booking-link" className="text-sm font-medium">
          Google Calendar booking link
        </label>
        <Input
          id="booking-link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://calendar.app.google/…"
        />
      </div>
      <div className="space-y-2">
        <div className="text-sm font-medium">Interview format</div>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Interview format">
          {(
            [
              { value: "online", label: "Online", icon: Video },
              { value: "offline", label: "Offline", icon: MapPin },
            ] as const
          ).map(({ value, label, icon: Icon }) => (
            <Button
              key={value}
              type="button"
              role="radio"
              aria-checked={format === value}
              variant="outline"
              className={cn(
                format === value &&
                  "border-primary bg-magenta-soft text-primary hover:bg-magenta-soft hover:text-primary",
              )}
              onClick={() => setFormat(value)}
            >
              <Icon /> {titleNode(label)}
            </Button>
          ))}
        </div>
        {format === "offline" ? (
          <div className="flex items-start gap-1.5 rounded-xl border bg-card px-3 py-2 text-xs text-muted-foreground">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{br ? `${br.name}, ${br.address}` : ""}</span>
          </div>
        ) : null}
        {format === "online" ? (
          <p className="text-xs text-muted-foreground">
            The Google Meet link comes from the booked calendar event.
          </p>
        ) : null}
      </div>
      <Button
        className="w-full"
        disabled={act.pending || !link.trim() || !format}
        onClick={() =>
          format &&
          act.run(
            () => sendInterviewInvite(c.id, link, format),
            (u) =>
              toast.success(`Interview invite sent to ${u.name}`, {
                description: "Waiting for the candidate to book a slot.",
              }),
          )
        }
      >
        {act.pending ? <Loader2 className="animate-spin" /> : <Mail />} Send invitation
      </Button>
    </div>
  );
}

function InterviewReviewCard({ c, showWaiting }: { c: Candidate; showWaiting?: boolean }) {
  const review = c.interview?.review;
  if (!review) {
    if (!showWaiting) return null;
    return (
      <div className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" /> Waiting for the AI interview
        review…
      </div>
    );
  }
  return (
    <Block>
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">AI interview feedback</div>
        <StatusBadge tone={review.verdict === "pass" ? "success" : "danger"}>
          {review.verdict === "pass" ? "Passed" : "Rejected"}
        </StatusBadge>
      </div>
      <p className="text-sm leading-relaxed">{review.summary}</p>
      {review.approvedSalary != null ? (
        <div className="space-y-1.5 border-t pt-2">
          <InfoRow label="Expected salary" value={c.expectedSalary ? idr(c.expectedSalary) : "-"} />
          <InfoRow label="Approved salary" value={idr(review.approvedSalary)} />
        </div>
      ) : null}
    </Block>
  );
}

function OfferSalaryConfirm({
  c,
  onCancel,
  onDone,
}: {
  c: Candidate;
  onCancel: () => void;
  onDone: () => void;
}) {
  const approved = c.interview?.review?.approvedSalary ?? null;
  const [value, setValue] = useState(approved != null ? String(approved) : "");
  const amount = Number(value);
  const valid = Number.isInteger(amount) && amount > 0;
  const act = useAct();
  return (
    <div className="space-y-3 rounded-xl border border-primary/30 bg-magenta-soft/40 p-4">
      <div className="text-sm font-medium">Offer salary for {c.name}</div>
      <Rows
        items={[
          { label: "Approved by AI review", value: approved != null ? idr(approved) : "Not set" },
          { label: "Expected salary", value: c.expectedSalary ? idr(c.expectedSalary) : "-" },
        ]}
      />
      <div className="space-y-1.5">
        <Input
          id="offer-salary"
          aria-label="Offer salary"
          className="bg-card"
          autoFocus
          type="number"
          inputMode="numeric"
          min={1}
          step={50000}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Salary on the offer letter (IDR a month)"
          disabled={act.pending}
        />
        <p className="text-xs text-muted-foreground tabular">
          {valid ? `${idr(amount)} a month. ` : ""}This is the salary the offer letter will state.
        </p>
      </div>
      <div className="flex gap-2 [&>*]:flex-1">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          disabled={act.pending || !valid}
          onClick={() =>
            act.run(
              () => moveToOffer(c.id, amount),
              () => {
                toast("Moved to offer", {
                  description: `AI is drafting the offer letter at ${idr(amount)} a month.`,
                });
                onDone();
              },
            )
          }
        >
          {act.pending ? <Loader2 className="animate-spin" /> : null}
          Generate offer letter
        </Button>
      </div>
    </div>
  );
}

// ── Offering ───────────────────────────────────────────────────────────────
function OfferingTab({ c }: { c: Candidate }) {
  const o = c.offer;
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [text, setText] = useState("");
  // Hides the decision buttons until the redraft that feedback asked for shows up.
  const [minRevision, setMinRevision] = useState(0);
  const act = useAct();
  if (!o) return <Note>No offer yet.</Note>;
  const letter = offerLetterPath(c);
  return (
    <>
      <Block title="Offer letter and contract (from template)">
        <div className="space-y-1 text-sm">
          <div>
            Role: <span className="text-foreground">{c.appliedFor}</span>
          </div>
          <div>
            Employment type:{" "}
            <span className="text-foreground">
              {o.employmentType}
              {o.contractMonths ? `, ${o.contractMonths} months` : ""}
              {o.probationMonths ? `, ${o.probationMonths}-month probation` : ""}
            </span>
          </div>
          <div>
            Start date: <span className="text-foreground">{fmtDate(o.startDate)}</span>
          </div>
          <div>
            Salary: <span className="text-foreground">{idr(o.salary)} a month</span>
          </div>
          {o.status !== "generating" ? (
            <div>
              Offer letter:{" "}
              <FileLink href={letter} className="inline-flex">
                Open offer letter <ExternalLink className="h-3 w-3" />
              </FileLink>
            </div>
          ) : null}
        </div>
        {o.feedback ? (
          <p className="border-l-2 border-amber py-0.5 pl-3 text-xs text-muted-foreground">
            Last HR feedback to AI: "{o.feedback}"
          </p>
        ) : null}
      </Block>

      {c.stage === "offer" && o.status === "generating" ? (
        <Waiting>AI is drafting the offer letter…</Waiting>
      ) : null}

      {c.stage === "offer" && o.status === "awaiting-hr" && o.revision < minRevision ? (
        <Waiting>AI is drafting the offer letter…</Waiting>
      ) : null}

      {c.stage === "offer" &&
      o.status === "awaiting-hr" &&
      o.revision >= minRevision &&
      !c.excluded ? (
        feedbackOpen ? (
          <div className="space-y-2">
            <Textarea
              id="offer-feedback"
              aria-label="What should AI change in the letter?"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What needs to change about this offer letter?"
              className="min-h-[90px] text-sm"
            />
            <div className="flex gap-2 [&>*]:flex-1">
              <Button variant="ghost" onClick={() => setFeedbackOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!text.trim() || act.pending}
                onClick={() =>
                  act.run(
                    () => sendOfferFeedback(c.id, text),
                    (u) => {
                      setMinRevision(u.offer?.revision ?? 0);
                      toast("Feedback sent to AI", {
                        description: "The offer letter is being redrafted.",
                      });
                      setFeedbackOpen(false);
                      setText("");
                    },
                  )
                }
              >
                Send feedback
              </Button>
            </div>
          </div>
        ) : (
          <ActionBar>
            <Button variant="outline" disabled={act.pending} onClick={() => setFeedbackOpen(true)}>
              <RotateCcw /> Need AI feedback
            </Button>
            <Button
              disabled={act.pending}
              onClick={() =>
                act.run(
                  () => approveOffer(c.id),
                  (u) =>
                    toast.success("Offer sent", {
                      description: `Emailed to ${u.email ?? u.name}. Upload the signed copy once it's back.`,
                    }),
                )
              }
            >
              <Check /> Approve and send
            </Button>
          </ActionBar>
        )
      ) : null}

      {c.stage === "offer" && o.status === "sent" && !c.excluded ? (
        <>
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning">
            <Mail className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">
              Sent to {c.email ?? "the candidate's email"} {fmtDateTime(o.sentAt)}.{" "}
              {c.name.split(" ")[0]} signs it outside the system and sends the signed copy back.
            </span>
            <OpenAsCandidate to="offer" token={o.token} />
          </div>
          <SignedOfferUpload c={c} />
        </>
      ) : null}

      {o.status === "signed" ? (
        <Block title="Signed offer letter">
          <FileLink href={o.signedFile?.url ?? letter} className="text-sm">
            <FileText className="h-4 w-4 shrink-0" /> {o.signedFile?.fileName ?? "Offer letter"},
            uploaded {fmtDate(o.signedAt)}
          </FileLink>
        </Block>
      ) : null}

      {c.stage === "offer" && c.excluded ? <RejectedPanel c={c} /> : null}
    </>
  );
}

/** HR uploads the letter the candidate signed and returned; that moves them to Onboarding. */
function SignedOfferUpload({ c }: { c: Candidate }) {
  const [file, setFile] = useState<File | null>(null);
  const act = useAct();
  return (
    <div className="space-y-2.5 rounded-xl border bg-card p-3">
      <div className="text-sm font-medium">Signed offer letter</div>
      {file ? (
        <div className="flex items-center gap-2.5 rounded-lg bg-muted/50 px-3 py-2 text-sm">
          <FileText className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <span className="shrink-0 text-xs text-muted-foreground tabular">
            {Math.max(1, Math.round(file.size / 1024))} KB
          </span>
          <button
            type="button"
            className="shrink-0 cursor-pointer text-xs font-medium text-primary hover:underline"
            onClick={() => setFile(null)}
            disabled={act.pending}
          >
            Remove
          </button>
        </div>
      ) : (
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed px-3 py-4 text-center text-sm hover:border-primary/40 hover:bg-muted/30">
          <Upload className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">Choose the signed letter</span>
          <span className="text-xs text-muted-foreground">PDF or photo, up to 10 MB</span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
      )}
      <Button
        className="w-full"
        disabled={!file || act.pending}
        onClick={() =>
          file &&
          act.run(
            () =>
              uploadSignedOffer(c.id, {
                fileName: file.name,
                bytes: file.size,
                url: URL.createObjectURL(file),
              }),
            (u) =>
              toast.success("Signed offer uploaded", {
                description: `${u.name} moved to Onboarding. AI is sending the employee data form.`,
              }),
          )
        }
      >
        {act.pending ? <Loader2 className="animate-spin" /> : <Upload />} Upload and move to
        onboarding
      </Button>
    </div>
  );
}

// ── Onboarding ─────────────────────────────────────────────────────────────
function OnboardingRow({
  done,
  label,
  hint,
  action,
  children,
}: {
  done: boolean;
  label: string;
  hint?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-1.5 rounded-xl border bg-card px-3 py-2.5">
      <div className="flex items-center gap-2.5 text-sm">
        <span
          className={cn(
            "grid h-5 w-5 shrink-0 place-items-center rounded-full",
            done ? "bg-success-soft text-success" : "bg-muted text-muted-foreground",
          )}
        >
          {done ? (
            <Check className="h-3 w-3" strokeWidth={3} />
          ) : (
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <span className={done ? "text-foreground" : "text-muted-foreground"}>
            {titleNode(label)}
          </span>
          {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
        </div>
        {action}
      </div>
      {children ? <div className="pl-[1.875rem]">{children}</div> : null}
    </div>
  );
}

function OnboardingTab({ c }: { c: Candidate }) {
  const ob = c.onboarding;
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState(() => suggestedWorkEmail(c));
  const act = useAct();
  const plan = useApi(() => onboardingOf(ob?.employeeId ?? null), [ob?.employeeId]).data;
  if (!ob) return <Note>Onboarding starts once the offer is signed.</Note>;
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const first = c.name.split(" ")[0];
  return (
    <>
      <div className="text-xs text-muted-foreground">Onboarding checklist</div>
      <OnboardingRow
        done={!!ob.formSubmittedAt}
        label="Employee data form"
        hint={
          ob.formSubmittedAt
            ? `Submitted ${fmtDateTime(ob.formSubmittedAt)}`
            : ob.formSent
              ? `Sent automatically by AI ${fmtDateTime(ob.formSentAt)}`
              : "Sent automatically by AI"
        }
        action={
          ob.formSent && !ob.formSubmittedAt ? (
            <OpenAsCandidate to="onboarding" token={ob.formToken} />
          ) : null
        }
      >
        {!ob.formSent ? (
          <Waiting className="text-xs">Sending the employee data form…</Waiting>
        ) : ob.formSubmittedAt ? (
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {ob.documents.map((d) => (
              <FileLink key={d.key} href={d.url} className="text-xs">
                <FileText className="h-3 w-3" /> {ONBOARDING_DOC_LABEL[d.key]}
              </FileLink>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Name, contact, birth date and education are filled in from the application. Waiting for{" "}
            {first} to add NIK, family, bank, tax and BPJS, and upload KTP and KK.
          </p>
        )}
      </OnboardingRow>

      <OnboardingRow
        done={ob.profileCreated}
        label="Create employee profile and ESS account"
        hint={
          ob.profileCreated
            ? [ob.employeeNumber, ob.workEmail].filter(Boolean).join(", ")
            : "By HR, from the offer and the employee data form"
        }
        action={
          ob.profileCreated && ob.employeeId ? (
            <Link
              to="/employees/$employeeId"
              params={{ employeeId: ob.employeeId }}
              className="shrink-0 text-xs font-medium text-primary hover:underline"
            >
              View profile
            </Link>
          ) : !ob.profileCreated && !emailOpen ? (
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              disabled={!ob.formSubmittedAt}
              title={ob.formSubmittedAt ? undefined : "Available once the form is submitted"}
              onClick={() => setEmailOpen(true)}
            >
              Create profile
            </Button>
          ) : null
        }
      >
        {!ob.profileCreated && emailOpen ? (
          <div className="space-y-2">
            <Input
              autoFocus
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="firstname.lastname@sbpgroup.id"
              aria-label="Work email"
              className="text-sm"
            />
            <p className="text-xs text-muted-foreground">
              Creates the employee and their onboarding plan, and sends the ESS invitation to this
              address.
            </p>
            <div className="flex gap-2 [&>*]:flex-1">
              <Button variant="ghost" size="sm" onClick={() => setEmailOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!validEmail || act.pending}
                onClick={() =>
                  act.run(
                    () => createEmployeeProfile(c.id, email),
                    (u: Candidate) => {
                      setEmailOpen(false);
                      toast.success("Employee profile created", {
                        description: `${u.name} is now ${u.onboarding?.employeeNumber}. Onboarding continues in Employee 360.`,
                      });
                    },
                  )
                }
              >
                {act.pending ? <Loader2 className="animate-spin" /> : null}
                Create profile
              </Button>
            </div>
          </div>
        ) : null}
      </OnboardingRow>

      {ob.profileCreated ? (
        <Block title="Onboarding">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1 text-sm">
              {plan ? (
                <>
                  <p className="font-medium text-foreground">
                    {plan.status === "Completed"
                      ? "Onboarding completed"
                      : `${plan.done} of ${plan.total} tasks done`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    The employee data form, signed offer letter, KTP and KK are already there. Asset
                    handover, orientation and the welcome continue in Employee 360.
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground">
                  {first} is hired. Asset handover, orientation and the welcome to staff continue in
                  Employee 360.
                </p>
              )}
            </div>
            <Button asChild size="sm" className="shrink-0">
              <Link
                to="/employees/onboarding"
                search={plan ? { open: plan.id, view: plan.status } : {}}
              >
                Continue onboarding
              </Link>
            </Button>
          </div>
        </Block>
      ) : null}
    </>
  );
}
