import { createFileRoute } from "@tanstack/react-router";
import { invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { Header, Screen, ScreenBody } from "@/components/mobile";
import { DelegatedLeaveList } from "@/components/mobile/requests";

/** Deep link to the Delegasi tab of Cuti, as its own screen. */
export const Route = createFileRoute("/app/cuti/delegasi")({ component: Delegated });

function Delegated() {
  const me = useMe();
  const { t } = useT();
  return (
    <Screen
      header={<Header large title={t("leave.deleg.title")} backTo="/app/cuti" />}
      onRefresh={async () => invalidate()}
    >
      <ScreenBody>
        <DelegatedLeaveList employeeId={me.id} />
      </ScreenBody>
    </Screen>
  );
}
