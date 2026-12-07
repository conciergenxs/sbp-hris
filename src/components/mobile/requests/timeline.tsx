/**
 * Status timeline for request details: who sent it, then each approval step
 * with the approver's face, their decision and time, and the note in a
 * sunken bubble. The step being waited on has a live dot.
 */
import type { ReactNode } from "react";
import { Check, Send, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { employeeById } from "@/mocks/data/employees";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";
import { Avatar } from "@/components/mobile/avatar";

export interface TimelineExtra {
  /** Where the extra step goes: after the approvals (default). */
  key: string;
  icon: LucideIcon;
  title: string;
  subtitle?: ReactNode;
  state: "done" | "current" | "upcoming" | "stopped";
  note?: string;
}

export function ApprovalTimeline({
  submittedAt,
  submitterId,
  steps,
  status,
  extra = [],
  className,
}: {
  submittedAt: string;
  submitterId: string;
  steps: InboxStep[];
  status: InboxStatus;
  /** Steps after the approvals (e.g. Dicairkan, Dibayar lewat gaji). */
  extra?: TimelineExtra[];
  className?: string;
}) {
  const { t } = useT();
  const f = useFmt();
  const me = employeeById(submitterId);
  const firstWaiting = steps.findIndex((s) => s.status === "waiting");
  const stopped = status === "rejected" || status === "cancelled";

  const rows: ReactNode[] = [];
  rows.push(
    <Row
      key="sent"
      lead={<Dot tone="done" icon={Send} />}
      title={t("req.tl.sent")}
      subtitle={me ? `${me.fullName}, ${when(submittedAt)}` : when(submittedAt)}
      line="done"
    />,
  );

  steps.forEach((s, i) => {
    const who = employeeById(s.approverId);
    const isLast = i === steps.length - 1 && !extra.length && status !== "cancelled";
    const waiting = s.status === "waiting";
    const current = waiting && i === firstWaiting && status === "pending";
    const title =
      s.status === "approved"
        ? t("req.tl.approvedBy", { name: who?.fullName ?? "" })
        : s.status === "rejected"
          ? t("req.tl.rejectedBy", { name: who?.fullName ?? "" })
          : current
            ? t("req.tl.waitingFor", { name: who?.fullName ?? "" })
            : (who?.fullName ?? "");
    const subtitle =
      s.actedAt && s.status !== "waiting"
        ? when(s.actedAt)
        : current
          ? t("req.tl.reviewing")
          : stopped
            ? t("req.tl.skipped")
            : t("req.tl.next");
    rows.push(
      <Row
        key={`${s.approverId}-${i}`}
        lead={
          who ? (
            <span className="relative">
              <Avatar
                employee={who}
                size={36}
                className={cn(
                  "ring-[3px] ring-app-surface",
                  !current && waiting && "opacity-45 grayscale",
                )}
              />
              {s.status === "approved" && <Badge tone="success" icon={Check} />}
              {s.status === "rejected" && <Badge tone="danger" icon={X} />}
              {current && <LiveBadge />}
            </span>
          ) : (
            <Dot tone="upcoming" icon={Check} />
          )
        }
        title={title}
        subtitle={subtitle}
        dim={waiting && !current}
        note={s.note}
        line={isLast ? null : s.status === "approved" ? "done" : "todo"}
        live={current}
      />,
    );
  });

  if (status === "cancelled")
    rows.push(
      <Row
        key="cancelled"
        lead={<Dot tone="stopped" icon={X} />}
        title={t("req.tl.cancelled")}
        subtitle={t("req.tl.cancelledBy")}
        line={null}
      />,
    );

  extra.forEach((x, i) =>
    rows.push(
      <Row
        key={x.key}
        lead={
          <Dot
            tone={
              x.state === "done"
                ? "done"
                : x.state === "current"
                  ? "current"
                  : x.state === "stopped"
                    ? "stopped"
                    : "upcoming"
            }
            icon={x.icon}
          />
        }
        title={x.title}
        subtitle={x.subtitle}
        dim={x.state === "upcoming"}
        note={x.note}
        line={i === extra.length - 1 ? null : x.state === "done" ? "done" : "todo"}
        live={x.state === "current"}
      />,
    ),
  );

  return (
    <ol className={cn("rounded-app-card bg-app-surface px-4 pt-5 pb-1 shadow-app-card", className)}>
      {rows}
    </ol>
  );

  function when(iso: string) {
    return `${f.dayMonth(iso)}, ${f.time(iso)}`;
  }
}

function Row({
  lead,
  title,
  subtitle,
  note,
  line,
  dim,
  live,
}: {
  lead: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  note?: string;
  line: "done" | "todo" | null;
  dim?: boolean;
  live?: boolean;
}) {
  return (
    <li className="relative flex gap-3.5 pb-5">
      {line && (
        <span
          aria-hidden
          className={cn(
            "absolute top-[38px] bottom-0 left-[17px] w-[2px] rounded-full",
            line === "done" ? "bg-app-success/35" : "bg-app-line",
          )}
        />
      )}
      <div className="relative flex w-9 shrink-0 justify-center">
        <div className="relative z-10">{lead}</div>
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <p
          className={cn(
            "text-[15px] leading-5 font-semibold",
            dim ? "text-app-ink-3" : live ? "text-app-warning" : "text-app-ink",
          )}
        >
          {title}
        </p>
        {subtitle && (
          <p className={cn("mt-0.5 text-app-footnote", dim ? "text-app-ink-3" : "text-app-ink-2")}>
            {subtitle}
          </p>
        )}
        {note && (
          <p className="relative mt-2.5 rounded-[14px] rounded-tl-[4px] bg-app-sunken px-3.5 py-2.5 text-app-subhead text-app-ink">
            {note}
          </p>
        )}
      </div>
    </li>
  );
}

function Dot({
  tone,
  icon: Icon,
}: {
  tone: "done" | "current" | "upcoming" | "stopped";
  icon: LucideIcon;
}) {
  return (
    <span
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-full ring-[3px] ring-app-surface",
        tone === "done" && "bg-app-success-tint text-app-success",
        tone === "current" && "bg-app-warning-tint text-app-warning",
        tone === "upcoming" && "bg-app-sunken text-app-ink-3",
        tone === "stopped" && "bg-app-sunken text-app-ink-2",
      )}
    >
      <Icon size={16} strokeWidth={2.4} />
    </span>
  );
}

function Badge({ tone, icon: Icon }: { tone: "success" | "danger"; icon: LucideIcon }) {
  return (
    <span
      className={cn(
        "absolute -right-1 -bottom-1 flex h-[18px] w-[18px] items-center justify-center rounded-full text-white ring-2 ring-app-surface",
        tone === "success" ? "bg-app-success" : "bg-app-danger",
      )}
    >
      <Icon size={11} strokeWidth={3} />
    </span>
  );
}

function LiveBadge() {
  return (
    <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-app-surface">
      <span className="relative flex h-2 w-2">
        <span className="absolute inset-0 animate-app-live rounded-full bg-app-warning" />
        <span className="h-2 w-2 rounded-full bg-app-warning" />
      </span>
    </span>
  );
}
