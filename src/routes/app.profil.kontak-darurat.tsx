import { createFileRoute } from "@tanstack/react-router";
import { Phone } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U5 Emergency contacts. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/profil/kontak-darurat")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.profil.kontak-darurat"
      icon={Phone}
      tone="rose"
      backTo="/app"
    />
  ),
});
