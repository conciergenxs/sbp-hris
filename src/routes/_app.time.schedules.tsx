import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Repeat } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { RosterView } from "@/components/time/schedules/roster";
import { PatternsView, ShiftsView } from "@/components/time/schedules/catalogue";
import { ShiftRequestsView } from "@/components/time/schedules/shift-requests";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { listShiftChanges } from "@/lib/api/time";

type Tab = "roster" | "shifts" | "patterns" | "requests";

export const Route = createFileRoute("/_app/time/schedules")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; id?: string } => ({
    tab: ["roster", "shifts", "patterns", "requests"].includes(String(s.tab))
      ? (s.tab as Tab)
      : undefined,
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const scope = useScope();
  const [tab, setTab] = useState<Tab>(search.tab ?? "roster");
  const [newShift, setNewShift] = useState(false);
  const [newRequest, setNewRequest] = useState(false);
  const { data } = useApi(listShiftChanges, []);
  const pending = scope.byEmployee(data ?? []).filter((r) => r.status === "pending").length;
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);
  return (
    <div>
      <PageHeader
        title="Schedules"
        description="Shift catalogue, schedule patterns and the weekly roster for every site."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setTab("requests");
                setNewRequest(true);
              }}
            >
              <Repeat /> Request shift change
            </Button>
            <Button
              onClick={() => {
                setTab("shifts");
                setNewShift(true);
              }}
            >
              <Plus /> New shift
            </Button>
          </>
        }
      />
      <Segmented
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "roster", label: "Roster" },
          { value: "shifts", label: "Shifts" },
          { value: "patterns", label: "Schedule patterns" },
          { value: "requests", label: "Change-shift requests", count: pending || undefined },
        ]}
      />
      {tab === "roster" ? <RosterView /> : null}
      {tab === "shifts" ? <ShiftsView newOpen={newShift} onNewOpenChange={setNewShift} /> : null}
      {tab === "patterns" ? <PatternsView /> : null}
      {tab === "requests" ? (
        <ShiftRequestsView
          focusId={search.id}
          newOpen={newRequest}
          onNewOpenChange={setNewRequest}
        />
      ) : null}
    </div>
  );
}
