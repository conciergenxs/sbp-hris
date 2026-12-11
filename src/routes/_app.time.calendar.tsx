import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarPlus } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { CalendarPage } from "@/components/time/calendar";

export const Route = createFileRoute("/_app/time/calendar")({
  component: Page,
});

function Page() {
  const [eventOpen, setEventOpen] = useState(false);
  return (
    <div>
      <PageHeader
        title="Calendar"
        actions={
          <Button onClick={() => setEventOpen(true)}>
            <CalendarPlus /> Add event
          </Button>
        }
      />
      <CalendarPage eventOpen={eventOpen} onEventOpenChange={setEventOpen} />
    </div>
  );
}
