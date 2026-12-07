import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * U11 Reprimand list. Owner: Money and profile agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/akun/surat-peringatan/")({
  component: () => (
    <PlaceholderScreen
      titleKey="screen.akun.surat-peringatan"
      icon={ShieldAlert}
      tone="rose"
      backTo="/app/akun"
    />
  ),
});
