import { createFileRoute } from "@tanstack/react-router";
import { HandCoins } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * C4 Settlement form. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kasbon/$id/pertanggungjawaban")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kasbon.id.pertanggungjawaban"
      icon={HandCoins}
      tone="amber"
      backTo="/app/kasbon"
    />
  ),
});
