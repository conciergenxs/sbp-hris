import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { ChevronRight, Megaphone } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { getAnnouncement } from "@/lib/api/app";
import { EmptyState, Header, Screen, ScreenBody, Skeleton } from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { HistoryPanel } from "@/components/mobile/requests";
import { useDocViewer } from "@/components/mobile/doc-context";
import { useReadAnnouncements } from "@/components/mobile/account/prefs";
import { AnnouncementTop } from "@/components/mobile/account/announcement-rows";

export const Route = createFileRoute("/app/pengumuman/$id")({
  component: () => <AnnouncementDetail />,
});

function AnnouncementDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const open = useDocViewer();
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

              {a.attachment && (
                <button
                  type="button"
                  onClick={() =>
                    open({
                      path: a.attachment!.path,
                      title: a.attachment!.name.replace(/\.pdf$/, ""),
                      meta: a.author,
                      fileName: a.attachment!.name,
                    })
                  }
                  className="app-press mt-6 flex w-full items-center gap-3 rounded-[18px] bg-app-magenta/[0.07] p-3 pr-4 text-left ring-1 ring-app-magenta/15 outline-none ring-inset focus-visible:ring-2 focus-visible:ring-app-magenta"
                >
                  <IllustratedTile name="documents" size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] leading-5 font-semibold text-app-ink">
                      {a.attachment.name.replace(/\.pdf$/, "")}
                    </span>
                    <span className="block text-[13px] leading-[18px] font-semibold text-app-magenta">
                      PDF
                    </span>
                  </span>
                  <ChevronRight size={18} strokeWidth={2.4} className="shrink-0 text-app-magenta" />
                </button>
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}
