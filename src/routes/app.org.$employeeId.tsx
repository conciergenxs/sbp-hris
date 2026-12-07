import { createFileRoute } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * K3/K4 Colleague profile. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/org/$employeeId")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.org.employeeId"
      icon={UserRound}
      tone="blue"
      backTo="/app/org"
    />
  ),
});
