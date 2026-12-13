/**
 * Announcements are text only, one card each (board /board/pengumuman,
 * option B): category and time on top, the headline, a two-line summary,
 * then who sent it. Used on Beranda, Pengumuman and under an announcement
 * ("Pengumuman lain").
 */
import type { ReactNode } from "react";
import { ChevronRight, Pin } from "lucide-react";
import type { Announcement } from "@/lib/api/app";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { AppLink } from "@/components/mobile";

export function AnnouncementList({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

export function AnnouncementRow({
  a,
  unread = false,
  pinned = false,
  replace = false,
  onWhite = false,
}: {
  a: Announcement;
  unread?: boolean;
  /** Shows "Disematkan" next to the category. */
  pinned?: boolean;
  /** Replace the history entry (opening one announcement from another). */
  replace?: boolean;
  /** On a white sheet (Beranda): a white card with a hairline, like the summary cards. */
  onWhite?: boolean;
}) {
  const { t, lang } = useT();
  const f = useFmt();
  return (
    <AppLink
      to={`/app/pengumuman/${a.id}`}
      replace={replace}
      className={cn(
        "app-press block rounded-[22px] p-4 outline-none",
        onWhite
          ? "bg-app-surface shadow-[0_8px_20px_-14px_rgb(42_13_39/0.25)] ring-1 ring-app-line"
          : "bg-app-surface shadow-app-card",
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-0.5 text-[12px] leading-[18px] font-bold text-app-plum",
            "bg-app-plum-tint",
          )}
        >
          {t(`ann.${a.category}`)}
        </span>
        {pinned && (
          <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-app-plum">
            <Pin size={12} strokeWidth={2.4} />
            {t("home.pinned")}
          </span>
        )}
        <span className="min-w-0 truncate text-app-footnote text-app-ink-3">
          {f.relative(a.publishedAt)}
        </span>
        <span className="flex-1" />
        {unread && (
          <span
            aria-label={t("ann.unreadOne")}
            className="h-2 w-2 shrink-0 rounded-full bg-app-magenta"
          />
        )}
      </div>
      <p className="mt-2.5 text-[17px] leading-[23px] font-bold tracking-[-0.01em] text-app-ink">
        {a.title[lang]}
      </p>
      <p className="mt-1 line-clamp-2 text-app-subhead text-app-ink-2">{a.body[lang][0]}</p>
      <div className="mt-3 flex items-center gap-2">
        <span
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
            "bg-app-plum-tint",
          )}
        >
          <img src="/brand/sbp-mark.png" alt="" className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-app-ink-2">
          {a.author}
        </span>
        <ChevronRight size={16} className="shrink-0 text-app-ink-3" />
      </div>
    </AppLink>
  );
}
