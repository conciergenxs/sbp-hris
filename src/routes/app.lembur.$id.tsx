import { createFileRoute } from "@tanstack/react-router";
import { Timer } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * O5 Request detail. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/lembur/$id")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.lembur.id"
      icon={Timer}
      tone="violet"
      backTo="/app/lembur"
    />
  ),
});
