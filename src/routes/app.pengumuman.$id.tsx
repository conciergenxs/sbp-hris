import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { ChevronLeft, FileText, Megaphone } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { getAnnouncement, listAnnouncements } from "@/lib/api/app";
import {
  AppLink,
  EmptyState,
  IconButton,
  IconTile,
  ListGroup,
  ListRow,
  Screen,
  Skeleton,
  useGoBack,
} from "@/components/mobile";
import { DocViewerProvider } from "@/components/mobile/account/doc-viewer";
import { useDocViewer } from "@/components/mobile/account/doc-context";
import { useReadAnnouncements } from "@/components/mobile/account/prefs";
import { ANN_TONE, annImage } from "@/components/mobile/account/announcement";

export const Route = createFileRoute("/app/pengumuman/$id")({
  component: () => (
    <DocViewerProvider>
      <AnnouncementDetail />
    </DocViewerProvider>
  ),
});

function AnnouncementDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const back = useGoBack("/app/pengumuman");
  const open = useDocViewer();
  const q = useApi(() => getAnnouncement(id), [id]);
  const more = useApi(() => listAnnouncements(me.id), [me.id]);
  const { markRead } = useReadAnnouncements(me.id);
  const a = q.data;

  useEffect(() => {
    if (a) markRead(a.id);
  }, [a, markRead]);

  return (
    <Screen statusBar="light" background="surface">
      <div className="relative -mt-[var(--app-sat)] h-[calc(var(--app-sat)+300px)] overflow-hidden bg-app-plum-night">
        {a && (
          <img src={annImage(a)} alt="" className="h-full w-full animate-app-fade object-cover" />
        )}
        <span className="absolute inset-0 bg-gradient-to-b from-[#1e1220]/55 via-transparent to-[#1e1220]/30" />
        <div className="absolute top-[calc(var(--app-sat)+6px)] left-4">
          <IconButton icon={ChevronLeft} label={t("common.back")} tone="glass" onClick={back} />
        </div>
      </div>

      <article className="relative -mt-8 rounded-t-[32px] bg-app-surface px-5 pt-6">
        {q.error ? (
          <EmptyState icon={Megaphone} title={t("ann.notFound")} body={t("ann.notFoundBody")} />
        ) : !a ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-8 w-5/6" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/6" />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2.5">
              <IconTile icon={Megaphone} tone={ANN_TONE[a.category]} size="sm" />
              <span className="text-[14px] font-semibold text-app-ink-2">
                {t(`ann.${a.category}`)}
              </span>
              <span className="text-[14px] text-app-ink-3">{f.date(a.publishedAt)}</span>
            </div>
            <h1 className="mt-4 text-app-title1 text-app-ink">{a.title[lang]}</h1>
            <p className="mt-3 text-[17px] leading-[26px] font-medium text-app-ink-2">
              {a.summary[lang]}
            </p>
            <div className="mt-5 flex items-center gap-3 border-y border-app-line py-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-app-plum-tint">
                <img src="/brand/sbp-mark.png" alt="" className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-app-ink">{a.author}</p>
                <p className="text-app-footnote text-app-ink-2">
                  {f.weekdayDate(a.publishedAt)}, {f.time(a.publishedAt)}
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-4">
              {a.body[lang].map((p, i) => (
                <p key={i} className="text-app-body text-app-ink">
                  {p}
                </p>
              ))}
            </div>
            {a.attachment && (
              <ListGroup className="mt-6">
                <ListRow
                  icon={FileText}
                  tone="rose"
                  title={a.attachment.name}
                  subtitle={t("ann.attachment")}
                  onClick={() =>
                    open({
                      path: a.attachment!.path,
                      title: a.attachment!.name.replace(/\.pdf$/, ""),
                      meta: a.author,
                      fileName: a.attachment!.name,
                    })
                  }
                />
              </ListGroup>
            )}

            {more.data && more.data.length > 1 && (
              <section className="-mx-5 mt-10 bg-app-canvas px-5 pt-6 pb-4">
                <h2 className="mb-3 px-1 text-app-title3 text-app-ink">{t("ann.more")}</h2>
                <div className="flex flex-col gap-3">
                  {more.data
                    .filter((x) => x.id !== a.id)
                    .slice(0, 3)
                    .map((x) => (
                      <AppLink
                        key={x.id}
                        to={`/app/pengumuman/${x.id}`}
                        replace
                        className="app-press flex items-center gap-3 rounded-[20px] bg-app-surface p-2.5 pr-4 shadow-app-card"
                      >
                        <img
                          src={annImage(x)}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-[14px] object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-app-ink-2">
                            {t(`ann.${x.category}`)}
                          </p>
                          <p className="truncate text-[15px] font-semibold text-app-ink">
                            {x.title[lang]}
                          </p>
                        </div>
                      </AppLink>
                    ))}
                </div>
              </section>
            )}
          </>
        )}
      </article>
    </Screen>
  );
}
