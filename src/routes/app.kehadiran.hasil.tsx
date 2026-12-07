import { createFileRoute } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * T5 Result. Owner: Attendance agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kehadiran/hasil")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kehadiran.hasil"
      icon={CircleCheck}
      tone="green"
      backTo="/app/kehadiran"
    />
  ),
});
