import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarPlus, Plus } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { OvertimeRequestsView } from "@/components/time/overtime/requests";
import { MonthlySummaryView, PlansView } from "@/components/time/overtime/plans";
import { PolicyView } from "@/components/time/overtime/policy";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { listOvertime, listPlans } from "@/lib/api/time";
import { branchById } from "@/mocks/data/company";

type Tab = "requests" | "plans" | "summary" | "policy";

export const Route = createFileRoute("/_app/time/overtime")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; id?: string } => ({
    tab: ["requests", "plans", "summary", "policy"].includes(String(s.tab))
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
  const [newRequest, setNewRequest] = useState(false);
  const [newPlan, setNewPlan] = useState(false);
  const { data: plans } = useApi(listPlans, []);
  const { data: requests } = useApi(listOvertime, []);
  const pendingRequests = scope
    .byEmployee(requests ?? [])
    .filter((r) => r.status === "pending").length;
  const pendingPlans = (plans ?? []).filter(
    (p) =>
      p.status === "pending" && scope.entityIds.includes(branchById(p.branchId)?.entityId ?? ""),
  ).length;
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);
  return (
    <div>
      <PageHeader
        title="Overtime"
        description="Paid at PP 35/2021 rates. Limits: 4 hours a day, 18 hours a week."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setTab("plans");
                setNewPlan(true);
              }}
            >
              <CalendarPlus /> Plan overtime
            </Button>
            <Button
              onClick={() => {
                setTab("requests");
                setNewRequest(true);
              }}
            >
              <Plus /> Request overtime
            </Button>
          </>
        }
      />
      <Segmented
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "requests", label: "Requests", count: pendingRequests || undefined },
          { value: "plans", label: "Plans", count: pendingPlans || undefined },
          { value: "summary", label: "Monthly summary" },
          { value: "policy", label: "Policy and calculator" },
        ]}
      />
      {tab === "requests" ? (
        <OvertimeRequestsView
          focusId={search.tab !== "plans" ? search.id : undefined}
          newOpen={newRequest}
          onNewOpenChange={setNewRequest}
        />
      ) : null}
      {tab === "plans" ? (
        <PlansView
          focusId={search.tab === "plans" ? search.id : undefined}
          newOpen={newPlan}
          onNewOpenChange={setNewPlan}
        />
      ) : null}
      {tab === "summary" ? <MonthlySummaryView /> : null}
      {tab === "policy" ? <PolicyView /> : null}
    </div>
  );
}
