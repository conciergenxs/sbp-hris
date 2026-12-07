import { createFileRoute } from "@tanstack/react-router";
import { TreePalm } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * L5 Delegated to me. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/cuti/delegasi")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.cuti.delegasi"
      icon={TreePalm}
      tone="blue"
      backTo="/app/cuti"
    />
  ),
});
