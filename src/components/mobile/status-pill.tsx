import type { ReactNode } from "react";
import { Check, Clock3, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import type { InboxStatus } from "@/mocks/inbox";

export type StatusTone = "pending" | "success" | "danger" | "neutral" | "info" | "plum";

const TONES: Record<StatusTone, string> = {
  pending: "bg-app-warning-tint text-app-warning",
  success: "bg-app-success-tint text-app-success",
  danger: "bg-app-danger-tint text-app-danger",
  neutral: "bg-app-sunken text-app-ink-2",
  info: "bg-app-info-tint text-app-info",
  plum: "bg-app-plum-tint text-app-plum",
};

/**
 * Small borderless status chip. `live` adds the pulsing dot (only for
 * states that are still moving, e.g. waiting for approval). Never rely on
 * colour alone: the label always says the state.
 */
export function StatusPill({
  tone = "neutral",
  live,
  icon: Icon,
  children,
  className,
}: {
  tone?: StatusTone;
  live?: boolean;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 max-w-full shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {live && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inset-0 animate-app-live rounded-full bg-current" />
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
        </span>
      )}
      {Icon && !live && <Icon size={14} strokeWidth={2.4} />}
      <span className="truncate">{children}</span>
    </span>
  );
}

const STATUS_META: Record<InboxStatus, { tone: StatusTone; icon: LucideIcon; key: string }> = {
  pending: { tone: "pending", icon: Clock3, key: "status.pending" },
  approved: { tone: "success", icon: Check, key: "status.approved" },
  rejected: { tone: "danger", icon: X, key: "status.rejected" },
  cancelled: { tone: "neutral", icon: X, key: "status.cancelled" },
};

/** StatusPill for request statuses, translated ("Menunggu", "Disetujui"…). */
export function RequestStatusPill({
  status,
  label,
  className,
}: {
  status: InboxStatus;
  /** Override the label, e.g. "Menunggu Hendra". */
  label?: string;
  className?: string;
}) {
  const { t } = useT();
  const m = STATUS_META[status];
  return (
    <StatusPill tone={m.tone} live={status === "pending"} icon={m.icon} className={className}>
      {label ?? t(m.key)}
    </StatusPill>
  );
}

/** Inline "live" status text for list rows: a pulsing dot and a short line. */
export function LiveStatus({
  tone = "pending",
  children,
}: {
  tone?: "pending" | "success" | "danger" | "neutral";
  children: ReactNode;
}) {
  const color = {
    pending: "text-app-warning",
    success: "text-app-success",
    danger: "text-app-danger",
    neutral: "text-app-ink-2",
  }[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5", color)}>
      <span className="relative flex h-1.5 w-1.5 shrink-0">
        {tone === "pending" && (
          <span className="absolute inset-0 animate-app-live rounded-full bg-current" />
        )}
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
      </span>
      <span className="truncate">{children}</span>
    </span>
  );
}
