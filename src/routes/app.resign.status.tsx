import { createFileRoute } from "@tanstack/react-router";
import { DoorOpen } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * X2 Resignation status. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/resign/status")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.resign.status"
      icon={DoorOpen}
      tone="rose"
      backTo="/app/resign"
    />
  ),
});
