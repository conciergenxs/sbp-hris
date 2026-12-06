import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";

export const Route = createFileRoute("/_app/finance/loans")({
  component: Page,
});

function Page() {
  return <PageHeader title="Loans" />;
}
