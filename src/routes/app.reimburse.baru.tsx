import { createFileRoute } from "@tanstack/react-router";
import { ReceiptText } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * R2 Request form (R3 item sheet inside). Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/reimburse/baru")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.reimburse.baru"
      icon={ReceiptText}
      tone="green"
      backTo="/app/reimburse"
    />
  ),
});
