import { createFileRoute } from "@tanstack/react-router";
import { ApprovalRulesPage } from "@/components/settings/approvals";

export const Route = createFileRoute("/_app/settings/approvals")({
  component: ApprovalRulesPage,
});
