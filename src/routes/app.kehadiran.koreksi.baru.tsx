import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * T9 Correction form. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kehadiran/koreksi/baru")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kehadiran.koreksi.baru"
      icon={CalendarClock}
      tone="orange"
      backTo="/app/kehadiran/koreksi"
    />
  ),
});
