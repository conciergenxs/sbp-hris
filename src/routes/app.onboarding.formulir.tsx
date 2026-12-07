import { createFileRoute } from "@tanstack/react-router";
import { ClipboardList } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * J3 Onboarding form. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/onboarding/formulir")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.onboarding.formulir"
      icon={ClipboardList}
      tone="amber"
      backTo="/app/onboarding"
    />
  ),
});
