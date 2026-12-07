import { createFileRoute } from "@tanstack/react-router";
import { Network } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * K4 Org chart. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/org/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.org" icon={Network} tone="plum" backTo="/app" />
  ),
});
