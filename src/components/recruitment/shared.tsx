import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  Archive,
  Briefcase,
  FileUp,
  Footprints,
  Globe,
  Loader2,
  Sparkles,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtRelative } from "@/lib/format";
import { useSession } from "@/lib/session";
import { invalidate } from "@/lib/use-api";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { branchById, entityById } from "@/mocks/data/company";
import {
  onRecruitmentEvent,
  STAGE_LABEL,
  type CandidateSource,
  type Channel,
  type JobStatus,
  type JobStreetPosting,
  type RecruitScope,
  type Stage,
} from "@/lib/api/recruitment";

/** The company switcher and a manager's scope, as a recruitment query scope. */
export function useRecruitScope(): RecruitScope {
  const s = useSession();
  return useMemo(
    () => ({ entityIds: s.entityIdsInView, managerId: s.teamIds ? s.employee.id : null }),
    [s.entityIdsInView, s.teamIds, s.employee.id],
  );
}

export const scopeKey = (s: RecruitScope) => `${s.entityIds.join(",")}|${s.managerId ?? ""}`;

/** Background recruitment events (JobStreet imports, bookings, signatures) as toasts. */
export function useRecruitmentLive() {
  useEffect(
    () =>
      onRecruitmentEvent((e) => {
        invalidate();
        if (e.tone === "info") toast(e.title, { description: e.description });
        else toast.success(e.title, { description: e.description });
      }),
    [],
  );
}

/** Reveals text progressively, like a model streaming its answer. */
export function useStreamingText(text: string | null, speed = 14) {
  const [shown, setShown] = useState("");
  const [done, setDone] = useState(true);
  const ref = useRef<number | null>(null);
  useEffect(() => {
    if (ref.current) window.clearInterval(ref.current);
    if (!text) {
      setShown("");
      setDone(true);
      return;
    }
    setDone(false);
    let i = 0;
    ref.current = window.setInterval(() => {
      i += speed;
      if (i >= text.length) {
        setShown(text);
        setDone(true);
        if (ref.current) window.clearInterval(ref.current);
      } else setShown(text.slice(0, i));
    }, 16);
    return () => {
      if (ref.current) window.clearInterval(ref.current);
    };
  }, [text, speed]);
  return { shown, done };
}

export function scoreTone(score: number): { text: string; bg: string; ring: string } {
  if (score >= 80) return { text: "text-success", bg: "bg-success-soft", ring: "stroke-success" };
  if (score >= 65) return { text: "text-info", bg: "bg-info-soft", ring: "stroke-info" };
  if (score >= 50) return { text: "text-warning", bg: "bg-warning-soft", ring: "stroke-warning" };
  return { text: "text-danger", bg: "bg-danger-soft", ring: "stroke-danger" };
}

/** Compact AI match score pill. */
export function ScoreBadge({
  score,
  pending,
  className,
}: {
  score: number;
  pending?: boolean;
  className?: string;
}) {
  if (pending)
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground",
          className,
        )}
      >
        <Loader2 className="h-3 w-3 animate-spin" /> Screening
      </span>
    );
  const t = scoreTone(score);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular",
        t.bg,
        t.text,
        className,
      )}
      title="AI match score"
    >
      <Sparkles className="h-3 w-3" />
      {score}
    </span>
  );
}

/** Circular AI score gauge for detail views. */
export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const t = scoreTone(score);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className="stroke-muted"
          strokeWidth={6}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className={t.ring}
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
          style={{ transition: "stroke-dashoffset 600ms ease-out" }}
        />
      </svg>
      <div
        className={cn(
          "absolute inset-0 flex items-center justify-center text-lg font-bold tabular",
          t.text,
        )}
      >
        {score}
      </div>
    </div>
  );
}

export const SOURCE_LABEL: Record<CandidateSource, string> = {
  jobstreet: "JobStreet",
  "career-page": "Career page",
  referral: "Referral",
  "talent-pool": "Talent pool",
  "walk-in": "Walk-in",
  import: "CSV import",
};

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

const SOURCE_ICON: Record<CandidateSource, ReactNode> = {
  jobstreet: <JobStreetMark className="h-3.5 w-3.5 text-[8px]" />,
  "career-page": <Globe className="h-3.5 w-3.5 text-plum" />,
  referral: <Users className="h-3.5 w-3.5 text-primary" />,
  "talent-pool": <Archive className="h-3.5 w-3.5 text-amber" />,
  "walk-in": <Footprints className="h-3.5 w-3.5 text-muted-foreground" />,
  import: <FileUp className="h-3.5 w-3.5 text-plum" />,
};

export function SourceBadge({ source, compact }: { source: CandidateSource; compact?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground"
      title={`Source: ${SOURCE_LABEL[source]}`}
    >
      {SOURCE_ICON[source]}
      {compact ? null : SOURCE_LABEL[source]}
    </span>
  );
}

export const STAGE_TONE: Record<Stage, Tone> = {
  sourced: "neutral",
  shortlisted: "plum",
  assessment: "info",
  "assessment-review": "warning",
  "interview-scheduled": "info",
  interviewed: "plum",
  offer: "brand",
  onboarding: "success",
  rejected: "danger",
  withdrawn: "neutral",
};

export function StageBadge({ stage }: { stage: Stage | "talent-pool" }) {
  if (stage === "talent-pool")
    return (
      <StatusBadge tone="neutral" className="border-amber/30 bg-amber-soft text-plum-700">
        Talent pool
      </StatusBadge>
    );
  return <StatusBadge tone={STAGE_TONE[stage]}>{STAGE_LABEL[stage]}</StatusBadge>;
}

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  draft: "Draft",
  open: "Open",
  "on-hold": "On hold",
  closed: "Closed",
};
const JOB_STATUS_TONE: Record<JobStatus, Tone> = {
  draft: "neutral",
  open: "success",
  "on-hold": "warning",
  closed: "neutral",
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return <StatusBadge tone={JOB_STATUS_TONE[status]}>{JOB_STATUS_LABEL[status]}</StatusBadge>;
}

export function jobStreetLabel(p: JobStreetPosting): { label: string; tone: Tone } {
  if (p.status === "submitting") return { label: "Submitting", tone: "info" };
  if (p.status === "pending-review") return { label: "Pending review", tone: "warning" };
  if (p.status === "removed") return { label: "Removed", tone: "neutral" };
  if (p.status === "expired") return { label: "Expired", tone: "neutral" };
  const left = p.expiresAt
    ? Math.ceil((new Date(p.expiresAt).getTime() - Date.now()) / 86_400_000)
    : 30;
  if (left <= 5)
    return { label: `Expires in ${left} day${left === 1 ? "" : "s"}`, tone: "warning" };
  return { label: "Live", tone: "success" };
}

export function JobStreetStatus({
  posting,
  withMark = true,
}: {
  posting: JobStreetPosting | null;
  withMark?: boolean;
}) {
  if (!posting) return <span className="text-xs text-muted-foreground">Not posted</span>;
  const { label, tone } = jobStreetLabel(posting);
  return (
    <span className="inline-flex items-center gap-1.5">
      {withMark ? <JobStreetMark /> : null}
      {posting.status === "submitting" || posting.status === "pending-review" ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-warning/15 bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
          <Loader2 className="h-3 w-3 animate-spin" />
          {label}
        </span>
      ) : (
        <StatusBadge tone={tone}>{label}</StatusBadge>
      )}
    </span>
  );
}

export const CHANNEL_LABEL: Record<Channel, string> = {
  jobstreet: "JobStreet",
  "career-page": "Career page",
  referral: "Referral",
};

export function ChannelChips({ channels }: { channels: Channel[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {channels.map((c) => (
        <span
          key={c}
          className="inline-flex items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
        >
          {c === "jobstreet" ? (
            <JobStreetMark className="h-3 w-3 text-[7px]" />
          ) : c === "career-page" ? (
            <Globe className="h-3 w-3" />
          ) : (
            <Users className="h-3 w-3" />
          )}
          {CHANNEL_LABEL[c]}
        </span>
      ))}
    </div>
  );
}

/** Small "AI" marker for AI-produced content. */
export function AiLabel({
  children = "AI",
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-plum",
        className,
      )}
    >
      <Sparkles className="h-3 w-3" />
      {children}
    </span>
  );
}

/** Animated placeholder lines while the AI works, with a status line. */
export function AiThinking({ steps, className }: { steps: string[]; className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setI((x) => Math.min(steps.length - 1, x + 1)), 650);
    return () => window.clearInterval(t);
  }, [steps.length]);
  return (
    <div className={cn("rounded-xl border border-plum/15 bg-secondary/40 p-4", className)}>
      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-plum">
        <Sparkles className="h-4 w-4 animate-pulse" />
        {steps[i]}
      </div>
      <div className="space-y-2">
        {[92, 78, 85, 60].map((w, k) => (
          <div
            key={k}
            className="h-2.5 animate-pulse rounded-full bg-plum/10"
            style={{ width: `${w}%`, animationDelay: `${k * 120}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

export function siteLabel(branchId: string) {
  return branchById(branchId)?.name ?? "";
}
export function companyLabel(entityId: string) {
  return entityById(entityId)?.shortName ?? "";
}
export function companyCode(entityId: string) {
  return entityById(entityId)?.code ?? "";
}

export function fmtSlot(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function daysLeft(iso: string | null) {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

/** Converts a local datetime-input value to ISO and back. */
export function toLocalInput(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function fromLocalInput(v: string) {
  return new Date(v).toISOString();
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="mt-1 text-xs text-danger">{children}</p>;
}

/** fmtRelative for use mid-sentence: "2 hours ago", "yesterday", "on 19 Nov 2026". */
export function relLower(v: string | Date) {
  const r = fmtRelative(v);
  if (!r.includes("ago") && /^\d/.test(r)) return `on ${r}`;
  return r.charAt(0).toLowerCase() + r.slice(1);
}

/** A stage name for use mid-sentence, keeping acronyms: "HR interview", "AI screening", "offer". */
export function stageLower(s: Stage) {
  const l = STAGE_LABEL[s];
  return /^[A-Z]{2}/.test(l) ? l : l.charAt(0).toLowerCase() + l.slice(1);
}
