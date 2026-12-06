import { createFileRoute } from "@tanstack/react-router";
import { CompanyProfilePage } from "@/components/settings/company-profile";

export const Route = createFileRoute("/_app/settings/")({
  component: CompanyProfilePage,
});
