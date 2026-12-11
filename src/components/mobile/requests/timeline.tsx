/**
 * Status timeline for request details, newest first like a tracker: the
 * step being waited on (live dot) or the latest decision on top, then
 * earlier steps down to "sent". Steps still to come sit in a quiet
 * "Berikutnya" strip under the timeline; steps a rejection or a
 * cancellation skipped are left out.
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

type Event = {
  key: string;
  lead: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  note?: string;
  live?: boolean;
};

type Next = { key: string; lead: ReactNode; title: string };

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

  // Oldest first while building; shown reversed.
  const events: Event[] = [
    {
      key: "sent",
      lead: <Dot tone="done" icon={Send} />,
      title: t("req.tl.sent"),
      subtitle: me ? `${me.fullName}, ${when(submittedAt)}` : when(submittedAt),
    },
  ];
  const next: Next[] = [];

  steps.forEach((s, i) => {
    const who = employeeById(s.approverId);
    const name = who?.fullName ?? "";
    const current = s.status === "waiting" && i === firstWaiting && status === "pending";
    if (s.status === "waiting" && !current) {
      // Still to come, or skipped by a rejection or a cancellation.
      if (!stopped)
        next.push({
          key: `${s.approverId}-${i}`,
          lead: who ? (
            <Avatar employee={who} size={26} className="opacity-60 grayscale" />
          ) : (
            <Dot tone="upcoming" icon={Check} small />
          ),
          title: name,
        });
      return;
    }
    events.push({
      key: `${s.approverId}-${i}`,
      lead: who ? (
        <span className="relative">
          <Avatar employee={who} size={36} className="ring-[3px] ring-app-surface" />
          {s.status === "approved" && <Badge tone="success" icon={Check} />}
          {s.status === "rejected" && <Badge tone="danger" icon={X} />}
          {current && <LiveBadge />}
        </span>
      ) : (
        <Dot tone="upcoming" icon={Check} />
      ),
      title:
        s.status === "approved"
          ? t("req.tl.approvedBy", { name })
          : s.status === "rejected"
            ? t("req.tl.rejectedBy", { name })
            : t("req.tl.waitingFor", { name }),
      subtitle: s.actedAt && !current ? when(s.actedAt) : t("req.tl.reviewing"),
      note: s.note,
      live: current,
    });
  });

  if (status === "cancelled")
    events.push({
      key: "cancelled",
      lead: <Dot tone="stopped" icon={X} />,
      title: t("req.tl.cancelled"),
      subtitle: t("req.tl.cancelledBy"),
    });

  for (const x of extra) {
    if (x.state === "upcoming") {
      next.push({ key: x.key, lead: <Dot tone="upcoming" icon={x.icon} small />, title: x.title });
      continue;
    }
    events.push({
      key: x.key,
      lead: <Dot tone={x.state === "current" ? "current" : x.state} icon={x.icon} />,
      title: x.title,
      subtitle: x.subtitle,
      note: x.note,
      live: x.state === "current",
    });
  }

  const rows = [...events].reverse();
  return (
    <div className={cn("rounded-app-card bg-app-surface shadow-app-card", className)}>
      <ol className="px-4 pt-5 pb-1">
        {rows.map((e, i) => (
          <Row
            key={e.key}
            lead={e.lead}
            title={e.title}
            subtitle={e.subtitle}
            note={e.note}
            live={e.live}
            // The line runs down to the older step; waiting on it is not done yet.
            line={i === rows.length - 1 ? null : e.live ? "todo" : "done"}
          />
        ))}
      </ol>
      {next.length > 0 && (
        <div className="border-t border-dashed border-app-line px-4 py-3.5">
          <p className="text-app-footnote font-semibold text-app-ink-3">{t("req.tl.nextTitle")}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {next.map((n) => (
              <li key={n.key} className="flex items-center gap-2.5">
                <span className="flex w-9 justify-center">{n.lead}</span>
                <span className="min-w-0 truncate text-[14.5px] font-medium text-app-ink-2">
                  {n.title}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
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
  small,
}: {
  tone: "done" | "current" | "upcoming" | "stopped";
  icon: LucideIcon;
  small?: boolean;
}) {
  return (
    <span
      className={cn(
        "flex items-center justify-center rounded-full",
        small ? "h-[26px] w-[26px]" : "h-9 w-9 ring-[3px] ring-app-surface",
        tone === "done" && "bg-app-success-tint text-app-success",
        tone === "current" && "bg-app-warning-tint text-app-warning",
        tone === "upcoming" && "bg-app-sunken text-app-ink-3",
        tone === "stopped" && "bg-app-sunken text-app-ink-2",
      )}
    >
      <Icon size={small ? 13 : 16} strokeWidth={2.4} />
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
