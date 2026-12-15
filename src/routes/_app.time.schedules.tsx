/**
 * Schedules (Talenta: Time › Scheduler). Three views:
 * - Schedule: one row per employee with their schedule and this week's
 *   shifts; open a row to change the schedule or a single day.
 * - Shift changes: requests employees send from the app, for HR to decide.
 *   HR doesn't file requests here; they change the schedule directly.
 * - Settings: the shift and schedule pattern definitions.
 */
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { PatternsView, ShiftsView } from "@/components/time/schedules/catalogue";
import { ScheduleIndexView } from "@/components/time/schedules/index-view";
import { ShiftRequestsView } from "@/components/time/schedules/shift-requests";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { listShiftChanges } from "@/lib/api/time";

type Tab = "schedule" | "requests" | "settings";
const TABS: Tab[] = ["schedule", "requests", "settings"];

export const Route = createFileRoute("/_app/time/schedules")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; id?: string } => ({
    // Older links to the shift and pattern lists land on Settings.
    id: typeof s.id === "string" ? s.id : undefined,
    tab: TABS.includes(String(s.tab) as Tab)
      ? (s.tab as Tab)
      : s.tab === "shifts" || s.tab === "patterns"
        ? "settings"
        : undefined,
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const [tab, setTab] = useState<Tab>(search.tab ?? "schedule");
  const [newShift, setNewShift] = useState(false);
  const scope = useScope();
  const { data: changes } = useApi(listShiftChanges, []);
  const waiting = scope.byEmployee(changes ?? []).filter((r) => r.status === "pending").length;
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);

  return (
    <div>
      <PageHeader title="Schedules" />
      <Segmented
        variant="pill"
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: "schedule", label: "Schedule" },
          { value: "requests", label: "Shift changes", count: waiting || undefined },
          { value: "settings", label: "Settings" },
        ]}
      />
      {tab === "schedule" ? <ScheduleIndexView /> : null}
      {tab === "requests" ? <ShiftRequestsView focusId={search.id} /> : null}
      {tab === "settings" ? (
        <div className="space-y-8">
          <section>
            <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
              <h2 className="text-[1.0625rem] font-semibold">Shifts</h2>
              <Button size="sm" variant="outline" onClick={() => setNewShift(true)}>
                <Plus /> New shift
              </Button>
            </div>
            <ShiftsView newOpen={newShift} onNewOpenChange={setNewShift} />
          </section>
          <section>
            <div className="mb-3 flex min-h-8 items-center">
              <h2 className="text-[1.0625rem] font-semibold">Schedule Patterns</h2>
            </div>
            <PatternsView />
          </section>
        </div>
      ) : null}
    </div>
  );
}
