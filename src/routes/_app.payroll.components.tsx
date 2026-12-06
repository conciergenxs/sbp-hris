import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/payroll/components")({
  component: Page,
});

function Page() {
  return <PageHeader title="Salary & components" />;
}
