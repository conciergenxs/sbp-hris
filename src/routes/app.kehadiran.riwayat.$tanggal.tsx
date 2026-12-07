import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * T8 Day detail. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kehadiran/riwayat/$tanggal")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kehadiran.riwayat.tanggal"
      icon={CalendarDays}
      tone="plum"
      backTo="/app/kehadiran/riwayat"
    />
  ),
});
