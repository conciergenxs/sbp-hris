/**
 * Components shared by the Kehadiran and Jadwal screens: stored photos
 * (selfies) and the request status timeline.
 */
import { useEffect, useState } from "react";
import { Check, Clock3, Send, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { resolveMockFileUrl } from "@/mocks/files";
import { employeeById, type Employee } from "@/mocks/data/employees";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";
import { Avatar } from "@/components/mobile/avatar";

// ── Stored photo ─────────────────────────────────────────────────────────

/** An image from the file store (a selfie), with a soft placeholder while it loads. */
export function StoredPhoto({
  path,
  alt,
  className,
  mirrored,
}: {
  path: string | null | undefined;
  alt: string;
  className?: string;
  mirrored?: boolean;
}) {
  const [url, setUrl] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    void resolveMockFileUrl(path).then((u) => live && setUrl({ path, url: u }));
    return () => {
      live = false;
    };
  }, [path]);
  if (!url || url.path !== path)
    return <span aria-label={alt} className={cn("block app-skeleton", className)} />;
  return (
    <img
      src={url.url}
      alt={alt}
      draggable={false}
      className={cn("block object-cover", mirrored && "-scale-x-100", className)}
    />
  );
}

// ── Status timeline ──────────────────────────────────────────────────────

/**
 * Vertical steps of a request: who submitted it, then each approver with
 * their decision, time and note. The step being waited on has a live dot.
 */
export function StatusTimeline({
  requester,
  submittedAt,
  status,
  steps,
}: {
  requester: Employee;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
}) {
  const { t } = useT();
  const f = useFmt();
  const firstWaiting = steps.findIndex((s) => s.status === "waiting");
  const rows: {
    who: Employee | undefined;
    label: string;
    when?: string;
    note?: string;
    state: "done" | "bad" | "live" | "idle";
  }[] = [
    {
      who: requester,
      label: t("tl.submitted"),
      when: submittedAt,
      state: "done",
    },
    ...steps.map((s, i) => {
      const who = employeeById(s.approverId);
      if (s.status === "approved")
        return {
          who,
          label: t("tl.approved"),
          when: s.actedAt,
          note: s.note,
          state: "done" as const,
        };
      if (s.status === "rejected")
        return {
          who,
          label: t("tl.rejected"),
          when: s.actedAt,
          note: s.note,
          state: "bad" as const,
        };
      if (status === "cancelled") return { who, label: t("tl.cancelled"), state: "idle" as const };
      return {
        who,
        label: i === firstWaiting && status === "pending" ? t("tl.waiting") : t("tl.next"),
        state: i === firstWaiting && status === "pending" ? ("live" as const) : ("idle" as const),
      };
    }),
  ];
  return (
    <ol className="rounded-app-card bg-app-surface px-4 py-2 shadow-app-card">
      {rows.map((r, i) => {
        const Icon = r.state === "bad" ? X : r.state === "done" ? (i === 0 ? Send : Check) : Clock3;
        return (
          <li key={i} className="relative flex gap-3.5 py-3">
            {i < rows.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-[54px] bottom-[-10px] left-[21px] w-[2px] rounded-full",
                  r.state === "done" ? "bg-app-plum/25" : "bg-app-line",
                )}
              />
            )}
            <span className="relative h-11 w-11 shrink-0">
              {r.who ? (
                <Avatar
                  employee={r.who}
                  size={44}
                  className={cn(r.state === "idle" && "opacity-55")}
                />
              ) : (
                <span className="block h-11 w-11 rounded-full bg-app-sunken" />
              )}
              <span
                className={cn(
                  "absolute -right-1 -bottom-1 flex h-[22px] w-[22px] items-center justify-center rounded-full ring-[3px] ring-app-surface",
                  r.state === "done" && "bg-app-plum text-white",
                  r.state === "bad" && "bg-app-danger text-white",
                  r.state === "live" && "bg-app-warning-tint text-app-warning",
                  r.state === "idle" && "bg-app-sunken text-app-ink-3",
                )}
              >
                {r.state === "live" ? (
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inset-0 animate-app-live rounded-full bg-current" />
                    <span className="h-2 w-2 rounded-full bg-current" />
                  </span>
                ) : (
                  <Icon size={12} strokeWidth={3} />
                )}
              </span>
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p
                className={cn(
                  "truncate text-[16px] leading-[22px] font-semibold",
                  r.state === "idle" ? "text-app-ink-2" : "text-app-ink",
                )}
              >
                {i === 0 ? t("cor.you") : (r.who?.fullName ?? "")}
              </p>
              <p
                className={cn(
                  "text-app-subhead",
                  r.state === "bad"
                    ? "text-app-danger"
                    : r.state === "live"
                      ? "font-semibold text-app-warning"
                      : "text-app-ink-2",
                )}
              >
                {r.label}
                {r.when && <span className="text-app-ink-3">, {f.relative(r.when)}</span>}
              </p>
              {r.note && (
                <p className="mt-2 rounded-[14px] rounded-tl-[4px] bg-app-sunken px-3.5 py-2.5 text-app-callout text-app-ink">
                  {r.note}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
