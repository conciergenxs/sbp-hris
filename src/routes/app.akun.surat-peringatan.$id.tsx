import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U12 Reprimand detail. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/akun/surat-peringatan/$id")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.akun.surat-peringatan.id"
      icon={ShieldAlert}
      tone="rose"
      backTo="/app/akun/surat-peringatan"
    />
  ),
});
