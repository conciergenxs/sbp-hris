import { createFileRoute } from "@tanstack/react-router";
import { ListChecks } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * J2 Task detail. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/onboarding/$taskId")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.onboarding.taskId"
      icon={ListChecks}
      tone="amber"
      backTo="/app/onboarding"
    />
  ),
});
