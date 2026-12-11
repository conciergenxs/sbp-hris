/**
 * Balance history (Talenta: Time › Time off › Balance history): the overview
 * per employee, the log of every balance movement, and block leave.
 */
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Segmented } from "@/components/app/page";
import { BalancesView } from "@/components/time/time-off/views";
import { BalanceLogView } from "@/components/time/time-off/history";
import { BlockLeaveView } from "@/components/time/time-off/block";

type Tab = "overview" | "log" | "block";
const TABS: Tab[] = ["overview", "log", "block"];

export const Route = createFileRoute("/_app/time/time-off/balance-history")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({
    tab: TABS.includes(s.tab as Tab) ? (s.tab as Tab) : undefined,
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [tab, setTab] = useState<Tab>(search.tab ?? "overview");
  useEffect(() => {
    setTab(search.tab ?? "overview");
  }, [search.tab]);
  return (
    <div>
      <PageHeader title="Balance history" />
      <Segmented
        variant="pill"
        className="mb-4"
        value={tab}
        onChange={(t) => {
          setTab(t);
          void navigate({ search: { tab: t === "overview" ? undefined : t }, replace: true });
        }}
        options={[
          { value: "overview", label: "Overview balance" },
          { value: "log", label: "Log balance" },
          { value: "block", label: "Block leave" },
        ]}
      />
      {tab === "overview" ? <BalancesView /> : null}
      {tab === "log" ? <BalanceLogView /> : null}
      {tab === "block" ? <BlockLeaveView /> : null}
    </div>
  );
}
