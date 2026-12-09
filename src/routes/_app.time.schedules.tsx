import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CalendarCheck, Plus, Repeat } from "lucide-react";
import { PageHeader, Segmented } from "@/components/app/page";
import { HeaderActions } from "@/components/time/shared";
import { RosterView } from "@/components/time/schedules/roster";
import { PatternsView, ShiftsView } from "@/components/time/schedules/catalogue";
import { ShiftRequestsView } from "@/components/time/schedules/shift-requests";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { listShiftChanges } from "@/lib/api/time";

type Tab = "roster" | "shifts" | "patterns" | "requests";

export const Route = createFileRoute("/_app/time/schedules")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; id?: string; new?: boolean } => ({
    tab: ["roster", "shifts", "patterns", "requests"].includes(String(s.tab))
      ? (s.tab as Tab)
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
  const [tab, setTab] = useState<Tab>(search.tab ?? "roster");
  const [newShift, setNewShift] = useState(false);
  const [newRequest, setNewRequest] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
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
              label: "Assign shift",
              icon: CalendarCheck,
              onClick: () => {
                setTab("roster");
                setAssignOpen(true);
              },
            }}
            more={[
              {
                label: "New shift",
                icon: Plus,
                onClick: () => {
                  setTab("shifts");
                  setNewShift(true);
                },
              },
              {
                label: "Request shift change",
                icon: Repeat,
                onClick: () => {
                  setTab("requests");
                  setNewRequest(true);
                },
              },
            ]}
          />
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
          { value: "requests", label: "Shift changes", count: pending || undefined },
        ]}
      />
      {tab === "roster" ? (
        <RosterView assignOpen={assignOpen} onAssignOpenChange={setAssignOpen} />
      ) : null}
      {tab === "shifts" ? <ShiftsView newOpen={newShift} onNewOpenChange={setNewShift} /> : null}
      {tab === "patterns" ? <PatternsView /> : null}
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
    </div>
  );
}
