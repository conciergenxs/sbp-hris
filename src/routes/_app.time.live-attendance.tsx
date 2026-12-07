import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LiveAttendancePage, type LiveTab } from "@/components/time/live";

export const Route = createFileRoute("/_app/time/live-attendance")({
  validateSearch: (s: Record<string, unknown>): { tab?: LiveTab } => ({
    tab: s.tab === "review" || s.tab === "feed" ? s.tab : undefined,
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [tab, setTab] = useState<LiveTab>(search.tab ?? "feed");
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);
  return (
    <LiveAttendancePage
      tab={tab}
      onTabChange={(t) => {
        setTab(t);
        void navigate({ search: { tab: t === "feed" ? undefined : t }, replace: true });
      }}
    />
  );
}
