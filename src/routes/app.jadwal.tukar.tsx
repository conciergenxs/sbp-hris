import { createFileRoute } from "@tanstack/react-router";
import { Repeat2 } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * S3 Change-shift form. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/jadwal/tukar")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.jadwal.tukar"
      icon={Repeat2}
      tone="teal"
      backTo="/app/jadwal"
    />
  ),
});
