import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/recruitment/jobs/$jobId")({
  component: Page,
});

function Page() {
  return <PageHeader title="Job opening" />;
}
