import { createFileRoute } from "@tanstack/react-router";
import { HandCoins } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * C1 My cash advances. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kasbon/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.kasbon" icon={HandCoins} tone="amber" backTo="/app" />
  ),
});
