/**
 * Balance history (Talenta: Time › Time off › Balance history): the balance
 * of every employee. The movement log and manual adjustments are taken out
 * at SBP's request; balances follow requests, accruals and carry-over.
 */
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page";
import { BalancesView } from "@/components/time/time-off/views";

export const Route = createFileRoute("/_app/time/time-off/balance-history")({
  component: Page,
});

function Page() {
  return (
    <div>
      <PageHeader title="Balance history" />
      <BalancesView />
    </div>
  );
}
