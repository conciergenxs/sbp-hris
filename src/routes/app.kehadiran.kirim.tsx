import { createFileRoute } from "@tanstack/react-router";
import { Send } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * T4 Confirm and submit. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kehadiran/kirim")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kehadiran.kirim"
      icon={Send}
      tone="magenta"
      backTo="/app/kehadiran"
    />
  ),
});
