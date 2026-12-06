import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/company/announcements")({
  component: Page,
});

function Page() {
  return <PageHeader title="Announcements" />;
}
