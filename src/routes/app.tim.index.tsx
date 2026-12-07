import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * M3 Team today. Owner: Inbox and manager agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/tim/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.tim" icon={Users} tone="plum" backTo="/app" />
  ),
});
