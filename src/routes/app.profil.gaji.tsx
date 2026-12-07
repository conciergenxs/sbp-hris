import { createFileRoute } from "@tanstack/react-router";
import { Landmark } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U7 Payroll info. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/profil/gaji")({
  component: () => (
    <PlaceholderScreen titleKey="screen.profil.gaji" icon={Landmark} tone="magenta" backTo="/app" />
  ),
});
