import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/time/live-attendance")({
  component: Page,
});

function Page() {
  return <PageHeader title="Live attendance" />;
}
