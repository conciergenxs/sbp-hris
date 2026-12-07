import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  PartyPopper,
  Plus,
  RefreshCw,
  RotateCcw,
  UserX,
  Video,
  X,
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
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/app/status-badge";
import { invalidate } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDateTime, idr, num } from "@/lib/format";
import {
  ASSET_GROUP_LABEL,
  ASSET_GROUPS,
  CAREERS_HOST,
  ONBOARDING_DOC_LABEL,
  SHORTLIST_THRESHOLD,
  SOURCE_LABEL,
  STAGE_LABEL,
  analyzeCv,
  approveAssessment,
  approveOffer,
  approveSourced,
  createEmployeeProfile,
  markAssetsDone,
  markCvReceived,
  markInterviewCompleted,
  markOpened,
  moveToOffer,
  offerLetterPath,
  rejectCandidate,
  requestNewSlot,
  resendAssessmentInvite,
  sendInterviewInvite,
  sendOfferFeedback,
  setAssets,
  suggestedAssets,
  suggestedWorkEmail,
  undoReject,
  type AssetList,
  type Candidate,
  type CvMatch,
  type RecruitmentRow,
  type Stage,
} from "@/lib/api/recruitment";
import { branchById } from "@/mocks/data/company";
import {
  AnswerVideo,
  Block,
  CandidatePhoto,
  FileLink,
  InfoRow,
  Note,
  SourceIcon,
  Waiting,
  scoreBar,
  scoreTone,
  sourceDetail,
} from "./shared";

type Tab = "personal" | "assessment" | "interview" | "offering" | "onboarding";
const TABS: { key: Tab; label: string }[] = [
  { key: "personal", label: "Personal information" },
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
const tabsFor = (stage: Stage) =>
  TABS.slice(0, TABS.findIndex((t) => t.key === STAGE_TAB[stage]) + 1);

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

  return (
    <Dialog open={!!c} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto overflow-x-hidden p-4 sm:p-6">
        {c ? (
          <>
            <DialogHeader>
              <DialogTitle className="pr-6">{c.name}</DialogTitle>
              <DialogDescription>
                Applied for {c.appliedFor}, sourced via {sourceDetail(c)}
              </DialogDescription>
            </DialogHeader>
            <Tabs key={c.id} defaultValue={STAGE_TAB[c.stage]} className="w-full min-w-0">
              <TabsList className="h-auto w-full flex-wrap">
                {tabsFor(c.stage).map((t) => (
                  <TabsTrigger key={t.key} value={t.key} className="flex-1">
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
                <OfferingTab c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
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
        {c.photoUrl ? <CandidatePhoto c={c} className="mb-1 h-28 w-28 rounded-lg text-xl" /> : null}
        <div className="space-y-1.5">
          <InfoRow label="Email" value={c.email ?? "Not on file yet"} />
          <InfoRow label="Phone / WhatsApp" value={c.phone ?? "Not on file yet"} />
          <InfoRow
            label="City"
            value={[c.area, c.city].filter(Boolean).join(", ") || "Not on file yet"}
          />
          <InfoRow
            label="Birthdate"
            value={c.birthDate ? fmtDate(c.birthDate) : "Not on file yet"}
          />
          <InfoRow label="Employment status" value={c.employmentStatus} />
          <InfoRow label="Current salary" value={c.currentSalary ? idr(c.currentSalary) : "-"} />
          <InfoRow label="Expected salary" value={c.expectedSalary ? idr(c.expectedSalary) : "-"} />
          {c.expectedJoin ? (
            <InfoRow label="Expected join date" value={fmtDate(c.expectedJoin)} />
          ) : null}
          <InfoRow label="Applied" value={fmtDate(c.appliedAt)} />
          <InfoRow
            label="Pipeline status"
            value={c.excluded ? `${STAGE_LABEL[c.stage]}, rejected` : STAGE_LABEL[c.stage]}
          />
          <InfoRow
            label="CV"
            value={
              c.cv ? (
                <FileLink href={c.cv.url}>
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{c.cv.fileName}</span>
                </FileLink>
              ) : (
                "Not on file yet"
              )
            }
          />
          <InfoRow
            label="Source"
            value={
              <span className="inline-flex items-center gap-1.5">
                <SourceIcon source={c.source} />
                {SOURCE_LABEL[c.source]}
              </span>
            }
          />
          {c.databaseOrigin ? (
            <InfoRow
              label="In SBP Database"
              value={`${c.databaseOrigin.label}, on file since ${fmtDate(c.databaseOrigin.recordedAt)}`}
            />
          ) : null}
          {c.importFile ? <InfoRow label="Imported from" value={c.importFile} /> : null}
        </div>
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
              className="bg-card"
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

      {c.stage === "sourced" && !c.excluded && !c.analyzing ? (
        <div className="space-y-3">
          <Note>
            {c.source === "database"
              ? `From the SBP Database (${c.databaseOrigin?.label ?? "on file"}).${c.cvMatch ? ` AI shortlists anyone scoring ${SHORTLIST_THRESHOLD} or above automatically, and this one scored ${c.cvMatch.score}.` : ""} Approve moves them to Shortlisted and sends an invitation to apply, with their own application link.`
              : c.cvMatch
                ? `AI shortlists anyone scoring ${SHORTLIST_THRESHOLD} or above automatically. This one scored ${c.cvMatch.score}, so it's waiting on a manual look. Approve shortlists them and sends the intake form.`
                : "Review the profile, then approve to shortlist and send the intake form."}
          </Note>
          {closed ? null : rejectOpen ? (
            <RejectConfirm
              c={c}
              onCancel={() => setRejectOpen(false)}
              onDone={() => setRejectOpen(false)}
            />
          ) : (
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border-danger/30 text-danger hover:bg-danger-soft hover:text-danger"
                onClick={() => setRejectOpen(true)}
              >
                <UserX /> Reject
              </Button>
              <Button
                className="flex-1"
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
            </div>
          )}
        </div>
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

      {c.intake?.status === "submitted" ? <IntakeAnswers c={c} /> : null}

      {c.stage === "shortlisted" ? (
        <StageReject c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
      ) : null}
    </>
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
            <div className={cn("text-2xl font-bold tabular", scoreTone(match.score))}>
              {match.score}
              <span className="text-base font-normal text-muted-foreground">/100</span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Not analyzed yet. Compares the CV with the {role} requirements.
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
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full", scoreBar(match.score))}
              style={{ width: `${match.score}%` }}
            />
          </div>
          <p className="text-sm leading-relaxed text-foreground/85">{match.summary}</p>
          {match.strengths.length ? (
            <div>
              <div className="mb-1 text-xs font-medium text-success">Matches</div>
              <ul className="list-disc space-y-1 pl-4 text-sm text-foreground/85">
                {match.strengths.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {match.gaps.length ? (
            <div>
              <div className="mb-1 text-xs font-medium text-warning">Gaps</div>
              <ul className="list-disc space-y-1 pl-4 text-sm text-foreground/85">
                {match.gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Analyzed {fmtDate(match.analyzedAt)} by AI from the CV, a starting point for review, not
            a decision.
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
          {label} {icon}
        </Link>
      );
    case "assessment":
      return (
        <Link to="/careers/assessment/$token" params={{ token }} className={cls}>
          {label} {icon}
        </Link>
      );
    case "offer":
      return (
        <Link to="/careers/offer/$token" params={{ token }} className={cls}>
          {label} {icon}
        </Link>
      );
    case "onboarding":
      return (
        <Link to="/careers/onboarding/$token" params={{ token }} className={cls}>
          {label} {icon}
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
        intake.status !== "submitted" ? <OpenAsCandidate to="apply" token={intake.token} /> : null
      }
    >
      <p className="text-sm leading-relaxed text-foreground/85">
        AI emailed and sent this message on WhatsApp
        {intake.sentAt ? ` on ${fmtDateTime(intake.sentAt)}` : ""}. Once the candidate submits the
        form, AI sends the assessment and moves them forward automatically.
      </p>
      <pre className="whitespace-pre-wrap rounded-lg border bg-muted/30 px-3 py-2 font-sans text-xs text-foreground/85">
        {intake.message}
      </pre>
      <Button size="sm" variant="outline" className="w-full" onClick={copy}>
        {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy message"}
      </Button>
      {intake.openedAt ? (
        <Waiting className="text-xs">
          Candidate opened the form {fmtDateTime(intake.openedAt)} and is filling it in…
        </Waiting>
      ) : null}
    </Block>
  );
}

function IntakeAnswers({ c }: { c: Candidate }) {
  const answers = c.intake!.answers.filter((a) => a.type !== "title" && a.type !== "email");
  return (
    <Block title="Application answers">
      <p className="-mt-1 text-xs text-muted-foreground">
        Submitted {fmtDateTime(c.intake!.submittedAt)} on the intake form
      </p>
      <div className="space-y-3">
        {answers.map((a) => (
          <div key={a.index} className="space-y-0.5">
            <div className="text-xs text-muted-foreground">{a.label}</div>
            {a.type === "files" ? (
              a.fileUrl ? (
                <FileLink href={a.fileUrl} className="text-sm">
                  <FileText className="h-3.5 w-3.5" /> {String(a.value)}
                </FileLink>
              ) : (
                <p className="text-sm">{String(a.value) || "-"}</p>
              )
            ) : a.type === "rating" ? (
              <p className="text-sm tabular">{String(a.value)}/10</p>
            ) : a.type === "date" ? (
              <p className="text-sm">{fmtDate(String(a.value))}</p>
            ) : a.type === "url" && a.value ? (
              <a
                href={String(a.value)}
                target="_blank"
                rel="noreferrer"
                className="break-all text-sm text-primary hover:underline"
              >
                {String(a.value)}
              </a>
            ) : (
              <p className="whitespace-pre-wrap text-sm text-foreground/85">
                {Array.isArray(a.value) ? a.value.join(", ") || "-" : a.value || "-"}
              </p>
            )}
          </div>
        ))}
      </div>
    </Block>
  );
}

// ── Reject ─────────────────────────────────────────────────────────────────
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
    <div className="space-y-3 rounded-lg border border-danger/25 bg-danger-soft/40 p-4">
      <div className="text-sm font-semibold">Reject {c.name}?</div>
      <div className="space-y-1.5">
        <Textarea
          autoFocus
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Why is this candidate being rejected? For example skills gap, salary mismatch, candidate withdrew."
          aria-label="Rejection feedback"
          className="min-h-[90px] bg-card text-sm"
        />
        <p className="text-xs text-muted-foreground">
          Your feedback as HR, kept on the candidate's record and not sent to them.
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
      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="outline"
          className="flex-1 border-danger/30 bg-card text-danger hover:bg-danger-soft hover:text-danger"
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
          {sendEmail ? "Reject & send email" : "Reject"}
        </Button>
      </div>
    </div>
  );
}

function RejectedPanel({ c, children }: { c: Candidate; children?: ReactNode }) {
  const act = useAct();
  return (
    <div className="space-y-3">
      <Note tone="danger" icon={<UserX />}>
        Rejected by HR, not moving forward with this candidate.
      </Note>
      {children}
      {c.rejectionFeedback ? (
        <Block>
          <div className="text-xs text-muted-foreground">HR feedback</div>
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/85">
            {c.rejectionFeedback}
          </p>
        </Block>
      ) : null}
      {c.rejectionEmailSentAt ? (
        <Note icon={<Mail />}>
          Rejection email sent to {c.email ?? "the candidate"} on {fmtDate(c.rejectionEmailSentAt)},
          so this can no longer be undone.
        </Note>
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
          <RotateCcw /> Undo reject
        </Button>
      )}
    </div>
  );
}

/** Reject for stages where it isn't the main decision. */
function StageReject({ c, rejectOpen, setRejectOpen }: { c: Candidate } & RejectProps) {
  if (c.excluded) return <RejectedPanel c={c} />;
  if (rejectOpen)
    return (
      <RejectConfirm
        c={c}
        onCancel={() => setRejectOpen(false)}
        onDone={() => setRejectOpen(false)}
      />
    );
  return (
    <div className="flex justify-end">
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground hover:text-danger"
        onClick={() => setRejectOpen(true)}
      >
        <UserX /> Reject candidate
      </Button>
    </div>
  );
}

// ── Assessment ─────────────────────────────────────────────────────────────
function AssessmentTab({ c, rejectOpen, setRejectOpen }: { c: Candidate } & RejectProps) {
  const a = c.assessment;
  const act = useAct();
  if (!a) return <Note>No assessment for this candidate.</Note>;
  const inFlight = a.invite.status === "pending";
  return (
    <>
      <Block
        title="Preview of assessment"
        actions={
          c.stage === "assessment" && a.status !== "completed" && !c.excluded ? (
            <OpenAsCandidate to="assessment" token={a.token} />
          ) : null
        }
      >
        <p className="text-sm leading-relaxed text-foreground/85">{a.brief}</p>
      </Block>

      {a.status === "completed" && a.answers.length ? <RecordedAnswers c={c} /> : null}

      {c.stage === "assessment" && a.status !== "completed" && !c.excluded ? (
        <Waiting>
          {a.status === "in-progress"
            ? "Candidate is working on the assessment…"
            : "Waiting for the candidate to start the assessment…"}
        </Waiting>
      ) : null}

      {c.stage === "assessment" && !c.excluded ? (
        <div className="flex items-start justify-between gap-3 rounded-lg border bg-card p-3">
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
          {!inFlight ? (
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

      {a.recommendation ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4">
          <div className="text-xs text-muted-foreground">Assessment result</div>
          <StatusBadge tone={(a.composite ?? 0) >= 65 ? "success" : "warning"}>
            {a.recommendation}
          </StatusBadge>
        </div>
      ) : null}

      {a.scores ? <ScoreCard c={c} /> : null}

      {c.stage === "assessment-review" && !c.excluded ? (
        <div className="space-y-3">
          <StatusBadge tone="plum">
            Pending HR review, AI can't approve this step itself
          </StatusBadge>
          {rejectOpen ? (
            <RejectConfirm
              c={c}
              onCancel={() => setRejectOpen(false)}
              onDone={() => setRejectOpen(false)}
            />
          ) : (
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border-danger/30 text-danger hover:bg-danger-soft hover:text-danger"
                onClick={() => setRejectOpen(true)}
              >
                <UserX /> Reject
              </Button>
              <Button
                className="flex-1"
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
            </div>
          )}
        </div>
      ) : null}
      {c.stage === "assessment-review" && c.excluded ? <RejectedPanel c={c} /> : null}
      {c.stage === "assessment" ? (
        <StageReject c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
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
              className="flex w-full items-start gap-2 rounded-lg border bg-muted/30 px-2.5 py-1.5 text-left text-xs text-foreground/85 hover:border-primary/40 hover:text-primary"
            >
              <Video className="mt-px h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 break-words">
                Q{a.index + 1}: {a.question}
              </span>
              <span className="shrink-0 tabular text-muted-foreground">
                {Math.floor(a.durationSec / 60)}:{String(a.durationSec % 60).padStart(2, "0")}
              </span>
              <span className="shrink-0 font-medium">{open === a.index ? "Hide" : "Play"}</span>
            </button>
            {open === a.index ? <AnswerVideo url={a.url} /> : null}
          </div>
        ))}
      </div>
    </Block>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular">{value}</span>
      </div>
      <Progress value={value} className="h-1.5" />
    </div>
  );
}

function ScoreCard({ c }: { c: Candidate }) {
  const a = c.assessment!;
  const s = a.scores!;
  const avg = Math.round((s.technical + s.problemSolving + s.communication) / 3);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Block>
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">Assessment scores</span>
            <span className="font-semibold tabular">{avg}/100</span>
          </div>
          <ScoreBar label="Technical skills" value={s.technical} />
          <ScoreBar label="Problem solving" value={s.problemSolving} />
          <ScoreBar label="Communication" value={s.communication} />
        </Block>
        <Block title="Assessment summary">
          <p className="break-words text-sm leading-relaxed text-foreground/85">{a.summary}</p>
          <div className="flex flex-wrap gap-1.5">
            {a.tags.map((t) => (
              <StatusBadge key={t} tone="neutral" dot={false}>
                {t}
              </StatusBadge>
            ))}
          </div>
        </Block>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-4">
        <div>
          <div className="text-sm text-muted-foreground">Composite score</div>
          <div className="mt-1 text-3xl font-bold tabular">{a.composite ?? "-"}/100</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Weighted average across assessment sections
          </div>
        </div>
      </div>
    </div>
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
        <div className="space-y-3">
          <div className="space-y-1.5 rounded-lg border bg-card px-3 py-2.5">
            <div className="text-sm text-muted-foreground">
              Booked for{" "}
              <span className="font-medium text-foreground">{fmtDateTime(iv.startsAt)}</span>, email
              reminder scheduled for H-1.
            </div>
            {iv.format === "offline" ? (
              <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Offline, {address ? `${address.name}, ${address.address}` : iv.location}
                </span>
              </div>
            ) : null}
            {iv.meetLink ? (
              <a
                href={iv.meetLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 break-all text-xs text-primary hover:underline"
              >
                <Video className="h-3.5 w-3.5 shrink-0" /> {iv.meetLink}
              </a>
            ) : null}
          </div>
          {!c.excluded ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                className="sm:flex-1"
                disabled={act.pending}
                onClick={() =>
                  act.run(
                    () => requestNewSlot(c.id),
                    () =>
                      toast("New slot requested", {
                        description: `${c.name} will pick a new time from the booking link.`,
                      }),
                  )
                }
              >
                Request a new slot
              </Button>
              <Button
                className="sm:flex-1"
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
                Mark interview completed
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {c.stage === "interview-scheduled" ? (
        <StageReject c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
      ) : null}

      {c.stage === "interviewed" && !c.excluded ? (
        <div className="space-y-3">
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
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border-danger/30 text-danger hover:bg-danger-soft hover:text-danger"
                onClick={() => setRejectOpen(true)}
              >
                <UserX /> Reject candidate
              </Button>
              <Button className="flex-1" onClick={() => setOfferOpen(true)}>
                Move to offer
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {c.stage === "interviewed" && c.excluded ? (
        <RejectedPanel c={c}>
          <InterviewReviewCard c={c} />
        </RejectedPanel>
      ) : null}

      {(c.stage === "offer" || c.stage === "onboarding") && iv ? (
        <div className="space-y-3">
          <div className="rounded-lg border bg-card px-3 py-2.5 text-sm text-muted-foreground">
            Interviewed <span className="text-foreground">{fmtDateTime(iv.startsAt)}</span>
            {iv.format === "online" ? ", online" : ", at the site"}
          </div>
          {c.offer ? (
            <div className="rounded-lg border bg-card px-3 py-2.5">
              <InfoRow label="Offer salary" value={idr(c.offer.salary)} />
            </div>
          ) : null}
          <InterviewReviewCard c={c} />
        </div>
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
      <div className="space-y-1.5">
        <label htmlFor="booking-link" className="text-sm font-medium">
          Calendar booking link
        </label>
        <Input
          id="booking-link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://calendar.app.google/…"
        />
        <p className="text-xs text-muted-foreground">
          The candidate picks a slot from your calendar's appointment page.
        </p>
      </div>
      <div className="space-y-1.5">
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
              <Icon /> {label}
            </Button>
          ))}
        </div>
        {format === "offline" ? (
          <div className="flex items-start gap-1.5 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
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
      <div className="rounded-lg border bg-card px-4 py-3">
        <Waiting>Waiting for the AI interview review…</Waiting>
      </div>
    );
  }
  return (
    <Block>
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">AI interview review</div>
        <StatusBadge tone={review.verdict === "pass" ? "success" : "danger"}>
          {review.verdict === "pass" ? "Pass" : "Reject"}
        </StatusBadge>
      </div>
      <p className="text-sm leading-relaxed text-foreground/85">{review.summary}</p>
      {review.approvedSalary != null ? (
        <div className="space-y-1.5 border-t pt-2">
          <InfoRow label="Expected salary" value={c.expectedSalary ? idr(c.expectedSalary) : "-"} />
          <InfoRow label="Approved salary" value={idr(review.approvedSalary)} />
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Reviewed {fmtDateTime(review.reviewedAt)} by AI from the interview recording and notes. HR
        makes the final call.
      </p>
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
    <div className="space-y-3 rounded-lg border border-plum/20 bg-secondary/50 p-4">
      <div className="text-sm font-semibold">Offer salary for {c.name}</div>
      <div className="space-y-1.5">
        <InfoRow
          label="Approved by AI review"
          value={approved != null ? idr(approved) : "Not set"}
        />
        <InfoRow label="Expected salary" value={c.expectedSalary ? idr(c.expectedSalary) : "-"} />
      </div>
      <div className="space-y-1.5">
        <Input
          autoFocus
          type="number"
          inputMode="numeric"
          min={1}
          step={50000}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Salary on the offer letter, IDR a month"
          aria-label="Offer salary"
          disabled={act.pending}
          className="bg-card"
        />
        <p className="text-xs text-muted-foreground">
          {valid ? `${idr(amount)} a month. ` : ""}This is the salary the offer letter will state.
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="flex-1"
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
function OfferingTab({ c, rejectOpen, setRejectOpen }: { c: Candidate } & RejectProps) {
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
      <Block title="Offer letter and contract">
        <div className="space-y-1.5">
          <InfoRow label="Role" value={c.appliedFor} />
          <InfoRow
            label="Employment type"
            value={`${o.employmentType}${o.contractMonths ? `, ${o.contractMonths} months` : ""}${o.probationMonths ? `, ${o.probationMonths}-month probation` : ""}`}
          />
          <InfoRow label="Start date" value={fmtDate(o.startDate)} />
          <InfoRow label="Salary" value={`${idr(o.salary)} a month`} />
          {o.status !== "generating" ? (
            <InfoRow
              label="Offer letter"
              value={
                <FileLink href={letter}>
                  <FileText className="h-3.5 w-3.5" /> Open offer letter
                </FileLink>
              }
            />
          ) : null}
        </div>
        {o.feedback ? (
          <div className="border-l-2 border-amber py-0.5 pl-3 text-xs text-muted-foreground">
            Last feedback to AI: "{o.feedback}"
          </div>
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
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What needs to change about this offer letter?"
              aria-label="Feedback for AI"
              className="min-h-[90px] text-sm"
            />
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setFeedbackOpen(false)}>
                Cancel
              </Button>
              <Button
                className="flex-1"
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
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              disabled={act.pending}
              onClick={() => setFeedbackOpen(true)}
            >
              <RotateCcw /> Need AI feedback
            </Button>
            <Button
              className="flex-1"
              disabled={act.pending}
              onClick={() =>
                act.run(
                  () => approveOffer(c.id),
                  (u) =>
                    toast.success("Offer sent", {
                      description: `Emailed to ${u.email ?? u.name}, waiting for them to sign.`,
                    }),
                )
              }
            >
              <Check /> Approve & send
            </Button>
          </div>
        )
      ) : null}

      {c.stage === "offer" && o.status === "sent" && !c.excluded ? (
        <Note tone="warning" icon={<Mail />}>
          <div className="space-y-1.5">
            <p>
              Offer sent to {c.email ?? "the candidate's email"}, waiting for {c.name} to review,
              sign, and upload the contract.
            </p>
            <p className="text-xs text-muted-foreground">
              Signing link: {CAREERS_HOST}/offer/{o.token}
            </p>
            <OpenAsCandidate to="offer" token={o.token} />
          </div>
        </Note>
      ) : null}

      {o.status === "signed" ? (
        <Block title="Signed contract">
          <FileLink href={letter} className="text-sm">
            <FileText className="h-4 w-4 shrink-0" /> Offer letter, signed {fmtDate(o.signedAt)}
          </FileLink>
          {o.signature?.imageUrl ? (
            <img
              src={o.signature.imageUrl}
              alt={`Signature of ${o.signature.name}`}
              className="h-16 w-auto rounded border bg-white p-1"
            />
          ) : null}
          <p className="text-xs text-muted-foreground">
            Signed electronically by {o.signature?.name ?? c.name} on {fmtDateTime(o.signedAt)}.
          </p>
        </Block>
      ) : null}

      {c.stage === "offer" ? (
        <StageReject c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
      ) : null}
    </>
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
    <div className="space-y-2 rounded-lg border bg-card px-3 py-2.5">
      <div className="flex items-center gap-2.5 text-sm">
        <span
          className={cn(
            "grid h-5 w-5 shrink-0 place-items-center rounded-full",
            done ? "bg-success-soft text-success" : "bg-muted text-muted-foreground",
          )}
        >
          {done ? (
            <Check className="h-3 w-3" />
          ) : (
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <span className={done ? "font-medium text-foreground" : "text-muted-foreground"}>
            {label}
          </span>
          {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
        </div>
        {action}
      </div>
      {children ? <div className="pl-7">{children}</div> : null}
    </div>
  );
}

function OnboardingTab({ c }: { c: Candidate }) {
  const ob = c.onboarding;
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState(() => suggestedWorkEmail(c));
  const act = useAct();
  if (!ob) return <Note>Onboarding starts once the offer is signed.</Note>;
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <>
      <div className="text-xs text-muted-foreground">Onboarding checklist</div>
      <OnboardingRow
        done={ob.formSent}
        label="Send form to new candidate"
        hint={
          ob.formSent
            ? `Sent automatically by AI ${fmtDateTime(ob.formSentAt)}`
            : "Automatically by AI"
        }
        action={
          ob.formSent && !ob.formSubmittedAt ? (
            <OpenAsCandidate to="onboarding" token={ob.formToken} />
          ) : null
        }
      >
        {!ob.formSent ? (
          <Waiting className="text-xs">Sending the onboarding form…</Waiting>
        ) : ob.formSubmittedAt ? (
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>Form submitted {fmtDateTime(ob.formSubmittedAt)}.</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {ob.documents.map((d) => (
                <FileLink key={d.key} href={d.url} className="text-xs">
                  <FileText className="h-3 w-3" /> {ONBOARDING_DOC_LABEL[d.key]}
                </FileLink>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Waiting for {c.name.split(" ")[0]} to fill in the form and upload KTP, NPWP and KK.
          </p>
        )}
      </OnboardingRow>

      <OnboardingRow
        done={ob.profileCreated}
        label="Create employee profile & ESS account"
        hint={
          ob.profileCreated
            ? `${ob.employeeNumber ?? ""}${ob.workEmail ? `, ${ob.workEmail}` : ""}`
            : "By HR"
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
              onClick={() => setEmailOpen(true)}
            >
              Enter work email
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
              Creates the employee in SBP People from the offer and onboarding form, and sends the
              ESS invitation to this address.
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setEmailOpen(false)}>
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={!validEmail || act.pending}
                onClick={() =>
                  act.run(
                    () => createEmployeeProfile(c.id, email),
                    (u) => {
                      setEmailOpen(false);
                      toast.success("Employee profile created", {
                        description: `${u.name} is now ${u.onboarding?.employeeNumber} in SBP People. ESS invite sent to ${u.onboarding?.workEmail}.`,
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

      <OnboardingRow
        done={ob.assetsDone}
        label="Hand over assets"
        hint="By HR"
        action={
          !ob.assetsDone && ASSET_GROUPS.some((g) => ob.assets[g].length) ? (
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              disabled={act.pending}
              onClick={() =>
                act.run(
                  () => markAssetsDone(c.id),
                  (u) =>
                    toast.success("Assets handed over", {
                      description: `Asset handover confirmed for ${u.name}.`,
                    }),
                )
              }
            >
              Mark as done
            </Button>
          ) : null
        }
      >
        {ob.assetsDone ? (
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
            {ASSET_GROUPS.flatMap((g) =>
              ob.assets[g].map((item, i) => (
                <li key={`${g}-${i}`}>
                  {ASSET_GROUP_LABEL[g]}: {item}
                </li>
              )),
            )}
          </ul>
        ) : (
          <AssetBuilder c={c} />
        )}
      </OnboardingRow>

      <OnboardingRow
        done={ob.welcomeSent}
        label="Send welcome message to all staff"
        hint={
          ob.welcomeSent
            ? `Sent automatically by AI ${fmtDateTime(ob.completedAt)}`
            : "Automatically by AI"
        }
      >
        {!ob.welcomeSent && ob.profileCreated && ob.assetsDone ? (
          <Waiting className="text-xs">Sending welcome message…</Waiting>
        ) : null}
      </OnboardingRow>

      {ob.welcomeSent ? (
        <Note tone="success" icon={<PartyPopper />}>
          Hiring complete.
        </Note>
      ) : null}
    </>
  );
}

function AssetBuilder({ c }: { c: Candidate }) {
  const ob = c.onboarding!;
  // Edits apply locally at once and save in the background, so quick changes never overwrite each other.
  const [assets, setLocal] = useState<AssetList>(ob.assets);
  const saving = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const serverKey = JSON.stringify(ob.assets);
  useEffect(() => {
    if (!saving.current) setLocal(JSON.parse(serverKey) as AssetList);
  }, [serverKey]);
  const empty = !ASSET_GROUPS.some((g) => assets[g].length);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const save = (next: AssetList) => {
    setLocal(next);
    saving.current += 1;
    queue.current = queue.current
      .then(() => setAssets(c.id, next))
      .then(() => invalidate())
      .catch((e: Error) => toast.error(e.message))
      .finally(() => {
        saving.current -= 1;
      });
  };
  return (
    <div className="space-y-2.5">
      {empty ? (
        <button
          type="button"
          onClick={() => save(suggestedAssets(c.positionId))}
          className="text-xs font-medium text-primary hover:underline"
        >
          Use the standard list for {c.appliedFor}
        </button>
      ) : null}
      {ASSET_GROUPS.map((g) => {
        const items = assets[g];
        const add = () => {
          const v = (drafts[g] ?? "").trim();
          if (!v) return;
          save({ ...assets, [g]: [...items, v] });
          setDrafts((d) => ({ ...d, [g]: "" }));
        };
        return (
          <div key={g} className="space-y-1">
            <div className="text-xs font-medium text-foreground">{ASSET_GROUP_LABEL[g]}</div>
            {items.length ? (
              <ul className="space-y-1">
                {items.map((item, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-2 py-1 text-xs text-foreground/85"
                  >
                    <span className="truncate">{item}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${item}`}
                      onClick={() => save({ ...assets, [g]: items.filter((_, j) => j !== i) })}
                      className="shrink-0 text-muted-foreground hover:text-danger"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex gap-1.5">
              <Input
                value={drafts[g] ?? ""}
                onChange={(e) => setDrafts((d) => ({ ...d, [g]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  }
                }}
                placeholder={`Add ${ASSET_GROUP_LABEL[g].toLowerCase()} item`}
                aria-label={`Add ${ASSET_GROUP_LABEL[g]} item`}
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 shrink-0"
                disabled={!(drafts[g] ?? "").trim()}
                onClick={add}
                aria-label={`Add to ${ASSET_GROUP_LABEL[g]}`}
              >
                <Plus />
              </Button>
            </div>
          </div>
        );
      })}
      <p className="text-xs text-muted-foreground tabular">
        {num(ASSET_GROUPS.reduce((n, g) => n + assets[g].length, 0))} items listed
      </p>
    </div>
  );
}
