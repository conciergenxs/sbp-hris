import {
  Outlet,
  createFileRoute,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { ApiCacheContext } from "@/lib/use-api";
import { setMockLatency } from "@/mocks/runtime";
import { I18nProvider } from "@/lib/app/i18n";
import { AppSessionProvider, useAppSession } from "@/lib/app/session";
import { DeviceFrame } from "@/components/mobile/device";
import { DemoTimeSheet } from "@/components/mobile/demo-time";
import { DemoScenes } from "@/components/mobile/demo-scenes";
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
        <DeviceFrame aside={<DemoScenes />}>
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

  // The screen shown is the one the router has finished loading: keying on
  // the requested location would replay the old screen's enter animation
  // under the new key while the new route's code is still loading.
  const shown = useRouterState({ select: (s) => s.resolvedLocation ?? s.location });
  const shownPath = shown.pathname.replace(/\/+$/, "") || "/app";
  const motion = useTransition(shownPath, shown.state as { __TSR_index?: number });
  usePreloadScreens();

  if (redirect) return null;

  const tabs = !!session && unlocked && isTabRoot(shownPath);
  return (
    <TabBarContext.Provider value={tabs}>
      <div key={shownPath} className={`absolute inset-0 ${motion}`}>
        <ApiCacheContext.Provider value={{ scope: shownPath }}>
          <Outlet />
        </ApiCacheContext.Provider>
      </div>
      {tabs && session && <TabBar employeeId={session.employeeId} />}
    </TabBarContext.Provider>
  );
}

/**
 * Makes the app feel like one: the mock API answers almost at once (the
 * dashboard keeps its slower, network-like delay), so a new screen has its
 * data before its slide-in is visible instead of flashing a skeleton; and
 * every screen's code is fetched while the app is idle, so the first visit
 * to a screen doesn't wait on it.
 */
function usePreloadScreens() {
  const router = useRouter();
  useEffect(() => {
    const restore = setMockLatency(20, 70);
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 600));
    const id = idle(() => {
      for (const route of Object.values(router.routesById)) {
        if (route.id.startsWith("/app/")) void router.loadRouteChunk(route)?.catch(() => {});
      }
    });
    return () => {
      restore();
      (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
    };
  }, [router]);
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
