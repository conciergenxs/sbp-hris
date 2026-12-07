import { createFileRoute } from "@tanstack/react-router";
import { TreePalm } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * L1 Time off overview. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/cuti/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.cuti" icon={TreePalm} tone="blue" backTo="/app" />
  ),
});
