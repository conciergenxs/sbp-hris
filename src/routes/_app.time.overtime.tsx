import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { OvertimeRequestsView } from "@/components/time/overtime/requests";

export const Route = createFileRoute("/_app/time/overtime")({
  validateSearch: (s: Record<string, unknown>): { id?: string; tab?: string } => ({
    id: typeof s.id === "string" ? s.id : undefined,
    tab: typeof s.tab === "string" ? s.tab : undefined,
  }),
  // Overtime planning has its own page now; old links to its tab go there.
  beforeLoad: ({ search }) => {
    if (search.tab === "plans")
      throw redirect({
        to: "/time/overtime-planning",
        search: { id: search.id },
        replace: true,
      });
  },
  component: Page,
});

/**
 * Overtime requests (Talenta: Time › Overtime). Planning has its own page;
 * the monthly summary and the policy calculator are hidden for now (their
 * views stay in components/time/overtime).
 */
function Page() {
  const search = Route.useSearch();
  const [newRequest, setNewRequest] = useState(false);
  return (
    <div>
      <PageHeader
        title="Overtime"
        actions={
          <Button onClick={() => setNewRequest(true)}>
            <Plus /> Request overtime
          </Button>
        }
      />
      <OvertimeRequestsView
        focusId={search.id}
        newOpen={newRequest}
        onNewOpenChange={setNewRequest}
      />
    </div>
  );
}
