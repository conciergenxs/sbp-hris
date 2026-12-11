/**
 * The header bell. Opens the Inbox page, which replaced the sidebar entry;
 * the badge counts requests waiting for approval.
 */
import { useMemo } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useApi } from "@/lib/use-api";
import { listInbox } from "@/lib/api/inbox";
import { useScope } from "@/lib/session";
import { cn } from "@/lib/utils";

function usePendingCount(): number {
  const scope = useScope();
  const { data } = useApi(listInbox, []);
  return useMemo(
    () => (data ?? []).filter((i) => i.status === "pending" && scope.byEmployee([i]).length).length,
    [data, scope],
  );
}

export function NotificationBell() {
  const count = usePendingCount();
  const active = useRouterState({ select: (s) => s.location.pathname.startsWith("/inbox") });

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to="/inbox"
          aria-label={count ? `Notifications, ${count} waiting for approval` : "Notifications"}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors",
            active
              ? "bg-[#fbeef6] text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          <Bell className="h-5 w-5" />
          {count ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-card tabular">
              {count > 99 ? "99+" : count}
            </span>
          ) : null}
        </Link>
      </TooltipTrigger>
      <TooltipContent>Notifications</TooltipContent>
    </Tooltip>
  );
}
