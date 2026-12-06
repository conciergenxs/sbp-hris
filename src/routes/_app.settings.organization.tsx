import { createFileRoute } from "@tanstack/react-router";
import { OrganizationPage } from "@/components/settings/organization";

export const Route = createFileRoute("/_app/settings/organization")({
  component: OrganizationPage,
});
