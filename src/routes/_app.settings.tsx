import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { SettingsNav } from "@/components/settings/nav";
import { SHOW_SETTINGS } from "@/lib/features";

export const Route = createFileRoute("/_app/settings")({
  // Hidden for now (see features.ts): a settings link lands on Home.
  beforeLoad: () => {
    if (!SHOW_SETTINGS) throw redirect({ to: "/", replace: true });
  },
  component: SettingsLayout,
});

function SettingsLayout() {
  return (
    <div className="grid gap-6 gap-y-6 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-x-10">
      <SettingsNav />
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
