/**
 * Time off transaction (Talenta: Time › Time off › Time off transaction):
 * admin changes to balances, grouped per transaction.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { TransactionsView } from "@/components/time/time-off/history";
import { AdjustBalanceDialog } from "@/components/time/time-off/dialogs";

export const Route = createFileRoute("/_app/time/time-off/transactions")({
  component: Page,
});

function Page() {
  const [adjustOpen, setAdjustOpen] = useState(false);
  return (
    <div>
      <PageHeader
        title="Time off transaction"
        actions={
          <Button onClick={() => setAdjustOpen(true)}>
            <SlidersHorizontal /> Adjust balance
          </Button>
        }
      />
      <TransactionsView />
      <AdjustBalanceDialog open={adjustOpen} onOpenChange={setAdjustOpen} />
    </div>
  );
}
