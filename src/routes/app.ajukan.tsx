import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * Request type list (full page). Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/ajukan")({
  component: () => (
    <PlaceholderScreen titleKey="screen.ajukan" icon={Plus} tone="magenta" backTo="/app" />
  ),
});
