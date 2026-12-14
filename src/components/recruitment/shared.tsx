import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Database, FileUp, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { resolveMockFileUrl } from "@/mocks/files";
import {
  onRecruitmentEvent,
  SHORTLIST_THRESHOLD,
  SOURCE_LABEL,
  type Candidate,
  type JobStreetAd,
  type SocialPost,
  type Source,
  type Stage,
} from "@/lib/api/recruitment";
import { titleNode } from "@/lib/title-case";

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

export function LinkedInMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-[#0a66c2] text-[9px] font-black lowercase leading-none text-white",
        className,
      )}
      aria-hidden
    >
      in
    </span>
  );
}

export function ThreadsMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-foreground text-[10px] font-bold leading-none text-background",
        className,
      )}
      aria-hidden
    >
      @
    </span>
  );
}

export function EcommurzMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-foreground/30 bg-muted text-[9px] font-black leading-none text-foreground",
        className,
      )}
      aria-hidden
    >
      e
    </span>
  );
}

export function SourceIcon({ source, className }: { source: Source; className?: string }) {
  if (source === "threads")
    return <ThreadsMark className={cn("h-3.5 w-3.5 text-[8px]", className)} />;
  if (source === "ecommurz")
    return <EcommurzMark className={cn("h-3.5 w-3.5 text-[8px]", className)} />;
  if (source === "jobstreet")
    return <JobStreetMark className={cn("h-3.5 w-3.5 text-[8px]", className)} />;
  if (source === "linkedin")
    return <LinkedInMark className={cn("h-3.5 w-3.5 text-[7px]", className)} />;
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
      <span className="shrink-0 text-muted-foreground">{titleNode(label)}</span>
      <span className="min-w-0 break-words text-right text-foreground">{value}</span>
    </div>
  );
}

/** A section inside the candidate dialog: a title row, then content. Sections are divided by lines, not boxed. */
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
    <section className={cn("space-y-3 border-t pt-5 first:border-t-0 first:pt-0", className)}>
      {title || actions ? (
        <div className="flex min-h-6 items-center justify-between gap-3">
          {title ? <h3 className="text-[16px] font-semibold">{titleNode(title)}</h3> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** The decision row at the end of a tab: what HR is deciding on the left, the buttons on the right. */
/** STICKY_BAR pins a block to the bottom of the candidate dialog's scrolling body. */
export const STICKY_BAR = "sticky bottom-0 z-10 -mx-6 -mb-6 border-t bg-background px-6 py-4";

/**
 * The decision row of a stage. It sits at the bottom of the dialog and stays in view
 * while the content above scrolls, so the next step is always one click away.
 */
export function ActionBar({ prompt, children }: { prompt?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={cn(
        STICKY_BAR,
        "!mt-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
      )}
    >
      {prompt ? (
        <p className="min-w-0 text-sm text-muted-foreground">{prompt}</p>
      ) : (
        <span className="hidden sm:block" />
      )}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{children}</div>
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
    neutral: "bg-muted/60 text-muted-foreground",
    warning: "bg-warning-soft text-warning",
    danger: "bg-danger-soft text-danger",
    success: "bg-success-soft text-success",
    plum: "bg-secondary text-plum",
  }[tone];
  return (
    <div className={cn("flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm", cls)}>
      {icon ? <span className="mt-0.5 shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icon}</span> : null}
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

// ── JobStreet and LinkedIn post status ──────────────────────────────────
const AD_LABEL: Record<JobStreetAd["status"], string> = {
  draft: "JobStreet post draft ready",
  submitting: "JobStreet post submitting",
  "in-review": "JobStreet post in review",
  live: "JobStreet post live",
  expired: "JobStreet post expired",
  deleted: "JobStreet post deleted",
};
const AD_TONE: Record<JobStreetAd["status"], Tone> = {
  draft: "warning",
  submitting: "info",
  "in-review": "info",
  live: "success",
  expired: "neutral",
  deleted: "danger",
};

function BusyBadge({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium leading-4",
        muted ? "bg-muted text-muted-foreground" : "bg-info-soft text-info",
      )}
    >
      <Loader2 className="h-3 w-3 animate-spin" />
      {children}
    </span>
  );
}

export function AdStatusBadge({ ad }: { ad: Pick<JobStreetAd, "status"> }) {
  if (ad.status === "submitting" || ad.status === "in-review")
    return <BusyBadge>{AD_LABEL[ad.status]}</BusyBadge>;
  return <StatusBadge tone={AD_TONE[ad.status]}>{AD_LABEL[ad.status]}</StatusBadge>;
}

const POST_STATE: Record<SocialPost["status"], string> = {
  generating: "generating",
  "awaiting-approval": "awaiting approval",
  live: "live",
  deleted: "deleted",
};
const POST_TONE: Record<SocialPost["status"], Tone> = {
  generating: "neutral",
  "awaiting-approval": "warning",
  live: "success",
  deleted: "danger",
};

export function PostStatusBadge({
  post,
  platform,
}: {
  post: Pick<SocialPost, "status">;
  platform: "linkedin" | "threads";
}) {
  const text = `${platform === "linkedin" ? "LinkedIn" : "Threads"} post ${POST_STATE[post.status]}`;
  if (post.status === "generating") return <BusyBadge muted>{text}</BusyBadge>;
  return <StatusBadge tone={POST_TONE[post.status]}>{text}</StatusBadge>;
}

// ── Card status line ───────────────────────────────────────────────────────
export function currentScore(c: Pick<Candidate, "cvMatch">): number | null {
  return c.cvMatch?.score ?? null;
}

export { cardStatus, needsHr, type CardStatus } from "@/lib/api/recruitment-status";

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
