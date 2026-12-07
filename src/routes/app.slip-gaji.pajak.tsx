import { createFileRoute } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * P4 Tax slips (1721-A1). Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/slip-gaji/pajak")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.slip-gaji.pajak"
      icon={FileText}
      tone="magenta"
      backTo="/app/slip-gaji"
    />
  ),
});
