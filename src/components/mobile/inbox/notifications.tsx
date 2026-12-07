/**
 * Kotak masuk › Notifikasi: the feed, grouped Hari ini / Kemarin /
 * Sebelumnya. Unread rows carry a dot and a faint tint; tapping marks the
 * row read and opens the screen it is about.
 */
import { useNavigate } from "@tanstack/react-router";
import {
  AlarmClock,
  BellRing,
  Cake,
  ChevronRight,
  ClipboardCheck,
  CalendarDays,
  Check,
  Megaphone,
  ScanFace,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT, type TFn } from "@/lib/app/i18n";
import { useFmt, type Fmt } from "@/lib/app/format";
import { useMutation } from "@/lib/use-api";
import { useMe } from "@/lib/app/session";
import { markRead, type AppNotification } from "@/lib/api/app-inbox";
import { employeeById } from "@/mocks/data/employees";
import type { InboxItem } from "@/mocks/inbox";
import {
  Avatar,
  AvatarStack,
  Card,
  EmptyState,
  IconTile,
  ListGroup,
  SkeletonList,
  type TileTone,
} from "@/components/mobile";
import { ago, dayBucket, shortWhat } from "@/components/mobile/inbox/describe";

const ANN_TONE: Record<string, TileTone> = {
  general: "plum",
  hr: "blue",
  safety: "orange",
  holiday: "green",
  payroll: "magenta",
};

interface Line {
  title: string;
  body: string;
}

function lineOf(n: AppNotification, t: TFn, f: Fmt, lang: "id" | "en"): Line {
  const person = n.personId ? employeeById(n.personId) : undefined;
  const name = person?.fullName ?? "";
  switch (n.kind) {
    case "decided": {
      const what = n.item ? shortWhat(n.item, t, f) : "";
      if (n.decision === "rejected")
        return {
          title: t("notif.decided.rejected", { what }),
          body: n.note
            ? t("notif.decided.rejectedBy", { name, note: n.note })
            : t("notif.decided.rejectedByPlain", { name }),
        };
      return {
        title: t("notif.decided.approved", { what }),
        body: t("notif.decided.approvedBy", { name }),
      };
    }
    case "progress":
      return {
        title: t("notif.progress", {
          what: n.item ? shortWhat(n.item, t, f) : "",
          name: person?.firstName ?? "",
        }),
        body: t("notif.progressNext", { name: employeeById(n.nextId)?.fullName ?? "" }),
      };
    case "payslip":
      return {
        title: t("notif.payslip", { month: n.month ? f.month(n.month) : "" }),
        body: t("notif.payslipBody"),
      };
    case "clockIn": {
      const c = n.clock!;
      const r = c.result ?? "passed";
      return {
        title: t(`notif.clock.${r}`, { time: c.time }),
        body:
          r === "flagged"
            ? t("notif.clock.flaggedBody")
            : r === "rejected"
              ? t("notif.clock.rejectedBody")
              : c.station
                ? t("notif.clock.at", { station: c.station })
                : t("notif.clock.passedBody"),
      };
    }
    case "announcement":
      return {
        title: n.announcement?.title[lang] ?? "",
        body: `${t("notif.announcement")}, ${t(`ann.${n.announcement?.category ?? "general"}`)}`,
      };
    case "birthday":
      return {
        title: t("notif.birthday", { name: person?.firstName ?? "" }),
        body: t("notif.birthdayBody"),
      };
    case "schedule":
      return {
        title: t("notif.schedule"),
        body: t("notif.scheduleBody", {
          range: n.schedule ? f.range(n.schedule.from, n.schedule.to) : "",
        }),
      };
    case "reminder":
      return {
        title: t("notif.reminder.leaveExpiry", {
          n: f.num(n.reminder?.days ?? 0, 1),
          date: n.reminder ? f.dayMonth(n.reminder.date) : "",
        }),
        body: t("notif.reminder.leaveExpiryBody"),
      };
  }
}

function Leading({ n }: { n: AppNotification }) {
  const person = n.personId ? employeeById(n.personId) : undefined;
  const badge = (Icon: LucideIcon, cls: string) => (
    <span
      className={cn(
        "absolute -right-1 -bottom-1 flex h-[22px] w-[22px] items-center justify-center rounded-full ring-[2.5px] ring-app-surface",
        cls,
      )}
    >
      <Icon size={12} strokeWidth={3} />
    </span>
  );
  if (person && (n.kind === "decided" || n.kind === "progress" || n.kind === "birthday")) {
    let b: React.ReactNode = null;
    if (n.kind === "decided")
      b =
        n.decision === "rejected"
          ? badge(X, "bg-app-danger text-white")
          : badge(Check, "bg-app-success text-white");
    else if (n.kind === "progress") b = badge(Check, "bg-app-plum text-white");
    else if (n.kind === "birthday") b = badge(Cake, "bg-app-magenta text-white");
    return (
      <span className="relative mt-0.5 h-11 w-11 shrink-0">
        <Avatar employee={person} size={44} />
        {b}
      </span>
    );
  }
  const tile: Record<string, [LucideIcon, TileTone]> = {
    payslip: [Wallet, "magenta"],
    clockIn: [
      ScanFace,
      n.clock?.result === "passed" || n.clock?.result === "accepted" ? "plum" : "orange",
    ],
    announcement: [Megaphone, ANN_TONE[n.announcement?.category ?? "general"] ?? "plum"],
    schedule: [CalendarDays, "teal"],
    reminder: [AlarmClock, "blue"],
  };
  const [icon, tone] = tile[n.kind] ?? [BellRing, "plum"];
  return <IconTile icon={icon} tone={tone} size="md" className="mt-0.5 h-11 w-11 rounded-[14px]" />;
}

/** Manager: one card for everything waiting on them, above the feed. */
function ApprovalDigest({ items }: { items: InboxItem[] }) {
  const { t } = useT();
  const f = useFmt();
  const people = [...new Set(items.map((i) => i.employeeId))]
    .map((id) => employeeById(id))
    .filter((e): e is NonNullable<typeof e> => !!e);
  const newest = [...items].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0]!;
  const who = employeeById(newest.employeeId);
  return (
    <Card to="/app/persetujuan" className="p-4">
      <div className="flex items-center gap-3.5">
        <IconTile icon={ClipboardCheck} tone="magenta" size="md" />
        <p className="min-w-0 flex-1 text-app-headline text-app-ink">
          {t("inbox.digest", { n: items.length })}
        </p>
        <ChevronRight size={18} strokeWidth={2.2} className="-mr-1 shrink-0 text-app-ink-3" />
      </div>
      <div className="mt-3.5 flex items-center gap-3 border-t border-app-line pt-3.5">
        <AvatarStack people={people} max={4} size={28} />
        <p className="min-w-0 flex-1 truncate text-app-subhead text-app-ink-2">
          {t("inbox.digestBody", {
            name: who?.firstName ?? "",
            when: ago(newest.submittedAt, t, f),
          })}
        </p>
      </div>
    </Card>
  );
}

export function NotificationFeed({
  data,
  error,
  onRetry,
  approvals,
}: {
  data: AppNotification[] | undefined;
  error: Error | null;
  onRetry: () => void;
  approvals?: InboxItem[];
}) {
  const { t } = useT();
  if (error && !data)
    return (
      <EmptyState
        icon={BellRing}
        title={t("common.loadFailed")}
        action={
          <button
            type="button"
            onClick={onRetry}
            className="app-press h-12 rounded-full bg-app-plum-tint px-5 text-[16px] font-semibold text-app-plum"
          >
            {t("common.retry")}
          </button>
        }
      />
    );
  if (!data)
    return (
      <div className="flex flex-col gap-7">
        <SkeletonList rows={4} />
        <SkeletonList rows={3} />
      </div>
    );
  const digest = approvals && approvals.length > 0 ? <ApprovalDigest items={approvals} /> : null;
  if (!data.length)
    return (
      <div className="flex flex-col gap-7">
        {digest}
        <EmptyState
          icon={BellRing}
          title={t("inbox.empty.notif")}
          body={t("inbox.empty.notifBody")}
        />
      </div>
    );
  const groups: { key: "today" | "yesterday" | "earlier"; items: AppNotification[] }[] = [
    { key: "today", items: [] },
    { key: "yesterday", items: [] },
    { key: "earlier", items: [] },
  ];
  for (const n of data) groups.find((g) => g.key === dayBucket(n.at))!.items.push(n);
  return (
    <div className="flex flex-col gap-7">
      {digest}
      {groups
        .filter((g) => g.items.length)
        .map((g) => (
          <ListGroup key={g.key} title={t(`inbox.group.${g.key}`)}>
            {g.items.map((n) => (
              <NotificationRow key={n.id} n={n} timeOnly={g.key !== "earlier"} />
            ))}
          </ListGroup>
        ))}
    </div>
  );
}

function NotificationRow({ n, timeOnly }: { n: AppNotification; timeOnly: boolean }) {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const read = useMutation((id: string) => markRead(me.id, id));
  const line = lineOf(n, t, f, lang);
  return (
    <button
      type="button"
      onClick={() => {
        if (!n.read) void read.run(n.id);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        navigate({ to: n.to as any });
      }}
      style={{ "--inset": "74px" } as React.CSSProperties}
      className={cn(
        "app-press-row relative flex w-full items-start gap-3.5 px-4 py-3.5 text-left outline-none transition-colors focus-visible:bg-app-sunken",
        !n.read && "bg-app-plum-tint/40",
      )}
    >
      <Leading n={n} />
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span
            className={cn(
              "flex-1 text-[15px] leading-5 tracking-[-0.01em] text-app-ink",
              n.kind === "decided" && n.decision === "rejected" ? "line-clamp-1" : "line-clamp-2",
              n.read ? "font-medium" : "font-bold",
            )}
          >
            {line.title}
          </span>
          <span className="mt-px flex shrink-0 items-center gap-1.5">
            <span
              className={cn(
                "text-[13px] font-medium tabular-nums",
                n.read ? "text-app-ink-3" : "text-app-magenta",
              )}
            >
              {timeOnly ? f.time(n.at) : f.dayMonth(n.at)}
            </span>
            {!n.read && <span className="h-2 w-2 rounded-full bg-app-magenta" />}
          </span>
        </span>
        <span
          className={cn(
            "mt-0.5 text-app-subhead text-app-ink-2",
            n.kind === "decided" && n.decision === "rejected" ? "line-clamp-2" : "line-clamp-1",
          )}
        >
          {line.body}
        </span>
      </span>
    </button>
  );
}
