import { createFileRoute } from "@tanstack/react-router";
import { History } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * T7 Attendance log. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kehadiran/riwayat/")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kehadiran.riwayat"
      icon={History}
      tone="plum"
      backTo="/app/kehadiran"
    />
  ),
});
