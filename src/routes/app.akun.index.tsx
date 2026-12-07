import { createFileRoute } from "@tanstack/react-router";
import { CircleUserRound } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U1 Account tab. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/akun/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.akun" icon={CircleUserRound} tone="plum" backTo="/app" />
  ),
});
