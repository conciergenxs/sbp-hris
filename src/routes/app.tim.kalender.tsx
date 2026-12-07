import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * M5 Team calendar. Owner: Inbox and manager agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/tim/kalender")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.tim.kalender"
      icon={CalendarDays}
      tone="plum"
      backTo="/app/tim"
    />
  ),
});
