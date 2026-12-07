import { createFileRoute } from "@tanstack/react-router";
import { GraduationCap } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U6 Education and experience. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/profil/pendidikan")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.profil.pendidikan"
      icon={GraduationCap}
      tone="plum"
      backTo="/app"
    />
  ),
});
