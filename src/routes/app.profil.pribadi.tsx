import { createFileRoute } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U2 Personal info. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/profil/pribadi")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.profil.pribadi"
      icon={UserRound}
      tone="plum"
      backTo="/app"
    />
  ),
});
