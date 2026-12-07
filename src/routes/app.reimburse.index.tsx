import { createFileRoute } from "@tanstack/react-router";
import { ReceiptText } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * R1 Overview. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/reimburse/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.reimburse" icon={ReceiptText} tone="green" backTo="/app" />
  ),
});
