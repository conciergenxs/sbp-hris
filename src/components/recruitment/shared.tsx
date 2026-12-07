import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Check, Database, FileUp, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtDateTime, initials } from "@/lib/format";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { resolveMockFileUrl } from "@/mocks/files";
import {
  onRecruitmentEvent,
  SHORTLIST_THRESHOLD,
  SOURCE_LABEL,
  type Candidate,
  type JobStreetAd,
  type Source,
  type Stage,
} from "@/lib/api/recruitment";

/** Background recruitment events (AI drafts, bookings, signatures) as toasts. */
export function useRecruitmentLive() {
  useEffect(
    () =>
      onRecruitmentEvent((e) => {
        toast(e.title, { description: e.description });
      }),
    [],
  );
}

export function JobStreetMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-[#0d3880] text-[9px] font-black leading-none text-white",
        className,
      )}
      aria-hidden
    >
      J
    </span>
  );
}

export function SourceIcon({ source, className }: { source: Source; className?: string }) {
  if (source === "jobstreet")
    return <JobStreetMark className={cn("h-3.5 w-3.5 text-[8px]", className)} />;
  if (source === "database")
    return <Database className={cn("h-3.5 w-3.5 shrink-0 text-plum", className)} aria-hidden />;
  return <FileUp className={cn("h-3.5 w-3.5 shrink-0 text-plum", className)} aria-hidden />;
}

/** "SBP Database (Past applicant, QC Inspector 2025)", or just the source. */
export function sourceDetail(c: Pick<Candidate, "source" | "importFile" | "databaseOrigin">) {
  const label = SOURCE_LABEL[c.source];
  if (c.source === "database" && c.databaseOrigin) return `${label} (${c.databaseOrigin.label})`;
  if (c.source === "import" && c.importFile) return `${label}, ${c.importFile}`;
  return label;
}

export function SourceLabel({
  c,
  className,
}: {
  c: Pick<Candidate, "source" | "importFile" | "databaseOrigin">;
  className?: string;
}) {
  return (
    <span
      className={cn("flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground", className)}
      title={sourceDetail(c)}
    >
      <SourceIcon source={c.source} />
      <span className="truncate">{SOURCE_LABEL[c.source]}</span>
    </span>
  );
}

export const sourceVia = (s: Source) => SOURCE_LABEL[s];

/** "JobStreet", "JobStreet and SBP Database", "A, B and C". */
export function sourceList(sources: Source[]): string {
  const names = sources.map((x) => SOURCE_LABEL[x]);
  return names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const TINTS = [
  { band: "bg-secondary", text: "text-plum" },
  { band: "bg-magenta-soft", text: "text-primary" },
  { band: "bg-amber-soft", text: "text-plum-700" },
];

/** The candidate's photo when they uploaded one, initials otherwise. */
export function CandidatePhoto({
  c,
  className,
  round,
}: {
  c: Pick<Candidate, "name" | "photoUrl" | "hue">;
  className?: string;
  round?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const tint = TINTS[c.hue % TINTS.length]!;
  if (c.photoUrl && !failed)
    return (
      <img
        src={c.photoUrl}
        alt={c.name}
        onError={() => setFailed(true)}
        className={cn("object-cover", round && "rounded-full", className)}
      />
    );
  return (
    <div
      className={cn(
        "flex items-center justify-center font-bold",
        tint.band,
        tint.text,
        round && "rounded-full",
        className,
      )}
      aria-hidden
    >
      {initials(c.name)}
    </div>
  );
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words text-right text-foreground">{value}</span>
    </div>
  );
}

/** A rounded block inside the candidate dialog and sheets. */
export function Block({
  title,
  children,
  className,
  actions,
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}) {
  return (
    <div className={cn("space-y-2.5 rounded-lg border bg-card p-4", className)}>
      {title || actions ? (
        <div className="flex items-start justify-between gap-2">
          {title ? <div className="text-sm font-semibold">{title}</div> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export function Waiting({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 text-sm text-muted-foreground", className)}>
      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
      <span>{children}</span>
    </div>
  );
}

export function Note({
  tone = "neutral",
  icon,
  children,
}: {
  tone?: "neutral" | "warning" | "danger" | "success" | "plum";
  icon?: ReactNode;
  children: ReactNode;
}) {
  const cls = {
    neutral: "bg-muted/50 border-border text-muted-foreground",
    warning: "bg-warning-soft border-warning/20 text-warning",
    danger: "bg-danger-soft border-danger/20 text-danger",
    success: "bg-success-soft border-success/20 text-success",
    plum: "bg-secondary border-plum/15 text-plum",
  }[tone];
  return (
    <div className={cn("flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm", cls)}>
      {icon ? <span className="mt-0.5 shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icon}</span> : null}
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

// ── JobStreet ad status ────────────────────────────────────────────────────
const AD_LABEL: Record<JobStreetAd["status"], string> = {
  generating: "JobStreet ad generating",
  "awaiting-approval": "JobStreet ad awaiting approval",
  submitting: "JobStreet ad submitting",
  "in-review": "JobStreet ad in SEEK review",
  live: "JobStreet ad live",
  expired: "JobStreet ad expired",
  deleted: "JobStreet ad deleted",
};
const AD_TONE: Record<JobStreetAd["status"], Tone> = {
  generating: "neutral",
  "awaiting-approval": "warning",
  submitting: "info",
  "in-review": "info",
  live: "success",
  expired: "neutral",
  deleted: "danger",
};

export function AdStatusBadge({ ad }: { ad: Pick<JobStreetAd, "status"> }) {
  const spin =
    ad.status === "generating" || ad.status === "submitting" || ad.status === "in-review";
  if (spin || ad.status === "live")
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium",
          ad.status === "live"
            ? "border-success/15 bg-success-soft text-success"
            : ad.status === "generating"
              ? "border-border bg-muted text-muted-foreground"
              : "border-info/15 bg-info-soft text-info",
        )}
      >
        {ad.status === "live" ? (
          <Check className="h-3 w-3" />
        ) : (
          <Loader2 className="h-3 w-3 animate-spin" />
        )}
        {AD_LABEL[ad.status]}
      </span>
    );
  return <StatusBadge tone={AD_TONE[ad.status]}>{AD_LABEL[ad.status]}</StatusBadge>;
}

// ── Card status line ───────────────────────────────────────────────────────
export function currentScore(c: Pick<Candidate, "cvMatch">): number | null {
  return c.cvMatch?.score ?? null;
}

/** Where the candidate is right now, in one line for the card. */
export function cardStatus(c: Candidate): { text: string; spinning?: boolean } | null {
  if (c.excluded) return null;
  switch (c.stage) {
    case "sourced":
      if (c.analyzing)
        return { text: "AI is reading the CV and scoring the match…", spinning: true };
      if (!c.cv) return { text: "No CV on file, email sent, waiting for a reply" };
      return c.cvMatch
        ? { text: `Match score ${c.cvMatch.score}/100, awaiting manual review` }
        : { text: "CV not analyzed yet, awaiting manual review" };
    case "shortlisted":
      if (!c.intake || c.intake.status === "sending")
        return c.source === "database"
          ? { text: "AI is sending the invitation to apply…", spinning: true }
          : {
              text: "AI is sending the welcome message and requesting the assessment…",
              spinning: true,
            };
      if (c.source === "database")
        return c.intake.openedAt
          ? { text: "Candidate is filling in their application…", spinning: true }
          : { text: "Invitation sent, waiting for the candidate to apply…", spinning: true };
      return c.intake.openedAt
        ? { text: "Candidate is filling in the intake form…", spinning: true }
        : { text: "Waiting for the candidate to fill in the intake form…", spinning: true };
    case "assessment":
      return c.assessment?.status === "in-progress"
        ? { text: "Candidate is working on the assessment…", spinning: true }
        : { text: "Waiting for the candidate to start the assessment…", spinning: true };
    case "assessment-review":
      return { text: "Awaiting review by HR" };
    case "interview-scheduled": {
      const iv = c.interview;
      if (!iv) return { text: "Awaiting interview invite from HR" };
      if (iv.status === "scheduled") return { text: `Booked for ${fmtDateTime(iv.startsAt)}` };
      if (iv.status === "reschedule-requested")
        return { text: "Finding a new slot…", spinning: true };
      return { text: "Waiting for the candidate to book a slot…", spinning: true };
    }
    case "interviewed":
      return c.interview?.review
        ? { text: "Awaiting HR decision" }
        : { text: "Waiting for the AI interview review…", spinning: true };
    case "offer":
      if (c.offer?.status === "generating")
        return { text: "AI is drafting the offer letter…", spinning: true };
      if (c.offer?.status === "sent")
        return { text: "Offer sent, awaiting candidate confirmation" };
      return { text: "Awaiting HR review" };
    case "onboarding": {
      const ob = c.onboarding;
      if (!ob?.formSent) return { text: "Sending the onboarding form…", spinning: true };
      if (!ob.profileCreated || !ob.assetsDone) {
        const left = [
          !ob.profileCreated ? "create employee profile" : null,
          !ob.assetsDone ? "hand over assets" : null,
        ].filter(Boolean);
        return { text: `Waiting on HR: ${left.join(", ")}` };
      }
      if (!ob.welcomeSent) return { text: "Sending welcome message…", spinning: true };
      return { text: "Onboarding complete" };
    }
  }
}

export const SCORE_SORTED: Set<Stage> = new Set([
  "sourced",
  "shortlisted",
  "assessment",
  "assessment-review",
]);

export function scoreTone(score: number) {
  return score >= SHORTLIST_THRESHOLD
    ? "text-success"
    : score >= 50
      ? "text-warning"
      : "text-danger";
}

export function scoreBar(score: number) {
  return score >= SHORTLIST_THRESHOLD ? "bg-success" : score >= 50 ? "bg-warning" : "bg-danger";
}

/** Plays a recorded answer: a blob from this browser, or a stored file. */
export function AnswerVideo({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(url.startsWith("blob:") ? url : null);
  useEffect(() => {
    if (url.startsWith("blob:")) {
      setSrc(url);
      return;
    }
    let live = true;
    void resolveMockFileUrl(url).then((u) => {
      if (live) setSrc(u);
    });
    return () => {
      live = false;
    };
  }, [url]);
  if (!src)
    return (
      <div className="flex aspect-video items-center justify-center rounded-lg bg-plum-900 text-xs text-white/70">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading video
      </div>
    );
  return (
    <video
      key={src}
      src={src}
      controls
      autoPlay
      playsInline
      onLoadedMetadata={(e) => fixWebmDuration(e.currentTarget)}
      className="w-full rounded-lg border bg-black"
    />
  );
}

/** Chrome's MediaRecorder output reports no duration until scanned to the end. */
export function fixWebmDuration(video: HTMLVideoElement) {
  if (Number.isFinite(video.duration) && video.duration > 0) return;
  const onChange = () => {
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    video.removeEventListener("durationchange", onChange);
    video.currentTime = 0;
  };
  video.addEventListener("durationchange", onChange);
  video.currentTime = 1e101;
}

/** Opens a stored file path (CV, offer letter, document) in a new tab. */
export function FileLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const cls = cn(
    "inline-flex min-w-0 items-center gap-1.5 text-primary hover:underline",
    className,
  );
  if (href.startsWith("blob:"))
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls}>
        {children}
      </a>
    );
  return (
    <a href={href} className={cls}>
      {children}
    </a>
  );
}
