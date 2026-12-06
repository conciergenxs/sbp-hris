import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRightLeft,
  BadgeCheck,
  FileSignature,
  History,
  LogIn,
  LogOut,
  PencilLine,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { EmptyState, LoadingBlock, Panel, Segmented } from "@/components/app/page";
import { employeeHistory, type HistoryEvent } from "@/lib/api/employees";
import { useApi } from "@/lib/use-api";
import type { ProfileTabContext } from "@/components/employees/profile-shared";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { day } from "@/mocks/dates";

const ICON: Record<HistoryEvent["kind"], LucideIcon> = {
  join: LogIn,
  transfer: ArrowRightLeft,
  status: BadgeCheck,
  contract: RefreshCw,
  reprimand: ShieldAlert,
  resign: LogOut,
  onboarding: Sparkles,
  data: PencilLine,
};

const TONE: Record<HistoryEvent["tone"], string> = {
  brand: "bg-magenta-soft text-primary",
  plum: "bg-secondary text-plum",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-muted text-muted-foreground",
};

type FilterKey = "all" | "career" | "reprimand" | "other";

export function HistoryTab({ profile }: ProfileTabContext) {
  const id = profile.employee.id;
  const { data, loading } = useApi(() => employeeHistory(id), [id]);
  const [filter, setFilter] = useState<FilterKey>("all");
  const rows = useMemo(() => {
    if (!data) return [];
    if (filter === "career")
      return data.filter((e) => ["join", "transfer", "status", "contract"].includes(e.kind));
    if (filter === "reprimand") return data.filter((e) => e.kind === "reprimand");
    if (filter === "other")
      return data.filter((e) => ["resign", "onboarding", "data"].includes(e.kind));
    return data;
  }, [data, filter]);

  if (loading && !data) return <LoadingBlock />;
  const counts = {
    career:
      data?.filter((e) => ["join", "transfer", "status", "contract"].includes(e.kind)).length ?? 0,
    reprimand: data?.filter((e) => e.kind === "reprimand").length ?? 0,
    other: data?.filter((e) => ["resign", "onboarding", "data"].includes(e.kind)).length ?? 0,
  };
  return (
    <Panel
      title="Career history"
      description="Joining, transfers, status changes, reprimands and resignation"
      actions={
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: data?.length ?? 0 },
            { value: "career", label: "Career", count: counts.career },
            { value: "reprimand", label: "Reprimands", count: counts.reprimand },
            { value: "other", label: "Other", count: counts.other },
          ]}
        />
      }
    >
      {rows.length === 0 ? (
        <EmptyState
          icon={History}
          title="Nothing recorded here"
          description="Events appear as they happen."
        />
      ) : (
        <ol className="relative ml-1">
          {rows.map((ev, i) => {
            const Icon = ICON[ev.kind];
            const future = ev.date > day(0);
            const content = (
              <>
                <p className="text-sm font-semibold text-foreground">{ev.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{ev.description}</p>
              </>
            );
            return (
              <li key={ev.id} className="relative flex gap-4 pb-6 last:pb-0">
                {i < rows.length - 1 ? (
                  <span
                    className="absolute left-[15px] top-8 bottom-0 w-px bg-border"
                    aria-hidden
                  />
                ) : null}
                <span
                  className={cn(
                    "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                    TONE[ev.tone],
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(ev.date)}
                    {future ? <span className="ml-1.5 font-medium text-info">upcoming</span> : null}
                  </p>
                  {ev.href ? (
                    ev.href.startsWith("/docs/") ? (
                      <a href={ev.href} className="group block">
                        {content}
                        <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary group-hover:underline">
                          <FileSignature className="h-3.5 w-3.5" /> Open letter
                        </span>
                      </a>
                    ) : (
                      <Link
                        to={ev.href.split("?")[0] as "/employees/transfers"}
                        search={{
                          open:
                            new URLSearchParams(ev.href.split("?")[1] ?? "").get("open") ??
                            undefined,
                        }}
                        className="group block"
                      >
                        {content}
                        <span className="mt-1 inline-block text-xs font-medium text-primary group-hover:underline">
                          View details
                        </span>
                      </Link>
                    )
                  ) : (
                    content
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
