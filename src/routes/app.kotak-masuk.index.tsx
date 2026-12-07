import { createFileRoute } from "@tanstack/react-router";
import { Inbox } from "lucide-react";
import { PlaceholderScreen } from "@/components/mobile/placeholder";

/**
 * I1 Inbox (Notifikasi, Pengajuan saya, Perlu persetujuan). Owner: Inbox and manager agent (see APP-GUIDELINES.md, route map).
 * Placeholder: replace this file with the real screen.
 */
export const Route = createFileRoute("/app/kotak-masuk/")({
  component: () => (
    <PlaceholderScreen titleKey="screen.kotak-masuk" icon={Inbox} tone="plum" backTo="/app" />
  ),
});
