import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SettingsHeader } from "@/components/settings/nav";
import { ComponentsTab } from "@/components/payroll/salary-setup";
import { NewComponentDialog } from "@/components/payroll/component-dialogs";

export const Route = createFileRoute("/_app/settings/pay-components")({
  component: PayComponentsPage,
});

function PayComponentsPage() {
  const [adding, setAdding] = useState(false);
  return (
    <div>
      <SettingsHeader
        title="Pay Components"
        description="What makes up a payslip and how each amount is calculated."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus /> Add component
          </Button>
        }
      />
      <ComponentsTab />
      <NewComponentDialog open={adding} onOpenChange={setAdding} />
    </div>
  );
}
