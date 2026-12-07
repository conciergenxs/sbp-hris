import { createFileRoute } from "@tanstack/react-router";
import { ClipboardCheck } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * M1 Approval detail. Owner: Inbox and manager agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/persetujuan/$id")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.persetujuan.id"
      icon={ClipboardCheck}
      tone="magenta"
      backTo="/app/persetujuan"
    />
  ),
});
