/**
 * Schedules (Talenta: Time › Scheduler). Three views:
 * - Schedule: one row per employee with their schedule and this week's
 *   shifts; open a row to change the schedule or a single day.
 * - Shift changes: requests employees send from the app, for HR to decide.
 *   HR doesn't file requests here; they change the schedule directly.
 * - Settings: the shift and schedule pattern definitions.
 */
import { useEffect, useState, type ReactNode } from "react";
import { titleCase } from "@/lib/title-case";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { ShiftsView } from "@/components/time/schedules/catalogue";
import { PatternsView } from "@/components/time/schedules/patterns";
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
  const [newPattern, setNewPattern] = useState(false);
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
        <div className="space-y-10">
          <SettingsSection
            title="Shifts"
            description="Working hours, breaks and how late someone can clock in. Patterns are made from these."
            action={
              <Button size="sm" variant="outline" onClick={() => setNewShift(true)}>
                <Plus /> New shift
              </Button>
            }
          >
            <ShiftsView newOpen={newShift} onNewOpenChange={setNewShift} />
          </SettingsSection>
          <SettingsSection
            title="Schedule patterns"
            description="Which shift each day of the week. Assign a pattern to employees on the Schedule tab."
            action={
              <Button size="sm" variant="outline" onClick={() => setNewPattern(true)}>
                <Plus /> New pattern
              </Button>
            }
          >
            <PatternsView newOpen={newPattern} onNewOpenChange={setNewPattern} />
          </SettingsSection>
        </div>
      ) : null}
    </div>
  );
}

function SettingsSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[1.0625rem] font-semibold">{titleCase(title)}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="shrink-0">{action}</div>
      </div>
      {children}
    </section>
  );
}
