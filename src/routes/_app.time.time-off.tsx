import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/time/time-off")({
  component: Page,
});

function Page() {
  return <PageHeader title="Time off" />;
}
