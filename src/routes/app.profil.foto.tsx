import { createFileRoute } from "@tanstack/react-router";
import { Camera } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U9 Profile and face photo. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/profil/foto")({
  component: () => (
    <PlaceholderScreen titleKey="screen.profil.foto" icon={Camera} tone="plum" backTo="/app" />
  ),
});
