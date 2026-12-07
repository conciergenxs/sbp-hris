import { createFileRoute } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * J1 Onboarding home. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/onboarding/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.onboarding" icon={Sparkles} tone="amber" backTo="/app" />
  ),
});
