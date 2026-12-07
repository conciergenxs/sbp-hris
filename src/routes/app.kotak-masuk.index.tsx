import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckCheck } from "lucide-react";
import { useApi, useMutation, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { isManager, myApprovals, myRequests } from "@/lib/api/app";
import { listNotifications, markAllRead } from "@/lib/api/app-inbox";
import {
  Header,
  IconButton,
  RequestSheet,
  Screen,
  ScreenBody,
  SegmentedPills,
  appToast,
  haptic,
} from "@/components/mobile";
import { NotificationFeed } from "@/components/mobile/inbox/notifications";
import { MyRequests } from "@/components/mobile/inbox/my-requests";
import { ApprovalsView } from "@/components/mobile/inbox/approvals";

type Tab = "notifikasi" | "pengajuan" | "persetujuan";

export const Route = createFileRoute("/app/kotak-masuk/")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({
    tab:
      s.tab === "pengajuan" || s.tab === "persetujuan" || s.tab === "notifikasi"
        ? s.tab
        : undefined,
  }),
  component: Inbox,
});

function Inbox() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  const tab: Tab =
    search.tab === "persetujuan" && !manager ? "notifikasi" : (search.tab ?? "notifikasi");
  const [ajukan, setAjukan] = useState(false);

  const notifs = useApi(() => listNotifications(me.id), [me.id]);
  const mine = useApi(() => myRequests(me.id), [me.id]);
  const approvals = useApi(
    () => (manager ? myApprovals(me.id) : Promise.resolve([])),
    [me.id, manager],
  );
  const markAll = useMutation(() => markAllRead(me.id));

  const unread = notifs.data?.filter((n) => !n.read).length ?? 0;

  const setTab = (v: Tab) => {
    haptic();
    navigate({
      to: "/app/kotak-masuk",
      search: v === "notifikasi" ? {} : { tab: v },
      replace: true,
    });
  };

  return (
    <Screen
      onRefresh={() => invalidate()}
      header={
        <Header
          large
          back={false}
          title={t("screen.kotak-masuk")}
          subtitle={
            tab === "notifikasi" && notifs.data
              ? unread
                ? t("inbox.unread", { n: unread })
                : t("inbox.allRead")
              : undefined
          }
          action={
            tab === "notifikasi" && unread > 0 ? (
              <IconButton
                icon={CheckCheck}
                label={t("inbox.markAll")}
                onClick={async () => {
                  haptic();
                  await markAll.run();
                  appToast.success(t("inbox.markedAll"));
                }}
              />
            ) : undefined
          }
        />
      }
    >
      <ScreenBody className="pt-0">
        <SegmentedPills<Tab>
          value={tab}
          onChange={setTab}
          options={[
            // Three tabs are tight on small phones: managers see the unread
            // count in the subtitle and the tab bar instead.
            { value: "notifikasi", label: t("inbox.tab.notif"), badge: manager ? 0 : unread },
            { value: "pengajuan", label: t(manager ? "inbox.tab.mineShort" : "inbox.tab.mine") },
            ...(manager
              ? [
                  {
                    value: "persetujuan" as const,
                    label: t("inbox.tab.approvals"),
                    badge: approvals.data?.length,
                  },
                ]
              : []),
          ]}
        />
        {tab === "notifikasi" && (
          <NotificationFeed
            data={notifs.data}
            error={notifs.error}
            onRetry={notifs.reload}
            approvals={approvals.data}
          />
        )}
        {tab === "pengajuan" && (
          <MyRequests
            data={mine.data}
            error={mine.error}
            onRetry={mine.reload}
            onNew={() => setAjukan(true)}
          />
        )}
        {tab === "persetujuan" && <ApprovalsView embedded />}
      </ScreenBody>
      <RequestSheet open={ajukan} onOpenChange={setAjukan} />
    </Screen>
  );
}
