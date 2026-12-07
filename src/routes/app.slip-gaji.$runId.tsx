import { createFileRoute } from "@tanstack/react-router";
import { Wallet } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * P3 Payslip detail. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/slip-gaji/$runId")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.slip-gaji.runId"
      icon={Wallet}
      tone="magenta"
      backTo="/app/slip-gaji"
    />
  ),
});
