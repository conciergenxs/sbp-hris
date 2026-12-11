/**
 * Pengumuman in the plum-card + panel layout (like Cuti, Lembur, Pinjaman):
 * the pinned or latest one as the plum card, the rest as flat rows in a
 * HistoryGroup. Beranda keeps its own cards (`announcement.tsx`).
 */
import { Pin } from "lucide-react";
import type { Announcement } from "@/lib/api/app";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { AppLink } from "@/components/mobile";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";
import { PlumCard } from "@/components/mobile/requests";

const ART: Record<Announcement["category"], IllustratedKey> = {
  holiday: "calendar",
  payroll: "payday",
  safety: "medical",
  hr: "team",
  general: "announcements",
};

/** The sender with the SBP mark, on the plum card. */
function Sender({ a }: { a: Announcement }) {
  const f = useFmt();
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/16">
        <img src="/brand/sbp-mark.png" alt="" className="h-5 w-5 brightness-0 invert" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] leading-[18px] font-semibold text-white">
          {a.author}
        </span>
        <span className="block truncate text-[12.5px] leading-4 text-white/65">
          {f.weekdayDate(a.publishedAt)}, {f.time(a.publishedAt)}
        </span>
      </span>
    </span>
  );
}

function CategoryChip({ a, pinned }: { a: Announcement; pinned?: boolean }) {
  const { t } = useT();
  return (
    <span className="flex items-center gap-2">
      <span className="rounded-full bg-white/16 px-2.5 py-0.5 text-[12.5px] leading-[18px] font-bold text-white">
        {t(`ann.${a.category}`)}
      </span>
      {pinned && (
        <span className="flex items-center gap-1 text-[13px] font-semibold text-white/80">
          <Pin size={12} strokeWidth={2.4} />
          {t("home.pinned")}
        </span>
      )}
    </span>
  );
}

/** The pinned (or newest) announcement on the plum card, opening it. */
export function AnnouncementHero({
  a,
  unread,
  pinned,
}: {
  a: Announcement;
  unread: boolean;
  pinned: boolean;
}) {
  const { t, lang } = useT();
  return (
    <AppLink
      to={`/app/pengumuman/${a.id}`}
      className="app-press block rounded-app-card outline-none focus-visible:ring-2 focus-visible:ring-app-magenta"
    >
      <PlumCard>
        <div className="px-5 pt-5">
          <div className="flex items-center justify-between gap-3">
            <CategoryChip a={a} pinned={pinned} />
            {unread && (
              <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white/80">
                <span className="h-2 w-2 rounded-full bg-app-amber" />
                {t("ann.unreadOne")}
              </span>
            )}
          </div>
          <h2 className="mt-4 text-app-title2 text-white">{a.title[lang]}</h2>
          <p className="mt-1.5 line-clamp-2 text-app-subhead text-white/75">{a.summary[lang]}</p>
        </div>
        <div className="m-3 mt-4 flex items-center justify-between gap-3 rounded-[18px] bg-white/12 px-3.5 py-3">
          <Sender a={a} />
          <span className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[13.5px] font-semibold text-app-plum">
            {t("ann.read")}
          </span>
        </div>
      </PlumCard>
    </AppLink>
  );
}

/** The plum top of an announcement: category, headline, summary and sender. */
export function AnnouncementTop({ a }: { a: Announcement }) {
  const { lang } = useT();
  return (
    <PlumCard>
      <div className="px-5 pt-5">
        <CategoryChip a={a} pinned={a.pinned} />
        <h1 className="mt-4 text-app-title2 text-white">{a.title[lang]}</h1>
        <p className="mt-1.5 text-app-subhead text-white/80">{a.summary[lang]}</p>
      </div>
      <div className="m-3 mt-4 rounded-[18px] bg-white/12 px-3.5 py-3">
        <Sender a={a} />
      </div>
    </PlumCard>
  );
}

/** One announcement as a flat row inside a HistoryGroup. */
export function AnnouncementItem({
  a,
  unread,
  replace,
}: {
  a: Announcement;
  unread: boolean;
  replace?: boolean;
}) {
  const { t, lang } = useT();
  const f = useFmt();
  return (
    <AppLink
      to={`/app/pengumuman/${a.id}`}
      replace={replace}
      className="app-press-row relative flex w-full items-start gap-3.5 px-4 py-3 text-left outline-none focus-visible:bg-app-sunken"
    >
      <IllustratedTile name={ART[a.category]} size={40} className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "line-clamp-2 text-[16px] leading-[21px] tracking-[-0.01em] text-app-ink",
            unread ? "font-bold" : "font-semibold",
          )}
        >
          {a.title[lang]}
        </span>
        <span className="mt-0.5 line-clamp-1 text-app-subhead text-app-ink-2">
          {a.summary[lang]}
        </span>
        <span className="mt-1 block text-app-footnote text-app-ink-3">
          {t(`ann.${a.category}`)} · {f.relative(a.publishedAt)}
        </span>
      </span>
      {unread && (
        <span
          aria-label={t("ann.unreadOne")}
          className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-app-magenta"
        />
      )}
    </AppLink>
  );
}
