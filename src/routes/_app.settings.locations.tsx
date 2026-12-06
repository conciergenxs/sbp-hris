import { createFileRoute } from "@tanstack/react-router";
import { LocationsPage } from "@/components/settings/locations";

export const Route = createFileRoute("/_app/settings/locations")({
  component: LocationsPage,
});
