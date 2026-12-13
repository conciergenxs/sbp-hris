/**
 * Balance history (Talenta: Time › Time off › Balance history): the overview
 * per employee and the log of every balance movement. Admin adjustments are
 * made from here and show in the log (Talenta's separate "Time off
 * transaction" page is folded in).
 */
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SlidersHorizontal } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { BalancesView } from "@/components/time/time-off/views";
import { BalanceLogView } from "@/components/time/time-off/history";
import { AdjustBalanceDialog } from "@/components/time/time-off/dialogs";

type Tab = "overview" | "log";
const TABS: Tab[] = ["overview", "log"];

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
  const [adjustOpen, setAdjustOpen] = useState(false);
  useEffect(() => {
    setTab(search.tab ?? "overview");
  }, [search.tab]);
  return (
    <div>
      <PageHeader
        title="Balance history"
        actions={
          <Button onClick={() => setAdjustOpen(true)}>
            <SlidersHorizontal /> Adjust balance
          </Button>
        }
      />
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
        ]}
      />
      {tab === "overview" ? <BalancesView /> : null}
      {tab === "log" ? <BalanceLogView /> : null}
      <AdjustBalanceDialog open={adjustOpen} onOpenChange={setAdjustOpen} />
    </div>
  );
}
