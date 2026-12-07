import { createFileRoute } from "@tanstack/react-router";
import { Landmark } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * N1 My loans (view only). Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/pinjaman/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.pinjaman" icon={Landmark} tone="slate" backTo="/app" />
  ),
});
