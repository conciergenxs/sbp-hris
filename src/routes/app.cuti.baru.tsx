import { createFileRoute } from "@tanstack/react-router";
import { TreePalm } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * L3 Request form. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/cuti/baru")({
  component: () => (
    <PlaceholderScreen titleKey="screen.cuti.baru" icon={TreePalm} tone="blue" backTo="/app/cuti" />
  ),
});
