import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarPlus } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { PlansView } from "@/components/time/overtime/plans";

export const Route = createFileRoute("/_app/time/overtime-planning")({
  validateSearch: (s: Record<string, unknown>): { id?: string } => ({
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  component: Page,
});

/** Overtime planning (Talenta: Time › Overtime planning): plan overtime before it's worked. */
function Page() {
  const search = Route.useSearch();
  const [newPlan, setNewPlan] = useState(false);
  return (
    <div>
      <PageHeader
        title="Overtime planning"
        actions={
          <Button onClick={() => setNewPlan(true)}>
            <CalendarPlus /> Create overtime plan
          </Button>
        }
      />
      <PlansView focusId={search.id} newOpen={newPlan} onNewOpenChange={setNewPlan} />
    </div>
  );
}
