import { createFileRoute } from "@tanstack/react-router";
import { PayslipGate } from "@/components/mobile/account/payslip-lock";
import { PayslipScreen } from "@/components/mobile/account/payslip-view";

/** Slip gaji: the latest month, with the month picked on the card. */
export const Route = createFileRoute("/app/slip-gaji/")({
  component: () => (
    <PayslipGate backTo="/app">
      <PayslipScreen />
    </PayslipGate>
  ),
});
