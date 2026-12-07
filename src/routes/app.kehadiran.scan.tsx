import { createFileRoute } from "@tanstack/react-router";
import { ScanLine } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * T2 QR scanner. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kehadiran/scan")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kehadiran.scan"
      icon={ScanLine}
      tone="magenta"
      backTo="/app/kehadiran"
    />
  ),
});
