import { createFileRoute } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * M4 Team member month. Owner: Inbox and manager agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/tim/$employeeId")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.tim.employeeId"
      icon={UserRound}
      tone="plum"
      backTo="/app/tim"
    />
  ),
});
