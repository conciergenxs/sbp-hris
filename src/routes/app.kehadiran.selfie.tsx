import { createFileRoute } from "@tanstack/react-router";
import { ScanFace } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * T3 Selfie camera. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kehadiran/selfie")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kehadiran.selfie"
      icon={ScanFace}
      tone="magenta"
      backTo="/app/kehadiran"
    />
  ),
});
