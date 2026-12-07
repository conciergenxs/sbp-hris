import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import {
  Bell,
  CalendarClock,
  CalendarDays,
  Cake,
  ChevronRight,
  ClipboardCheck,
  Eye,
  EyeOff,
  HandCoins,
  LayoutGrid,
  Megaphone,
  ReceiptText,
  Timer,
  TreePalm,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { appNow } from "@/lib/app/clock";
import { describeRequest, holidayName } from "@/lib/app/describe";
import { CATEGORY_META, approvalPath, myRequestPath } from "@/lib/app/requests";
import { useInboxBadge } from "@/lib/app/badges";
import {
  birthdaysNearMe,
  getTodayCard,
  isManager,
  listAnnouncements,
  myApprovals,
  myRequests,
  nextHoliday,
  teamToday,
  waitingOn,
  type Announcement,
  type TeamBucket,
} from "@/lib/api/app";
import { employeeTimeOffBalances } from "@/lib/api/time";
import { employeePayslips, nextPayday } from "@/lib/api/payroll";
import { employeeById } from "@/mocks/data/employees";
import { day, parseYmd, today } from "@/mocks/dates";
import { invalidate } from "@/lib/use-api";
import {
  AppLink,
  Avatar,
  AvatarStack,
  BottomSheet,
  Card,
  IconTile,
  ListGroup,
  ListRow,
  QuickActionGrid,
  QuickActionTile,
  LiveStatus,
  Screen,
  ScreenBody,
  SectionTitle,
  SheetOption,
  Skeleton,
  SkeletonList,
  TodayCard,
  TodayCardSkeleton,
  appToast,
  type TileTone,
} from "@/components/mobile";

export const Route = createFileRoute("/app/")({
  component: Home,
});

function greetingKey(d = appNow()) {
  const h = d.getHours();
  if (h < 4) return "home.night";
  if (h < 11) return "home.morning";
  if (h < 15) return "home.afternoon";
  if (h < 18) return "home.evening";
  return "home.night";
}

function Home() {
  const me = useMe();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  const today = useApi(() => getTodayCard(me.id), [me.id]);

  return (
    <Screen
      onRefresh={async () => {
        invalidate();
        await today.reload();
      }}
    >
      <HomeHeader />
      <ScreenBody className="gap-8 pt-1">
        {today.data ? <TodayCard card={today.data} /> : <TodayCardSkeleton />}
        <QuickActions />
        {manager && <Approvals />}
        {manager && <Team />}
        <PendingRequests />
        <Bento />
        <Announcements />
        <Birthdays />
        <NextHoliday />
      </ScreenBody>
    </Screen>
  );
}

// ── Header ──────────────────────────────────────────────────────────────────

function HomeHeader() {
  const me = useMe();
  const { t } = useT();
  const badge = useInboxBadge(me.id);
  return (
    <header className="flex items-center gap-3.5 px-5 pt-[calc(var(--app-sat)+10px)] pb-5">
      <AppLink to="/app/akun" aria-label={t("home.profile")} className="app-press rounded-full">
        <Avatar employee={me} size={52} className="ring-[3px] ring-app-surface shadow-app-card" />
      </AppLink>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-app-ink-2">{t(greetingKey())},</p>
        <p className="truncate text-app-title2 text-app-ink">{me.firstName}</p>
      </div>
      <AppLink
        to="/app/kotak-masuk"
        aria-label={t("home.notifications")}
        className="app-press relative flex h-11 w-11 items-center justify-center rounded-full bg-app-surface text-app-ink shadow-app-card"
      >
        <Bell size={21} strokeWidth={2} />
        {badge > 0 && (
          <span className="absolute top-2 right-2.5 h-2.5 w-2.5 rounded-full bg-app-magenta ring-2 ring-app-surface" />
        )}
      </AppLink>
    </header>
  );
}

// ── Quick actions ───────────────────────────────────────────────────────────

function QuickActions() {
  const { t } = useT();
  const items: { icon: typeof TreePalm; key: string; tone: TileTone; to: string }[] = [
    { icon: TreePalm, key: "leave", tone: "blue", to: "/app/cuti" },
    { icon: Timer, key: "overtime", tone: "violet", to: "/app/lembur" },
    { icon: ReceiptText, key: "reimburse", tone: "green", to: "/app/reimburse" },
    { icon: Wallet, key: "payslip", tone: "magenta", to: "/app/slip-gaji" },
    { icon: HandCoins, key: "cashAdvance", tone: "amber", to: "/app/kasbon" },
    { icon: CalendarDays, key: "schedule", tone: "teal", to: "/app/jadwal" },
    { icon: CalendarClock, key: "correction", tone: "orange", to: "/app/kehadiran/koreksi" },
    { icon: LayoutGrid, key: "all", tone: "slate", to: "/app/menu" },
  ];
  return (
    <QuickActionGrid>
      {items.map((i) => (
        <QuickActionTile
          key={i.key}
          icon={i.icon}
          tone={i.tone}
          label={t(`home.quick.${i.key}`)}
          to={i.to}
        />
      ))}
    </QuickActionGrid>
  );
}

// ── Manager: approvals and team ─────────────────────────────────────────────

function Approvals() {
  const me = useMe();
  const { t } = useT();
  const { data } = useApi(() => myApprovals(me.id), [me.id]);
  if (!data) return <Skeleton className="h-[164px] rounded-app-card" />;
  if (!data.length) return null;
  const byCat = new Map<string, number>();
  for (const i of data) byCat.set(i.category, (byCat.get(i.category) ?? 0) + 1);
  const people = [...new Set(data.map((i) => i.employeeId))]
    .map((id) => employeeById(id))
    .filter((e): e is NonNullable<typeof e> => !!e);
  return (
    <Card to="/app/persetujuan" className="relative overflow-hidden">
      <div className="flex items-start gap-3.5">
        <IconTile icon={ClipboardCheck} tone="magenta" size="lg" />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-app-headline text-app-ink">{t("home.approvals")}</p>
          <p className="mt-0.5 text-app-subhead text-app-ink-2">{t("home.approvalsLine")}</p>
        </div>
        <span className="text-[34px] leading-none font-[750] tracking-[-0.04em] text-app-magenta tabular-nums">
          {data.length}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {[...byCat].map(([cat, n]) => {
          const m = CATEGORY_META[cat as keyof typeof CATEGORY_META];
          const Icon = m.icon;
          return (
            <span
              key={cat}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-app-sunken pr-3 pl-2.5 text-[14px] font-semibold text-app-ink"
            >
              <Icon size={15} strokeWidth={2.3} className="text-app-ink-2" />
              {t(m.labelKey)}
              <span className="text-app-ink-3 tabular-nums">{n}</span>
            </span>
          );
        })}
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-app-line pt-4">
        <AvatarStack people={people} size={30} />
        <span className="inline-flex h-9 items-center gap-1 rounded-full bg-app-plum-tint px-4 text-[14px] font-semibold text-app-plum">
          {t("home.review")}
          <ChevronRight size={16} strokeWidth={2.4} />
        </span>
      </div>
    </Card>
  );
}

const TEAM_CELLS: { key: TeamBucket; tone: string }[] = [
  { key: "present", tone: "text-app-success" },
  { key: "late", tone: "text-app-warning" },
  { key: "notIn", tone: "text-app-ink" },
  { key: "leave", tone: "text-app-info" },
];

function Team() {
  const me = useMe();
  const { t } = useT();
  const { data } = useApi(() => teamToday(me.id), [me.id]);
  return (
    <section>
      <SectionTitle title={t("home.team")} action={t("common.seeAll")} to="/app/tim" />
      {!data ? (
        <Skeleton className="h-[112px] rounded-app-card" />
      ) : (
        <div className="rounded-app-card bg-app-surface p-2 shadow-app-card">
          <div className="grid grid-cols-4">
            {TEAM_CELLS.map((c, i) => (
              <AppLink
                key={c.key}
                to={`/app/tim?status=${c.key}`}
                className={cn(
                  "app-press flex flex-col items-center rounded-[18px] py-3 active:bg-app-sunken",
                  i > 0 &&
                    "relative before:absolute before:top-4 before:bottom-4 before:left-0 before:w-px before:bg-app-line",
                )}
              >
                <span
                  className={cn(
                    "text-[26px] leading-8 font-[750] tracking-[-0.03em] tabular-nums",
                    data.counts[c.key] ? c.tone : "text-app-ink-3",
                  )}
                >
                  {data.counts[c.key]}
                </span>
                <span className="mt-0.5 text-center text-[13px] leading-4 font-semibold whitespace-nowrap text-app-ink-2">
                  {t(`home.team.${c.key}`)}
                </span>
              </AppLink>
            ))}
          </div>
          <p className="px-3 pt-1 pb-2 text-center text-app-footnote text-app-ink-3">
            {t("home.team.of", { n: data.total })}
          </p>
        </div>
      )}
    </section>
  );
}

// ── My pending requests ─────────────────────────────────────────────────────

function PendingRequests() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const { data } = useApi(() => myRequests(me.id, { pendingOnly: true }), [me.id]);
  if (data && !data.length) return null;
  return (
    <section>
      <SectionTitle
        title={t("home.pending")}
        count={data?.length}
        action={t("common.seeAll")}
        to="/app/kotak-masuk?tab=pengajuan"
      />
      {!data ? (
        <SkeletonList rows={2} />
      ) : (
        <ListGroup>
          {data.slice(0, 3).map((item) => {
            const m = CATEGORY_META[item.category];
            const line = describeRequest(item, t, f);
            const who = waitingOn(item);
            return (
              <ListRow
                key={item.id}
                icon={m.icon}
                tone={m.tone}
                title={line.title}
                subtitle={line.subtitle}
                to={myRequestPath(item)}
                meta={
                  <LiveStatus>
                    {who ? t("status.waitingFor", { name: who.fullName }) : t("status.pending")}
                  </LiveStatus>
                }
              />
            );
          })}
        </ListGroup>
      )}
    </section>
  );
}

// ── Bento: leave balance, payslip, payday ───────────────────────────────────

function Bento() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const balances = useApi(() => employeeTimeOffBalances(me.id), [me.id]);
  const slips = useApi(() => employeePayslips(me.id), [me.id]);
  const payday = useApi(() => nextPayday(), []);
  const [shown, setShown] = useState(false);

  const annual = balances.data?.annual;
  const latest = slips.data?.find((p) => p.published);
  const fresh =
    latest && (today().getTime() - parseYmd(latest.paymentDate).getTime()) / 86_400_000 <= 20;
  const expiresSoon =
    annual &&
    (parseYmd(annual.expiresOn).getTime() - today().getTime()) / 86_400_000 <= 60 &&
    annual.remaining > 0;
  const ratio = annual && annual.entitlement ? annual.remaining / annual.entitlement : 0;

  return (
    <section className="grid grid-cols-2 gap-3">
      {/* Leave balance */}
      <Card to="/app/cuti" className="flex min-h-[176px] flex-col p-4">
        <div className="flex items-center justify-between">
          <p className="text-[15px] font-semibold text-app-ink-2">{t("home.leave")}</p>
          <TreePalm size={18} className="text-[#2a5db0]" />
        </div>
        {!annual ? (
          <Skeleton className="mt-5 h-12 w-20" />
        ) : (
          <>
            <div className="mt-auto flex items-end gap-3">
              <p className="flex items-baseline gap-1.5">
                <span className="text-[44px] leading-[44px] font-[750] tracking-[-0.045em] text-app-ink tabular-nums">
                  {f.num(annual.remaining, 1)}
                </span>
                <span className="text-[15px] font-semibold text-app-ink-2">
                  {t("home.leaveUnit")}
                </span>
              </p>
              <Ring value={ratio} className="mb-1 ml-auto" />
            </div>
            <p
              className={cn(
                "mt-2 text-[13px] leading-[18px] font-semibold",
                expiresSoon ? "text-app-warning" : "text-app-ink-3",
              )}
            >
              {annual.pending > 0
                ? t("home.leavePending", { n: f.num(annual.pending, 1) })
                : expiresSoon
                  ? t("home.leaveExpires", { date: f.dayMonth(annual.expiresOn) })
                  : t("home.leaveOf", { n: annual.entitlement })}
            </p>
          </>
        )}
      </Card>

      {/* Latest payslip */}
      <Card to="/app/slip-gaji" className="flex min-h-[176px] flex-col p-4">
        <div className="flex items-center justify-between">
          <p className="text-[15px] font-semibold text-app-ink-2">{t("home.payslip")}</p>
          {fresh ? (
            <span className="rounded-full bg-app-magenta-tint px-2 py-0.5 text-[12px] font-bold text-app-magenta">
              {t("home.payslipNew")}
            </span>
          ) : (
            <Wallet size={18} className="text-app-magenta" />
          )}
        </div>
        {!slips.data ? (
          <Skeleton className="mt-5 h-12 w-24" />
        ) : latest ? (
          <>
            <p className="mt-auto text-[15px] font-semibold text-app-ink">
              {f.month(latest.month)}
            </p>
            <div className="mt-1 flex items-center gap-1.5">
              <p className="min-w-0 truncate text-[18px] leading-7 font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
                {shown ? f.money(latest.net) : "Rp ••••••"}
              </p>
              <button
                type="button"
                aria-label={shown ? t("home.payslipHide") : t("home.payslipShow")}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setShown((s) => !s);
                }}
                className="app-press -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-app-ink-3 active:bg-app-sunken"
              >
                {shown ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </>
        ) : null}
      </Card>

      {/* Next payday */}
      {payday.data && (
        <Card to="/app/slip-gaji" className="col-span-2 flex items-center gap-4 p-4">
          <span className="flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center rounded-[16px] bg-app-plum-night text-white">
            <span className="text-[11px] leading-3 font-bold text-white/60">
              {f.monthsShort[parseYmd(payday.data.date).getMonth()]}
            </span>
            <span className="text-[20px] leading-6 font-[750] tabular-nums">
              {parseYmd(payday.data.date).getDate()}
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-app-headline text-app-ink">{t("home.payday")}</p>
            <p className="mt-0.5 text-app-subhead text-app-ink-2">
              {f.weekdayDate(payday.data.date)}
            </p>
          </div>
          <span className="rounded-full bg-app-amber-tint px-3 py-1.5 text-[14px] font-bold text-[#8a5a00]">
            {t("home.paydayIn", { n: payday.data.daysUntil })}
          </span>
        </Card>
      )}
    </section>
  );
}

function Ring({ value, className }: { value: number; className?: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <svg width="38" height="38" viewBox="0 0 38 38" className={className} aria-hidden>
      <circle cx="19" cy="19" r={r} fill="none" stroke="var(--color-app-sunken)" strokeWidth="5" />
      <circle
        cx="19"
        cy="19"
        r={r}
        fill="none"
        stroke="#2a5db0"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.max(0.02, Math.min(1, value)))}
        transform="rotate(-90 19 19)"
        className="transition-[stroke-dashoffset] duration-700 ease-app-out"
      />
    </svg>
  );
}

// ── Announcements ───────────────────────────────────────────────────────────

const ANN_TONE: Record<Announcement["category"], TileTone> = {
  general: "plum",
  hr: "blue",
  safety: "orange",
  holiday: "green",
  payroll: "magenta",
};

function Announcements() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const { data } = useApi(() => listAnnouncements(me.id), [me.id]);
  const [active, setActive] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const items = data?.slice(0, 5) ?? [];

  return (
    <section>
      <SectionTitle
        title={t("home.announcements")}
        action={t("common.seeAll")}
        to="/app/pengumuman"
      />
      {!data ? (
        <Skeleton className="h-[176px] rounded-app-card" />
      ) : (
        <>
          <div
            ref={scroller}
            onScroll={(e) => {
              const el = e.currentTarget;
              const w = el.firstElementChild?.clientWidth ?? 1;
              setActive(Math.round(el.scrollLeft / (w + 12)));
            }}
            className="app-no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-1"
          >
            {items.map((a) => (
              <AppLink
                key={a.id}
                to={`/app/pengumuman/${a.id}`}
                className="app-press flex w-[84%] shrink-0 snap-start flex-col rounded-app-card bg-app-surface p-4 shadow-app-card outline-none"
              >
                <div className="flex items-center gap-2.5">
                  <IconTile icon={Megaphone} tone={ANN_TONE[a.category]} size="sm" />
                  <span className="text-[13px] font-semibold text-app-ink-2">
                    {t(`ann.${a.category}`)}
                  </span>
                  {a.pinned && (
                    <span className="ml-auto rounded-full bg-app-plum-tint px-2 py-0.5 text-[12px] font-bold text-app-plum">
                      {t("home.pinned")}
                    </span>
                  )}
                </div>
                <p className="mt-3 line-clamp-2 text-app-headline text-app-ink">{a.title[lang]}</p>
                <p className="mt-1 line-clamp-2 text-app-subhead text-app-ink-2">
                  {a.summary[lang]}
                </p>
                <p className="mt-auto pt-3 text-[13px] font-medium text-app-ink-3">
                  {a.author}, {f.relative(a.publishedAt)}
                </p>
              </AppLink>
            ))}
          </div>
          {items.length > 1 && (
            <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
              {items.map((a, i) => (
                <span
                  key={a.id}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300 ease-app-spring",
                    i === active ? "w-5 bg-app-plum" : "w-1.5 bg-app-ink/15",
                  )}
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ── Birthdays ───────────────────────────────────────────────────────────────

function Birthdays() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const { data } = useApi(() => birthdaysNearMe(me.id), [me.id]);
  const [wish, setWish] = useState<string | null>(null);
  if (!data?.length) return null;
  const person = wish ? employeeById(wish) : null;
  return (
    <section>
      <SectionTitle title={t("home.birthdays")} />
      <div className="app-no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
        {data.map((b) => {
          const e = employeeById(b.employeeId)!;
          const canWish = b.offset === 0 || b.offset === -1;
          return (
            <button
              key={b.employeeId}
              type="button"
              onClick={() => (canWish ? setWish(e.id) : undefined)}
              className="app-press flex w-[84px] shrink-0 flex-col items-center gap-2 rounded-[20px] py-1 outline-none"
            >
              <span
                className={cn(
                  "relative rounded-full p-[3px]",
                  b.isToday
                    ? "bg-[conic-gradient(from_180deg,#c4007a,#f3b719,#652761,#c4007a)]"
                    : "bg-transparent",
                )}
              >
                <Avatar employee={e} size={60} className="ring-[3px] ring-app-canvas" />
                {b.isToday && (
                  <span className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-app-magenta text-white ring-[3px] ring-app-canvas">
                    <Cake size={13} strokeWidth={2.4} />
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center text-[13px] leading-4 font-semibold text-app-ink">
                {e.firstName}
              </span>
              <span
                className={cn(
                  "-mt-1.5 text-[12px] leading-4 font-semibold",
                  b.isToday ? "text-app-magenta" : "text-app-ink-3",
                )}
              >
                {b.isToday
                  ? t("home.birthdayToday")
                  : `${f.weekdayShort(b.date)}, ${parseYmd(b.date).getDate()}`}
              </span>
            </button>
          );
        })}
      </div>
      <BottomSheet
        open={!!wish}
        onOpenChange={(o) => !o && setWish(null)}
        icon={Cake}
        tone="magenta"
        title={person ? t("home.wishTitle", { name: person.firstName }) : ""}
      >
        <div className="-mx-2 mt-2 flex flex-col gap-1">
          {[1, 2, 3].map((n) => (
            <SheetOption
              key={n}
              title={t(`home.wish.${n}`)}
              onClick={() => {
                const name = person?.firstName ?? "";
                setWish(null);
                appToast.success(t("home.wishSent", { name }));
              }}
            />
          ))}
        </div>
      </BottomSheet>
    </section>
  );
}

// ── Next holiday ────────────────────────────────────────────────────────────

function NextHoliday() {
  const { t } = useT();
  const f = useFmt();
  const { data } = useApi(() => nextHoliday(), []);
  if (!data) return null;
  const days = Math.round(
    (parseYmd(data.date).getTime() - parseYmd(day(0)).getTime()) / 86_400_000,
  );
  return (
    <ListGroup title={t("home.holiday")}>
      <ListRow
        icon={CalendarDays}
        tone="green"
        title={holidayName(data.name, t)}
        subtitle={f.weekdayDate(data.date)}
        value={days === 0 ? t("common.today") : t("home.holidayIn", { n: days })}
        to="/app/kalender"
      />
    </ListGroup>
  );
}
