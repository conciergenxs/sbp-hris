import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { UserX } from "lucide-react";
import { EmptyState, LoadingBlock, PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProfileHeader, type HeaderAction } from "@/components/employees/profile-header";
import { employeeProfileTabs, type ProfileTabContext } from "@/components/employees/profile-tabs";
import { PersonalSheet } from "@/components/employees/tab-personal";
import { TransferDialog } from "@/components/employees/transfer-dialog";
import { ResignDialog } from "@/components/employees/resign-dialog";
import { ReprimandDialog } from "@/components/employees/action-dialogs";
import { getEmployeeProfile } from "@/lib/api/employees";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";

export const Route = createFileRoute("/_app/employees/$employeeId")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => ({
    tab: typeof s.tab === "string" ? s.tab : undefined,
  }),
  component: Page,
});

function Page() {
  const { employeeId } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = useNavigate();
  const session = useSession();
  const scope = useScope();
  const { data, loading, error } = useApi(() => getEmployeeProfile(employeeId), [employeeId]);
  const [action, setAction] = useState<HeaderAction | null>(null);

  const isSelf = session.employee.id === employeeId;
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const canSeePayroll = session.can("payroll") || session.role.key === "super-admin" || isSelf;
  const ctx: ProfileTabContext | null = useMemo(
    () =>
      data
        ? { profile: data, session, canEdit, canSeePayroll, canEditPayroll: session.can("payroll") }
        : null,
    [data, session, canEdit, canSeePayroll],
  );
  const tabs = ctx ? employeeProfileTabs.filter((t) => !t.visible || t.visible(ctx)) : [];
  const active = tabs.find((t) => t.key === tab) ?? tabs[0];

  const raw = employeeById(employeeId);
  const outOfScope = raw && !isSelf && !scope.visibleEmployee(raw);

  if (error || !raw || outOfScope) {
    return (
      <div>
        <PageHeader
          title="Employee profile"
          breadcrumb={[{ label: "Employees", to: "/employees" }, { label: "Profile" }]}
        />
        <EmptyState
          icon={UserX}
          title={outOfScope ? "This employee isn't in your scope" : "Employee not found"}
          description={
            outOfScope
              ? "Switch company in the top bar, or ask a Super Admin for access."
              : "The profile may have been removed or the link is incorrect."
          }
          action={
            <Button variant="outline" asChild>
              <Link to="/employees">Back to directory</Link>
            </Button>
          }
        />
      </div>
    );
  }
  if (loading && !data) return <LoadingBlock label="Loading profile" />;
  if (!data || !ctx || !active) return null;

  return (
    <div>
      <nav className="mb-3 flex items-center gap-1 text-xs text-muted-foreground">
        <Link to="/employees" className="hover:text-foreground">
          Employees
        </Link>
        <span>/</span>
        <span className="truncate text-foreground">{data.employee.fullName}</span>
      </nav>
      <ProfileHeader profile={data} canEdit={canEdit} onAction={setAction} />

      <Tabs
        value={active.key}
        onValueChange={(v) =>
          navigate({
            to: "/employees/$employeeId",
            params: { employeeId },
            search: { tab: v },
            replace: true,
          })
        }
      >
        <div className="-mx-1 mb-4 overflow-x-auto px-1">
          <TabsList className="h-10">
            {tabs.map((t) => (
              <TabsTrigger key={t.key} value={t.key} className="px-3.5 py-1.5">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      <div key={active.key}>{active.render(ctx)}</div>

      <PersonalSheet
        open={action === "edit"}
        onOpenChange={(v) => !v && setAction(null)}
        employee={data.employee}
      />
      <TransferDialog
        open={action === "transfer"}
        onOpenChange={(v) => !v && setAction(null)}
        employeeId={employeeId}
      />
      <ResignDialog
        open={action === "resign"}
        onOpenChange={(v) => !v && setAction(null)}
        employeeId={employeeId}
      />
      <ReprimandDialog
        open={action === "reprimand"}
        onOpenChange={(v) => !v && setAction(null)}
        employeeId={employeeId}
      />
    </div>
  );
}
