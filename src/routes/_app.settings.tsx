import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SettingsNav } from "@/components/settings/nav";

export const Route = createFileRoute("/_app/settings")({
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
