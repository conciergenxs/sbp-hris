import { createFileRoute } from "@tanstack/react-router";
import { BriefcaseBusiness } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U3 Employment info. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/profil/pekerjaan")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.profil.pekerjaan"
      icon={BriefcaseBusiness}
      tone="plum"
      backTo="/app"
    />
  ),
});
