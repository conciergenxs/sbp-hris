/**
 * Roster leave (Talenta: Time › Time off › Roster leave): days worked turn
 * into leave. Add the employees on a roster, then convert their balance.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { RosterLeaveView } from "@/components/time/time-off/roster";

export const Route = createFileRoute("/_app/time/time-off/roster-leave")({
  component: Page,
});

function Page() {
  const [pickerOpen, setPickerOpen] = useState(false);
  return (
    <div>
      <PageHeader
        title="Roster leave"
        actions={
          <Button onClick={() => setPickerOpen(true)}>
            <UserPlus /> Add employees
          </Button>
        }
      />
      <RosterLeaveView pickerOpen={pickerOpen} onPickerOpenChange={setPickerOpen} />
    </div>
  );
}
