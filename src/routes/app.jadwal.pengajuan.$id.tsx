import { createFileRoute } from "@tanstack/react-router";
import { Repeat2 } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * S4 Shift request detail. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/jadwal/pengajuan/$id")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.jadwal.pengajuan.id"
      icon={Repeat2}
      tone="teal"
      backTo="/app/jadwal/pengajuan"
    />
  ),
});
