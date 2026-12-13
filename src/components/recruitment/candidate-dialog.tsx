import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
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
import { DetailList } from "@/components/app/page";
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
  ActionBar,
  Waiting,
  cardStatus,
  scoreBar,
  scoreTone,
  sourceDetail,
} from "./shared";
import { titleNode } from "@/lib/title-case";

type Tab = "personal" | "assessment" | "interview" | "offering" | "onboarding";
const TABS: { key: Tab; label: string; short: string }[] = [
  { key: "personal", label: "Personal information", short: "Profile" },
  { key: "assessment", label: "Assessment", short: "Assessment" },
  { key: "interview", label: "Interview", short: "Interview" },
  { key: "offering", label: "Offering", short: "Offer" },
  { key: "onboarding", label: "Onboarding", short: "Onboarding" },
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

  return (
    <Dialog open={!!c} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="max-h-[88vh] max-w-3xl gap-5 overflow-y-auto overflow-x-hidden p-5 sm:p-6"
      >
        {c ? (
          <>
            <DialogHeader className="flex-row items-center gap-3 space-y-0 text-left">
              <CandidatePhoto c={c} round className="h-11 w-11 shrink-0 text-sm" />
              <div className="min-w-0 flex-1 pr-6">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="truncate text-lg">{c.name}</DialogTitle>
                  <StatusBadge tone="neutral">{STAGE_LABEL[c.stage]}</StatusBadge>
                </div>
                <DialogDescription className="truncate">
                  {c.appliedFor}, via {sourceDetail(c)}
                </DialogDescription>
              </div>
            </DialogHeader>
            <NextStep c={c} />
            <Tabs key={c.id} defaultValue={STAGE_TAB[c.stage]} className="w-full min-w-0">
              <TabsList className="grid h-auto w-full grid-cols-5 gap-1 rounded-xl bg-muted p-1">
                {TABS.map((t, i) => {
                  const current = TABS.findIndex((x) => x.key === STAGE_TAB[c.stage]);
                  const locked = i > current;
                  const done = i < current;
                  return (
                    <TabsTrigger
                      key={t.key}
                      value={t.key}
                      disabled={locked}
                      title={
                        locked
                          ? `Opens when the candidate reaches ${t.label.toLowerCase()}`
                          : undefined
                      }
                      className="flex min-w-0 items-center justify-center gap-1.5 h-9 rounded-lg px-2 text-[14px] font-medium text-muted-foreground hover:bg-card/60 hover:text-foreground focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-[0_1px_2px_rgba(58,18,54,0.12)]"
                    >
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                      ) : locked ? (
                        <Lock className="h-3 w-3 shrink-0" />
                      ) : (
                        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-white">
                          {i + 1}
                        </span>
                      )}
                      <span className="truncate">{t.short}</span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
              <TabsContent value="personal" className="mt-5 space-y-5">
                <PersonalTab
                  c={c}
                  rec={rec}
                  rejectOpen={rejectOpen}
                  setRejectOpen={setRejectOpen}
                />
              </TabsContent>
              <TabsContent value="assessment" className="mt-5 space-y-5">
                <AssessmentTab c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
              </TabsContent>
              <TabsContent value="interview" className="mt-5 space-y-5">
                <InterviewTab
                  c={c}
                  rec={rec}
                  rejectOpen={rejectOpen}
                  setRejectOpen={setRejectOpen}
                  offerOpen={offerOpen}
                  setOfferOpen={setOfferOpen}
                />
              </TabsContent>
              <TabsContent value="offering" className="mt-5 space-y-5">
                <OfferingTab c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
              </TabsContent>
              <TabsContent value="onboarding" className="mt-5 space-y-5">
                <OnboardingTab c={c} />
              </TabsContent>
            </Tabs>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** One line under the header: what HR has to do now, or what the candidate or AI is doing. */
function NextStep({ c }: { c: Candidate }) {
  const st = cardStatus(c);
  if (c.excluded)
    return (
      <div className="flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        <UserX className="h-4 w-4 shrink-0" />
        Rejected
        {c.rejectionEmailSentAt ? ", rejection email sent" : ". You can still undo this."}
      </div>
    );
  if (!st) return null;
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
        st.hr ? "bg-magenta-soft text-primary" : "bg-muted/60 text-muted-foreground",
      )}
    >
      {st.hr ? (
        <ArrowRight className="h-4 w-4 shrink-0" />
      ) : st.spinning ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
      ) : (
        <Check className="h-4 w-4 shrink-0" />
      )}
      <span className={cn("min-w-0", st.hr && "font-medium")}>
        {st.hr ? `Your next step: ${lowerFirst(st.text)}` : st.text}
      </span>
    </div>
  );
}

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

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
      <Block title="Profile">
        <DetailList
          columns={3}
          items={[
            {
              label: "Email",
              value: (
                <span className="block truncate" title={c.email ?? undefined}>
                  {c.email ?? "Not on file yet"}
                </span>
              ),
            },
            { label: "Phone or WhatsApp", value: c.phone ?? "Not on file yet" },
            {
              label: "City",
              value: [c.area, c.city].filter(Boolean).join(", ") || "Not on file yet",
            },
            { label: "Birth date", value: c.birthDate ? fmtDate(c.birthDate) : "Not on file yet" },
            { label: "Employment status", value: c.employmentStatus },
            { label: "Can join", value: c.expectedJoin ? fmtDate(c.expectedJoin) : "-" },
            { label: "Current salary", value: c.currentSalary ? idr(c.currentSalary) : "-" },
            { label: "Expected salary", value: c.expectedSalary ? idr(c.expectedSalary) : "-" },
            { label: "Applied", value: fmtDate(c.appliedAt) },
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
            {
              label: "Source",
              value: (
                <span className="inline-flex items-center gap-1.5">
                  <SourceIcon source={c.source} />
                  {SOURCE_LABEL[c.source]}
                  {c.linkedinUrl ? (
                    <a
                      href={c.linkedinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      Profile <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </span>
              ),
            },
            ...(c.databaseOrigin
              ? [
                  {
                    label: "In SBP Database since",
                    value: fmtDate(c.databaseOrigin.recordedAt),
                  },
                ]
              : []),
            ...(c.importFile ? [{ label: "Imported from", value: c.importFile }] : []),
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

      {c.stage === "sourced" && c.source === "ecommurz" && !c.excluded ? (
        <Note icon={<MessageCircle />}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              Found on Ecommurz with a name, city and LinkedIn profile only. No CV, email or phone
              yet, so there's no CV match.
            </p>
            {c.linkedinUrl ? (
              <Button asChild size="sm" variant="outline" className="bg-card">
                <a href={c.linkedinUrl} target="_blank" rel="noreferrer">
                  LinkedIn profile <ExternalLink />
                </a>
              </Button>
            ) : null}
          </div>
        </Note>
      ) : null}

      {c.stage === "sourced" && !c.cv && !c.excluded && c.source !== "ecommurz" ? (
        <Note icon={<MessageCircle />}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>No CV on file. AI sent a first-contact email asking for one.</p>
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

      {c.stage === "sourced" && !c.excluded && !c.analyzing && !closed ? (
        rejectOpen ? (
          <RejectConfirm
            c={c}
            onCancel={() => setRejectOpen(false)}
            onDone={() => setRejectOpen(false)}
          />
        ) : (
          <ActionBar
            prompt={
              c.source === "ecommurz"
                ? "Review the LinkedIn profile. Shortlist to get a first-contact message to send by LinkedIn DM."
                : c.cvMatch
                  ? `Scored ${c.cvMatch.score}, under the ${SHORTLIST_THRESHOLD} auto-shortlist bar. Approve to ${c.source === "database" ? "send an invitation to apply" : "send the intake form"}.`
                  : `Approve to shortlist and ${c.source === "database" ? "send an invitation to apply" : "send the intake form"}.`
            }
          >
            <RejectButton onClick={() => setRejectOpen(true)} />
            <Button
              disabled={act.pending}
              onClick={() =>
                act.run(
                  () => approveSourced(c.id),
                  () =>
                    toast.success(`${c.name} shortlisted`, {
                      description:
                        c.source === "ecommurz"
                          ? "Copy the first-contact message and send it by LinkedIn DM."
                          : c.source === "database"
                            ? "Invitation to apply sent with their own application link."
                            : "AI is sending the welcome message and intake form.",
                    }),
                )
              }
            >
              <Check /> Shortlist
            </Button>
          </ActionBar>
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

      {c.intake?.status === "submitted" ? <IntakeAnswers c={c} /> : null}

      {c.stage === "shortlisted" ? (
        <StageReject c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
      ) : null}
    </>
  );
}

/** AI result layout shared by CV match, assessment and interview review:
 *  the headline figure on the left, the reasoning on the right, provenance below. */
function AiPanel({
  side,
  children,
  note,
}: {
  side: ReactNode;
  children: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="grid sm:grid-cols-[11rem_1fr]">
        <div className="flex flex-col justify-center border-b bg-muted/30 px-6 py-4 sm:border-b-0 sm:border-r">
          {side}
        </div>
        <div className="min-w-0 space-y-3 px-6 py-4">{children}</div>
      </div>
      {note ? (
        <div className="border-t px-6 py-2.5 text-xs text-muted-foreground">{note}</div>
      ) : null}
    </div>
  );
}

function BigScore({ label, score, word }: { label: string; score: number; word?: string }) {
  return (
    <>
      <span className="text-xs text-muted-foreground">{titleNode(label)}</span>
      <span className="mt-1 text-4xl font-semibold leading-none tracking-[-0.02em] tabular">
        {score}
        <span className="ml-0.5 text-base font-normal text-muted-foreground">/100</span>
      </span>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", scoreBar(score))}
          style={{ width: `${score}%` }}
        />
      </div>
      {word ? <span className="mt-1.5 text-xs text-muted-foreground">{word}</span> : null}
    </>
  );
}

const matchWord = (n: number) =>
  n >= 70 ? "Strong match" : n >= 50 ? "Partial match" : "Weak match";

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
    <Block
      title="CV match"
      actions={
        onAnalyze ? (
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
            disabled={pending || analyzing}
            onClick={onAnalyze}
          >
            {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            {match ? "Re-analyze" : "Analyze CV"}
          </Button>
        ) : null
      }
    >
      {analyzing ? (
        <Waiting>AI is reading the CV…</Waiting>
      ) : match ? (
        <AiPanel
          side={<BigScore label="Match score" score={match.score} word={matchWord(match.score)} />}
          note={`Analyzed by AI on ${fmtDate(match.analyzedAt)}. A starting point for review, not a decision.`}
        >
          <p className="text-sm leading-relaxed">{match.summary}</p>
          {match.strengths.length || match.gaps.length ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">Matches</div>
                <ul className="space-y-1.5 text-sm">
                  {match.strengths.map((x) => (
                    <li key={x} className="flex gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">Gaps</div>
                <ul className="space-y-1.5 text-sm">
                  {match.gaps.map((g) => (
                    <li key={g} className="flex gap-2">
                      <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                      {g}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </AiPanel>
      ) : (
        <p className="text-sm text-muted-foreground">
          Not analyzed yet. AI compares the CV with the {role} requirements.
        </p>
      )}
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
      title={
        c.source === "ecommurz"
          ? "First-contact message"
          : c.source === "database"
            ? "Invitation to apply"
            : "Candidate intake form"
      }
      actions={
        <div className="flex items-center gap-3">
          {c.source === "ecommurz" && c.linkedinUrl && intake.status !== "submitted" ? (
            <a
              href={c.linkedinUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              LinkedIn profile <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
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
        {c.source === "ecommurz" ? (
          <>
            No email or phone on file, so AI can't send this. Copy it and send it to{" "}
            {c.name.split(" ")[0]} by LinkedIn DM. Once they submit the form, AI scores their CV and
            sends the assessment.
          </>
        ) : (
          <>
            Sent by email and WhatsApp{intake.sentAt ? ` on ${fmtDateTime(intake.sentAt)}` : ""}.
            When the candidate submits it, AI sends the assessment.
          </>
        )}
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

function IntakeAnswers({ c }: { c: Candidate }) {
  const answers = c.intake!.answers.filter((a) => a.type !== "title" && a.type !== "email");
  return (
    <Block title="Application answers">
      <p className="-mt-1 text-xs text-muted-foreground">
        Submitted {fmtDateTime(c.intake!.submittedAt)}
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
              <p className="whitespace-pre-wrap text-sm">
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
function RejectButton({ onClick, label = "Reject" }: { onClick: () => void; label?: string }) {
  return (
    <Button
      variant="outline"
      className="text-danger hover:border-danger/40 hover:bg-danger-soft hover:text-danger"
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
    <div className="space-y-3 rounded-lg border border-danger/25 p-4">
      <div className="text-[16px] font-semibold">Reject {c.name}?</div>
      <div className="space-y-1.5">
        <label htmlFor="reject-feedback" className="text-sm font-medium">
          Reason
        </label>
        <Textarea
          id="reject-feedback"
          autoFocus
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="For example skills gap, salary mismatch, candidate withdrew"
          className="min-h-[80px] text-sm"
        />
        <p className="text-xs text-muted-foreground">
          Kept on the candidate's record. It isn't sent to them.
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
          <span className="block text-xs text-muted-foreground">
            {!c.email
              ? "No email on file, so none can be sent."
              : sendEmail
                ? "Once sent, the rejection can't be undone."
                : "Without the email you can undo this later."}
          </span>
        </span>
      </label>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="bg-danger text-white hover:bg-danger/90"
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
      {children}
      <Block
        title="Rejection"
        actions={
          !c.rejectionEmailSentAt ? (
            <Button
              size="sm"
              variant="outline"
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
          ) : null
        }
      >
        {c.rejectionFeedback ? (
          <p className="whitespace-pre-line text-sm leading-relaxed">{c.rejectionFeedback}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {c.rejectionEmailSentAt
            ? `Rejection email sent to ${c.email ?? "the candidate"} on ${fmtDate(c.rejectionEmailSentAt)}, so this can't be undone.`
            : "No rejection email sent."}
        </p>
      </Block>
    </>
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
    <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed px-4 py-2.5">
      <span className="text-sm text-muted-foreground">
        Not moving forward with {c.name.split(" ")[0]}?
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground hover:bg-danger-soft hover:text-danger"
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
  const waiting = c.stage === "assessment" && a.status !== "completed" && !c.excluded;
  return (
    <>
      {waiting ? (
        <Block
          title="Assessment link"
          actions={
            !inFlight ? (
              <div className="flex items-center gap-3">
                <OpenAsCandidate to="assessment" token={a.token} />
                <Button
                  size="sm"
                  variant="outline"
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
              </div>
            ) : null
          }
        >
          {inFlight ? (
            <Waiting>Emailing the assessment link to {c.email ?? "the candidate"}…</Waiting>
          ) : (
            <p className="text-sm">
              Emailed to {c.email ?? "the candidate"}
              {a.invite.sentAt ? ` on ${fmtDateTime(a.invite.sentAt)}` : ""}.
            </p>
          )}
          <p className="text-sm text-muted-foreground">{a.brief}</p>
        </Block>
      ) : null}

      {a.scores ? <ScoreCard c={c} /> : null}

      {a.status === "completed" && a.answers.length ? <RecordedAnswers c={c} /> : null}

      {!waiting && a.status !== "completed" ? (
        <Block title="Assessment">
          <p className="text-sm text-muted-foreground">{a.brief}</p>
        </Block>
      ) : null}

      {c.stage === "assessment-review" && !c.excluded ? (
        rejectOpen ? (
          <RejectConfirm
            c={c}
            onCancel={() => setRejectOpen(false)}
            onDone={() => setRejectOpen(false)}
          />
        ) : (
          <ActionBar prompt="AI can't approve this step. Watch the answers, then decide.">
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
              <Check /> Approve for interview
            </Button>
          </ActionBar>
        )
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
      <ul className="divide-y rounded-lg border">
        {c.assessment!.answers.map((a) => (
          <li key={a.index}>
            <button
              type="button"
              onClick={() => setOpen(open === a.index ? null : a.index)}
              aria-expanded={open === a.index}
              className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted/40"
            >
              <span className="shrink-0 text-xs font-medium text-muted-foreground tabular">
                Q{a.index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate" title={a.question}>
                {a.question}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular">
                {Math.floor(a.durationSec / 60)}:{String(a.durationSec % 60).padStart(2, "0")}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                <Video className="h-3.5 w-3.5" />
                {open === a.index ? "Hide" : "Play"}
              </span>
            </button>
            {open === a.index ? (
              <div className="px-3 pb-3">
                <p className="mb-2 text-sm text-muted-foreground">{a.question}</p>
                <AnswerVideo url={a.url} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </Block>
  );
}

function ScoreRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="grid grid-cols-[minmax(0,8.5rem)_1fr_2.25rem] items-center gap-3 py-2.5">
      <dt className="truncate text-[14px] text-muted-foreground">{titleNode(label)}</dt>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", scoreBar(value))}
          style={{ width: `${value}%` }}
        />
      </div>
      <dd className="text-right text-sm font-semibold tabular">{value}</dd>
    </div>
  );
}

function ScoreCard({ c }: { c: Candidate }) {
  const a = c.assessment!;
  const s = a.scores!;
  const composite = a.composite ?? 0;
  return (
    <Block
      title="Assessment result"
      actions={
        a.recommendation ? (
          <StatusBadge tone={composite >= 65 ? "success" : "warning"}>
            {a.recommendation}
          </StatusBadge>
        ) : null
      }
    >
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="grid sm:grid-cols-[11rem_1fr]">
          <div className="flex flex-col justify-center border-b bg-muted/30 px-6 py-4 sm:border-b-0 sm:border-r">
            <span className="text-xs text-muted-foreground">Composite score</span>
            <span className="mt-1 text-4xl font-semibold leading-none tracking-[-0.02em] tabular">
              {a.composite ?? "-"}
              <span className="ml-0.5 text-base font-normal text-muted-foreground">/100</span>
            </span>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full", scoreBar(composite))}
                style={{ width: `${composite}%` }}
              />
            </div>
          </div>
          <dl className="divide-y px-6 py-1.5">
            <ScoreRow label="Technical skills" value={s.technical} />
            <ScoreRow label="Problem solving" value={s.problemSolving} />
            <ScoreRow label="Communication" value={s.communication} />
          </dl>
        </div>
        {a.summary || a.tags.length ? (
          <div className="space-y-3 border-t px-6 py-4">
            {a.summary ? (
              <div>
                <div className="text-xs font-medium text-muted-foreground">AI summary</div>
                <p className="mt-1 break-words text-sm leading-relaxed">{a.summary}</p>
              </div>
            ) : null}
            {a.tags.length ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-muted-foreground">Strengths</span>
                {a.tags.map((t) => (
                  <StatusBadge key={t} tone="neutral">
                    {t}
                  </StatusBadge>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Block>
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
        <Block title="Interview">
          <Waiting>
            {iv.status === "reschedule-requested"
              ? "Finding a new slot…"
              : "Invite sent, waiting for the candidate to book a slot…"}
          </Waiting>
        </Block>
      ) : null}

      {c.stage === "interview-scheduled" && iv?.status === "scheduled" ? (
        <>
          <Block title="Interview">
            <DetailList
              items={[
                { label: "Booked for", value: fmtDateTime(iv.startsAt) },
                {
                  label: "Format",
                  value: iv.format === "online" ? "Online" : "Offline, at the site",
                },
                iv.format === "offline"
                  ? {
                      label: "Address",
                      value: address ? `${address.name}, ${address.address}` : iv.location,
                    }
                  : {
                      label: "Meeting link",
                      value: iv.meetLink ? (
                        <a
                          href={iv.meetLink}
                          target="_blank"
                          rel="noreferrer"
                          className="break-all text-primary hover:underline"
                        >
                          {iv.meetLink}
                        </a>
                      ) : (
                        "-"
                      ),
                    },
                { label: "Reminder", value: "Emailed to the candidate the day before" },
              ]}
            />
          </Block>
          {!c.excluded && !rejectOpen ? (
            <ActionBar prompt="After the interview, mark it completed so AI can review it.">
              <Button
                variant="outline"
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

      {c.stage === "interview-scheduled" ? (
        <StageReject c={c} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} />
      ) : null}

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
            <ActionBar
              prompt={
                c.interview?.review
                  ? "AI has reviewed the interview. The final call is yours."
                  : undefined
              }
            >
              <RejectButton onClick={() => setRejectOpen(true)} label="Reject candidate" />
              <Button onClick={() => setOfferOpen(true)}>
                Move to offer <ArrowRight />
              </Button>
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
          <Block title="Interview">
            <DetailList
              items={[
                { label: "Interviewed", value: fmtDateTime(iv.startsAt) },
                { label: "Format", value: iv.format === "online" ? "Online" : "At the site" },
                ...(c.offer ? [{ label: "Offer salary", value: idr(c.offer.salary) }] : []),
              ]}
              columns={3}
            />
          </Block>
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
    <Block title="Invite to interview">
      <div className="space-y-1.5">
        <label htmlFor="booking-link" className="text-sm font-medium">
          Calendar Booking Link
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
              <Icon /> {titleNode(label)}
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
      <div className="flex justify-end">
        <Button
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
    </Block>
  );
}

function InterviewReviewCard({ c, showWaiting }: { c: Candidate; showWaiting?: boolean }) {
  const review = c.interview?.review;
  if (!review) {
    if (!showWaiting) return null;
    return (
      <Block title="AI interview review">
        <Waiting>Waiting for the AI interview review…</Waiting>
      </Block>
    );
  }
  return (
    <Block title="AI interview review">
      <AiPanel
        side={
          <>
            <span className="text-xs text-muted-foreground">AI verdict</span>
            <span
              className={cn(
                "mt-1 text-3xl font-semibold leading-none tracking-[-0.02em]",
                review.verdict === "pass" ? "text-success" : "text-danger",
              )}
            >
              {review.verdict === "pass" ? "Pass" : "Reject"}
            </span>
            {review.approvedSalary != null ? (
              <>
                <span className="mt-4 text-xs text-muted-foreground">Approved salary</span>
                <span className="mt-0.5 text-sm font-semibold tabular">
                  {idr(review.approvedSalary)}
                </span>
              </>
            ) : null}
          </>
        }
        note={`Reviewed by AI on ${fmtDateTime(review.reviewedAt)} from the interview recording and notes.`}
      >
        <p className="text-sm leading-relaxed">{review.summary}</p>
        {review.approvedSalary != null && c.expectedSalary ? (
          <dl className="grid grid-cols-2 gap-5 border-t pt-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Candidate Asked</dt>
              <dd className="mt-0.5 font-medium tabular">{idr(c.expectedSalary)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Difference</dt>
              <dd className="mt-0.5 font-medium tabular">
                {review.approvedSalary === c.expectedSalary
                  ? "Matches the ask"
                  : review.approvedSalary < c.expectedSalary
                    ? `${idr(c.expectedSalary - review.approvedSalary)} below the ask`
                    : `${idr(review.approvedSalary - c.expectedSalary)} above the ask`}
              </dd>
            </div>
          </dl>
        ) : null}
      </AiPanel>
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
    <div className="space-y-3 rounded-lg border p-4">
      <div className="text-[16px] font-semibold">Confirm the Offer Salary</div>
      <DetailList
        items={[
          { label: "Approved by AI review", value: approved != null ? idr(approved) : "Not set" },
          { label: "Expected salary", value: c.expectedSalary ? idr(c.expectedSalary) : "-" },
        ]}
      />
      <div className="space-y-1.5">
        <label htmlFor="offer-salary" className="text-sm font-medium">
          Salary on the offer letter, per month
        </label>
        <Input
          id="offer-salary"
          autoFocus
          type="number"
          inputMode="numeric"
          min={1}
          step={50000}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="6500000"
          disabled={act.pending}
        />
        <p className="text-xs text-muted-foreground tabular">
          {valid ? `${idr(amount)} a month` : "Enter the monthly salary in rupiah"}
        </p>
      </div>
      <div className="flex justify-end gap-2">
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
      <Block
        title="Offer letter"
        actions={
          o.status !== "generating" ? (
            <FileLink href={letter} className="text-sm font-medium">
              <FileText className="h-3.5 w-3.5" /> Open offer letter
            </FileLink>
          ) : null
        }
      >
        <DetailList
          items={[
            { label: "Role", value: c.appliedFor },
            {
              label: "Employment type",
              value: `${o.employmentType}${o.contractMonths ? `, ${o.contractMonths} months` : ""}${o.probationMonths ? `, ${o.probationMonths}-month probation` : ""}`,
            },
            { label: "Start date", value: fmtDate(o.startDate) },
            { label: "Salary", value: `${idr(o.salary)} a month` },
          ]}
        />
        {o.feedback ? (
          <p className="border-l-2 border-amber py-0.5 pl-3 text-xs text-muted-foreground">
            Last feedback to AI: "{o.feedback}"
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
          <div className="space-y-2 border-t pt-4">
            <label htmlFor="offer-feedback" className="text-sm font-medium">
              What should AI change in the letter?
            </label>
            <Textarea
              id="offer-feedback"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="For example add the meal allowance, start on the 2nd"
              className="min-h-[80px] text-sm"
            />
            <div className="flex justify-end gap-2">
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
          <ActionBar prompt="Check the letter, then send it for signature.">
            <Button variant="outline" disabled={act.pending} onClick={() => setFeedbackOpen(true)}>
              <RotateCcw /> Ask AI to revise
            </Button>
            <Button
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
              <Check /> Approve and send
            </Button>
          </ActionBar>
        )
      ) : null}

      {c.stage === "offer" && o.status === "sent" && !c.excluded ? (
        <Block title="Signature" actions={<OpenAsCandidate to="offer" token={o.token} />}>
          <Waiting>
            Sent to {c.email ?? "the candidate"}
            {o.sentAt ? ` on ${fmtDateTime(o.sentAt)}` : ""}. Waiting for {c.name.split(" ")[0]} to
            review and sign.
          </Waiting>
          <p className="break-all text-xs text-muted-foreground">
            Signing link: {CAREERS_HOST}/offer/{o.token}
          </p>
        </Block>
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
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3 text-sm">
        <span
          className={cn(
            "grid h-5 w-5 shrink-0 place-items-center rounded-full",
            done ? "bg-success text-white" : "border-2 border-border",
          )}
        >
          {done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
        </span>
        <div className="min-w-0 flex-1">
          <span className="font-medium text-foreground">{titleNode(label)}</span>
          {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
        </div>
        {action}
      </div>
      {children ? <div className="pl-8">{children}</div> : null}
    </li>
  );
}

function OnboardingTab({ c }: { c: Candidate }) {
  const ob = c.onboarding;
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState(() => suggestedWorkEmail(c));
  const act = useAct();
  if (!ob) return <Note>Onboarding starts once the offer is signed.</Note>;
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const doneCount = [ob.formSent, ob.profileCreated, ob.assetsDone, ob.welcomeSent].filter(
    Boolean,
  ).length;
  return (
    <>
      <Block
        title="Onboarding checklist"
        actions={
          <span className="text-sm text-muted-foreground tabular">{doneCount} of 4 done</span>
        }
      >
        <ul className="divide-y">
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
                  Creates the employee from the offer and onboarding form, and sends the ESS
                  invitation to this address.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setEmailOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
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
        </ul>
      </Block>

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
  const total = ASSET_GROUPS.reduce((n, g) => n + assets[g].length, 0);
  return (
    <div className="space-y-2">
      <div className="divide-y overflow-hidden rounded-lg border bg-card">
        {ASSET_GROUPS.map((g) => {
          const items = assets[g];
          const editing = drafts[g] !== undefined;
          const add = () => {
            const v = (drafts[g] ?? "").trim();
            if (v) save({ ...assets, [g]: [...items, v] });
            setDrafts((d) => {
              const n = { ...d };
              delete n[g];
              return n;
            });
          };
          return (
            <div key={g} className="flex min-h-11 items-start gap-3 px-3 py-2">
              <div className="w-20 shrink-0 pt-1 text-xs font-medium text-muted-foreground">
                {ASSET_GROUP_LABEL[g]}
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {items.map((item, i) => (
                  <span
                    key={i}
                    className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs"
                  >
                    <span className="truncate">{item}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${item}`}
                      onClick={() => save({ ...assets, [g]: items.filter((_, j) => j !== i) })}
                      className="shrink-0 cursor-pointer text-muted-foreground hover:text-danger"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {editing ? (
                  <Input
                    autoFocus
                    value={drafts[g] ?? ""}
                    onChange={(e) => setDrafts((d) => ({ ...d, [g]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        add();
                      }
                      if (e.key === "Escape") {
                        e.preventDefault();
                        setDrafts((d) => {
                          const n = { ...d };
                          delete n[g];
                          return n;
                        });
                      }
                    }}
                    onBlur={add}
                    placeholder="Type and press Enter"
                    aria-label={`Add ${ASSET_GROUP_LABEL[g]} item`}
                    className="h-7 w-44 text-xs"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setDrafts((d) => ({ ...d, [g]: "" }))}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-primary hover:bg-magenta-soft/60"
                  >
                    <Plus className="h-3 w-3" /> Add
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="tabular">
          {total ? `${num(total)} items to hand over` : "No items yet"}
        </span>
        {empty ? (
          <button
            type="button"
            onClick={() => save(suggestedAssets(c.positionId))}
            className="cursor-pointer font-medium text-primary hover:underline"
          >
            Fill with the Standard List for {c.appliedFor}
          </button>
        ) : null}
      </div>
    </div>
  );
}
