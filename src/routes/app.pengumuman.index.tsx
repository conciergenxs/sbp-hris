import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckCheck, Megaphone, Pin, Search, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { listAnnouncements, type Announcement } from "@/lib/api/app";
import {
  AppLink,
  EmptyState,
  Header,
  IconButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  appToast,
  haptic,
} from "@/components/mobile";
import { LoadError } from "@/components/mobile/account/bits";
import { useReadAnnouncements } from "@/components/mobile/account/prefs";
import { annImage } from "@/components/mobile/account/announcement";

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
          a.summary[lang].toLowerCase().includes(s)),
    );
  }, [q.data, filter, query, lang]);
  const unread = (q.data ?? []).filter((a) => !read.has(a.id)).length;
  const pinned = filter === "all" && !query ? items.find((a) => a.pinned) : undefined;
  const rest = items.filter((a) => a !== pinned);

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
      <ScreenBody className="gap-5 pt-0">
        <div className="flex h-12 items-center gap-2 rounded-full bg-[#e9e2e8] px-4">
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
        <div className="app-no-scrollbar -mx-5 -mt-1 flex gap-2 overflow-x-auto px-5">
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
                filter === c
                  ? "bg-app-plum text-white"
                  : "bg-app-surface text-app-ink-2 shadow-app-card",
              )}
            >
              {c === "all" ? t("ann.all") : t(`ann.${c}`)}
            </button>
          ))}
        </div>

        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[300px] rounded-app-card" />
            <SkeletonList rows={3} />
          </>
        ) : !items.length ? (
          <EmptyState
            icon={Megaphone}
            tone="plum"
            title={query ? t("ann.noMatch") : t("ann.emptyTitle")}
            body={query ? t("ann.noMatchBody") : t("ann.emptyBody")}
          />
        ) : (
          <>
            {pinned && <Featured a={pinned} unread={!read.has(pinned.id)} />}
            <div className="flex flex-col gap-3">
              {rest.map((a) => (
                <Row key={a.id} a={a} unread={!read.has(a.id)} />
              ))}
            </div>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function Featured({ a, unread }: { a: Announcement; unread: boolean }) {
  const { t, lang } = useT();
  const f = useFmt();
  return (
    <AppLink
      to={`/app/pengumuman/${a.id}`}
      className="app-press block overflow-hidden rounded-app-card bg-app-surface shadow-app-card outline-none"
    >
      <div className="relative h-[168px]">
        <img src={annImage(a)} alt="" className="h-full w-full object-cover" />
        <span className="absolute inset-0 bg-gradient-to-t from-[#1e1220]/55 via-transparent to-transparent" />
        <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-bold text-app-plum backdrop-blur">
          <Pin size={12} strokeWidth={2.6} />
          {t("home.pinned")}
        </span>
      </div>
      <div className="p-4 pt-3.5">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-app-ink-2">
          {unread && <span className="h-2 w-2 rounded-full bg-app-magenta" />}
          {t(`ann.${a.category}`)}
        </p>
        <p className="mt-1.5 text-app-title3 text-app-ink">{a.title[lang]}</p>
        <p className="mt-1 line-clamp-2 text-app-subhead text-app-ink-2">{a.summary[lang]}</p>
        <p className="mt-3 text-app-footnote text-app-ink-3">
          {a.author}, {f.relative(a.publishedAt)}
        </p>
      </div>
    </AppLink>
  );
}

function Row({ a, unread }: { a: Announcement; unread: boolean }) {
  const { t, lang } = useT();
  const f = useFmt();
  return (
    <AppLink
      to={`/app/pengumuman/${a.id}`}
      className="app-press flex gap-3.5 rounded-app-card bg-app-surface p-3 pr-4 shadow-app-card outline-none"
    >
      <div className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[18px]">
        <img src={annImage(a)} alt="" className="h-full w-full object-cover" />
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-app-ink-2">
          <span
            className={cn("h-2 w-2 shrink-0 rounded-full bg-app-magenta", !unread && "hidden")}
          />
          <span className="truncate">
            {t(`ann.${a.category}`)}
            <span className="font-medium text-app-ink-3">, {f.relative(a.publishedAt)}</span>
          </span>
        </p>
        <p
          className={cn(
            "mt-1 line-clamp-2 text-[16px] leading-[21px] tracking-[-0.01em] text-app-ink",
            unread ? "font-bold" : "font-semibold",
          )}
        >
          {a.title[lang]}
        </p>
        <p className="mt-0.5 truncate text-app-subhead text-app-ink-2">{a.summary[lang]}</p>
      </div>
    </AppLink>
  );
}
