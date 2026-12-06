import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/finance/cash-advance")({
  component: Page,
});

function Page() {
  return <PageHeader title="Cash advance" />;
}
