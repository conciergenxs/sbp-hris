import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/employees/$employeeId")({
  component: Page,
});

function Page() {
  return <PageHeader title="Employee profile" />;
}
