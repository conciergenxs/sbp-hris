import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckCheck, Megaphone, Search, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { listAnnouncements, type Announcement } from "@/lib/api/app";
import {
  EmptyState,
  Header,
  IconButton,
  Screen,
  ScreenBody,
  Skeleton,
  appToast,
  haptic,
} from "@/components/mobile";
import { HistoryGroup, HistoryPanel, LoadError } from "@/components/mobile/requests";
import { useReadAnnouncements } from "@/components/mobile/account/prefs";
import { AnnouncementHero, AnnouncementItem } from "@/components/mobile/account/announcement-rows";

export const Route = createFileRoute("/app/pengumuman/")({
  component: Announcements,
});

type Filter = "all" | Announcement["category"];
const FILTERS: Filter[] = ["all", "hr", "safety", "holiday", "payroll", "general"];

function Announcements() {
  const me = useMe();
  const { t, lang } = useT();
  const q = useApi(() => listAnnouncements(me.id), [me.id]);
  const { read, markAll } = useReadAnnouncements(me.id);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const s = query.trim().toLowerCase();
    return (q.data ?? []).filter(
      (a) =>
        (filter === "all" || a.category === filter) &&
        (!s ||
          a.title[lang].toLowerCase().includes(s) ||
          a.body[lang].some((p) => p.toLowerCase().includes(s))),
    );
  }, [q.data, filter, query, lang]);
  const unread = (q.data ?? []).filter((a) => !read.has(a.id)).length;
  // The plum card carries the pinned one (or the newest) while nothing is filtered.
  const hero = filter === "all" && !query ? (items.find((a) => a.pinned) ?? items[0]) : undefined;
  const rest = items.filter((a) => a !== hero);
  // Rows by age: this week, then older.
  const weekAgo = Date.now() - 7 * 86_400_000;
  const groups = (
    [
      [t("ann.g.week"), rest.filter((a) => new Date(a.publishedAt).getTime() >= weekAgo)],
      [t("ann.g.earlier"), rest.filter((a) => new Date(a.publishedAt).getTime() < weekAgo)],
    ] as [string, Announcement[]][]
  ).filter(([, rows]) => rows.length);

  return (
    <Screen
      onRefresh={q.reload}
      header={
        <Header
          title={t("screen.pengumuman")}
          subtitle={unread ? t("ann.unread", { n: unread }) : t("ann.allRead")}
          large
          backTo="/app"
          action={
            unread > 0 ? (
              <IconButton
                icon={CheckCheck}
                label={t("ann.markAll")}
                onClick={() => {
                  haptic();
                  markAll((q.data ?? []).map((a) => a.id));
                  appToast.success(t("ann.markedAll"));
                }}
              />
            ) : undefined
          }
        />
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[230px] rounded-app-card" />
            <Skeleton className="h-[360px] rounded-app-card" />
          </>
        ) : (
          <>
            {hero && <AnnouncementHero a={hero} unread={!read.has(hero.id)} pinned={hero.pinned} />}
            <HistoryPanel noFooter>
              <div className="flex flex-col gap-3">
                <div className="flex h-12 items-center gap-2 rounded-full bg-app-sunken px-4">
                  <Search size={18} className="shrink-0 text-app-ink-3" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t("ann.search")}
                    className="min-w-0 flex-1 bg-transparent text-[16px] text-app-ink outline-none placeholder:text-app-ink-3"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label={t("common.close")}
                      onClick={() => setQuery("")}
                      className="app-press flex h-6 w-6 items-center justify-center rounded-full bg-app-ink-3/30 text-white"
                    >
                      <X size={14} strokeWidth={2.6} />
                    </button>
                  )}
                </div>
                <div className="app-no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
                  {FILTERS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        haptic();
                        setFilter(c);
                      }}
                      className={cn(
                        "app-press h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap transition-colors",
                        filter === c ? "bg-app-magenta text-white" : "bg-app-sunken text-app-ink-2",
                      )}
                    >
                      {c === "all" ? t("ann.all") : t(`ann.${c}`)}
                    </button>
                  ))}
                </div>
              </div>

              {!items.length ? (
                <EmptyState
                  icon={Megaphone}
                  tone="plum"
                  className="py-8"
                  title={query ? t("ann.noMatch") : t("ann.emptyTitle")}
                  body={query ? t("ann.noMatchBody") : t("ann.emptyBody")}
                />
              ) : (
                groups.map(([title, rows]) => (
                  <HistoryGroup key={title} title={title}>
                    {rows.map((a) => (
                      <AnnouncementItem key={a.id} a={a} unread={!read.has(a.id)} />
                    ))}
                  </HistoryGroup>
                ))
              )}
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}
