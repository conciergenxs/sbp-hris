import { createFileRoute } from "@tanstack/react-router";
import { NotificationsPage } from "@/components/settings/notifications";

export const Route = createFileRoute("/_app/settings/notifications")({
  component: NotificationsPage,
});
