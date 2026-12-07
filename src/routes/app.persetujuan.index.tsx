import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { myApprovals } from "@/lib/api/app";
import { Header, IconButton, Screen, ScreenBody } from "@/components/mobile";
import { ApprovalsView } from "@/components/mobile/inbox/approvals";

export const Route = createFileRoute("/app/persetujuan/")({
  component: Approvals,
});

function Approvals() {
  const { t } = useT();
  const me = useMe();
  const navigate = useNavigate();
  const { data } = useApi(() => myApprovals(me.id), [me.id]);
  return (
    <Screen
      onRefresh={() => invalidate()}
      header={
        <Header
          large
          title={t("screen.persetujuan")}
          subtitle={data ? t("appr.subtitle", { n: data.length }) : " "}
          backTo="/app"
          action={
            <IconButton
              icon={Users}
              label={t("screen.tim")}
              onClick={() => navigate({ to: "/app/tim" })}
            />
          }
        />
      }
    >
      <ScreenBody className="pt-0">
        <ApprovalsView />
      </ScreenBody>
    </Screen>
  );
}
