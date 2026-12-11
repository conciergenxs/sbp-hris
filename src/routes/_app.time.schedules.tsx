/**
 * Schedules (Talenta: Time › Scheduler). Three views:
 * - Schedule: one row per employee with their schedule and this week's
 *   shifts; open a row to change the schedule or a single day.
 * - Shift changes: change-shift requests and their approvals.
 * - Settings: the shift and schedule pattern definitions (Talenta keeps these
 *   in Settings › Time; here they sit one click away).
 */
import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CalendarClock, Plus, Repeat } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { HeaderActions } from "@/components/time/shared";
import { PatternsView, ShiftsView } from "@/components/time/schedules/catalogue";
import { ShiftRequestsView } from "@/components/time/schedules/shift-requests";
import { ScheduleIndexView } from "@/components/time/schedules/index-view";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { listShiftChanges } from "@/lib/api/time";

type Tab = "schedule" | "requests" | "settings";
const TABS: Tab[] = ["schedule", "requests", "settings"];

export const Route = createFileRoute("/_app/time/schedules")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; id?: string; new?: boolean } => ({
    // Older links to the shift and pattern lists land on Settings.
    tab: TABS.includes(String(s.tab) as Tab)
      ? (s.tab as Tab)
      : s.tab === "shifts" || s.tab === "patterns"
        ? "settings"
        : s.tab === "roster" || s.tab === "index"
          ? "schedule"
          : undefined,
    id: typeof s.id === "string" ? s.id : undefined,
    // `new=1`: request a shift change for yourself (the Home shortcut).
    ...(s.new === true || s.new === "1" || s.new === 1 ? { new: true } : {}),
  }),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const scope = useScope();
  const [tab, setTab] = useState<Tab>(search.tab ?? "schedule");
  const [newShift, setNewShift] = useState(false);
  const [newRequest, setNewRequest] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const { data } = useApi(listShiftChanges, []);
  const pending = scope.byEmployee(data ?? []).filter((r) => r.status === "pending").length;
  const session = useSession();
  const navigate = useNavigate({ from: Route.fullPath });
  const [newFor, setNewFor] = useState<string | undefined>();
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);
  useEffect(() => {
    if (!search.new) return;
    setTab("requests");
    setNewFor(session.employee.id);
    setNewRequest(true);
    navigate({ search: { tab: "requests" }, replace: true });
  }, [search.new, session.employee.id, navigate]);

  return (
    <div>
      <PageHeader
        title="Schedules"
        actions={
          <HeaderActions
            primary={{
              label: "Change schedule",
              icon: CalendarClock,
              onClick: () => {
                setTab("schedule");
                setPickOpen(true);
              },
            }}
            more={[
              {
                label: "Request shift change",
                icon: Repeat,
                onClick: () => {
                  setTab("requests");
                  setNewRequest(true);
                },
              },
              {
                label: "New shift",
                icon: Plus,
                onClick: () => {
                  setTab("settings");
                  setNewShift(true);
                },
              },
            ]}
          />
        }
      />
      <Segmented
        variant="pill"
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: "schedule", label: "Schedule" },
          { value: "requests", label: "Shift changes", count: pending || undefined },
          { value: "settings", label: "Settings" },
        ]}
      />
      {tab === "schedule" ? (
        <ScheduleIndexView pickOpen={pickOpen} onPickOpenChange={setPickOpen} />
      ) : null}
      {tab === "requests" ? (
        <ShiftRequestsView
          focusId={search.id}
          newOpen={newRequest}
          onNewOpenChange={(o) => {
            setNewRequest(o);
            if (!o) setNewFor(undefined);
          }}
          newFor={newFor}
        />
      ) : null}
      {tab === "settings" ? (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-[1.0625rem] font-semibold">Shifts</h2>
            <ShiftsView newOpen={newShift} onNewOpenChange={setNewShift} />
          </section>
          <section>
            <h2 className="mb-3 text-[1.0625rem] font-semibold">Schedule patterns</h2>
            <PatternsView />
          </section>
        </div>
      ) : null}
    </div>
  );
}
