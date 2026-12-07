import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * K3 Directory. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/org/rekan-kerja")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.org.rekan-kerja"
      icon={Users}
      tone="blue"
      backTo="/app/org"
    />
  ),
});
