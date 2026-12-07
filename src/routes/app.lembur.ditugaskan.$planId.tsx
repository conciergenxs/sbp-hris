import { createFileRoute } from "@tanstack/react-router";
import { Timer } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * O4 Claim form. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/lembur/ditugaskan/$planId")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.lembur.ditugaskan.planId"
      icon={Timer}
      tone="violet"
      backTo="/app/lembur/ditugaskan"
    />
  ),
});
