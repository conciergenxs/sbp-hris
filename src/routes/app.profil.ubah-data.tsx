import { createFileRoute } from "@tanstack/react-router";
import { UserPen } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U8 Change-data form. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/profil/ubah-data")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.profil.ubah-data"
      icon={UserPen}
      tone="slate"
      backTo="/app"
    />
  ),
});
