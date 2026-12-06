import { createFileRoute } from "@tanstack/react-router";
import { AuditLogPage } from "@/components/settings/audit-log";

export const Route = createFileRoute("/_app/settings/audit-log")({
  component: AuditLogPage,
});
