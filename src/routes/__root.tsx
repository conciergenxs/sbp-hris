import {
  Outlet,
  Link,
  createRootRoute,
  redirect,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/session";
import { seedAppState } from "@/mocks/app/seed";
import "@/lib/sync-boot";

// The employee app's opening records (pending requests, the manager queue,
// loans and cash advances) go into the shared stores before any screen,
// dashboard or app, reads them. Idempotent.
seedAppState();

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="max-w-md text-center">
        <img src="/brand/sbp-mark.png" alt="" className="mx-auto h-14 w-14" />
        <h1 className="mt-6 text-2xl font-bold">We Couldn't Find That Page</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The link may be outdated, or the page was moved.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
        >
          Go to Home
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">This Page Didn't Load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Reload the page. If it happens again, contact your HR system administrator.
        </p>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-white"
        >
          Reload Page
        </button>
      </div>
    </div>
  );
}

/**
 * The employee app has its own domain: on a host with "mobile" in its name
 * (e.g. sbp-hris-mobile.vercel.app, mobile.example.com) everything outside
 * /app opens the app; the dashboard stays on the main domain.
 */
const MOBILE_HOST = /(^|[.-])mobile([.-]|$)/i;

export const Route = createRootRoute({
  beforeLoad: ({ location }) => {
    if (typeof window === "undefined" || !MOBILE_HOST.test(window.location.hostname)) return;
    if (location.pathname === "/app" || location.pathname.startsWith("/app/")) return;
    throw redirect({ to: "/app", replace: true });
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "SBP People" },
      { name: "description", content: "SBP People, the HR system of SBP Group." },
      { name: "theme-color", content: "#3a1236" },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/brand/sbp-mark.png" },
      { rel: "apple-touch-icon", href: "/brand/sbp-mark.png" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <AuthProvider>
      <TooltipProvider delayDuration={200}>
        <Outlet />
        <Toaster position="bottom-right" richColors closeButton />
      </TooltipProvider>
    </AuthProvider>
  );
}
