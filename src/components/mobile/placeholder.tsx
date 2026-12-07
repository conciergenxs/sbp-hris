import { useContext } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { EmptyState } from "@/components/mobile/empty-state";
import { Header, Screen, TabBarContext } from "@/components/mobile/screen";
import { PillButton } from "@/components/mobile/pill-button";
import type { TileTone } from "@/components/mobile/icon-tile";

/**
 * Scaffold for a route whose screen hasn't been built yet: a real header and
 * a quiet empty state, so every tap in the app lands somewhere. Feature
 * owners replace the whole route file.
 */
export function PlaceholderScreen({
  titleKey,
  icon,
  tone = "plum",
  backTo = "/app",
}: {
  titleKey: string;
  icon: LucideIcon;
  tone?: TileTone;
  backTo?: string;
}) {
  const { t } = useT();
  const navigate = useNavigate();
  const tabRoot = useContext(TabBarContext);
  return (
    <Screen header={<Header title={t(titleKey)} large={tabRoot} back={!tabRoot} backTo={backTo} />}>
      <EmptyState
        icon={icon}
        tone={tone}
        title={t(titleKey)}
        body={t("placeholder.body")}
        action={
          !tabRoot && (
            <PillButton variant="secondary" size="md" onClick={() => navigate({ to: "/app" })}>
              {t("common.backHome")}
            </PillButton>
          )
        }
        className="pt-16"
      />
    </Screen>
  );
}
