import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/employees/new")({
  component: Page,
});

function Page() {
  return <PageHeader title="Add employee" />;
}
