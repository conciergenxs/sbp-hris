import { createFileRoute } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U13/K5 Documents. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/dokumen")({
  component: () => (
    <PlaceholderScreen titleKey="screen.dokumen" icon={FileText} tone="blue" backTo="/app" />
  ),
});
