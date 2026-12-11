import { createFileRoute } from "@tanstack/react-router";
import { FormDetail } from "@/components/productivity/form-detail";

/** One form: summary, responses and questions. */
export const Route = createFileRoute("/_app/forms/$formId")({
  component: Page,
});

function Page() {
  const { formId } = Route.useParams();
  return <FormDetail key={formId} formId={formId} />;
}
