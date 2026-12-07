import { createFileRoute } from "@tanstack/react-router";
import { Clock3 } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * T1 Attendance tab. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kehadiran/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.kehadiran" icon={Clock3} tone="plum" backTo="/app" />
  ),
});
