import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { FormBuilder, TemplateGallery } from "@/components/productivity/form-builder";
import { useApi } from "@/lib/use-api";
import { getFormDetail } from "@/lib/api/productivity";

/** Create a form: pick a template, then build it. `edit` reopens a draft. */
export const Route = createFileRoute("/_app/forms/new")({
  validateSearch: (s: Record<string, unknown>): { template?: string; edit?: string } => ({
    ...(typeof s.template === "string" ? { template: s.template } : {}),
    ...(typeof s.edit === "string" ? { edit: s.edit } : {}),
  }),
  component: Page,
});

function Page() {
  const { template, edit } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const draft = useApi(() => (edit ? getFormDetail(edit) : Promise.resolve(null)), [edit]).data;

  if (edit) return draft ? <FormBuilder key={edit} draft={draft.form} /> : null;
  if (!template) return <TemplateGallery onPick={(t) => navigate({ search: { template: t } })} />;
  return (
    <FormBuilder
      key={template}
      template={template}
      onBack={() => navigate({ search: {}, replace: true })}
    />
  );
}
