import { createFileRoute } from "@tanstack/react-router";
import { TemplateDetail } from "@/components/productivity/documents";

/** One template: the letter on paper, its details and recent letters. */
export const Route = createFileRoute("/_app/document-templates/$templateId/")({
  component: Page,
});

function Page() {
  const { templateId } = Route.useParams();
  return <TemplateDetail key={templateId} templateId={templateId} />;
}
