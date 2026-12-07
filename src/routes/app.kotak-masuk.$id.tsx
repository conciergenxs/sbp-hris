import { createFileRoute } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * I3 Notification / my request detail. Owner: Inbox and manager agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kotak-masuk/$id")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.kotak-masuk.id"
      icon={Bell}
      tone="plum"
      backTo="/app/kotak-masuk"
    />
  ),
});
