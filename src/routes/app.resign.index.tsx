import { createFileRoute } from "@tanstack/react-router";
import { DoorOpen } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * X1 Resignation form. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/resign/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.resign" icon={DoorOpen} tone="rose" backTo="/app" />
  ),
});
