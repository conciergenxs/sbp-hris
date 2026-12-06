import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/performance/reviews/")({
  component: Page,
});

function Page() {
  return <PageHeader title="Review cycles" />;
}
