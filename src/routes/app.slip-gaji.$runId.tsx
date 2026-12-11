import { createFileRoute } from "@tanstack/react-router";
import { PayslipGate } from "@/components/mobile/account/payslip-lock";
import { PayslipScreen } from "@/components/mobile/account/payslip-view";

/** One month's payslip (notification links), on the same screen as Slip gaji. */
export const Route = createFileRoute("/app/slip-gaji/$runId")({
  component: function PayslipMonth() {
    const { runId } = Route.useParams();
    return (
      <PayslipGate backTo="/app">
        <PayslipScreen runId={runId} />
      </PayslipGate>
    );
  },
});
