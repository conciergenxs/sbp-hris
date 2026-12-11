import { createFileRoute } from "@tanstack/react-router";
import { TemplateEditor } from "@/components/productivity/documents";

export const Route = createFileRoute("/_app/document-templates/new")({
  component: () => <TemplateEditor />,
});
