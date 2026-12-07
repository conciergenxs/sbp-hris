import { Check, Send, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { positionOf } from "@/lib/api/app";
import { employeeById } from "@/mocks/data/employees";
import type { InboxItem } from "@/mocks/inbox";
import { Avatar } from "@/components/mobile";

type Node = {
  key: string;
  personId: string;
  state: "submitted" | "approved" | "rejected" | "waiting" | "next" | "cancelled";
  at?: string;
  note?: string;
};

/**
 * The approval chain as a vertical timeline: who submitted, each approver
 * with their decision, time and note, the live waiting step and the steps
 * still to come. `me` labels the signed-in person as "Anda".
 */
export function ApprovalTimeline({ item, me }: { item: InboxItem; me: string }) {
  const { t } = useT();
  const f = useFmt();
  const firstWaiting = item.steps.findIndex((s) => s.status === "waiting");
  const nodes: Node[] = [
    { key: "sub", personId: item.employeeId, state: "submitted", at: item.submittedAt },
    ...item.steps.map((s, i): Node => {
      if (s.status === "approved" || s.status === "rejected")
        return {
          key: `s${i}`,
          personId: s.approverId,
          state: s.status,
          at: s.actedAt,
          note: s.note,
        };
      if (item.status === "cancelled")
        return { key: `s${i}`, personId: s.approverId, state: "cancelled" };
      if (item.status === "pending" && i === firstWaiting)
        return { key: `s${i}`, personId: s.approverId, state: "waiting" };
      return { key: `s${i}`, personId: s.approverId, state: "next" };
    }),
  ];
  // After a rejection the later steps never happen: drop them.
  const cut = nodes.findIndex((n) => n.state === "rejected");
  const shown = cut >= 0 ? nodes.slice(0, cut + 1) : nodes;

  return (
    <ol className="relative">
      {shown.map((n, i) => {
        const p = employeeById(n.personId);
        if (!p) return null;
        const last = i === shown.length - 1;
        const label =
          n.state === "submitted"
            ? t("req.submitted")
            : n.state === "approved"
              ? t("req.approved")
              : n.state === "rejected"
                ? t("req.rejected")
                : n.state === "waiting"
                  ? t("req.waiting")
                  : n.state === "cancelled"
                    ? t("inbox.step.cancelled")
                    : t("req.next");
        return (
          <li key={n.key} className="relative flex gap-3.5 pb-5 last:pb-0">
            {!last && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-12 bottom-1 left-[21px] w-[2px] rounded-full",
                  n.state === "approved" || n.state === "submitted"
                    ? "bg-app-success/30"
                    : "bg-app-line",
                )}
              />
            )}
            <span className="relative h-11 w-11 shrink-0">
              <Avatar
                employee={p}
                size={44}
                className={cn(
                  (n.state === "next" || n.state === "cancelled") && "opacity-45 grayscale",
                )}
              />
              <StateBadge state={n.state} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="flex items-baseline gap-2">
                <span
                  className={cn(
                    "truncate text-[16px] leading-[22px] font-semibold",
                    n.state === "next" || n.state === "cancelled"
                      ? "text-app-ink-3"
                      : "text-app-ink",
                  )}
                >
                  {p.id === me ? t("req.you") : p.fullName}
                </span>
                {n.at && (
                  <span className="ml-auto shrink-0 text-app-footnote text-app-ink-3 tabular-nums">
                    {f.dayMonth(n.at)}, {f.time(n.at)}
                  </span>
                )}
              </p>
              <p
                className={cn(
                  "mt-0.5 truncate text-app-subhead",
                  n.state === "rejected"
                    ? "font-semibold text-app-danger"
                    : n.state === "approved"
                      ? "font-semibold text-app-success"
                      : n.state === "waiting"
                        ? "font-semibold text-app-warning"
                        : "text-app-ink-2",
                )}
              >
                {label}
                {n.state !== "submitted" &&
                  n.state !== "approved" &&
                  n.state !== "rejected" &&
                  p.id !== me && (
                    <span className="font-normal text-app-ink-3">, {positionOf(p)}</span>
                  )}
              </p>
              {n.note && (
                <p
                  className={cn(
                    "mt-2 rounded-[16px] rounded-tl-[6px] px-3.5 py-2.5 text-app-callout",
                    n.state === "rejected"
                      ? "bg-app-danger-tint text-app-ink"
                      : "bg-app-sunken text-app-ink",
                  )}
                >
                  {n.note}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function StateBadge({ state }: { state: Node["state"] }) {
  const base =
    "absolute -right-1 -bottom-1 flex h-[20px] w-[20px] items-center justify-center rounded-full ring-[2.5px] ring-app-surface";
  if (state === "approved")
    return (
      <span className={cn(base, "bg-app-success text-white")}>
        <Check size={12} strokeWidth={3.2} />
      </span>
    );
  if (state === "rejected")
    return (
      <span className={cn(base, "bg-app-danger text-white")}>
        <X size={12} strokeWidth={3.2} />
      </span>
    );
  if (state === "submitted")
    return (
      <span className={cn(base, "bg-app-plum text-white")}>
        <Send size={10} strokeWidth={2.6} />
      </span>
    );
  if (state === "waiting")
    return (
      <span className={cn(base, "bg-app-warning-tint")}>
        <span className="relative flex h-2 w-2">
          <span className="absolute inset-0 animate-app-live rounded-full bg-app-warning" />
          <span className="h-2 w-2 rounded-full bg-app-warning" />
        </span>
      </span>
    );
  return null;
}
