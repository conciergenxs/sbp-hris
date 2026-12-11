import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { DocumentTemplatesView } from "@/components/productivity/documents";

/** Talenta's Productivity › Document templates. */
export const Route = createFileRoute("/_app/document-templates/")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title="Document templates"
        description="Letters filled in from employee data, numbered, and saved to their files."
        actions={
          <Button onClick={() => navigate({ to: "/document-templates/new" })}>
            <Plus /> Create template
          </Button>
        }
      />
      <DocumentTemplatesView />
    </>
  );
}
