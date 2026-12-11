/**
 * Status chips for the finance records, whose statuses go beyond the
 * Inbox's four (Dibayar, Dicairkan, Selesai, Berjalan, Lunas…). Vocabulary
 * and colours follow 08-mobile-app.md §4.0.
 */
import { Banknote, Check, CheckCheck, Clock3, Hourglass, X } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { StatusPill, LiveStatus, type StatusTone } from "@/components/mobile/status-pill";
import type { InboxStep } from "@/mocks/inbox";
import type { ClaimState } from "@/lib/api/app-requests";

type ReStatus = "Pending" | "Approved" | "Paid" | "Rejected" | "Cancelled";
type CaStatus = "Pending" | "Approved" | "Disbursed" | "Settled" | "Rejected" | "Cancelled";
type LnStatus = "Pending" | "Active" | "Paid off" | "Rejected" | "Terminated";

const TONE: Record<string, StatusTone> = {
  Pending: "pending",
  Approved: "success",
  Paid: "neutral",
  Rejected: "danger",
  Cancelled: "neutral",
  Disbursed: "info",
  Settled: "neutral",
  Active: "plum",
  "Paid off": "success",
  Terminated: "neutral",
};

const ICON = {
  Pending: Clock3,
  Approved: Check,
  Paid: CheckCheck,
  Rejected: X,
  Cancelled: X,
  Disbursed: Banknote,
  Settled: CheckCheck,
  Active: Hourglass,
  "Paid off": CheckCheck,
  Terminated: X,
} as const;

const KEY: Record<string, string> = {
  Pending: "status.pending",
  Approved: "status.approved",
  Paid: "req.st.paid",
  Rejected: "status.rejected",
  Cancelled: "status.cancelled",
  Disbursed: "req.st.disbursed",
  Settled: "req.st.settled",
  Active: "req.st.active",
  "Paid off": "req.st.paidOff",
  Terminated: "req.st.terminated",
};

export function FinanceStatusPill({
  status,
  className,
}: {
  status: ReStatus | CaStatus | LnStatus;
  className?: string;
}) {
  const { t } = useT();
  return (
    <StatusPill
      tone={TONE[status]}
      live={status === "Pending"}
      icon={ICON[status]}
      className={className}
    >
      {t(KEY[status]!)}
    </StatusPill>
  );
}

/** The row "meta" line: who it waits on, or the outcome in plain words. */
export function RowStatus({
  status,
  steps,
  label,
  pill,
}: {
  status: string;
  steps: InboxStep[];
  /** Overrides the text for non-pending states. */
  label?: string;
  /** A coloured chip instead of plain text (request histories). */
  pill?: boolean;
}) {
  const { t } = useT();
  if (pill) {
    const s = status.charAt(0).toUpperCase() + status.slice(1);
    return (
      <StatusPill
        tone={s === "Paid" ? "info" : (TONE[s] ?? "neutral")}
        live={s === "Pending"}
        icon={ICON[s as keyof typeof ICON]}
        className="h-6 px-2 text-[12.5px]"
      >
        {label ?? t(KEY[s] ?? `status.${status}`)}
      </StatusPill>
    );
  }
  if (status === "Pending" || status === "pending") {
    return <LiveStatus>{t("status.pending")}</LiveStatus>;
  }
  const tone =
    status === "Rejected" || status === "rejected"
      ? "danger"
      : status === "Cancelled" || status === "cancelled" || status === "Terminated"
        ? "neutral"
        : "success";
  const text = label ?? t(KEY[status] ?? `status.${status}`);
  return (
    <span
      className={
        tone === "danger"
          ? "text-app-danger"
          : tone === "neutral"
            ? "text-app-ink-3"
            : "text-app-ink-2"
      }
    >
      {text}
    </span>
  );
}

const CLAIM_TONE: Record<ClaimState, StatusTone> = {
  unclaimed: "plum",
  upcoming: "neutral",
  claimed: "pending",
  approved: "success",
  declined: "neutral",
};

/** Claim state of an assigned overtime (Belum diklaim, Diklaim…). */
export function ClaimPill({ state }: { state: ClaimState }) {
  const { t } = useT();
  return (
    <StatusPill tone={CLAIM_TONE[state]} live={state === "claimed"}>
      {t(`ot.claim.${state}`)}
    </StatusPill>
  );
}
