/**
 * Time off requests (Talenta: Time › Time off › Time off requests). Balance
 * history (with adjustments) and roster leave have their own sidebar entries;
 * old `?tab=` links are sent there.
 */
import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { BookOpen, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { LeaveRequestsView, PoliciesView } from "@/components/time/time-off/views";
import { RequestTimeOffDialog } from "@/components/time/time-off/dialogs";

export const Route = createFileRoute("/_app/time/time-off/")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { id?: string; policies?: boolean; tab?: string } => ({
    id: typeof s.id === "string" ? s.id : undefined,
    policies: s.tab === "policies" || s.policies === true || s.policies === "1" ? true : undefined,
    tab: typeof s.tab === "string" ? s.tab : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.tab === "transactions")
      throw redirect({
        to: "/time/time-off/balance-history",
        search: { tab: "log" },
        replace: true,
      });
    if (search.tab === "balances" || search.tab === "log")
      throw redirect({
        to: "/time/time-off/balance-history",
        search: { tab: search.tab === "log" ? "log" : undefined },
        replace: true,
      });
  },
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const [requestOpen, setRequestOpen] = useState(false);
  const [policiesOpen, setPoliciesOpen] = useState(!!search.policies);
  return (
    <div>
      <PageHeader
        title="Time off requests"
        actions={
          <>
            <Button variant="outline" onClick={() => setPoliciesOpen(true)}>
              <BookOpen /> Policies
            </Button>
            <Button onClick={() => setRequestOpen(true)}>
              <Plus /> Request time off
            </Button>
          </>
        }
      />
      <LeaveRequestsView focusId={search.id} />
      <Sheet open={policiesOpen} onOpenChange={setPoliciesOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-4xl">
          <SheetHeader className="border-b px-6 py-5 text-left">
            <SheetTitle>Time off policies</SheetTitle>
            <SheetDescription>
              Statutory leave under UU 13/2003 as amended, plus SBP's own. Cuti bersama days come
              out of annual leave.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <PoliciesView />
          </div>
        </SheetContent>
      </Sheet>
      <RequestTimeOffDialog open={requestOpen} onOpenChange={setRequestOpen} />
    </div>
  );
}
