import { Check, Clock, X, Ban } from "lucide-react";
import { PersonAvatar } from "@/components/app/person";
import { employeeById } from "@/mocks/data/employees";
import { positionName } from "@/mocks/employees/labels";
import type { InboxStep } from "@/lib/api/inbox";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Vertical approval timeline for a request. */
export function ApprovalSteps({
  steps,
  submittedAt,
  submittedById,
}: {
  steps: InboxStep[];
  submittedAt?: string;
  submittedById?: string;
}) {
  const submitter = employeeById(submittedById);
  return (
    <ol className="grid gap-3">
      {submittedAt ? (
        <li className="flex gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-plum">
            <Check className="h-3.5 w-3.5" />
          </span>
          <div className="text-sm">
            <p className="font-medium">Submitted{submitter ? ` by ${submitter.fullName}` : ""}</p>
            <p className="text-xs text-muted-foreground">{fmtDateTime(submittedAt)}</p>
          </div>
        </li>
      ) : null}
      {steps.map((s, i) => {
        const a = employeeById(s.approverId);
        const icon =
          s.status === "approved" ? (
            <Check className="h-3.5 w-3.5" />
          ) : s.status === "rejected" ? (
            <X className="h-3.5 w-3.5" />
          ) : s.status === "cancelled" ? (
            <Ban className="h-3.5 w-3.5" />
          ) : (
            <Clock className="h-3.5 w-3.5" />
          );
        const tone =
          s.status === "approved"
            ? "bg-success-soft text-success"
            : s.status === "rejected"
              ? "bg-danger-soft text-danger"
              : s.status === "cancelled"
                ? "bg-muted text-muted-foreground"
                : "bg-warning-soft text-warning";
        const label =
          s.status === "approved"
            ? "Approved"
            : s.status === "rejected"
              ? "Rejected"
              : s.status === "cancelled"
                ? "Cancelled"
                : s.status === "pending"
                  ? "Pending"
                  : "Waiting";
        return (
          <li key={i} className="flex gap-3">
            <span
              className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", tone)}
            >
              {icon}
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex flex-wrap items-center gap-x-2">
                {a ? <PersonAvatar name={a.fullName} hue={a.avatarHue} size={18} /> : null}
                <span className="font-medium">{a?.fullName ?? "Approver"}</span>
                <span className="text-xs text-muted-foreground">
                  {a ? positionName(a.positionId) : ""}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {label}
                {s.actedAt ? `, ${fmtDateTime(s.actedAt)}` : ""}
              </p>
              {s.note ? (
                <p className="mt-1 rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-foreground">
                  {s.note}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Whether `userId` can act on the current step (or is a Super Admin acting on behalf). */
export function canActOn(steps: InboxStep[], userId: string, superAdmin: boolean) {
  const current = steps.find((s) => s.status === "waiting");
  return !!current && (current.approverId === userId || superAdmin);
}
