import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { Megaphone } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { getAnnouncement } from "@/lib/api/app";
import { EmptyState, Header, Screen, ScreenBody, Skeleton } from "@/components/mobile";
import { HistoryPanel } from "@/components/mobile/requests";
import { useReadAnnouncements } from "@/components/mobile/account/prefs";
import { AnnouncementTop } from "@/components/mobile/account/announcement-rows";

export const Route = createFileRoute("/app/pengumuman/$id")({
  component: () => <AnnouncementDetail />,
});

function AnnouncementDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const q = useApi(() => getAnnouncement(id), [id]);
  const { markRead } = useReadAnnouncements(me.id);
  const a = q.data;

  useEffect(() => {
    if (a) markRead(a.id);
  }, [a, markRead]);

  return (
    <Screen header={<Header title={t("screen.pengumuman")} backTo="/app/pengumuman" />}>
      <ScreenBody>
        {q.error ? (
          <EmptyState icon={Megaphone} title={t("ann.notFound")} body={t("ann.notFoundBody")} />
        ) : !a ? (
          <>
            <Skeleton className="h-[240px] rounded-app-card" />
            <Skeleton className="h-[320px] rounded-app-card" />
          </>
        ) : (
          <>
            <AnnouncementTop a={a} />
            <HistoryPanel noFooter>
              <div className="flex flex-col gap-4">
                {a.body[lang].map((p, i) => (
                  <p key={i} className="text-app-body text-app-ink">
                    {p}
                  </p>
                ))}
              </div>
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}
