import { createFileRoute } from "@tanstack/react-router";
import { Timer } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * O2 Request form. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/lembur/baru")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.lembur.baru"
      icon={Timer}
      tone="violet"
      backTo="/app/lembur"
    />
  ),
});
