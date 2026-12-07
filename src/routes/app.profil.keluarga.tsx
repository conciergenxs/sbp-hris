import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U4 Family. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/profil/keluarga")({
  component: () => (
    <PlaceholderScreen titleKey="screen.profil.keluarga" icon={Users} tone="plum" backTo="/app" />
  ),
});
