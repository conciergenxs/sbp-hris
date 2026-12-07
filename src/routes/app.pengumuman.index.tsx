import { createFileRoute } from "@tanstack/react-router";
import { Megaphone } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * K2 Announcements. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/pengumuman/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.pengumuman" icon={Megaphone} tone="plum" backTo="/app" />
  ),
});
