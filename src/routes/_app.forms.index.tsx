import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { FormsView } from "@/components/productivity/forms";

/** Talenta's Productivity › Forms & surveys. */
export const Route = createFileRoute("/_app/forms/")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title="Forms & surveys"
        description="Surveys, polls and forms for employees, answered in the SBP People app."
        actions={
          <Button onClick={() => navigate({ to: "/forms/new" })}>
            <Plus /> Create form
          </Button>
        }
      />
      <FormsView />
    </>
  );
}
