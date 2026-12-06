import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, SlidersHorizontal } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import {
  BalancesView,
  LeaveRequestsView,
  PoliciesView,
  WhosOffView,
} from "@/components/time/time-off/views";
import { AdjustBalanceDialog, RequestTimeOffDialog } from "@/components/time/time-off/dialogs";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { listLeaveRequests } from "@/lib/api/time";

type Tab = "requests" | "balances" | "whos-off" | "policies";

export const Route = createFileRoute("/_app/time/time-off")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; id?: string } => ({
    tab: ["requests", "balances", "whos-off", "policies"].includes(String(s.tab))
      ? (s.tab as Tab)
      : undefined,
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const scope = useScope();
  const [tab, setTab] = useState<Tab>(search.tab ?? "requests");
  const [requestOpen, setRequestOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const { data } = useApi(listLeaveRequests, []);
  const pending = scope.byEmployee(data ?? []).filter((r) => r.status === "pending").length;
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);
  return (
    <div>
      <PageHeader
        title="Time off"
        description="Leave requests with manager and HR approval, annual leave balances, and the statutory leave policies."
        actions={
          <>
            <Button variant="outline" onClick={() => setAdjustOpen(true)}>
              <SlidersHorizontal /> Adjust balance
            </Button>
            <Button onClick={() => setRequestOpen(true)}>
              <Plus /> Request time off
            </Button>
          </>
        }
      />
      <Segmented
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "requests", label: "Requests", count: pending || undefined },
          { value: "balances", label: "Balances" },
          { value: "whos-off", label: "Who's off" },
          { value: "policies", label: "Policies" },
        ]}
      />
      {tab === "requests" ? <LeaveRequestsView focusId={search.id} /> : null}
      {tab === "balances" ? <BalancesView /> : null}
      {tab === "whos-off" ? <WhosOffView /> : null}
      {tab === "policies" ? <PoliciesView /> : null}
      <RequestTimeOffDialog open={requestOpen} onOpenChange={setRequestOpen} />
      <AdjustBalanceDialog open={adjustOpen} onOpenChange={setAdjustOpen} />
    </div>
  );
}
