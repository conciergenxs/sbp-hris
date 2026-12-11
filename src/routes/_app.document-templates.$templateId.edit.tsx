import { createFileRoute } from "@tanstack/react-router";
import { TemplateEditor } from "@/components/productivity/documents";
import { useApi } from "@/lib/use-api";
import { getDocTemplate } from "@/lib/api/productivity";

export const Route = createFileRoute("/_app/document-templates/$templateId/edit")({
  component: Page,
});

function Page() {
  const { templateId } = Route.useParams();
  const t = useApi(() => getDocTemplate(templateId), [templateId]).data;
  return t ? <TemplateEditor key={t.id} template={t} /> : null;
}
