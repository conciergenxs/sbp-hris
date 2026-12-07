import { createFileRoute } from "@tanstack/react-router";
import { TreePalm } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * L2 Balance detail. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/cuti/saldo")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.cuti.saldo"
      icon={TreePalm}
      tone="blue"
      backTo="/app/cuti"
    />
  ),
});
