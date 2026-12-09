import { Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { I18nProvider } from "@/lib/app/i18n";
import { AppSessionProvider, useAppSession } from "@/lib/app/session";
import { DeviceFrame } from "@/components/mobile/device";
import { DemoTimeSheet } from "@/components/mobile/demo-time";
import { TabBarContext } from "@/components/mobile/screen";
import { TabBar, isTabRoot } from "@/components/mobile/tab-bar";
import { AppToaster } from "@/components/mobile/toast";
import { DocViewerProvider } from "@/components/mobile/doc-viewer";

/**
 * Layout for the employee app (/app/*): phone frame on desktop, full screen
 * on phones, session and PIN gate, tab bar on the four tab roots, the
 * document viewer (`useDocViewer()`), and the screen transition (push / pop
 * slide for the stack, fade between tabs).
 */
export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "SBP People" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { name: "theme-color", content: "#f5f1f4" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "SBP People" },
    ],
  }),
  component: AppLayout,
});

function AppLayout() {
  return (
    <I18nProvider>
      <AppSessionProvider>
        <DeviceFrame>
          <DocViewerProvider>
            <Gate />
          </DocViewerProvider>
          <AppToaster />
          <DemoTimeSheet />
        </DeviceFrame>
      </AppSessionProvider>
    </I18nProvider>
  );
}

const PUBLIC = ["/app/masuk"];
const LOCK = "/app/pin";

function Gate() {
  const { session, unlocked } = useAppSession();
  const navigate = useNavigate();
  const location = useRouterState({ select: (s) => s.location });
  const path = location.pathname.replace(/\/+$/, "") || "/app";
  const isPublic = PUBLIC.includes(path);
  const isLock = path === LOCK;

  const redirect = !session
    ? isPublic
      ? null
      : "/app/masuk"
    : !unlocked
      ? isLock
        ? null
        : LOCK
      : isPublic || isLock
        ? "/app"
        : null;

  useEffect(() => {
    if (!redirect) return;
    navigate({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      to: redirect as any,
      replace: true,
      search:
        redirect === LOCK && path !== "/app" && !isPublic ? ({ next: path } as never) : undefined,
    });
  }, [redirect, navigate, path, isPublic]);

  const motion = useTransition(path, location.state as { __TSR_index?: number });

  if (redirect) return null;

  const tabs = !!session && unlocked && isTabRoot(path);
  return (
    <TabBarContext.Provider value={tabs}>
      <div key={path} className={`absolute inset-0 ${motion}`}>
        <Outlet />
      </div>
      {tabs && session && <TabBar employeeId={session.employeeId} />}
    </TabBarContext.Provider>
  );
}

/** Picks the enter animation from the history direction. */
function useTransition(path: string, state: { __TSR_index?: number } | undefined) {
  const prev = useRef<{ path: string; index: number } | null>(null);
  const result = useRef("animate-app-fade");
  const index = state?.__TSR_index ?? 0;
  if (prev.current?.path !== path) {
    const before = prev.current;
    if (!before) result.current = "animate-app-fade";
    else if (isTabRoot(before.path) && isTabRoot(path)) result.current = "animate-app-fade";
    else if (index > before.index) result.current = "animate-app-push";
    else if (index < before.index) result.current = "animate-app-pop";
    else result.current = "animate-app-fade";
    prev.current = { path, index };
  }
  return result.current;
}
