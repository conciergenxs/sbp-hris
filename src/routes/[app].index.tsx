import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import {
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Clock3,
  HandCoins,
  LayoutGrid,
  ReceiptText,
  Timer,
  TreePalm,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { appNow } from "@/lib/app/clock";
import {
  getTodayCard,
  isManager,
  listAnnouncements,
  myApprovals,
  myRequests,
  teamToday,
  type Announcement,
} from "@/lib/api/app";
import { employeeTimeOffBalances } from "@/lib/api/time";
import { employeePayslips, nextPayday } from "@/lib/api/payroll";
import { employeeById } from "@/mocks/data/employees";
import { parseYmd, today } from "@/mocks/dates";
import {
  AppLink,
  Avatar,
  QuickActionGrid,
  QuickActionTile,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  haptic,
  type TileTone,
} from "@/components/mobile";
import {
  AttendanceBackdrop,
  AttendanceBlock,
  AttendanceBlockSkeleton,
} from "@/components/mobile/attendance-block";
import { AllMenuSheet } from "@/components/mobile/all-menu-sheet";
import { TILE_TONES } from "@/components/mobile/icon-tile";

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

/**
 * Beranda. A dark top holds only today's attendance (the shared
 * AttendanceBlock); a white sheet rises over it with the quick actions,
 * "Untuk Anda" (four cards) and announcements.
 */
function Home() {
  const me = useMe();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  const today = useApi(() => getTodayCard(me.id), [me.id]);

  return (
    <Screen
      statusBar="light"
      background="surface"
      bleed
      onRefresh={async () => {
        invalidate();
        await today.reload();
      }}
    >
      <div className="relative overflow-hidden bg-[#1f0b1d] pb-12">
        <AttendanceBackdrop />
        <HomeHeader />
        <div className="relative mt-7 px-5">
          {today.data ? <AttendanceBlock card={today.data} /> : <AttendanceBlockSkeleton />}
        </div>
      </div>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-surface">
        <ScreenBody className="gap-9 px-4 pt-6">
          <QuickActions />
          <ForYou manager={manager} />
          <Announcements />
        </ScreenBody>
      </div>
    </Screen>
  );
}

// ── Backdrop and header ─────────────────────────────────────────────────────

function HomeHeader() {
  const me = useMe();
  const { t } = useT();
  return (
    <header className="relative px-5 pt-[calc(max(var(--app-sat),12px)+10px)]">
      <AppLink
        to="/app/akun"
        aria-label={t("home.profile")}
        className="app-press inline-flex max-w-full items-center gap-2.5 rounded-full pr-2"
      >
        <Avatar employee={me} size={36} className="ring-2 ring-white/20" />
        <span className="min-w-0 leading-tight">
          <span className="block text-[12px] font-medium text-white/55">{t(greetingKey())}</span>
          <span className="block truncate text-[15px] font-bold text-white">{me.fullName}</span>
        </span>
      </AppLink>
    </header>
  );
}

// ── Quick actions ───────────────────────────────────────────────────────────

function QuickActions() {
  const { t } = useT();
  const [all, setAll] = useState(false);
  const items: { icon: LucideIcon; key: string; tone: TileTone; to?: string }[] = [
    { icon: TreePalm, key: "leave", tone: "blue", to: "/app/cuti" },
    { icon: Timer, key: "overtime", tone: "violet", to: "/app/lembur" },
    { icon: ReceiptText, key: "reimburse", tone: "green", to: "/app/reimburse" },
    { icon: Wallet, key: "payslip", tone: "magenta", to: "/app/slip-gaji" },
    { icon: HandCoins, key: "cashAdvance", tone: "amber", to: "/app/kasbon" },
    { icon: CalendarDays, key: "schedule", tone: "teal", to: "/app/jadwal" },
    { icon: CalendarClock, key: "correction", tone: "orange", to: "/app/kehadiran/koreksi" },
    // "Semua" opens every shortcut in a sheet rather than a new page.
    { icon: LayoutGrid, key: "all", tone: "slate" },
  ];
  return (
    <>
      <QuickActionGrid className="rounded-none bg-transparent p-0 shadow-none">
        {items.map((i) => (
          <QuickActionTile
            key={i.key}
            icon={i.icon}
            tone={i.tone}
            label={t(`home.quick.${i.key}`)}
            to={i.to}
            onClick={
              i.to
                ? undefined
                : () => {
                    haptic();
                    setAll(true);
                  }
            }
          />
        ))}
      </QuickActionGrid>
      <AllMenuSheet open={all} onOpenChange={setAll} />
    </>
  );
}

// ── Untuk Anda ──────────────────────────────────────────────────────────────

interface Tile {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  tone: TileTone;
  value: string;
  unit?: string;
  note: ReactNode;
  noteTone?: "warn" | "brand";
  hot?: boolean;
}

/**
 * Four cards. Each says one thing: a label, one number, one line under it.
 * Employees: their requests, payday, leave, payslip. Managers: team
 * requests (highlighted while any wait), who's in, leave, payday.
 */
function ForYou({ manager }: { manager: boolean }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const mine = useApi(() => myRequests(me.id, { pendingOnly: true }), [me.id]);
  const balances = useApi(() => employeeTimeOffBalances(me.id), [me.id]);
  const slips = useApi(() => employeePayslips(me.id), [me.id]);
  const payday = useApi(() => nextPayday(), []);
  const approvals = useApi(
    () => (manager ? myApprovals(me.id) : Promise.resolve(null)),
    [me.id, manager],
  );
  const team = useApi(() => (manager ? teamToday(me.id) : Promise.resolve(null)), [me.id, manager]);

  const annual = balances.data?.annual;
  const latest = slips.data?.find((p) => p.published);

  const leave: Tile | null = annual
    ? (() => {
        const expiresSoon =
          (parseYmd(annual.expiresOn).getTime() - today().getTime()) / 86_400_000 <= 60 &&
          annual.remaining > 0;
        return {
          key: "leave",
          to: "/app/cuti",
          label: t("home.leave"),
          icon: TreePalm,
          tone: "blue",
          value: f.num(annual.remaining, 1),
          unit: t("home.leaveUnit"),
          note:
            annual.pending > 0
              ? t("home.leavePending", { n: f.num(annual.pending, 1) })
              : expiresSoon
                ? t("home.leaveExpires", { date: f.dayMonth(annual.expiresOn) })
                : t("home.leaveOf", { n: annual.entitlement }),
          noteTone: annual.pending === 0 && expiresSoon ? "warn" : undefined,
        };
      })()
    : null;

  const pay: Tile | null = payday.data
    ? {
        key: "payday",
        to: "/app/slip-gaji",
        label: t("home.fy.payday"),
        icon: Wallet,
        tone: "magenta",
        value: String(parseYmd(payday.data.date).getDate()),
        unit: f.monthsShort[parseYmd(payday.data.date).getMonth()],
        note: t("home.paydayIn", { n: payday.data.daysUntil }),
      }
    : null;

  let tiles: (Tile | null)[];
  if (manager) {
    const n = approvals.data?.length ?? 0;
    const people = [...new Set((approvals.data ?? []).map((i) => i.employeeId))]
      .map((id) => employeeById(id))
      .filter((e): e is NonNullable<typeof e> => !!e)
      .slice(0, 3);
    const inToday = team.data ? team.data.counts.present + team.data.counts.late : 0;
    tiles = [
      approvals.data
        ? {
            key: "approvals",
            to: "/app/persetujuan",
            label: t("home.fy.team"),
            icon: Users,
            tone: "magenta",
            value: String(n),
            hot: n > 0,
            note:
              n > 0 ? (
                <span className="flex items-center justify-between gap-2">
                  <span className="flex -space-x-1.5">
                    {people.map((p) => (
                      <Avatar key={p.id} employee={p} size={22} className="ring-2 ring-[#9a1a6f]" />
                    ))}
                  </span>
                  <span className="flex items-center gap-0.5 font-semibold text-white">
                    {t("home.review")}
                    <ChevronRight size={15} strokeWidth={2.4} />
                  </span>
                </span>
              ) : (
                t("home.fy.noneWaiting")
              ),
          }
        : null,
      team.data
        ? {
            key: "team",
            to: "/app/tim",
            label: t("home.fy.present"),
            icon: Clock3,
            tone: "green",
            value: String(inToday),
            unit: `/${team.data.total}`,
            note: team.data.counts.late
              ? t("home.fy.late", { n: team.data.counts.late })
              : t("home.fy.allOnTime"),
            noteTone: team.data.counts.late ? "warn" : undefined,
          }
        : null,
      leave,
      pay,
    ];
  } else {
    const n = mine.data?.length ?? 0;
    const fresh =
      latest && (today().getTime() - parseYmd(latest.paymentDate).getTime()) / 86_400_000 <= 20;
    tiles = [
      mine.data
        ? {
            key: "requests",
            to: "/app/kotak-masuk?tab=pengajuan",
            label: t("home.fy.requests"),
            icon: Clock3,
            tone: "amber",
            value: String(n),
            note: n ? t("home.fy.waiting") : t("home.fy.noneWaiting"),
          }
        : null,
      pay,
      leave,
      slips.data
        ? {
            key: "payslip",
            to: "/app/slip-gaji",
            label: t("home.payslip"),
            icon: ReceiptText,
            tone: "green",
            value: latest ? f.monthsShort[Number(latest.month.slice(5, 7)) - 1]! : "–",
            unit: latest ? latest.month.slice(0, 4) : undefined,
            note: fresh ? t("home.payslipNew") : t("home.fy.payslipOpen"),
            noteTone: fresh ? "brand" : undefined,
          }
        : null,
    ];
  }

  return (
    <section>
      <SectionTitle title={t("home.forYou")} />
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((tile, i) =>
          tile ? (
            <ForYouCard key={tile.key} tile={tile} />
          ) : (
            <Skeleton key={i} className="h-[136px] rounded-[22px]" />
          ),
        )}
      </div>
    </section>
  );
}

/**
 * A soft card in its own tone: icon on white and the label on top; one
 * number and one line at the bottom; the icon repeats large and faint in the
 * corner.
 * A manager's waiting team requests use the magenta gradient instead.
 */
function ForYouCard({ tile }: { tile: Tile }) {
  const hot = !!tile.hot;
  return (
    <AppLink
      to={tile.to}
      className={cn(
        "app-press relative flex h-[136px] min-w-0 flex-col overflow-hidden rounded-[22px] px-4 pt-4 pb-3.5 outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20",
        hot
          ? "bg-[linear-gradient(150deg,#c4007a,#652761)] text-white shadow-[0_16px_30px_-18px_rgb(196_0_122/0.9)]"
          : TILE_TONES[tile.tone],
      )}
    >
      <tile.icon
        aria-hidden
        size={88}
        strokeWidth={1.6}
        className={cn(
          "pointer-events-none absolute -right-4 -bottom-5",
          hot ? "text-white opacity-[0.12]" : "opacity-[0.1]",
        )}
      />
      {/* Top: icon and label. Bottom: the number, then one line. */}
      <div className="relative flex min-w-0 items-center gap-2.5">
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]",
            hot ? "bg-white/18 text-white" : "bg-app-surface",
          )}
        >
          <tile.icon size={16} strokeWidth={2.2} />
        </span>
        <span className={cn("truncate text-[14px] font-semibold", hot && "text-white/90")}>
          {tile.label}
        </span>
      </div>
      <div className="relative mt-auto min-w-0">
        <p className="flex items-baseline gap-1 tabular-nums">
          <span
            className={cn(
              "text-[28px] leading-8 font-bold tracking-[-0.03em]",
              hot ? "text-white" : "text-app-ink",
            )}
          >
            {tile.value}
          </span>
          {tile.unit && (
            <span
              className={cn("text-[14px] font-semibold", hot ? "text-white/70" : "text-app-ink-2")}
            >
              {tile.unit}
            </span>
          )}
        </p>
        <div
          className={cn(
            "mt-1.5 truncate text-[13px] leading-[18px] font-medium",
            hot
              ? "text-white/75"
              : tile.noteTone === "warn"
                ? "font-semibold text-app-warning"
                : tile.noteTone === "brand"
                  ? "font-semibold text-app-magenta"
                  : "text-app-ink-2",
          )}
        >
          {tile.note}
        </div>
      </div>
    </AppLink>
  );
}

// ── Announcements ───────────────────────────────────────────────────────────

/** Cover photos per category; an announcement keeps the same one. */
const COVERS: Record<Announcement["category"], string[]> = {
  holiday: ["/attendance/places/lobby-2.jpg"],
  payroll: ["/attendance/places/office-1.jpg", "/attendance/places/office-3.jpg"],
  safety: ["/attendance/places/production-1.jpg", "/attendance/places/production-2.jpg"],
  hr: ["/attendance/places/office-2.jpg", "/attendance/places/office-3.jpg"],
  general: ["/attendance/places/canteen-1.jpg", "/attendance/places/canteen-2.jpg"],
};

function coverFor(a: Announcement) {
  const list = COVERS[a.category];
  let h = 0;
  for (const c of a.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length]!;
}

function Announcements() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const { data } = useApi(() => listAnnouncements(me.id), [me.id]);
  const items = data?.slice(0, 5) ?? [];
  if (data && !data.length) return null;

  return (
    <section>
      <SectionTitle
        title={t("home.announcements")}
        action={t("common.seeAll")}
        to="/app/pengumuman"
      />
      {!data ? (
        <Skeleton className="h-[204px] rounded-app-card" />
      ) : (
        <div className="app-no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2">
          {items.map((a) => (
            <AppLink
              key={a.id}
              to={`/app/pengumuman/${a.id}`}
              className="app-press w-[78%] max-w-[300px] shrink-0 snap-start overflow-hidden rounded-app-card border border-app-line bg-app-surface outline-none"
            >
              <div className="relative h-[128px] bg-app-sunken">
                <img
                  src={coverFor(a)}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-bold text-app-ink backdrop-blur">
                  {t(`ann.${a.category}`)}
                </span>
              </div>
              <div className="p-4">
                <p className="truncate text-[15px] font-bold text-app-ink">{a.title[lang]}</p>
                <p className="mt-1 truncate text-[13px] text-app-ink-2">
                  {a.author}, {f.relative(a.publishedAt)}
                </p>
              </div>
            </AppLink>
          ))}
        </div>
      )}
    </section>
  );
}
