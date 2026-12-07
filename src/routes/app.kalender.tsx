import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * K1 Calendar. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kalender")({
  component: () => (
    <PlaceholderScreen titleKey="screen.kalender" icon={CalendarDays} tone="green" backTo="/app" />
  ),
});
