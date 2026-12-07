import { createFileRoute } from "@tanstack/react-router";
import { ReceiptText } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * R4 Detail. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/reimburse/$id")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.reimburse.id"
      icon={ReceiptText}
      tone="green"
      backTo="/app/reimburse"
    />
  ),
});
