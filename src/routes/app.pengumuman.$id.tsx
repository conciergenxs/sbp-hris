import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { Megaphone } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { getAnnouncement, listAnnouncements } from "@/lib/api/app";
import { EmptyState, Header, ListRow, Screen, ScreenBody, Skeleton } from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { HistoryGroup, HistoryPanel } from "@/components/mobile/requests";
import { useDocViewer } from "@/components/mobile/doc-context";
import { useReadAnnouncements } from "@/components/mobile/account/prefs";
import { AnnouncementItem, AnnouncementTop } from "@/components/mobile/account/announcement-rows";

export const Route = createFileRoute("/app/pengumuman/$id")({
  component: () => <AnnouncementDetail />,
});

function AnnouncementDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const open = useDocViewer();
  const q = useApi(() => getAnnouncement(id), [id]);
  const more = useApi(() => listAnnouncements(me.id), [me.id]);
  const { read, markRead } = useReadAnnouncements(me.id);
  const a = q.data;
  const others = (more.data ?? []).filter((x) => x.id !== id).slice(0, 3);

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

              {a.attachment && (
                <HistoryGroup title={t("ann.attachment")}>
                  <ListRow
                    leading={<IllustratedTile name="dataChange" size={40} />}
                    title={a.attachment.name.replace(/\.pdf$/, "")}
                    onClick={() =>
                      open({
                        path: a.attachment!.path,
                        title: a.attachment!.name.replace(/\.pdf$/, ""),
                        meta: a.author,
                        fileName: a.attachment!.name,
                      })
                    }
                  />
                </HistoryGroup>
              )}

              {others.length > 0 && (
                <HistoryGroup title={t("ann.more")}>
                  {others.map((x) => (
                    <AnnouncementItem key={x.id} a={x} unread={!read.has(x.id)} replace />
                  ))}
                </HistoryGroup>
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}
