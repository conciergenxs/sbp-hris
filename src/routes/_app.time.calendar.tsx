import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarPlus, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { CalendarPage } from "@/components/time/calendar";

export const Route = createFileRoute("/_app/time/calendar")({
  component: Page,
});

function Page() {
  const [requestOpen, setRequestOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  return (
    <div>
      <PageHeader
        title="Calendar"
        description="Public holidays, collective leave, company events and who's off, by site."
        actions={
          <>
            <Button variant="outline" onClick={() => setEventOpen(true)}>
              <CalendarPlus /> Add event
            </Button>
            <Button onClick={() => setRequestOpen(true)}>
              <Plus /> Request time off
            </Button>
          </>
        }
      />
      <CalendarPage
        requestOpen={requestOpen}
        onRequestOpenChange={setRequestOpen}
        eventOpen={eventOpen}
        onEventOpenChange={setEventOpen}
      />
    </div>
  );
}
