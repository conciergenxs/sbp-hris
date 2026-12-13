import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, UserX } from "lucide-react";
import {
  EmptyState,
  InsetDividers,
  LoadingBlock,
  PageHeader,
  Segmented,
  SubTabs,
} from "@/components/app/page";
import { Button } from "@/components/ui/button";
import {
  ProfileAttention,
  ProfileHeader,
  type HeaderAction,
} from "@/components/employees/profile-header";
import { employeeProfileTabs, type ProfileTabContext } from "@/components/employees/profile-tabs";
import { PersonalSheet } from "@/components/employees/tab-personal";
import { TransferDialog } from "@/components/employees/transfer-dialog";
import { ResignDialog } from "@/components/employees/resign-dialog";
import {
  ContractActionDialog,
  RehireDialog,
  ReprimandDialog,
} from "@/components/employees/action-dialogs";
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
  const visible = ctx ? employeeProfileTabs.filter((t) => !t.visible || t.visible(ctx)) : [];
  const tabs = visible.filter((t) => !t.parent);
  const active = visible.find((t) => t.key === tab) ?? tabs[0];
  // A top tab and the sub-tabs grouped under it (Personal: data, family; Payroll: setup, payslips).
  const top = active?.parent ? tabs.find((t) => t.key === active.parent) : active;
  const subs = top ? [top, ...visible.filter((t) => t.parent === top.key)] : [];
  const go = (key: string) =>
    navigate({
      to: "/employees/$employeeId",
      params: { employeeId },
      search: { tab: key },
      replace: true,
    });

  const raw = employeeById(employeeId);
  const outOfScope = raw && !isSelf && !scope.visibleEmployee(raw);

  if (error || !raw || outOfScope) {
    return (
      <div>
        <PageHeader
          title="Employee profile"
          breadcrumb={[{ label: "Employee directory", to: "/employees" }, { label: "Profile" }]}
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
      <nav className="mb-5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Link to="/employees" className="hover:text-foreground">
          Employee directory
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span className="truncate text-foreground">{data.employee.fullName}</span>
      </nav>

      <ProfileHeader profile={data} canEdit={canEdit} onAction={setAction} />
      <ProfileAttention profile={data} canEdit={canEdit} onAction={setAction} compact />
      <Segmented
        className="mb-5"
        value={top?.key ?? active.key}
        onChange={go}
        options={tabs.map((t) => ({ value: t.key, label: t.short ?? t.label }))}
      />
      {subs.length > 1 ? (
        <SubTabs
          className="-mt-1 mb-5"
          value={active.key}
          onChange={go}
          options={subs.map((t) => ({ value: t.key, label: t.subLabel ?? t.label }))}
        />
      ) : null}
      <InsetDividers>
        <div key={active.key}>{active.render(ctx)}</div>
      </InsetDividers>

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
      <ContractActionDialog
        open={action === "renew" || action === "permanent"}
        onOpenChange={(v) => !v && setAction(null)}
        employeeId={employeeId}
        action={action === "renew" ? "renew" : "permanent"}
      />
      <RehireDialog
        open={action === "rehire"}
        onOpenChange={(v) => !v && setAction(null)}
        employeeId={employeeId}
      />
    </div>
  );
}
