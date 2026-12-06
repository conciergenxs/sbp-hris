import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/insights")({
  component: Page,
});

function Page() {
  return <PageHeader title="Insights" />;
}
