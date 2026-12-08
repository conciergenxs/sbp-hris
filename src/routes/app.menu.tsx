import { createFileRoute } from "@tanstack/react-router";
import { useT } from "@/lib/app/i18n";
import { Header, Screen, ScreenBody } from "@/components/mobile";
import { MenuGroups } from "@/components/mobile/all-menu-sheet";

/** Every shortcut as a page (Beranda opens the same list as a sheet). */
export const Route = createFileRoute("/app/menu")({
  component: AllMenu,
});

function AllMenu() {
  const { t } = useT();
  return (
    <Screen header={<Header title={t("menu.title")} large />}>
      <ScreenBody>
        <div className="rounded-app-card bg-app-surface px-3 py-5 shadow-app-card">
          <MenuGroups />
        </div>
      </ScreenBody>
    </Screen>
  );
}
