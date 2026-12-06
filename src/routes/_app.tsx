import { Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/session";
import { AppShell } from "@/components/app/shell";
import { groupForPath } from "@/lib/nav";
import { EmptyState } from "@/components/app/page";
import { Lock } from "lucide-react";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const { session, ready } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (ready && !session) navigate({ to: "/sign-in", replace: true });
  }, [ready, session, navigate]);

  if (!ready || !session) return <div className="min-h-screen bg-canvas" />;

  const group = groupForPath(pathname);
  const isOwnProfile = pathname === `/employees/${session.employee.id}`;
  const allowed = !group || session.can(group.key) || isOwnProfile;

  return (
    <AppShell>
      {allowed ? (
        <Outlet />
      ) : (
        <EmptyState
          icon={Lock}
          title="You don't have access to this page"
          description={`Your role (${session.role.name}) doesn't include ${group?.label}. Ask a Super Admin to update your access.`}
        />
      )}
    </AppShell>
  );
}
