import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * S1 My schedule. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/jadwal/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.jadwal" icon={CalendarDays} tone="teal" backTo="/app" />
  ),
});
