import { createFileRoute } from "@tanstack/react-router";
import { SettingsHeader } from "@/components/settings/nav";
import { StructureTab } from "@/components/payroll/salary-setup";

export const Route = createFileRoute("/_app/settings/salary-structure")({
  component: SalaryStructurePage,
});

function SalaryStructurePage() {
  return (
    <div>
      <SettingsHeader
        title="Salary Structure"
        description="Salary bands and position allowance for each job level."
      />
      <StructureTab />
    </div>
  );
}
