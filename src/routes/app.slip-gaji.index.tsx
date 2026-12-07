import { createFileRoute } from "@tanstack/react-router";
import { Wallet } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * P1 Unlock + P2 Payslip list. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/slip-gaji/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.slip-gaji" icon={Wallet} tone="magenta" backTo="/app" />
  ),
});
