import type { ReactNode } from "react";
import { Ban, Check, Clock, Send, X } from "lucide-react";
import { PersonAvatar } from "@/components/app/person";
import { employeeById } from "@/mocks/data/employees";
import { positionName } from "@/mocks/employees/labels";
import type { InboxStep } from "@/lib/api/inbox";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Vertical approval timeline, newest at the top: the steps still to come,
 * the one waiting now (it stands out), the decisions made, and the
 * submission at the bottom.
 */
export function ApprovalSteps({
  steps,
  submittedAt,
  submittedById,
  me,
}: {
  steps: InboxStep[];
  submittedAt?: string;
  submittedById?: string;
  /** Marks the viewer's own step ("You"). */
  me?: string;
}) {
  const submitter = employeeById(submittedById);
  const current = steps.findIndex((s) => s.status === "waiting" || s.status === "pending");
  const rows: {
    key: string;
    tone: "done" | "now" | "next" | "bad" | "off";
    icon: ReactNode;
    title: ReactNode;
    meta: ReactNode;
    note?: string;
  }[] = [];
  if (submittedAt)
    rows.push({
      key: "submitted",
      tone: "done",
      icon: <Send className="h-3.5 w-3.5" />,
      title: <>Submitted{submitter ? ` by ${submitter.fullName}` : ""}</>,
      meta: fmtDateTime(submittedAt),
    });
  steps.forEach((s, i) => {
    const a = employeeById(s.approverId);
    const isNow = i === current;
    const tone =
      s.status === "approved"
        ? "done"
        : s.status === "rejected"
          ? "bad"
          : s.status === "cancelled"
            ? "off"
            : isNow
              ? "now"
              : "next";
    rows.push({
      key: `${i}`,
      tone,
      icon:
        s.status === "approved" ? (
          <Check className="h-3.5 w-3.5" />
        ) : s.status === "rejected" ? (
          <X className="h-3.5 w-3.5" />
        ) : s.status === "cancelled" ? (
          <Ban className="h-3.5 w-3.5" />
        ) : isNow ? (
          <Clock className="h-3.5 w-3.5" />
        ) : (
          <span className="text-[11px] font-semibold tabular">{i + 1}</span>
        ),
      title: (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {a ? <PersonAvatar id={a.id} name={a.fullName} hue={a.avatarHue} size={20} /> : null}
          <span className="font-medium">{a?.fullName ?? "Approver"}</span>
          {me && s.approverId === me ? (
            <span className="rounded bg-magenta-soft px-1.5 text-[11px] font-semibold text-primary">
              You
            </span>
          ) : null}
          <span className="text-[13px] text-muted-foreground">
            {a ? positionName(a.positionId) : ""}
          </span>
        </span>
      ),
      meta:
        s.status === "approved"
          ? `Approved, ${fmtDateTime(s.actedAt)}`
          : s.status === "rejected"
            ? `Rejected, ${fmtDateTime(s.actedAt)}`
            : s.status === "cancelled"
              ? "Cancelled"
              : isNow
                ? "Waiting for their decision"
                : `Next, after step ${i}`,
      note: s.note,
    });
  });
  const ordered = [...rows].reverse();
  return (
    <ol>
      {ordered.map((r, i) => (
        <li key={r.key} className="relative flex gap-3 pb-5 last:pb-0">
          {i < ordered.length - 1 ? (
            <span
              aria-hidden
              className={cn(
                "absolute left-[13px] top-8 bottom-1 w-px",
                r.tone === "done" ? "bg-success/40" : "bg-border",
              )}
            />
          ) : null}
          <span
            className={cn(
              "relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
              r.tone === "done" && "bg-success-soft text-success",
              r.tone === "now" && "bg-warning-soft text-warning ring-4 ring-warning-soft/60",
              r.tone === "next" && "border bg-card text-muted-foreground",
              r.tone === "bad" && "bg-danger-soft text-danger",
              r.tone === "off" && "bg-muted text-muted-foreground",
            )}
          >
            {r.icon}
          </span>
          <div className={cn("min-w-0 flex-1 pt-0.5 text-sm", r.tone === "next" && "opacity-70")}>
            <div>{r.title}</div>
            <p
              className={cn(
                "mt-0.5 text-[13px]",
                r.tone === "now" ? "font-medium text-warning" : "text-muted-foreground",
              )}
            >
              {r.meta}
            </p>
            {r.note ? (
              <p className="mt-1.5 rounded-md bg-muted/60 px-2.5 py-1.5 text-[13px] text-foreground">
                {r.note}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Whether `userId` can act on the current step (or is a Super Admin acting on behalf). */
export function canActOn(steps: InboxStep[], userId: string, superAdmin: boolean) {
  const current = steps.find((s) => s.status === "waiting");
  return !!current && (current.approverId === userId || superAdmin);
}
