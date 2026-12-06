import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/employees/manpower-planning")({
  component: Page,
});

function Page() {
  return <PageHeader title="Manpower planning" />;
}
