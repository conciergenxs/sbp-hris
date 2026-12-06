import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  CalendarPlus,
  Check,
  FileUp,
  Loader2,
  Mail,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PersonAvatar } from "@/components/app/person";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { fmtDate, idr } from "@/lib/format";
import { branchById, entityById } from "@/mocks/data/company";
import { employeeById, employees } from "@/mocks/data/employees";
import {
  addCandidate,
  draftOffer,
  FAMILIES,
  hiringTeamOptions,
  markHired,
  moveToTalentPool,
  rejectCandidates,
  requestOfferApproval,
  saveOffer,
  scheduleInterview,
  sendAssessment,
  submitScorecard,
  suggestSlots,
  withdrawCandidate,
  type Candidate,
  type CandidateSource,
  type Interview,
  type Job,
  type OfferTerms,
  type Scorecard,
} from "@/lib/api/recruitment";
import {
  AiLabel,
  AiThinking,
  ErrorText,
  fmtSlot,
  fromLocalInput,
  toLocalInput,
  useStreamingText,
} from "./shared";

type Who = Pick<Candidate, "id" | "name">;

function useErr() {
  const [err, setErr] = useState<string | null>(null);
  return {
    err,
    setErr,
    wrap: async (fn: () => Promise<void>) => {
      setErr(null);
      try {
        await fn();
      } catch (e) {
        setErr((e as Error).message);
      }
    },
  };
}

export function EmailPreview({
  to,
  subject,
  children,
}: {
  to: string;
  subject: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card text-sm">
      <div className="space-y-0.5 border-b bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">To:</span> {to}
        </p>
        <p>
          <span className="font-medium text-foreground">Subject:</span> {subject}
        </p>
      </div>
      <div className="space-y-2 whitespace-pre-line px-3 py-3 text-[13px] leading-relaxed">
        {children}
      </div>
    </div>
  );
}

// ── Reject ────────────────────────────────────────────────────────────────
const REJECT_REASONS = [
  "Experience doesn't match the requirements",
  "Did not pass the assessment",
  "Not a fit after the interview",
  "Salary expectation above budget",
  "Lives too far from the site",
  "Position filled by another candidate",
  "Knockout answer on screening questions",
];

export function RejectDialog({
  open,
  onOpenChange,
  candidates,
  job,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidates: (Who & { email?: string })[];
  job: Job | null;
  onDone?: () => void;
}) {
  const session = useSession();
  const [reason, setReason] = useState(REJECT_REASONS[0]!);
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const m = useMutation(rejectCandidates);
  const { err, wrap, setErr } = useErr();
  useEffect(() => {
    if (open) {
      setReason(REJECT_REASONS[0]!);
      setNote("");
      setNotify(true);
      setErr(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const first = candidates[0];
  const company = job ? entityById(job.entityId)?.legalName : "SBP Group";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {candidates.length > 1
              ? `Reject ${candidates.length} candidates`
              : `Reject ${first?.name ?? "candidate"}`}
          </DialogTitle>
          <DialogDescription>
            The reason stays internal. The candidate only sees the email below.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="mb-1.5 block">Rejection reason</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REJECT_REASONS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Send rejection email</span>
            <Switch checked={notify} onCheckedChange={setNotify} />
          </label>
          {notify ? (
            <>
              <div>
                <Label className="mb-1.5 block">Note to the candidate (optional)</Label>
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. We'll keep your CV for future warehouse openings."
                />
              </div>
              <EmailPreview
                to={
                  candidates.length > 1 ? `${candidates.length} candidates` : (first?.email ?? "")
                }
                subject={`Your application for ${job?.title ?? "the position"} at ${company}`}
              >
                {`Dear ${candidates.length > 1 ? "{candidate.first_name}" : first?.name.split(" ")[0]},\n\nThank you for applying for ${job?.title ?? "the position"} and for the time you gave us. After careful review, we have decided to move forward with other candidates whose experience more closely matches the role.${note ? `\n\n${note}` : ""}\n\nWe wish you every success.\n\n${session.employee.fullName}\nTalent Acquisition, ${company}`}
              </EmailPreview>
            </>
          ) : null}
          <ErrorText>{err}</ErrorText>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={m.pending}
            onClick={() =>
              wrap(async () => {
                const n = await m.run(
                  candidates.map((c) => c.id),
                  { reason, note, notify },
                  session.employee.id,
                );
                toast.success(n > 1 ? `${n} candidates rejected` : `${first?.name} rejected`, {
                  description: notify ? "Rejection email sent." : undefined,
                });
                onOpenChange(false);
                onDone?.();
              })
            }
          >
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            {notify ? "Reject and send email" : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Schedule interview ────────────────────────────────────────────────────
export function ScheduleInterviewDialog({
  open,
  onOpenChange,
  candidate,
  job,
  defaultStage,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidate: Candidate;
  job: Job;
  defaultStage: "interview-hr" | "interview-user";
}) {
  const session = useSession();
  const [stage, setStage] = useState(defaultStage);
  const [mode, setMode] = useState<"onsite" | "online">(
    job.template === "office" && defaultStage === "interview-hr" ? "online" : "onsite",
  );
  const [ids, setIds] = useState<string[]>([]);
  const [duration, setDuration] = useState("45");
  const [slots, setSlots] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [aiReason, setAiReason] = useState<string | null>(null);
  const { data: team } = useApi(() => hiringTeamOptions(job.entityId), [job.entityId]);
  const suggest = useMutation(suggestSlots);
  const m = useMutation(scheduleInterview);
  const { err, wrap, setErr } = useErr();

  useEffect(() => {
    if (!open) return;
    setStage(defaultStage);
    const hr = job.interviewerIds[0]!;
    setIds(defaultStage === "interview-hr" ? [hr] : [job.hiringManagerId]);
    setDuration(defaultStage === "interview-hr" ? "45" : "60");
    setMode(job.template === "office" && defaultStage === "interview-hr" ? "online" : "onsite");
    setSlots([]);
    setAiReason(null);
    setErr(null);
    setNote(
      job.template === "production"
        ? "Bring your KTP, latest CV and a pen. Report to security on arrival."
        : "",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const options = useMemo(() => {
    const base = new Set([...job.interviewerIds, job.hiringManagerId]);
    return [...base]
      .map((id) => ({ id, name: employeeById(id)?.fullName ?? id }))
      .concat((team ?? []).filter((t) => !base.has(t.id)).map((t) => ({ id: t.id, name: t.name })));
  }, [job, team]);

  const site = branchById(job.branchId)!;
  const first = candidate.name.split(" ")[0];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Schedule interview with {candidate.name}</DialogTitle>
          <DialogDescription>
            Offer a few slots. {first} picks one from the invitation email and it's added to the
            interviewers' calendars.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label className="mb-1.5 block">Stage</Label>
            <Select value={stage} onValueChange={(v) => setStage(v as typeof stage)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="interview-hr">HR interview</SelectItem>
                <SelectItem value="interview-user">User interview</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1.5 block">Format</Label>
            <div className="grid grid-cols-2 gap-2">
              {(["onsite", "online"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setMode(v)}
                  className={cn(
                    "h-9 rounded-md border text-sm font-medium",
                    mode === v ? "border-primary bg-magenta-soft text-primary" : "bg-card",
                  )}
                >
                  {v === "onsite" ? "On-site" : "Online (Google Meet)"}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {mode === "onsite"
                ? site.address
                : "A Meet link is created and included in the invitation."}
            </p>
          </div>
          <div className="sm:col-span-2">
            <Label className="mb-1.5 block">Interviewers</Label>
            <div className="grid max-h-36 gap-1.5 overflow-y-auto rounded-md border bg-card p-2 sm:grid-cols-2">
              {options.map((o) => (
                <label
                  key={o.id}
                  className="flex items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted"
                >
                  <Checkbox
                    checked={ids.includes(o.id)}
                    onCheckedChange={(v) =>
                      setIds((x) => (v ? [...x, o.id] : x.filter((y) => y !== o.id)))
                    }
                  />
                  <span className="truncate">{o.name}</span>
                  {o.id === job.hiringManagerId ? (
                    <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
                      Hiring manager
                    </span>
                  ) : null}
                </label>
              ))}
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block">Duration</Label>
            <Select value={duration} onValueChange={setDuration}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30 minutes</SelectItem>
                <SelectItem value="45">45 minutes</SelectItem>
                <SelectItem value="60">60 minutes</SelectItem>
                <SelectItem value="90">90 minutes</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button
              variant="outline"
              className="w-full border-plum/20 text-plum hover:text-plum"
              disabled={suggest.pending || !ids.length}
              onClick={async () => {
                const r = await suggest.run(ids, Number(duration));
                setSlots(r.slots);
                setAiReason(r.reason);
              }}
            >
              {suggest.pending ? <Loader2 className="animate-spin" /> : <Sparkles />} Suggest slots
              with AI
            </Button>
          </div>
          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between">
              <Label>Time slots offered</Label>
              {slots.length < 4 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const d = new Date(Date.now() + 2 * 86_400_000);
                    d.setHours(10, 0, 0, 0);
                    setSlots((x) => [...x, d.toISOString()]);
                  }}
                >
                  <Plus /> Add slot
                </Button>
              ) : null}
            </div>
            {aiReason ? (
              <p className="mb-2 flex items-start gap-1.5 text-xs text-plum">
                <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
                {aiReason}
              </p>
            ) : null}
            <div className="space-y-2">
              {slots.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    type="datetime-local"
                    value={toLocalInput(s)}
                    onChange={(e) =>
                      e.target.value &&
                      setSlots((x) =>
                        x.map((y, j) => (j === i ? fromLocalInput(e.target.value) : y)),
                      )
                    }
                  />
                  <span className="hidden w-40 shrink-0 text-xs text-muted-foreground sm:block">
                    {fmtSlot(s)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove slot"
                    onClick={() => setSlots((x) => x.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              {!slots.length ? (
                <p className="rounded-md border border-dashed px-3 py-3 text-sm text-muted-foreground">
                  Add slots or let AI suggest times when the interviewers are free.
                </p>
              ) : null}
            </div>
          </div>
          <div className="sm:col-span-2">
            <Label className="mb-1.5 block">Note in the invitation</Label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <EmailPreview
              to={candidate.email}
              subject={`Interview invitation: ${job.title} at ${entityById(job.entityId)?.shortName}`}
            >
              {`Hi ${first},\n\nThanks for your interest in ${job.title}. We'd like to invite you to a ${stage === "interview-hr" ? "HR" : "user"} interview (${duration} minutes, ${mode === "onsite" ? `on-site at ${site.name}` : "online via Google Meet"}).\n\nPlease choose one of these times:\n${slots.map((s) => `• ${fmtSlot(s)}`).join("\n") || "• (add slots above)"}${note ? `\n\n${note}` : ""}\n\nSee you soon,\n${session.employee.fullName}`}
            </EmailPreview>
          </div>
        </div>
        <ErrorText>{err}</ErrorText>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={m.pending}
            onClick={() =>
              wrap(async () => {
                await m.run(
                  candidate.id,
                  { stage, mode, interviewerIds: ids, slots, durationMin: Number(duration), note },
                  session.employee.id,
                );
                toast.success("Interview invitation sent", {
                  description: `${first} will pick one of ${slots.length} slot${slots.length > 1 ? "s" : ""}.`,
                });
                onOpenChange(false);
              })
            }
          >
            {m.pending ? <Loader2 className="animate-spin" /> : <CalendarPlus />} Send invitation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Send assessment ───────────────────────────────────────────────────────
export function SendAssessmentDialog({
  open,
  onOpenChange,
  candidate,
  job,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidate: Candidate;
  job: Job;
}) {
  const session = useSession();
  const [due, setDue] = useState("3");
  const [note, setNote] = useState("");
  const m = useMutation(sendAssessment);
  const { err, wrap } = useErr();
  const a = job.assessment;
  const first = candidate.name.split(" ")[0];
  const where =
    a.kind === "practical"
      ? `${branchById(job.branchId)?.name}, training room`
      : "Online, link in this email";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Send assessment</DialogTitle>
          <DialogDescription>
            {a.name}:{" "}
            {a.kind === "video"
              ? `${a.questions.length} recorded questions, about ${a.durationMin} minutes`
              : `${a.durationMin} minutes, ${a.kind === "practical" ? "on-site" : "online"}`}
            .
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-lg border bg-muted/40 p-3">
            <p className="text-xs font-medium text-muted-foreground">
              {a.kind === "video" ? "Questions" : "What it covers"}
            </p>
            <ul className="mt-1 space-y-1 text-sm">
              {a.questions.map((q) => (
                <li key={q}>• {q}</li>
              ))}
            </ul>
            {a.kind === "video" ? (
              <p className="mt-2 text-xs text-plum">
                AI transcribes and scores each answer, then recommends next steps.
              </p>
            ) : null}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">
                {a.kind === "practical" ? "Attend within" : "Complete within"}
              </Label>
              <Select value={due} onValueChange={setDue}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">2 days</SelectItem>
                  <SelectItem value="3">3 days</SelectItem>
                  <SelectItem value="5">5 days</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block">Location</Label>
              <Input value={where} disabled />
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block">Instructions (optional)</Label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <EmailPreview to={candidate.email} subject={`${a.name}: ${job.title}`}>
            {`Hi ${first},\n\nYou've moved to the next step for ${job.title}. Please complete the ${a.name.toLowerCase()} within ${due} days (by ${fmtDate(new Date(Date.now() + Number(due) * 86_400_000))}).\n\n${a.kind === "practical" ? `Come to ${where} between 08:00 and 15:00 with your KTP.` : "Open the link below on a phone or laptop with a camera."}${note ? `\n\n${note}` : ""}\n\nGood luck,\n${session.employee.fullName}`}
          </EmailPreview>
          <ErrorText>{err}</ErrorText>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={m.pending}
            onClick={() =>
              wrap(async () => {
                await m.run(candidate.id, { dueDays: Number(due), note }, session.employee.id);
                toast.success("Assessment sent", {
                  description: `${first} has ${due} days to complete it.`,
                });
                onOpenChange(false);
              })
            }
          >
            {m.pending ? <Loader2 className="animate-spin" /> : <Send />} Send assessment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Scorecard ─────────────────────────────────────────────────────────────
export function ScorecardDialog({
  open,
  onOpenChange,
  interview,
  job,
  candidateName,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  interview: Interview;
  job: Job;
  candidateName: string;
}) {
  const session = useSession();
  const crits = FAMILIES[job.family].interviewCriteria;
  const [who, setWho] = useState(
    interview.interviewerIds.includes(session.employee.id)
      ? session.employee.id
      : interview.interviewerIds[0]!,
  );
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [rec, setRec] = useState<Scorecard["recommendation"]>("Hire");
  const [notes, setNotes] = useState("");
  const m = useMutation(submitScorecard);
  const { err, wrap, setErr } = useErr();
  useEffect(() => {
    if (open) {
      setRatings(Object.fromEntries(crits.map((c) => [c, 4])));
      setNotes("");
      setRec("Hire");
      setErr(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Interview scorecard</DialogTitle>
          <DialogDescription>
            {candidateName},{" "}
            {interview.stage === "interview-hr" ? "HR interview" : "User interview"}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="mb-1.5 block">Interviewer</Label>
            <Select value={who} onValueChange={setWho}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {interview.interviewerIds.map((id) => (
                  <SelectItem key={id} value={id}>
                    {employeeById(id)?.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            {crits.map((c) => (
              <div key={c} className="flex items-center justify-between gap-3">
                <span className="text-sm">{c}</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-label={`${c}: ${n}`}
                      onClick={() => setRatings((r) => ({ ...r, [c]: n }))}
                      className={cn(
                        "h-8 w-8 rounded-md border text-sm font-semibold tabular",
                        (ratings[c] ?? 0) >= n
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-card text-muted-foreground",
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div>
            <Label className="mb-1.5 block">Recommendation</Label>
            <div className="grid grid-cols-4 gap-1.5">
              {(["Strong hire", "Hire", "Hold", "No hire"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRec(r)}
                  className={cn(
                    "h-9 rounded-md border text-xs font-medium",
                    rec === r
                      ? r === "No hire"
                        ? "border-danger bg-danger-soft text-danger"
                        : "border-primary bg-magenta-soft text-primary"
                      : "bg-card",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block">Notes</Label>
            <Textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What stood out, concerns, salary discussed"
            />
          </div>
          <ErrorText>{err}</ErrorText>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={m.pending}
            onClick={() =>
              wrap(async () => {
                await m.run(interview.id, {
                  interviewerId: who,
                  ratings: crits.map((c) => ({ criterion: c, score: ratings[c] ?? 3 })),
                  recommendation: rec,
                  notes,
                });
                toast.success("Scorecard submitted", {
                  description: "AI updated the interview summary.",
                });
                onOpenChange(false);
              })
            }
          >
            {m.pending ? <Loader2 className="animate-spin" /> : <Check />} Submit scorecard
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Offer ─────────────────────────────────────────────────────────────────
export function OfferDialog({
  open,
  onOpenChange,
  candidate,
  job,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidate: Candidate;
  job: Job;
}) {
  const session = useSession();
  const site = branchById(job.branchId)!;
  const defaults = (): OfferTerms => {
    const o = candidate.offer;
    if (o)
      return {
        baseSalary: o.baseSalary,
        allowances: o.allowances,
        employmentType: o.employmentType,
        contractMonths: o.contractMonths,
        probationMonths: o.probationMonths,
        startDate: o.startDate,
        expiresAt: o.expiresAt,
      };
    const base = Math.min(
      job.salaryMax,
      Math.max(job.salaryMin, Math.round(candidate.expectedSalary / 50_000) * 50_000),
    );
    const start = new Date(Date.now() + 14 * 86_400_000);
    const exp = new Date(Date.now() + 5 * 86_400_000);
    return {
      baseSalary: base,
      allowances:
        job.template === "production"
          ? [
              { label: "Meal allowance", amount: 330_000 },
              { label: "Transport allowance", amount: 250_000 },
            ]
          : [{ label: "Meal and transport allowance", amount: 750_000 }],
      employmentType: job.employmentType,
      contractMonths: job.contractMonths,
      probationMonths: job.employmentType === "Permanent" ? 3 : 0,
      startDate: start.toISOString().slice(0, 10),
      expiresAt: exp.toISOString().slice(0, 10),
    };
  };
  const [t, setT] = useState<OfferTerms>(defaults);
  const [letter, setLetter] = useState("");
  const [stream, setStream] = useState<string | null>(null);
  const { shown, done } = useStreamingText(stream, 18);
  const gen = useMutation(draftOffer);
  const save = useMutation(saveOffer);
  const approve = useMutation(requestOfferApproval);
  const { err, wrap, setErr } = useErr();
  useEffect(() => {
    if (open) {
      setT(defaults());
      setLetter(candidate.offer?.letter ?? "");
      setStream(null);
      setErr(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (stream && done) {
      setLetter(stream);
      setStream(null);
    }
  }, [stream, done]);

  const gross = t.baseSalary + t.allowances.reduce((a, x) => a + x.amount, 0);
  const overBudget = t.baseSalary > job.salaryMax;
  const run = async (submit: boolean) =>
    wrap(async () => {
      await save.run(candidate.id, t, letter, session.employee.id);
      if (submit) {
        await approve.run(candidate.id, session.employee.id);
        toast.success("Offer sent for approval", {
          description: `${employeeById(job.hiringManagerId)?.fullName}, then Human Capital. Track it in Inbox.`,
        });
      } else toast.success("Offer draft saved");
      onOpenChange(false);
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>Offer for {candidate.name}</DialogTitle>
          <DialogDescription>
            {job.title}, {site.name}. Budget {idr(job.salaryMin)} – {idr(job.salaryMax)}. Expects{" "}
            {idr(candidate.expectedSalary)}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto md:grid-cols-[300px_1fr]">
          <div className="space-y-3 border-b p-5 md:border-b-0 md:border-r">
            <div>
              <Label className="mb-1 block text-xs">Basic salary (monthly, gross)</Label>
              <Input
                type="number"
                step={50000}
                value={t.baseSalary}
                onChange={(e) => setT({ ...t, baseSalary: Number(e.target.value) })}
              />
              {overBudget ? (
                <p className="mt-1 text-xs text-warning">
                  Above the job's budget. Human Capital will review the exception.
                </p>
              ) : null}
            </div>
            <div>
              <Label className="mb-1 block text-xs">Allowances</Label>
              <div className="space-y-1.5">
                {t.allowances.map((a, i) => (
                  <div key={i} className="flex gap-1.5">
                    <Input
                      className="h-8 text-xs"
                      value={a.label}
                      onChange={(e) =>
                        setT({
                          ...t,
                          allowances: t.allowances.map((x, j) =>
                            j === i ? { ...x, label: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <Input
                      className="h-8 w-28 text-xs"
                      type="number"
                      step={10000}
                      value={a.amount}
                      onChange={(e) =>
                        setT({
                          ...t,
                          allowances: t.allowances.map((x, j) =>
                            j === i ? { ...x, amount: Number(e.target.value) } : x,
                          ),
                        })
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      aria-label="Remove allowance"
                      onClick={() =>
                        setT({ ...t, allowances: t.allowances.filter((_, j) => j !== i) })
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setT({
                      ...t,
                      allowances: [...t.allowances, { label: "Allowance", amount: 100_000 }],
                    })
                  }
                >
                  <Plus /> Add allowance
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="mb-1 block text-xs">Employment</Label>
                <Select
                  value={t.employmentType}
                  onValueChange={(v) => setT({ ...t, employmentType: v as Job["employmentType"] })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Contract (PKWT)">PKWT</SelectItem>
                    <SelectItem value="Permanent">PKWTT</SelectItem>
                    <SelectItem value="Internship">Internship</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {t.employmentType === "Contract (PKWT)" ? (
                <div>
                  <Label className="mb-1 block text-xs">Months</Label>
                  <Input
                    className="h-9"
                    type="number"
                    value={t.contractMonths ?? 12}
                    onChange={(e) => setT({ ...t, contractMonths: Number(e.target.value) })}
                  />
                </div>
              ) : (
                <div>
                  <Label className="mb-1 block text-xs">Probation (months)</Label>
                  <Input
                    className="h-9"
                    type="number"
                    max={3}
                    value={t.probationMonths}
                    onChange={(e) => setT({ ...t, probationMonths: Number(e.target.value) })}
                  />
                </div>
              )}
              <div>
                <Label className="mb-1 block text-xs">Start date</Label>
                <Input
                  className="h-9"
                  type="date"
                  value={t.startDate}
                  onChange={(e) => setT({ ...t, startDate: e.target.value })}
                />
              </div>
              <div>
                <Label className="mb-1 block text-xs">Offer expires</Label>
                <Input
                  className="h-9"
                  type="date"
                  value={t.expiresAt}
                  onChange={(e) => setT({ ...t, expiresAt: e.target.value })}
                />
              </div>
            </div>
            <div className="rounded-lg bg-muted px-3 py-2 text-sm">
              <span className="text-muted-foreground">Fixed monthly income</span>
              <span className="float-right font-semibold tabular">{idr(gross)}</span>
            </div>
            <Button
              className="w-full"
              variant={letter ? "outline" : "default"}
              disabled={gen.pending || !!stream}
              onClick={() =>
                wrap(async () => {
                  const txt = await gen.run(candidate.id, t);
                  setLetter("");
                  setStream(txt);
                })
              }
            >
              {gen.pending ? <Loader2 className="animate-spin" /> : <Wand2 />}{" "}
              {letter ? "Redraft letter with AI" : "Draft letter with AI"}
            </Button>
          </div>
          <div className="flex min-h-[360px] flex-col p-5">
            <div className="mb-2 flex items-center justify-between">
              <Label>Offer letter</Label>
              {letter || stream ? (
                <AiLabel>{stream ? "Writing" : "AI draft, editable"}</AiLabel>
              ) : null}
            </div>
            {gen.pending ? (
              <AiThinking
                steps={[
                  "Reading the interview scorecards",
                  "Applying SBP offer template",
                  `Adding ${t.employmentType === "Contract (PKWT)" ? "PKWT" : "PKWTT"} terms and BPJS clauses`,
                  "Writing the letter",
                ]}
              />
            ) : stream ? (
              <pre className="flex-1 whitespace-pre-wrap rounded-lg border bg-card p-4 font-sans text-sm leading-relaxed">
                {shown}
                <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" />
              </pre>
            ) : letter ? (
              <Textarea
                value={letter}
                onChange={(e) => setLetter(e.target.value)}
                className="min-h-[340px] flex-1 font-sans text-sm leading-relaxed"
              />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center">
                <Sparkles className="h-5 w-5 text-plum" />
                <p className="mt-2 text-sm font-medium">
                  Set the terms, then draft the letter with AI
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  It follows SBP's offer template and the company's legal entity, and you can edit
                  every line.
                </p>
              </div>
            )}
          </div>
        </div>
        <div className="border-t px-6 py-3">
          <ErrorText>{err}</ErrorText>
          <div className="mt-1 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              disabled={save.pending || !letter || !!stream}
              onClick={() => run(false)}
            >
              Save draft
            </Button>
            <Button
              disabled={save.pending || approve.pending || !letter || !!stream}
              onClick={() => run(true)}
            >
              {save.pending || approve.pending ? <Loader2 className="animate-spin" /> : <Send />}{" "}
              Request approval
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Hire ──────────────────────────────────────────────────────────────────
export function HireDialog({
  open,
  onOpenChange,
  candidate,
  job,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidate: Candidate;
  job: Job;
}) {
  const session = useSession();
  const navigate = useNavigate();
  const [join, setJoin] = useState(candidate.offer?.startDate ?? "");
  const [welcome, setWelcome] = useState(true);
  const [form, setForm] = useState(true);
  const m = useMutation(markHired);
  const { err, wrap } = useErr();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark {candidate.name} as hired</DialogTitle>
          <DialogDescription>
            Hands the new joiner over to onboarding. Their employee record is created from the New
            Joiner form.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="mb-1.5 block">Join date</Label>
            <Input type="date" value={join} onChange={(e) => setJoin(e.target.value)} />
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Send welcome email</span>
            <Switch checked={welcome} onCheckedChange={setWelcome} />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              Send New Joiner form
              <span className="block text-xs text-muted-foreground">
                KTP, NPWP, Kartu Keluarga, bank account and BPJS details
              </span>
            </span>
            <Switch checked={form} onCheckedChange={setForm} />
          </label>
          <ErrorText>{err}</ErrorText>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={m.pending}
            onClick={() =>
              wrap(async () => {
                const r = await m.run(
                  candidate.id,
                  { joinDate: join, welcomeEmail: welcome, newJoinerForm: form },
                  session.employee.id,
                );
                toast.success(`${candidate.name} hired`, {
                  description: r.jobFilled
                    ? `All ${job.headcount} positions for ${job.title} are filled. Close the job when ready.`
                    : "Handed over to onboarding.",
                  action: {
                    label: "Open onboarding",
                    onClick: () => navigate({ to: "/employees/onboarding" }),
                  },
                });
                onOpenChange(false);
              })
            }
          >
            {m.pending ? <Loader2 className="animate-spin" /> : <Check />} Mark as hired
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Talent pool ───────────────────────────────────────────────────────────
const POOL_TAGS = [
  "Runner-up",
  "Kept for future roles",
  "Available immediately",
  "Strong communicator",
  "Shift-ready",
  "Has motorcycle",
];

export function TalentPoolDialog({
  open,
  onOpenChange,
  candidate,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidate: Candidate;
}) {
  const session = useSession();
  const [tags, setTags] = useState<string[]>(["Kept for future roles"]);
  const [reason, setReason] = useState("");
  const m = useMutation(moveToTalentPool);
  const { err, wrap } = useErr();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add {candidate.name} to the talent pool</DialogTitle>
          <DialogDescription>
            Recruiters can find and re-score them for future openings.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {POOL_TAGS.map((t) => {
              const on = tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTags((x) => (on ? x.filter((y) => y !== t) : [...x, t]))}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs font-medium",
                    on
                      ? "border-primary/30 bg-magenta-soft text-primary"
                      : "bg-card text-muted-foreground",
                  )}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <div>
            <Label className="mb-1.5 block">Why keep them</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Strong runner-up, salary above budget this time"
            />
          </div>
          <ErrorText>{err}</ErrorText>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={m.pending}
            onClick={() =>
              wrap(async () => {
                await m.run(candidate.id, tags, reason, session.employee.id);
                toast.success(`${candidate.name} added to the talent pool`);
                onOpenChange(false);
              })
            }
          >
            Add to talent pool
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Withdraw ──────────────────────────────────────────────────────────────
export function WithdrawDialog({
  open,
  onOpenChange,
  candidate,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidate: Candidate;
}) {
  const session = useSession();
  const [reason, setReason] = useState("Accepted another job");
  const m = useMutation(withdrawCandidate);
  const { err, wrap } = useErr();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark {candidate.name} as withdrawn</DialogTitle>
          <DialogDescription>
            Use this when the candidate pulls out of the process.
          </DialogDescription>
        </DialogHeader>
        <div>
          <Label className="mb-1.5 block">Reason</Label>
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                "Accepted another job",
                "Salary did not match",
                "Location too far",
                "Personal reasons",
                "No response after 3 follow-ups",
              ].map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ErrorText>{err}</ErrorText>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={m.pending}
            onClick={() =>
              wrap(async () => {
                await m.run(candidate.id, reason, session.employee.id);
                toast.success(`${candidate.name} marked as withdrawn`);
                onOpenChange(false);
              })
            }
          >
            Mark as withdrawn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Add candidate ─────────────────────────────────────────────────────────
export function AddCandidateDialog({
  open,
  onOpenChange,
  job,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  job: Job;
}) {
  const session = useSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState<CandidateSource>("walk-in");
  const [referrer, setReferrer] = useState("");
  const [cv, setCv] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const m = useMutation(addCandidate);
  const { err, wrap, setErr } = useErr();
  useEffect(() => {
    if (open) {
      setName("");
      setEmail("");
      setPhone("");
      setSource(job.channels.includes("referral") ? "referral" : "walk-in");
      setReferrer("");
      setCv(null);
      setErr(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const staff = useMemo(
    () =>
      employees
        .filter((e) => e.active && e.entityId === job.entityId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [job.entityId],
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add candidate to {job.title}</DialogTitle>
          <DialogDescription>
            For walk-ins, job fairs and referrals. The CV is parsed and screened by AI.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <label
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-3 text-sm",
              cv && "border-success/40 bg-success-soft/40",
            )}
          >
            {parsing ? (
              <Loader2 className="h-5 w-5 animate-spin text-plum" />
            ) : cv ? (
              <Check className="h-5 w-5 text-success" />
            ) : (
              <FileUp className="h-5 w-5 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-medium">
                {parsing ? "Parsing CV" : cv ? cv : "Upload CV (PDF, JPG or PNG)"}
              </span>
              <span className="block text-xs text-muted-foreground">
                {parsing
                  ? "Reading experience, education and skills"
                  : cv
                    ? "Parsed. Experience, education and skills were extracted."
                    : "Optional. Name and email are filled in from the CV."}
              </span>
            </span>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setParsing(true);
                window.setTimeout(() => {
                  setParsing(false);
                  setCv(f.name);
                  const base = f.name
                    .replace(/\.[a-z]+$/i, "")
                    .replace(/[_-]+/g, " ")
                    .replace(/\b(cv|resume)\b/gi, "")
                    .trim();
                  if (base && !name) setName(base.replace(/\b\w/g, (c) => c.toUpperCase()));
                  if (base && !email)
                    setEmail(`${base.toLowerCase().split(" ").join(".")}@gmail.com`);
                }, 1400);
              }}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block">Full name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1.5 block">Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1.5 block">Phone</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+62 812-0000-0000"
              />
            </div>
            <div>
              <Label className="mb-1.5 block">Source</Label>
              <Select value={source} onValueChange={(v) => setSource(v as CandidateSource)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="walk-in">Walk-in or job fair</SelectItem>
                  <SelectItem value="referral">Employee referral</SelectItem>
                  <SelectItem value="career-page">Career page</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {source === "referral" ? (
              <div>
                <Label className="mb-1.5 block">Referred by</Label>
                <Select value={referrer} onValueChange={setReferrer}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose employee" />
                  </SelectTrigger>
                  <SelectContent>
                    {staff.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>
          <ErrorText>{err}</ErrorText>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={m.pending || parsing}
            onClick={() =>
              wrap(async () => {
                if (source === "referral" && !referrer)
                  throw new Error("Choose the employee who referred this candidate.");
                await m.run(
                  { jobId: job.id, name, email, phone, source, referredById: referrer || null },
                  session.employee.id,
                );
                toast.success(`${name} added`, { description: "AI screening is running." });
                onOpenChange(false);
              })
            }
          >
            {m.pending ? <Loader2 className="animate-spin" /> : <Mail />} Add candidate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CandidateMini({ c }: { c: Pick<Candidate, "name" | "hue"> & { sub?: string } }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar name={c.name} hue={c.hue} size={28} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{c.name}</span>
        {c.sub ? (
          <span className="block truncate text-xs text-muted-foreground">{c.sub}</span>
        ) : null}
      </span>
    </span>
  );
}
