import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/recruitment/candidates")({
  component: Page,
});

function Page() {
  return <PageHeader title="Candidates" />;
}
