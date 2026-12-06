import { createFileRoute } from "@tanstack/react-router";
import { IntegrationsPage } from "@/components/settings/integrations";

export const Route = createFileRoute("/_app/settings/integrations")({
  component: IntegrationsPage,
});
