import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/recruitment/talent-pool")({
  component: Page,
});

function Page() {
  return <PageHeader title="Talent pool" />;
}
