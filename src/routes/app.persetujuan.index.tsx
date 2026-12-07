import { createFileRoute } from "@tanstack/react-router";
import { ClipboardCheck } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * Perlu persetujuan list (+ M2 bulk sheet). Owner: Inbox and manager agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/persetujuan/")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.persetujuan"
      icon={ClipboardCheck}
      tone="magenta"
      backTo="/app"
    />
  ),
});
