import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U10 Settings. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/akun/pengaturan")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.akun.pengaturan"
      icon={Settings}
      tone="slate"
      backTo="/app/akun"
    />
  ),
});
