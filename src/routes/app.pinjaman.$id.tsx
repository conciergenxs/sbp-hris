import { createFileRoute } from "@tanstack/react-router";
import { Landmark } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * N2 Loan detail and schedule. Owner: Requests agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/pinjaman/$id")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.pinjaman.id"
      icon={Landmark}
      tone="slate"
      backTo="/app/pinjaman"
    />
  ),
});
