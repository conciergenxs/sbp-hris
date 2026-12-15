import {
  Outlet,
  createFileRoute,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { ApiCacheContext } from "@/lib/use-api";
import { setMockLatency } from "@/mocks/runtime";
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
  // The page on screen is the one the router has finished loading.
  const shownPath = useRouterState({
    select: (s) => (s.resolvedLocation ?? s.location).pathname,
  });
  usePreloadPages();

  // Demo: the public link (the root) opens the employee app straight away;
  // the dashboard is reached through /sign-in. While the router moves on to
  // /app this layout is still mounted for a moment, so leave that alone.
  useEffect(() => {
    if (!ready || session) return;
    if (pathname === "/app" || pathname.startsWith("/app/")) return;
    navigate({ to: pathname === "/" ? "/app" : "/sign-in", replace: true });
  }, [ready, session, navigate, pathname]);

  if (!ready || !session) return <div className="min-h-screen bg-canvas" />;

  const group = groupForPath(pathname);
  const isOwnProfile = pathname === `/employees/${session.employee.id}`;
  const allowed = !group || session.can(group.key) || isOwnProfile;

  return (
    <AppShell>
      {allowed ? (
        <ApiCacheContext.Provider value={{ scope: shownPath }}>
          <Outlet />
        </ApiCacheContext.Provider>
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

/**
 * Page changes without a blank flash, as in the employee app: the mock API
 * answers almost at once, a page opened again shows its last data while it
 * refreshes (the screen cache above), and every page's code is fetched while
 * the browser is idle, so the first visit doesn't wait on it either.
 */
function usePreloadPages() {
  const router = useRouter();
  useEffect(() => {
    const restore = setMockLatency(20, 70);
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 600));
    const id = idle(() => {
      for (const route of Object.values(router.routesById)) {
        if (route.id.startsWith("/_app/")) void router.loadRouteChunk(route)?.catch(() => {});
      }
    });
    return () => {
      restore();
      (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
    };
  }, [router]);
}
