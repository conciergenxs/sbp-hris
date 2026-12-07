import { createFileRoute } from "@tanstack/react-router";
import { Megaphone } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * K2 Announcement detail. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/pengumuman/$id")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.pengumuman.id"
      icon={Megaphone}
      tone="plum"
      backTo="/app/pengumuman"
    />
  ),
});
